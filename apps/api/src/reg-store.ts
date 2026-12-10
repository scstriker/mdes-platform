import {
  normalizeAliasKey,
  normalizeRegNo,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  type RegChannelType,
  type RegDocType,
  type RegIndicatorId,
  type RegReviewStage,
  type RegSearchEntryKind,
  type RegSearchHit,
  type RegSourceDocSummary,
  type RegSourceDocument,
  type RegSourceOrg,
  type RegSpecialReview,
  type RegUdiItem,
  type RegV3Seq,
} from "@mdes/shared";
import { parseJson } from "./db";

/** D1 单次 json_each 分块行数与 batch 语句块上限（每条语句仅绑定 1 个 JSON 参数，远低于 D1 限制） */
const DEFAULT_ROW_CHUNK = 100;
const BATCH_STMT_CHUNK = 40;

export interface RegFtsEntry {
  entry_id: string;
  entry_kind: RegSearchEntryKind;
  href: string;
  title: string;
  code: string;
  applicant: string;
  category: string;
  region: string;
  tokens: string;
}

export interface RegBundleInput {
  source_docs?: readonly RegSourceDocument[];
  special_reviews?: readonly RegSpecialReview[];
  udi_items?: readonly RegUdiItem[];
}

export interface RegFtsDocText {
  title?: string | null;
  excerpt_text?: string | null;
}

export interface RegReviewFtsDocs {
  primaryDoc?: RegFtsDocText | null;
  reviewReportDoc?: RegFtsDocText | null;
}

export interface UpsertRegBundleOptions {
  batchId?: string | null;
  chunkSize?: number;
  leadingStatements?: readonly D1PreparedStatement[];
  docLookup?: ReadonlyMap<string, RegFtsDocText>;
}

export function formatStageLabel(stage: RegReviewStage): string {
  switch (stage) {
    case "publicized":
      return "公示中";
    case "under_review":
      return "审评中";
    case "approved":
      return "已获批";
    case "withdrawn":
      return "已撤回";
  }
}

export function formatSourceOrgLabel(org: string): string {
  switch (org) {
    case "NMPA":
      return "国家药监局（NMPA）";
    case "CMDE":
      return "国家药监局器审中心（CMDE）";
    case "NMPA-UDID":
      return "国家药监局 UDID";
    default:
      return org || "国家药监局（NMPA）";
  }
}

export function buildRegReviewHref(channel: RegChannelType, id: string): string {
  return `/regulation/registrations?tab=${encodeURIComponent(channel)}&id=${encodeURIComponent(id)}`;
}

export function buildRegUdiHref(udiDi: string, modelSlug: string | null | undefined): string {
  if (modelSlug && modelSlug.trim()) {
    return `/products/${encodeURIComponent(modelSlug.trim())}`;
  }
  return `/products?channel=udi&q=${encodeURIComponent(udiDi)}`;
}

/**
 * 为 unicode61 FTS5 构造注册解析与 UDI 补充词元：
 * 拆出 ASCII 字母数字词段、规范化紧凑键及中文一元/二元词组，
 * 保障 "磁共振"、"脑机接口"、"联影"、"鑫高益"、"uMR Jupiter"、"06971576830336"、"CQZ2400150" 均可走 FTS5 索引命中。
 */
export function buildRegFtsTokens(
  primaryValues: readonly (string | null | undefined)[],
  extraTexts: readonly (string | null | undefined)[] = [],
): string {
  const tokens = new Set<string>();
  const cleanPrimary = primaryValues.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  const cleanExtra = extraTexts.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);

  for (const v of cleanPrimary) {
    tokens.add(v);
    const norm = normalizeAliasKey(v);
    if (norm) tokens.add(norm);
  }

  const combined = [...cleanPrimary, ...cleanExtra].join(" ");
  const asciiRuns = combined.match(/[A-Za-z0-9]+/g) ?? [];
  for (const run of asciiRuns) {
    tokens.add(run.toLowerCase());
  }

  const cjkRuns = combined.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const run of cjkRuns) {
    tokens.add(run);
    for (let i = 0; i < run.length; i++) {
      tokens.add(run[i]!);
      if (i + 1 < run.length) {
        tokens.add(run.slice(i, i + 2));
      }
    }
  }

  return [...tokens].join(" ");
}

function buildRegTokenFtsClause(seg: string): string {
  if (/^[\u4e00-\u9fff]+$/u.test(seg)) {
    if (seg.length === 1) return `"${seg}"*`;
    const bigrams: string[] = [];
    for (let i = 0; i + 1 < seg.length; i++) {
      bigrams.push(`"${seg.slice(i, i + 2)}"`);
    }
    return `("${seg}"* OR (${bigrams.join(" AND ")}))`;
  }
  const hasCjk = /[\u4e00-\u9fff]/u.test(seg);
  const hasAlnum = /[a-z0-9]/i.test(seg);
  if (hasCjk && hasAlnum) {
    const subParts = seg.match(/[\u4e00-\u9fff]+|[a-z0-9]+/giu) ?? [];
    if (subParts.length > 1) {
      return `("${seg}"* OR (${subParts.map((p) => buildRegTokenFtsClause(p.toLowerCase())).join(" AND ")}))`;
    }
  }
  return `"${seg}"*`;
}

/**
 * 将自由查询词安全编译为 FTS5 MATCH 布尔表达式（彻底过滤特殊字符，杜绝语法异常）。
 */
export function buildRegFtsMatchExpression(rawQ: string): string | null {
  const segments = rawQ.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (segments.length === 0) return null;
  return segments.slice(0, 12).map(buildRegTokenFtsClause).join(" AND ");
}

export function buildRegReviewFtsEntry(
  review: RegSpecialReview,
  docs?: RegReviewFtsDocs | ReadonlyMap<string, RegFtsDocText>,
): RegFtsEntry {
  const isMap = docs instanceof Map;
  const primaryDoc = isMap
    ? docs.get(review.primary_doc_id)
    : (docs as RegReviewFtsDocs | undefined)?.primaryDoc;
  const reviewReportDoc = isMap
    ? review.review_report_doc_id
      ? docs.get(review.review_report_doc_id)
      : undefined
    : (docs as RegReviewFtsDocs | undefined)?.reviewReportDoc;

  const codeText = [review.reg_no, review.acceptance_or_batch_no].filter(Boolean).join(" ");
  return {
    entry_id: review.id,
    entry_kind: review.channel_type,
    href: buildRegReviewHref(review.channel_type, review.id),
    title: review.product_name,
    code: codeText,
    applicant: review.applicant_name,
    category: review.product_category,
    region: review.region,
    tokens: buildRegFtsTokens(
      [
        review.id,
        review.reg_no,
        review.acceptance_or_batch_no,
        review.enterprise_slug,
        review.indicator_id,
      ],
      [
        review.product_name,
        review.applicant_name,
        review.product_category,
        review.region,
        review.reason_or_highlight,
        formatStageLabel(review.review_stage),
        primaryDoc?.title,
        primaryDoc?.excerpt_text,
        reviewReportDoc?.title,
        reviewReportDoc?.excerpt_text,
      ],
    ),
  };
}

export function buildRegUdiFtsEntry(item: RegUdiItem): RegFtsEntry {
  return {
    entry_id: item.udi_di,
    entry_kind: "udi",
    href: buildRegUdiHref(item.udi_di, item.model_slug),
    title: `${item.product_name}（${item.model_spec}）`,
    code: `${item.udi_di} ${item.reg_no}`,
    applicant: item.enterprise_name,
    category: `${item.category_code} ${item.category_label}`,
    region: "",
    tokens: buildRegFtsTokens(
      [
        item.udi_di,
        item.reg_no,
        item.model_spec,
        item.model_slug,
        item.enterprise_slug,
        item.category_code,
        item.issuing_agency,
      ],
      [
        item.product_name,
        item.model_spec,
        item.enterprise_name,
        item.category_label,
        item.package_level,
      ],
    ),
  };
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const safeSize = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    out.push(items.slice(i, i + safeSize));
  }
  return out;
}

/**
 * 构造注册与 UDI 幂等 Upsert 及 reg_search_fts 刷新语句组（每条语句仅绑定 1 个 JSON 参数，避开 D1 100 参数上限）。
 * 可与 import_batch INSERT 合并进单次 db.batch() 实现全原子落盘。
 */
export function buildUpsertRegBundleStatements(
  db: D1Database,
  bundle: RegBundleInput,
  opts: { batchId?: string | null; chunkSize?: number; docLookup?: ReadonlyMap<string, RegFtsDocText> } = {},
): D1PreparedStatement[] {
  const chunkSize = opts.chunkSize ?? DEFAULT_ROW_CHUNK;
  const stmts: D1PreparedStatement[] = [];

  const sourceDocs = bundle.source_docs ?? [];
  const effectiveDocLookup = new Map<string, RegFtsDocText>(opts.docLookup ?? []);
  for (const doc of sourceDocs) {
    effectiveDocLookup.set(doc.doc_id, { title: doc.title, excerpt_text: doc.excerpt_text ?? "" });
  }
  for (const chunk of chunkArray(sourceDocs, chunkSize)) {
    const payload = chunk.map((doc) => ({
      doc_id: doc.doc_id,
      doc_type: doc.doc_type,
      title: doc.title,
      source_org: doc.source_org,
      source_url: doc.source_url,
      source_sha256: doc.source_sha256,
      published_date: doc.published_date ?? null,
      page_count: doc.page_count ?? null,
      excerpt_page: doc.excerpt_page ?? null,
      excerpt_text: doc.excerpt_text ?? "",
      parsed_json: JSON.stringify(doc.parsed_json ?? {}),
      parser_version: doc.parser_version ?? "v1",
      fetched_at: doc.fetched_at,
    }));
    stmts.push(
      db
        .prepare(
          `INSERT INTO reg_source_document (
             doc_id, doc_type, title, source_org, source_url, source_sha256,
             published_date, page_count, excerpt_page, excerpt_text,
             parsed_json, parser_version, fetched_at
           )
           SELECT
             json_extract(value, '$.doc_id'),
             json_extract(value, '$.doc_type'),
             json_extract(value, '$.title'),
             json_extract(value, '$.source_org'),
             json_extract(value, '$.source_url'),
             json_extract(value, '$.source_sha256'),
             json_extract(value, '$.published_date'),
             CAST(json_extract(value, '$.page_count') AS INTEGER),
             json_extract(value, '$.excerpt_page'),
             json_extract(value, '$.excerpt_text'),
             json_extract(value, '$.parsed_json'),
             json_extract(value, '$.parser_version'),
             json_extract(value, '$.fetched_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(doc_id) DO UPDATE SET
             doc_type = excluded.doc_type,
             title = excluded.title,
             source_org = excluded.source_org,
             source_url = excluded.source_url,
             source_sha256 = excluded.source_sha256,
             published_date = excluded.published_date,
             page_count = excluded.page_count,
             excerpt_page = excluded.excerpt_page,
             excerpt_text = excluded.excerpt_text,
             parsed_json = excluded.parsed_json,
             parser_version = excluded.parser_version,
             fetched_at = excluded.fetched_at`,
        )
        .bind(JSON.stringify(payload)),
    );
  }

  const reviews = bundle.special_reviews ?? [];
  for (const chunk of chunkArray(reviews, chunkSize)) {
    const payload = chunk.map((r) => ({
      id: r.id,
      channel_type: r.channel_type,
      v3_seq: r.v3_seq,
      indicator_id: r.indicator_id,
      acceptance_or_batch_no: r.acceptance_or_batch_no,
      product_name: r.product_name,
      product_category: r.product_category,
      applicant_name: r.applicant_name,
      enterprise_slug: r.enterprise_slug ?? null,
      region: r.region ?? "",
      apply_year: r.apply_year,
      apply_or_publicity_date: r.apply_or_publicity_date,
      review_stage: r.review_stage,
      approval_year: r.review_stage === "approved" ? r.approval_year : null,
      approval_date: r.review_stage === "approved" ? r.approval_date : null,
      reg_no: r.reg_no ?? null,
      reason_or_highlight: r.reason_or_highlight ?? "",
      primary_doc_id: r.primary_doc_id,
      review_report_doc_id: r.review_report_doc_id ?? null,
      batch_id: opts.batchId !== undefined ? opts.batchId : (r.batch_id ?? null),
      updated_at: r.updated_at,
    }));
    const ftsEntries = chunk.map((r) => buildRegReviewFtsEntry(r, effectiveDocLookup));

    stmts.push(
      db
        .prepare(
          `INSERT INTO reg_special_review (
             id, channel_type, v3_seq, indicator_id, acceptance_or_batch_no,
             product_name, product_category, applicant_name, enterprise_slug, region,
             apply_year, apply_or_publicity_date, review_stage, approval_year, approval_date,
             reg_no, reason_or_highlight, primary_doc_id, review_report_doc_id, batch_id, updated_at
           )
           SELECT
             json_extract(value, '$.id'),
             json_extract(value, '$.channel_type'),
             json_extract(value, '$.v3_seq'),
             json_extract(value, '$.indicator_id'),
             json_extract(value, '$.acceptance_or_batch_no'),
             json_extract(value, '$.product_name'),
             json_extract(value, '$.product_category'),
             json_extract(value, '$.applicant_name'),
             json_extract(value, '$.enterprise_slug'),
             json_extract(value, '$.region'),
             CAST(json_extract(value, '$.apply_year') AS INTEGER),
             json_extract(value, '$.apply_or_publicity_date'),
             json_extract(value, '$.review_stage'),
             CAST(json_extract(value, '$.approval_year') AS INTEGER),
             json_extract(value, '$.approval_date'),
             json_extract(value, '$.reg_no'),
             json_extract(value, '$.reason_or_highlight'),
             json_extract(value, '$.primary_doc_id'),
             json_extract(value, '$.review_report_doc_id'),
             json_extract(value, '$.batch_id'),
             json_extract(value, '$.updated_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(id) DO UPDATE SET
             channel_type = excluded.channel_type,
             v3_seq = excluded.v3_seq,
             indicator_id = excluded.indicator_id,
             acceptance_or_batch_no = excluded.acceptance_or_batch_no,
             product_name = excluded.product_name,
             product_category = excluded.product_category,
             applicant_name = excluded.applicant_name,
             enterprise_slug = excluded.enterprise_slug,
             region = excluded.region,
             apply_year = excluded.apply_year,
             apply_or_publicity_date = excluded.apply_or_publicity_date,
             review_stage = excluded.review_stage,
             approval_year = excluded.approval_year,
             approval_date = excluded.approval_date,
             reg_no = excluded.reg_no,
             reason_or_highlight = excluded.reason_or_highlight,
             primary_doc_id = excluded.primary_doc_id,
             review_report_doc_id = excluded.review_report_doc_id,
             batch_id = excluded.batch_id,
             updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(payload)),
      db
        .prepare(
          `DELETE FROM reg_search_fts
           WHERE entry_kind IN ('innovation', 'priority', 'regular')
             AND entry_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify(ftsEntries.map((e) => e.entry_id))),
      db
        .prepare(
          `INSERT INTO reg_search_fts (
             entry_id, entry_kind, href, title, code, applicant, category, region, tokens
           )
           SELECT
             json_extract(value, '$.entry_id'),
             json_extract(value, '$.entry_kind'),
             json_extract(value, '$.href'),
             json_extract(value, '$.title'),
             json_extract(value, '$.code'),
             json_extract(value, '$.applicant'),
             json_extract(value, '$.category'),
             json_extract(value, '$.region'),
             json_extract(value, '$.tokens')
           FROM json_each(?1)`,
        )
        .bind(JSON.stringify(ftsEntries)),
    );
  }

  const udiItems = bundle.udi_items ?? [];
  for (const chunk of chunkArray(udiItems, chunkSize)) {
    const payload = chunk.map((u) => ({
      udi_di: u.udi_di,
      issuing_agency: u.issuing_agency,
      reg_no: u.reg_no,
      product_name: u.product_name,
      model_spec: u.model_spec,
      package_level: u.package_level,
      enterprise_name: u.enterprise_name,
      enterprise_slug: u.enterprise_slug ?? null,
      model_slug: u.model_slug ?? null,
      category_code: u.category_code,
      category_label: u.category_label,
      publish_date: u.publish_date ?? null,
      source_url: u.source_url,
      batch_id: opts.batchId !== undefined ? opts.batchId : (u.batch_id ?? null),
      updated_at: u.updated_at,
    }));
    const ftsEntries = chunk.map(buildRegUdiFtsEntry);

    stmts.push(
      db
        .prepare(
          `INSERT INTO reg_udi_item (
             udi_di, issuing_agency, reg_no, product_name, model_spec, package_level,
             enterprise_name, enterprise_slug, model_slug, category_code, category_label,
             publish_date, source_url, batch_id, updated_at
           )
           SELECT
             json_extract(value, '$.udi_di'),
             json_extract(value, '$.issuing_agency'),
             json_extract(value, '$.reg_no'),
             json_extract(value, '$.product_name'),
             json_extract(value, '$.model_spec'),
             json_extract(value, '$.package_level'),
             json_extract(value, '$.enterprise_name'),
             json_extract(value, '$.enterprise_slug'),
             json_extract(value, '$.model_slug'),
             json_extract(value, '$.category_code'),
             json_extract(value, '$.category_label'),
             json_extract(value, '$.publish_date'),
             json_extract(value, '$.source_url'),
             json_extract(value, '$.batch_id'),
             json_extract(value, '$.updated_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(udi_di) DO UPDATE SET
             issuing_agency = excluded.issuing_agency,
             reg_no = excluded.reg_no,
             product_name = excluded.product_name,
             model_spec = excluded.model_spec,
             package_level = excluded.package_level,
             enterprise_name = excluded.enterprise_name,
             enterprise_slug = excluded.enterprise_slug,
             model_slug = excluded.model_slug,
             category_code = excluded.category_code,
             category_label = excluded.category_label,
             publish_date = excluded.publish_date,
             source_url = excluded.source_url,
             batch_id = excluded.batch_id,
             updated_at = excluded.updated_at`,
        )
        .bind(JSON.stringify(payload)),
      db
        .prepare(
          `DELETE FROM reg_search_fts
           WHERE entry_kind = 'udi'
             AND entry_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify(ftsEntries.map((e) => e.entry_id))),
      db
        .prepare(
          `INSERT INTO reg_search_fts (
             entry_id, entry_kind, href, title, code, applicant, category, region, tokens
           )
           SELECT
             json_extract(value, '$.entry_id'),
             json_extract(value, '$.entry_kind'),
             json_extract(value, '$.href'),
             json_extract(value, '$.title'),
             json_extract(value, '$.code'),
             json_extract(value, '$.applicant'),
             json_extract(value, '$.category'),
             json_extract(value, '$.region'),
             json_extract(value, '$.tokens')
           FROM json_each(?1)`,
        )
        .bind(JSON.stringify(ftsEntries)),
    );
  }

  return stmts;
}

/**
 * 幂等批量写入 reg_source_document、reg_special_review、reg_udi_item 并同步更新 reg_search_fts。
 */
export async function upsertRegBundle(
  db: D1Database,
  bundle: RegBundleInput,
  opts: UpsertRegBundleOptions = {},
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    ...(opts.leadingStatements ?? []),
    ...buildUpsertRegBundleStatements(db, bundle, opts),
  ];
  if (statements.length === 0) return;

  for (let i = 0; i < statements.length; i += BATCH_STMT_CHUNK) {
    await db.batch(statements.slice(i, i + BATCH_STMT_CHUNK));
  }
}

export function buildRefreshRegFtsStatements(
  db: D1Database,
  kind: "reviews" | "udi",
  entries: readonly RegFtsEntry[],
  chunkSize = DEFAULT_ROW_CHUNK,
): D1PreparedStatement[] {
  const stmts: D1PreparedStatement[] = [];
  const kindFilter =
    kind === "reviews" ? "entry_kind IN ('innovation', 'priority', 'regular')" : "entry_kind = 'udi'";
  for (const chunk of chunkArray(entries, chunkSize)) {
    stmts.push(
      db
        .prepare(
          `DELETE FROM reg_search_fts
           WHERE ${kindFilter}
             AND entry_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify(chunk.map((e) => e.entry_id))),
      db
        .prepare(
          `INSERT INTO reg_search_fts (
             entry_id, entry_kind, href, title, code, applicant, category, region, tokens
           )
           SELECT
             json_extract(value, '$.entry_id'),
             json_extract(value, '$.entry_kind'),
             json_extract(value, '$.href'),
             json_extract(value, '$.title'),
             json_extract(value, '$.code'),
             json_extract(value, '$.applicant'),
             json_extract(value, '$.category'),
             json_extract(value, '$.region'),
             json_extract(value, '$.tokens')
           FROM json_each(?1)`,
        )
        .bind(JSON.stringify(chunk)),
    );
  }
  return stmts;
}

type SeedDocImagePatch = {
  doc_id: string;
  patch_json: string;
  fetched_at: string;
};

const SEED_DOC_IMAGE_PATCHES: readonly SeedDocImagePatch[] = REG_SEED_SOURCE_DOCS.flatMap((doc) => {
  const parsed = doc.parsed_json;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const patchObj: Record<string, unknown> = {};
  if ("product_image" in parsed && parsed.product_image != null) {
    patchObj.product_image = parsed.product_image;
  }
  if ("product_images" in parsed && parsed.product_images != null) {
    patchObj.product_images = parsed.product_images;
  }
  if (Object.keys(patchObj).length === 0) return [];
  return [
    {
      doc_id: doc.doc_id,
      patch_json: JSON.stringify(patchObj),
      fetched_at: doc.fetched_at,
    },
  ];
});

export async function seedRegData(db: D1Database): Promise<void> {
  await upsertRegBundle(db, {
    source_docs: REG_SEED_SOURCE_DOCS,
    special_reviews: REG_SEED_SPECIAL_REVIEWS,
    udi_items: REG_SEED_MRI_UDI,
  });
}

/**
 * 非破坏性冷启动补种：
 * 1. 仅对缺失的种子行执行 ON CONFLICT(...) DO NOTHING，绝不覆盖管理员/导入修订字段或清空 batch_id；
 * 2. 针对缺失 FTS 条目的业务行，一律从 D1 现存实际行（关联现存原件）重建 reg_search_fts，绝不用静态种子覆盖。
 */
export async function backfillMissingRegSeedData(db: D1Database): Promise<void> {
  const insertStmts: D1PreparedStatement[] = [];

  for (const chunk of chunkArray(REG_SEED_SOURCE_DOCS, DEFAULT_ROW_CHUNK)) {
    const payload = chunk.map((doc) => ({
      doc_id: doc.doc_id,
      doc_type: doc.doc_type,
      title: doc.title,
      source_org: doc.source_org,
      source_url: doc.source_url,
      source_sha256: doc.source_sha256,
      published_date: doc.published_date ?? null,
      page_count: doc.page_count ?? null,
      excerpt_page: doc.excerpt_page ?? null,
      excerpt_text: doc.excerpt_text ?? "",
      parsed_json: JSON.stringify(doc.parsed_json ?? {}),
      parser_version: doc.parser_version ?? "v1",
      fetched_at: doc.fetched_at,
    }));
    insertStmts.push(
      db
        .prepare(
          `INSERT INTO reg_source_document (
             doc_id, doc_type, title, source_org, source_url, source_sha256,
             published_date, page_count, excerpt_page, excerpt_text,
             parsed_json, parser_version, fetched_at
           )
           SELECT
             json_extract(value, '$.doc_id'),
             json_extract(value, '$.doc_type'),
             json_extract(value, '$.title'),
             json_extract(value, '$.source_org'),
             json_extract(value, '$.source_url'),
             json_extract(value, '$.source_sha256'),
             json_extract(value, '$.published_date'),
             CAST(json_extract(value, '$.page_count') AS INTEGER),
             json_extract(value, '$.excerpt_page'),
             json_extract(value, '$.excerpt_text'),
             json_extract(value, '$.parsed_json'),
             json_extract(value, '$.parser_version'),
             json_extract(value, '$.fetched_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(doc_id) DO NOTHING`,
        )
        .bind(JSON.stringify(payload)),
    );
  }

  for (const chunk of chunkArray(REG_SEED_SPECIAL_REVIEWS, DEFAULT_ROW_CHUNK)) {
    const payload = chunk.map((r) => ({
      id: r.id,
      channel_type: r.channel_type,
      v3_seq: r.v3_seq,
      indicator_id: r.indicator_id,
      acceptance_or_batch_no: r.acceptance_or_batch_no,
      product_name: r.product_name,
      product_category: r.product_category,
      applicant_name: r.applicant_name,
      enterprise_slug: r.enterprise_slug ?? null,
      region: r.region ?? "",
      apply_year: r.apply_year,
      apply_or_publicity_date: r.apply_or_publicity_date,
      review_stage: r.review_stage,
      approval_year: r.review_stage === "approved" ? r.approval_year : null,
      approval_date: r.review_stage === "approved" ? r.approval_date : null,
      reg_no: r.reg_no ?? null,
      reason_or_highlight: r.reason_or_highlight ?? "",
      primary_doc_id: r.primary_doc_id,
      review_report_doc_id: r.review_report_doc_id ?? null,
      batch_id: r.batch_id ?? null,
      updated_at: r.updated_at,
    }));
    insertStmts.push(
      db
        .prepare(
          `INSERT INTO reg_special_review (
             id, channel_type, v3_seq, indicator_id, acceptance_or_batch_no,
             product_name, product_category, applicant_name, enterprise_slug, region,
             apply_year, apply_or_publicity_date, review_stage, approval_year, approval_date,
             reg_no, reason_or_highlight, primary_doc_id, review_report_doc_id, batch_id, updated_at
           )
           SELECT
             json_extract(value, '$.id'),
             json_extract(value, '$.channel_type'),
             json_extract(value, '$.v3_seq'),
             json_extract(value, '$.indicator_id'),
             json_extract(value, '$.acceptance_or_batch_no'),
             json_extract(value, '$.product_name'),
             json_extract(value, '$.product_category'),
             json_extract(value, '$.applicant_name'),
             json_extract(value, '$.enterprise_slug'),
             json_extract(value, '$.region'),
             CAST(json_extract(value, '$.apply_year') AS INTEGER),
             json_extract(value, '$.apply_or_publicity_date'),
             json_extract(value, '$.review_stage'),
             CAST(json_extract(value, '$.approval_year') AS INTEGER),
             json_extract(value, '$.approval_date'),
             json_extract(value, '$.reg_no'),
             json_extract(value, '$.reason_or_highlight'),
             json_extract(value, '$.primary_doc_id'),
             json_extract(value, '$.review_report_doc_id'),
             json_extract(value, '$.batch_id'),
             json_extract(value, '$.updated_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(id) DO NOTHING`,
        )
        .bind(JSON.stringify(payload)),
    );
  }

  for (const chunk of chunkArray(REG_SEED_MRI_UDI, DEFAULT_ROW_CHUNK)) {
    const payload = chunk.map((u) => ({
      udi_di: u.udi_di,
      issuing_agency: u.issuing_agency,
      reg_no: u.reg_no,
      product_name: u.product_name,
      model_spec: u.model_spec,
      package_level: u.package_level,
      enterprise_name: u.enterprise_name,
      enterprise_slug: u.enterprise_slug ?? null,
      model_slug: u.model_slug ?? null,
      category_code: u.category_code,
      category_label: u.category_label,
      publish_date: u.publish_date ?? null,
      source_url: u.source_url,
      batch_id: u.batch_id ?? null,
      updated_at: u.updated_at,
    }));
    insertStmts.push(
      db
        .prepare(
          `INSERT INTO reg_udi_item (
             udi_di, issuing_agency, reg_no, product_name, model_spec, package_level,
             enterprise_name, enterprise_slug, model_slug, category_code, category_label,
             publish_date, source_url, batch_id, updated_at
           )
           SELECT
             json_extract(value, '$.udi_di'),
             json_extract(value, '$.issuing_agency'),
             json_extract(value, '$.reg_no'),
             json_extract(value, '$.product_name'),
             json_extract(value, '$.model_spec'),
             json_extract(value, '$.package_level'),
             json_extract(value, '$.enterprise_name'),
             json_extract(value, '$.enterprise_slug'),
             json_extract(value, '$.model_slug'),
             json_extract(value, '$.category_code'),
             json_extract(value, '$.category_label'),
             json_extract(value, '$.publish_date'),
             json_extract(value, '$.source_url'),
             json_extract(value, '$.batch_id'),
             json_extract(value, '$.updated_at')
           FROM json_each(?1)
           WHERE 1 = 1
           ON CONFLICT(udi_di) DO NOTHING`,
        )
        .bind(JSON.stringify(payload)),
    );
  }

  for (const item of SEED_DOC_IMAGE_PATCHES) {
    insertStmts.push(
      db
        .prepare(
          `UPDATE reg_source_document
           SET parsed_json = json_patch(parsed_json, ?2)
           WHERE doc_id = ?1
             AND json_extract(parsed_json, '$.product_image') IS NULL
             AND json_extract(parsed_json, '$.product_images') IS NULL
             AND fetched_at <= ?3
             AND NOT EXISTS (
               SELECT 1 FROM reg_special_review r
               WHERE (r.primary_doc_id = reg_source_document.doc_id OR r.review_report_doc_id = reg_source_document.doc_id)
                 AND r.batch_id IS NOT NULL
             )`,
        )
        .bind(item.doc_id, item.patch_json, item.fetched_at),
    );
  }

  for (let i = 0; i < insertStmts.length; i += BATCH_STMT_CHUNK) {
    await db.batch(insertStmts.slice(i, i + BATCH_STMT_CHUNK));
  }

  // 读取 D1 中缺失 FTS 条目的实际现存行并仅补齐缺失条目
  const [missingReviewsRes, missingUdiRes] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT r.id, r.channel_type, r.v3_seq, r.indicator_id, r.acceptance_or_batch_no,
              r.product_name, r.product_category, r.applicant_name, r.enterprise_slug, r.region,
              r.apply_year, r.apply_or_publicity_date, r.review_stage, r.approval_year, r.approval_date,
              r.reg_no, r.reason_or_highlight, r.primary_doc_id, r.review_report_doc_id, r.batch_id, r.updated_at,
              p.title AS p_title, p.excerpt_text AS p_excerpt_text,
              rr.title AS rr_title, rr.excerpt_text AS rr_excerpt_text
       FROM reg_special_review r
       LEFT JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
       LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
       WHERE r.id NOT IN (
         SELECT entry_id FROM reg_search_fts WHERE entry_kind IN ('innovation', 'priority', 'regular')
       )`,
    ),
    db.prepare(
      `SELECT u.udi_di, u.issuing_agency, u.reg_no, u.product_name, u.model_spec, u.package_level,
              u.enterprise_name, u.enterprise_slug, u.model_slug, u.category_code, u.category_label,
              u.publish_date, u.source_url, u.batch_id, u.updated_at
       FROM reg_udi_item u
       WHERE u.udi_di NOT IN (
         SELECT entry_id FROM reg_search_fts WHERE entry_kind = 'udi'
       )`,
    ),
  ]);

  const missingReviewRows = missingReviewsRes.results as unknown as Array<
    RegSpecialReviewRow & {
      p_title: string | null;
      p_excerpt_text: string | null;
      rr_title: string | null;
      rr_excerpt_text: string | null;
    }
  >;
  const missingUdiRows = missingUdiRes.results as unknown as RegUdiRow[];

  const reviewFtsEntries = missingReviewRows.map((row) =>
    buildRegReviewFtsEntry(mapSpecialReviewRow(row), {
      primaryDoc:
        row.p_title !== null || row.p_excerpt_text !== null
          ? { title: row.p_title, excerpt_text: row.p_excerpt_text }
          : null,
      reviewReportDoc:
        row.rr_title !== null || row.rr_excerpt_text !== null
          ? { title: row.rr_title, excerpt_text: row.rr_excerpt_text }
          : null,
    }),
  );
  const udiFtsEntries = missingUdiRows.map((row) => buildRegUdiFtsEntry(mapUdiItemRow(row)));

  const ftsStmts: D1PreparedStatement[] = [
    ...buildRefreshRegFtsStatements(db, "reviews", reviewFtsEntries),
    ...buildRefreshRegFtsStatements(db, "udi", udiFtsEntries),
  ];

  for (let i = 0; i < ftsStmts.length; i += BATCH_STMT_CHUNK) {
    await db.batch(ftsStmts.slice(i, i + BATCH_STMT_CHUNK));
  }
}

const seededRegDbs = new WeakMap<object, Promise<void>>();

/** 测试辅助：清除指定 D1 绑定的冷启动自举缓存，模拟全新 Worker 实例冷启动。 */
export function resetRegSeedCache(db: D1Database): void {
  if (db && typeof db === "object") {
    seededRegDbs.delete(db as unknown as object);
  }
}

/**
 * 首读幂等自举守卫（复刻 v2-store.ts 范式）：
 * 按 D1 实例缓存 Promise，失败时自动清除允许重试；探测标准种子或 FTS 缺失时以非破坏方式补种，绝不覆盖现存修订行。
 */
export async function ensureRegSeededOnce(db: D1Database): Promise<void> {
  if (!db || typeof db !== "object") {
    throw new Error("D1 database binding unavailable");
  }
  const key = db as unknown as object;
  let pending = seededRegDbs.get(key);
  if (!pending) {
    pending = (async () => {
      const expectedDocIds = REG_SEED_SOURCE_DOCS.map((d) => d.doc_id);
      const expectedReviewIds = REG_SEED_SPECIAL_REVIEWS.map((r) => r.id);
      const expectedUdiIds = REG_SEED_MRI_UDI.map((u) => u.udi_di);
      const expectedImageMeta = SEED_DOC_IMAGE_PATCHES.map((p) => ({
        doc_id: p.doc_id,
        fetched_at: p.fetched_at,
      }));

      const probe = await db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM json_each(?1) j LEFT JOIN reg_source_document d ON d.doc_id = j.value WHERE d.doc_id IS NULL) AS missing_docs,
             (SELECT COUNT(*) FROM json_each(?2) j LEFT JOIN reg_special_review r ON r.id = j.value WHERE r.id IS NULL) AS missing_reviews,
             (SELECT COUNT(*) FROM json_each(?3) j LEFT JOIN reg_udi_item u ON u.udi_di = j.value WHERE u.udi_di IS NULL) AS missing_udi,
             (SELECT COUNT(*) FROM reg_special_review r
              WHERE r.id NOT IN (SELECT entry_id FROM reg_search_fts WHERE entry_kind IN ('innovation', 'priority', 'regular'))) AS missing_review_fts,
             (SELECT COUNT(*) FROM reg_udi_item u
              WHERE u.udi_di NOT IN (SELECT entry_id FROM reg_search_fts WHERE entry_kind = 'udi')) AS missing_udi_fts,
             (SELECT COUNT(*)
              FROM json_each(?4) j
              JOIN reg_source_document d ON d.doc_id = json_extract(j.value, '$.doc_id')
              WHERE json_extract(d.parsed_json, '$.product_image') IS NULL
                AND json_extract(d.parsed_json, '$.product_images') IS NULL
                AND d.fetched_at <= json_extract(j.value, '$.fetched_at')
                AND NOT EXISTS (
                  SELECT 1 FROM reg_special_review r
                  WHERE (r.primary_doc_id = d.doc_id OR r.review_report_doc_id = d.doc_id)
                    AND r.batch_id IS NOT NULL
                )) AS missing_doc_images`,
        )
        .bind(
          JSON.stringify(expectedDocIds),
          JSON.stringify(expectedReviewIds),
          JSON.stringify(expectedUdiIds),
          JSON.stringify(expectedImageMeta),
        )
        .first<{
          missing_docs: number;
          missing_reviews: number;
          missing_udi: number;
          missing_review_fts: number;
          missing_udi_fts: number;
          missing_doc_images: number;
        }>();

      if (
        !probe ||
        Number(probe.missing_docs) > 0 ||
        Number(probe.missing_reviews) > 0 ||
        Number(probe.missing_udi) > 0 ||
        Number(probe.missing_review_fts) > 0 ||
        Number(probe.missing_udi_fts) > 0 ||
        Number(probe.missing_doc_images) > 0
      ) {
        await backfillMissingRegSeedData(db);
      }
    })().catch((err) => {
      seededRegDbs.delete(key);
      throw err;
    });
    seededRegDbs.set(key, pending);
  }
  await pending;
}

export type RegSourceDocRow = {
  doc_id: string;
  doc_type: RegDocType;
  title: string;
  source_org: RegSourceOrg;
  source_url: string;
  source_sha256: string;
  published_date: string | null;
  page_count: number | null;
  excerpt_page: string | null;
  excerpt_text: string;
  parsed_json: string;
  parser_version: string;
  fetched_at: string;
};

export type RegSpecialReviewRow = {
  id: string;
  channel_type: RegChannelType;
  v3_seq: RegV3Seq;
  indicator_id: RegIndicatorId;
  acceptance_or_batch_no: string;
  product_name: string;
  product_category: string;
  applicant_name: string;
  enterprise_slug: string | null;
  region: string;
  apply_year: number;
  apply_or_publicity_date: string;
  review_stage: RegReviewStage;
  approval_year: number | null;
  approval_date: string | null;
  reg_no: string | null;
  reason_or_highlight: string;
  primary_doc_id: string;
  review_report_doc_id: string | null;
  batch_id: string | null;
  updated_at: string;
};

export type RegUdiRow = {
  udi_di: string;
  issuing_agency: string;
  reg_no: string;
  product_name: string;
  model_spec: string;
  package_level: string;
  enterprise_name: string;
  enterprise_slug: string | null;
  model_slug: string | null;
  category_code: string;
  category_label: string;
  publish_date: string | null;
  source_url: string;
  batch_id: string | null;
  updated_at: string;
};

export function mapSourceDocRow(row: RegSourceDocRow): RegSourceDocument {
  return {
    doc_id: row.doc_id,
    doc_type: row.doc_type,
    title: row.title,
    source_org: row.source_org,
    source_url: row.source_url,
    source_sha256: row.source_sha256,
    published_date: row.published_date ?? null,
    page_count: row.page_count === null || row.page_count === undefined ? null : Number(row.page_count),
    excerpt_page: row.excerpt_page ?? null,
    excerpt_text: row.excerpt_text ?? "",
    parsed_json: parseJson<Record<string, unknown>>(row.parsed_json, {}),
    parser_version: row.parser_version ?? "v1",
    fetched_at: row.fetched_at,
  };
}

export function mapSourceDocSummary(row: {
  doc_id: string;
  doc_type: RegDocType;
  title: string;
  source_org: RegSourceOrg;
  source_url: string;
  published_date: string | null;
  page_count?: number | null;
  excerpt_page?: string | null;
}): RegSourceDocSummary {
  return {
    doc_id: row.doc_id,
    doc_type: row.doc_type,
    title: row.title,
    source_org: row.source_org,
    source_url: row.source_url,
    published_date: row.published_date ?? null,
    ...(row.page_count !== undefined && row.page_count !== null ? { page_count: Number(row.page_count) } : {}),
    ...(row.excerpt_page !== undefined && row.excerpt_page !== null ? { excerpt_page: row.excerpt_page } : {}),
  };
}

export function mapSpecialReviewRow(row: RegSpecialReviewRow): RegSpecialReview {
  const isApproved = row.review_stage === "approved";
  return {
    id: row.id,
    channel_type: row.channel_type,
    v3_seq: row.v3_seq,
    indicator_id: row.indicator_id,
    acceptance_or_batch_no: row.acceptance_or_batch_no,
    product_name: row.product_name,
    product_category: row.product_category,
    applicant_name: row.applicant_name,
    enterprise_slug: row.enterprise_slug ?? null,
    region: row.region ?? "",
    apply_year: Number(row.apply_year),
    apply_or_publicity_date: row.apply_or_publicity_date,
    review_stage: row.review_stage,
    approval_year: isApproved && row.approval_year !== null && row.approval_year !== undefined ? Number(row.approval_year) : null,
    approval_date: isApproved ? (row.approval_date ?? null) : null,
    reg_no: row.reg_no ?? null,
    reason_or_highlight: row.reason_or_highlight ?? "",
    primary_doc_id: row.primary_doc_id,
    review_report_doc_id: row.review_report_doc_id ?? null,
    batch_id: row.batch_id ?? null,
    updated_at: row.updated_at,
  };
}

export function mapUdiItemRow(row: RegUdiRow): RegUdiItem {
  return {
    udi_di: row.udi_di,
    issuing_agency: row.issuing_agency,
    reg_no: row.reg_no,
    product_name: row.product_name,
    model_spec: row.model_spec,
    package_level: row.package_level,
    enterprise_name: row.enterprise_name,
    enterprise_slug: row.enterprise_slug ?? null,
    model_slug: row.model_slug ?? null,
    category_code: row.category_code,
    category_label: row.category_label,
    publish_date: row.publish_date ?? null,
    source_url: row.source_url,
    batch_id: row.batch_id ?? null,
    updated_at: row.updated_at,
  };
}

/**
 * 构造注册解析域与磁共振 UDI 的预编译检索语句组（供 GET /api/search 放进同一次 db.batch() 并发执行）：
 * - 精确编号命中（reg_no / acceptance_or_batch_no / udi_di）全部走索引，优先排序；
 * - 关键词命中走 reg_search_fts FTS5 倒排索引按 BM25 升序召回；
 * - 零全表扫描（不使用 %LIKE% 或索引列函数包装）。
 */
export function prepareRegSearchStatements(
  db: D1Database,
  rawQ: string,
  limit: number,
): {
  stmts: D1PreparedStatement[];
  parseResults: (batchResults: D1Result<Record<string, unknown>>[]) => RegSearchHit[];
} {
  const trimmed = rawQ.trim();
  if (!trimmed) {
    return { stmts: [], parseResults: () => [] };
  }

  const normReg = normalizeRegNo(trimmed);
  const exactRegNo = normReg.ok ? normReg.normalized : trimmed;
  const upperTrimmed = trimmed.toUpperCase();
  const ftsExpr = buildRegFtsMatchExpression(trimmed);

  const exactReviewStmt = db
    .prepare(
      `SELECT r.id, r.channel_type, r.product_name, r.applicant_name, r.region,
              r.review_stage, r.reg_no, r.acceptance_or_batch_no,
              coalesce(d.source_org, 'CMDE') AS source_org
       FROM reg_special_review r
       LEFT JOIN reg_source_document d ON d.doc_id = r.primary_doc_id
       WHERE r.reg_no = ?1 OR r.acceptance_or_batch_no IN (?2, ?3)
       ORDER BY r.apply_or_publicity_date DESC, r.id ASC
       LIMIT ?4`,
    )
    .bind(exactRegNo, trimmed, upperTrimmed, limit);

  const exactUdiStmt = db
    .prepare(
      `SELECT u.udi_di, u.reg_no, u.product_name, u.model_spec, u.enterprise_name, u.model_slug
       FROM reg_udi_item u
       WHERE u.udi_di = ?1 OR u.reg_no = ?2
       ORDER BY u.publish_date DESC, u.udi_di ASC
       LIMIT ?3`,
    )
    .bind(trimmed, exactRegNo, limit);

  const stmts: D1PreparedStatement[] = [exactReviewStmt, exactUdiStmt];

  if (ftsExpr) {
    stmts.push(
      db
        .prepare(
          `SELECT f.entry_id, f.entry_kind, f.href,
                  r.product_name AS rev_product_name,
                  r.applicant_name AS rev_applicant_name,
                  r.region AS rev_region,
                  r.review_stage AS rev_stage,
                  r.reg_no AS rev_reg_no,
                  r.acceptance_or_batch_no AS rev_acceptance_no,
                  coalesce(d.source_org, 'CMDE') AS rev_source_org,
                  u.udi_di AS udi_di,
                  u.reg_no AS udi_reg_no,
                  u.product_name AS udi_product_name,
                  u.model_spec AS udi_model_spec,
                  u.enterprise_name AS udi_enterprise_name,
                  u.model_slug AS udi_model_slug,
                  bm25(reg_search_fts, 0.0, 0.0, 0.0, 10.0, 15.0, 6.0, 4.0, 2.0, 5.0) AS score
           FROM reg_search_fts f
           LEFT JOIN reg_special_review r ON f.entry_kind IN ('innovation', 'priority', 'regular') AND r.id = f.entry_id
           LEFT JOIN reg_source_document d ON d.doc_id = r.primary_doc_id
           LEFT JOIN reg_udi_item u ON f.entry_kind = 'udi' AND u.udi_di = f.entry_id
           WHERE reg_search_fts MATCH ?1
           ORDER BY score ASC
           LIMIT ?2`,
        )
        .bind(ftsExpr, limit),
    );
  }

  return {
    stmts,
    parseResults: (batchResults) => {
      const seen = new Set<string>();
      const hits: RegSearchHit[] = [];

      const pushReview = (row: {
        id: string;
        channel_type: RegChannelType;
        product_name: string;
        applicant_name: string;
        region: string | null;
        review_stage: RegReviewStage;
        reg_no: string | null;
        acceptance_or_batch_no: string;
        source_org: string;
      }) => {
        const key = `${row.channel_type}:${row.id}`;
        if (seen.has(key)) return;
        seen.add(key);
        hits.push({
          id: row.id,
          kind: row.channel_type,
          title: row.product_name,
          subtitle: `${row.applicant_name} · ${formatStageLabel(row.review_stage)}`,
          code: row.reg_no || row.acceptance_or_batch_no,
          ...(row.region ? { region: row.region } : {}),
          stage: row.review_stage,
          href: buildRegReviewHref(row.channel_type, row.id),
          source_label: formatSourceOrgLabel(row.source_org),
        });
      };

      const pushUdi = (row: {
        udi_di: string;
        reg_no: string;
        product_name: string;
        model_spec: string;
        enterprise_name: string;
        model_slug: string | null;
      }) => {
        const key = `udi:${row.udi_di}`;
        if (seen.has(key)) return;
        seen.add(key);
        hits.push({
          id: row.udi_di,
          kind: "udi",
          title: `${row.product_name}（${row.model_spec}）`,
          subtitle: `${row.enterprise_name} · ${row.reg_no}`,
          code: row.udi_di,
          href: buildRegUdiHref(row.udi_di, row.model_slug),
          source_label: "国家药监局 UDID",
        });
      };

      const exactReviews = (batchResults[0]?.results ?? []) as Array<{
        id: string;
        channel_type: RegChannelType;
        product_name: string;
        applicant_name: string;
        region: string | null;
        review_stage: RegReviewStage;
        reg_no: string | null;
        acceptance_or_batch_no: string;
        source_org: string;
      }>;
      for (const r of exactReviews) pushReview(r);

      const exactUdis = (batchResults[1]?.results ?? []) as Array<{
        udi_di: string;
        reg_no: string;
        product_name: string;
        model_spec: string;
        enterprise_name: string;
        model_slug: string | null;
      }>;
      for (const u of exactUdis) pushUdi(u);

      if (ftsExpr && batchResults[2]) {
        const ftsRows = batchResults[2].results as Array<{
          entry_id: string;
          entry_kind: RegSearchEntryKind;
          rev_product_name: string | null;
          rev_applicant_name: string | null;
          rev_region: string | null;
          rev_stage: RegReviewStage | null;
          rev_reg_no: string | null;
          rev_acceptance_no: string | null;
          rev_source_org: string | null;
          udi_di: string | null;
          udi_reg_no: string | null;
          udi_product_name: string | null;
          udi_model_spec: string | null;
          udi_enterprise_name: string | null;
          udi_model_slug: string | null;
        }>;

        for (const f of ftsRows) {
          if (f.entry_kind === "udi" && f.udi_di && f.udi_product_name && f.udi_model_spec && f.udi_enterprise_name && f.udi_reg_no) {
            pushUdi({
              udi_di: f.udi_di,
              reg_no: f.udi_reg_no,
              product_name: f.udi_product_name,
              model_spec: f.udi_model_spec,
              enterprise_name: f.udi_enterprise_name,
              model_slug: f.udi_model_slug,
            });
          } else if (
            (f.entry_kind === "innovation" || f.entry_kind === "priority" || f.entry_kind === "regular") &&
            f.rev_product_name &&
            f.rev_applicant_name &&
            f.rev_stage &&
            f.rev_acceptance_no
          ) {
            pushReview({
              id: f.entry_id,
              channel_type: f.entry_kind,
              product_name: f.rev_product_name,
              applicant_name: f.rev_applicant_name,
              region: f.rev_region,
              review_stage: f.rev_stage,
              reg_no: f.rev_reg_no,
              acceptance_or_batch_no: f.rev_acceptance_no,
              source_org: f.rev_source_org ?? "CMDE",
            });
          }
        }
      }

      return hits.slice(0, limit);
    },
  };
}
