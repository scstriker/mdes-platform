import type { Hono } from "hono";
import {
  computeReviewStageStats,
  errorBody,
  extractProductImageFromDocs,
  normalizeRegNo,
  REG_CHANNEL_TYPES,
  REG_REVIEW_STAGES,
  REG_SCOPE_NOTICE,
  validateSourceDocPayload,
  validateSpecialReviewPayload,
  validateUdiPayload,
  type RegChannelType,
  type RegDocType,
  type RegImportErrorItem,
  type RegImportResponse,
  type RegImportTarget,
  type RegReviewStage,
  type RegSourceDocSummary,
  type RegSourceDocument,
  type RegSourceOrg,
  type RegSpecialReview,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
  type RegSpecialReviewListResponse,
  type RegUdiItem,
  type RegUdiListResponse,
} from "@mdes/shared";
import type { AppEnv } from "../env";
import { AppError, intParam, textParam } from "../errors";
import {
  buildRefreshRegFtsStatements,
  buildRegFtsMatchExpression,
  buildRegReviewFtsEntry,
  buildUpsertRegBundleStatements,
  ensureRegSeededOnce,
  mapSourceDocRow,
  mapSourceDocSummary,
  mapSpecialReviewRow,
  mapUdiItemRow,
  resetRegSeedCache,
  type RegSourceDocRow,
  type RegSpecialReviewRow,
  type RegUdiRow,
} from "../reg-store";
import { requireTradeWriteAccess } from "./trade";

const REG_LIMIT_DEFAULT = 50;
const REG_LIMIT_MAX = 200;
const REG_IMPORT_MAX_ITEMS = 200;
const REG_IMPORT_TARGETS: readonly RegImportTarget[] = ["special_reviews", "udi", "bundle"];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function readOptionalId(raw: unknown, key: string): string | null {
  if (!isPlainObject(raw)) return null;
  const val = raw[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function parseChannelParam(raw: string | undefined): RegChannelType | null {
  const val = textParam(raw);
  if (val === null) return null;
  if ((REG_CHANNEL_TYPES as readonly string[]).includes(val)) {
    return val as RegChannelType;
  }
  throw new AppError(400, "REG_QUERY_INVALID", { param: "channel", value: val });
}

function parseStageParam(raw: string | undefined): RegReviewStage | null {
  const val = textParam(raw);
  if (val === null) return null;
  if ((REG_REVIEW_STAGES as readonly string[]).includes(val)) {
    return val as RegReviewStage;
  }
  throw new AppError(400, "REG_QUERY_INVALID", { param: "stage", value: val });
}

function parseYearParam(raw: string | undefined, paramName: "apply_year" | "approval_year"): number | null {
  const val = textParam(raw);
  if (val === null) return null;
  if (!/^\d{4}$/.test(val)) {
    throw new AppError(400, "REG_QUERY_INVALID", { param: paramName, value: val });
  }
  return Number(val);
}

function parseHasReviewReportParam(raw: string | undefined): boolean | null {
  const val = textParam(raw);
  if (val === null) return null;
  if (val === "1" || val === "true") return true;
  if (val === "0" || val === "false") return false;
  throw new AppError(400, "REG_QUERY_INVALID", { param: "has_review_report", value: val });
}

type SpecialReviewJoinedListRow = RegSpecialReviewRow & {
  p_doc_id: string;
  p_doc_type: RegDocType;
  p_title: string;
  p_source_org: RegSourceOrg;
  p_source_url: string;
  p_published_date: string | null;
  p_page_count: number | null;
  p_excerpt_page: string | null;
  rr_doc_id: string | null;
  rr_doc_type: RegDocType | null;
  rr_title: string | null;
  rr_source_org: RegSourceOrg | null;
  rr_source_url: string | null;
  rr_published_date: string | null;
  rr_page_count: number | null;
  rr_excerpt_page: string | null;
};

type SpecialReviewJoinedDetailRow = SpecialReviewJoinedListRow & {
  p_source_sha256: string;
  p_excerpt_text: string;
  p_parsed_json: string;
  p_parser_version: string;
  p_fetched_at: string;
  rr_source_sha256: string | null;
  rr_excerpt_text: string | null;
  rr_parsed_json: string | null;
  rr_parser_version: string | null;
  rr_fetched_at: string | null;
};

function mapListJoinedRow(row: SpecialReviewJoinedListRow): RegSpecialReviewListItem {
  const review = mapSpecialReviewRow(row);
  const primary_doc_summary: RegSourceDocSummary = mapSourceDocSummary({
    doc_id: row.p_doc_id,
    doc_type: row.p_doc_type,
    title: row.p_title,
    source_org: row.p_source_org,
    source_url: row.p_source_url,
    published_date: row.p_published_date,
    page_count: row.p_page_count,
    excerpt_page: row.p_excerpt_page,
  });

  const review_report_summary: RegSourceDocSummary | null =
    row.rr_doc_id && row.rr_doc_type && row.rr_title && row.rr_source_org && row.rr_source_url
      ? {
          doc_id: row.rr_doc_id,
          doc_type: row.rr_doc_type,
          title: row.rr_title,
          source_org: row.rr_source_org,
          source_url: row.rr_source_url,
          published_date: row.rr_published_date ?? null,
          page_count: row.rr_page_count === null || row.rr_page_count === undefined ? null : Number(row.rr_page_count),
          excerpt_page: row.rr_excerpt_page ?? null,
        }
      : null;

  return {
    ...review,
    primary_doc_summary,
    review_report_summary,
  };
}

const LIST_SELECT_COLS = `
  r.id, r.channel_type, r.v3_seq, r.indicator_id, r.acceptance_or_batch_no,
  r.product_name, r.product_category, r.applicant_name, r.enterprise_slug, r.region,
  r.apply_year, r.apply_or_publicity_date, r.review_stage, r.approval_year, r.approval_date,
  r.reg_no, r.reason_or_highlight, r.primary_doc_id, r.review_report_doc_id, r.batch_id, r.updated_at,
  p.doc_id AS p_doc_id, p.doc_type AS p_doc_type, p.title AS p_title,
  p.source_org AS p_source_org, p.source_url AS p_source_url,
  p.published_date AS p_published_date, p.page_count AS p_page_count, p.excerpt_page AS p_excerpt_page,
  rr.doc_id AS rr_doc_id, rr.doc_type AS rr_doc_type, rr.title AS rr_title,
  rr.source_org AS rr_source_org, rr.source_url AS rr_source_url,
  rr.published_date AS rr_published_date, rr.page_count AS rr_page_count, rr.excerpt_page AS rr_excerpt_page
`;

export function registrationRoutes(app: Hono<AppEnv>) {
  app.get("/api/registrations/special-reviews", async (c) => {
    const channel = parseChannelParam(c.req.query("channel"));
    const stage = parseStageParam(c.req.query("stage"));
    const category = textParam(c.req.query("category"));
    const region = textParam(c.req.query("region"));
    const applyYear = parseYearParam(c.req.query("apply_year"), "apply_year");
    const approvalYear = parseYearParam(c.req.query("approval_year"), "approval_year");
    const enterpriseSlug = textParam(c.req.query("enterprise_slug"));
    const hasReviewReport = parseHasReviewReportParam(c.req.query("has_review_report"));
    const rawQ = textParam(c.req.query("q"));
    const limit = intParam(c.req.query("limit"), REG_LIMIT_DEFAULT, { min: 1, max: REG_LIMIT_MAX });
    const offset = intParam(c.req.query("offset"), 0, { min: 0 });

    const db = c.get("db");
    if (c.env.ENABLE_TEST_HOOKS === "1" && c.req.header("x-test-reset-reg-seed-cache") === "1") {
      resetRegSeedCache(db);
    }
    await ensureRegSeededOnce(db);

    const clauses: string[] = [];
    const filterBindings: unknown[] = [];

    if (channel) {
      clauses.push("r.channel_type = ?");
      filterBindings.push(channel);
    }
    if (stage) {
      clauses.push("r.review_stage = ?");
      filterBindings.push(stage);
    }
    if (category) {
      clauses.push("r.product_category = ?");
      filterBindings.push(category);
    }
    if (region) {
      clauses.push("r.region = ?");
      filterBindings.push(region);
    }
    if (applyYear !== null) {
      clauses.push("r.apply_year = ?");
      filterBindings.push(applyYear);
    }
    if (approvalYear !== null) {
      // 严格口径隔离：获批年度仅命中 review_stage = 'approved'
      clauses.push("r.review_stage = 'approved' AND r.approval_year = ?");
      filterBindings.push(approvalYear);
    }
    if (enterpriseSlug) {
      clauses.push("r.enterprise_slug = ?");
      filterBindings.push(enterpriseSlug);
    }
    if (hasReviewReport === true) {
      clauses.push("r.review_report_doc_id IS NOT NULL");
    } else if (hasReviewReport === false) {
      clauses.push("r.review_report_doc_id IS NULL");
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    let pageStmt: D1PreparedStatement;
    let countStmt: D1PreparedStatement;

    if (rawQ) {
      const normReg = normalizeRegNo(rawQ);
      const exactRegNo = normReg.ok ? normReg.normalized : rawQ;
      const upperRawQ = rawQ.toUpperCase();
      const ftsExpr = buildRegFtsMatchExpression(rawQ);

      const cteParts = [
        `SELECT id AS entry_id, 0 AS exact_rank, 0.0 AS bm25_score
         FROM reg_special_review
         WHERE reg_no = ? OR acceptance_or_batch_no IN (?, ?)`,
      ];
      const cteBindings: unknown[] = [exactRegNo, rawQ, upperRawQ];

      if (ftsExpr) {
        cteParts.push(
          `SELECT entry_id, 1 AS exact_rank,
                  bm25(reg_search_fts, 0.0, 0.0, 0.0, 10.0, 15.0, 6.0, 4.0, 2.0, 5.0) AS bm25_score
           FROM reg_search_fts
           WHERE reg_search_fts MATCH ?
             AND entry_kind IN ('innovation', 'priority', 'regular')`,
        );
        cteBindings.push(ftsExpr);
      }

      const cteSql = `
        WITH matched AS (
          ${cteParts.join("\nUNION ALL\n")}
        ),
        dedup AS (
          SELECT entry_id, MIN(exact_rank) AS best_rank, MIN(bm25_score) AS best_score
          FROM matched
          GROUP BY entry_id
        )
      `;

      pageStmt = db
        .prepare(
          `${cteSql}
           SELECT ${LIST_SELECT_COLS}
           FROM dedup m
           JOIN reg_special_review r ON r.id = m.entry_id
           JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
           LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
           ${whereSql}
           ORDER BY m.best_rank ASC, m.best_score ASC, r.apply_or_publicity_date DESC, r.id ASC
           LIMIT ? OFFSET ?`,
        )
        .bind(...cteBindings, ...filterBindings, limit, offset);

      countStmt = db
        .prepare(
          `${cteSql}
           SELECT COUNT(*) AS total
           FROM dedup m
           JOIN reg_special_review r ON r.id = m.entry_id
           ${whereSql}`,
        )
        .bind(...cteBindings, ...filterBindings);
    } else {
      pageStmt = db
        .prepare(
          `SELECT ${LIST_SELECT_COLS}
           FROM reg_special_review r
           JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
           LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
           ${whereSql}
           ORDER BY r.apply_or_publicity_date DESC, r.id ASC
           LIMIT ? OFFSET ?`,
        )
        .bind(...filterBindings, limit, offset);

      countStmt =
        filterBindings.length > 0
          ? db.prepare(`SELECT COUNT(*) AS total FROM reg_special_review r ${whereSql}`).bind(...filterBindings)
          : db.prepare(`SELECT COUNT(*) AS total FROM reg_special_review r ${whereSql}`);
    }

    const [pageRes, countRes] = await db.batch<Record<string, unknown>>([pageStmt, countStmt]);
    const items = (pageRes.results as unknown as SpecialReviewJoinedListRow[]).map(mapListJoinedRow);
    const total = Number(countRes.results[0]?.total ?? 0);

    const body: RegSpecialReviewListResponse = {
      items,
      total,
      limit,
      offset,
      scope_notice: REG_SCOPE_NOTICE,
    };
    return c.json(body);
  });

  app.get("/api/registrations/special-reviews/:id", async (c) => {
    const id = decodeURIComponent(c.req.param("id"));
    const db = c.get("db");
    await ensureRegSeededOnce(db);

    const detailStmt = db
      .prepare(
        `SELECT ${LIST_SELECT_COLS},
                p.source_sha256 AS p_source_sha256, p.excerpt_text AS p_excerpt_text,
                p.parsed_json AS p_parsed_json, p.parser_version AS p_parser_version, p.fetched_at AS p_fetched_at,
                rr.source_sha256 AS rr_source_sha256, rr.excerpt_text AS rr_excerpt_text,
                rr.parsed_json AS rr_parsed_json, rr.parser_version AS rr_parser_version, rr.fetched_at AS rr_fetched_at
         FROM reg_special_review r
         JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
         LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
         WHERE r.id = ?1`,
      )
      .bind(id);

    const linkedUdiStmt = db
      .prepare(
        `SELECT u.udi_di, u.issuing_agency, u.reg_no, u.product_name, u.model_spec, u.package_level,
                u.enterprise_name, u.enterprise_slug, u.model_slug, u.category_code, u.category_label,
                u.publish_date, u.source_url, u.batch_id, u.updated_at
         FROM reg_special_review r
         JOIN reg_udi_item u ON u.reg_no = r.reg_no
         WHERE r.id = ?1 AND r.reg_no IS NOT NULL
         ORDER BY u.publish_date DESC, u.udi_di ASC`,
      )
      .bind(id);

    const [detailRes, udiRes] = await db.batch<Record<string, unknown>>([detailStmt, linkedUdiStmt]);
    const row = detailRes.results[0] as unknown as SpecialReviewJoinedDetailRow | undefined;
    if (!row) {
      throw new AppError(404, "NOT_FOUND", { resource: "special_review", id });
    }

    const primaryDocRow: RegSourceDocRow = {
      doc_id: row.p_doc_id,
      doc_type: row.p_doc_type,
      title: row.p_title,
      source_org: row.p_source_org,
      source_url: row.p_source_url,
      source_sha256: row.p_source_sha256,
      published_date: row.p_published_date,
      page_count: row.p_page_count,
      excerpt_page: row.p_excerpt_page,
      excerpt_text: row.p_excerpt_text,
      parsed_json: row.p_parsed_json,
      parser_version: row.p_parser_version,
      fetched_at: row.p_fetched_at,
    };

    const reviewReportDoc =
      row.rr_doc_id &&
      row.rr_doc_type &&
      row.rr_title &&
      row.rr_source_org &&
      row.rr_source_url &&
      row.rr_source_sha256 &&
      row.rr_fetched_at
        ? mapSourceDocRow({
            doc_id: row.rr_doc_id,
            doc_type: row.rr_doc_type,
            title: row.rr_title,
            source_org: row.rr_source_org,
            source_url: row.rr_source_url,
            source_sha256: row.rr_source_sha256,
            published_date: row.rr_published_date,
            page_count: row.rr_page_count,
            excerpt_page: row.rr_excerpt_page,
            excerpt_text: row.rr_excerpt_text ?? "",
            parsed_json: row.rr_parsed_json ?? "{}",
            parser_version: row.rr_parser_version ?? "v1",
            fetched_at: row.rr_fetched_at,
          })
        : null;

    const mappedPrimaryDoc = mapSourceDocRow(primaryDocRow);
    const body: RegSpecialReviewDetail = {
      item: mapSpecialReviewRow(row),
      primary_doc: mappedPrimaryDoc,
      review_report_doc: reviewReportDoc,
      linked_udi: (udiRes.results as unknown as RegUdiRow[]).map(mapUdiItemRow),
      product_image: extractProductImageFromDocs(row.id, mappedPrimaryDoc, reviewReportDoc),
    };
    return c.json(body);
  });

  app.get("/api/registrations/summary", async (c) => {
    // 校验可选 channel 参数；即使指定仍返回一致顶层结构（docs/API.md）
    parseChannelParam(c.req.query("channel"));

    const db = c.get("db");
    await ensureRegSeededOnce(db);

    const [reviewsRes, udiRes] = await db.batch<Record<string, unknown>>([
      db.prepare(
        `SELECT id, channel_type, v3_seq, indicator_id, acceptance_or_batch_no,
                product_name, product_category, applicant_name, enterprise_slug, region,
                apply_year, apply_or_publicity_date, review_stage, approval_year, approval_date,
                reg_no, reason_or_highlight, primary_doc_id, review_report_doc_id, batch_id, updated_at
         FROM reg_special_review`,
      ),
      db.prepare(
        `SELECT udi_di, issuing_agency, reg_no, product_name, model_spec, package_level,
                enterprise_name, enterprise_slug, model_slug, category_code, category_label,
                publish_date, source_url, batch_id, updated_at
         FROM reg_udi_item`,
      ),
    ]);

    const reviews = (reviewsRes.results as unknown as RegSpecialReviewRow[]).map(mapSpecialReviewRow);
    const udiItems = (udiRes.results as unknown as RegUdiRow[]).map(mapUdiItemRow);

    return c.json(computeReviewStageStats(reviews, udiItems));
  });

  app.get("/api/registrations/udi", async (c) => {
    const rawRegNo = textParam(c.req.query("reg_no"));
    const enterpriseSlug = textParam(c.req.query("enterprise_slug"));
    const modelSlug = textParam(c.req.query("model_slug"));
    const categoryCode = textParam(c.req.query("category_code"));
    const rawQ = textParam(c.req.query("q"));
    const limit = intParam(c.req.query("limit"), REG_LIMIT_DEFAULT, { min: 1, max: REG_LIMIT_MAX });
    const offset = intParam(c.req.query("offset"), 0, { min: 0 });

    const db = c.get("db");
    if (c.env.ENABLE_TEST_HOOKS === "1" && c.req.header("x-test-reset-reg-seed-cache") === "1") {
      resetRegSeedCache(db);
    }
    await ensureRegSeededOnce(db);

    const clauses: string[] = [];
    const filterBindings: unknown[] = [];

    if (rawRegNo) {
      const norm = normalizeRegNo(rawRegNo);
      clauses.push("u.reg_no = ?");
      filterBindings.push(norm.ok ? norm.normalized : rawRegNo);
    }
    if (enterpriseSlug) {
      clauses.push("u.enterprise_slug = ?");
      filterBindings.push(enterpriseSlug);
    }
    if (modelSlug) {
      clauses.push("u.model_slug = ?");
      filterBindings.push(modelSlug);
    }
    if (categoryCode) {
      clauses.push("u.category_code = ?");
      filterBindings.push(categoryCode);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    let pageStmt: D1PreparedStatement;
    let countStmt: D1PreparedStatement;

    if (rawQ) {
      const normReg = normalizeRegNo(rawQ);
      const exactRegNo = normReg.ok ? normReg.normalized : rawQ;
      const ftsExpr = buildRegFtsMatchExpression(rawQ);

      const cteParts = [
        `SELECT udi_di AS entry_id, 0 AS exact_rank, 0.0 AS bm25_score
         FROM reg_udi_item
         WHERE udi_di = ? OR reg_no = ?`,
      ];
      const cteBindings: unknown[] = [rawQ, exactRegNo];

      if (ftsExpr) {
        cteParts.push(
          `SELECT entry_id, 1 AS exact_rank,
                  bm25(reg_search_fts, 0.0, 0.0, 0.0, 10.0, 15.0, 6.0, 4.0, 2.0, 5.0) AS bm25_score
           FROM reg_search_fts
           WHERE reg_search_fts MATCH ?
             AND entry_kind = 'udi'`,
        );
        cteBindings.push(ftsExpr);
      }

      const cteSql = `
        WITH matched AS (
          ${cteParts.join("\nUNION ALL\n")}
        ),
        dedup AS (
          SELECT entry_id, MIN(exact_rank) AS best_rank, MIN(bm25_score) AS best_score
          FROM matched
          GROUP BY entry_id
        )
      `;

      pageStmt = db
        .prepare(
          `${cteSql}
           SELECT u.udi_di, u.issuing_agency, u.reg_no, u.product_name, u.model_spec, u.package_level,
                  u.enterprise_name, u.enterprise_slug, u.model_slug, u.category_code, u.category_label,
                  u.publish_date, u.source_url, u.batch_id, u.updated_at
           FROM dedup m
           JOIN reg_udi_item u ON u.udi_di = m.entry_id
           ${whereSql}
           ORDER BY m.best_rank ASC, m.best_score ASC, u.publish_date DESC, u.udi_di ASC
           LIMIT ? OFFSET ?`,
        )
        .bind(...cteBindings, ...filterBindings, limit, offset);

      countStmt = db
        .prepare(
          `${cteSql}
           SELECT COUNT(*) AS total
           FROM dedup m
           JOIN reg_udi_item u ON u.udi_di = m.entry_id
           ${whereSql}`,
        )
        .bind(...cteBindings, ...filterBindings);
    } else {
      pageStmt = db
        .prepare(
          `SELECT u.udi_di, u.issuing_agency, u.reg_no, u.product_name, u.model_spec, u.package_level,
                  u.enterprise_name, u.enterprise_slug, u.model_slug, u.category_code, u.category_label,
                  u.publish_date, u.source_url, u.batch_id, u.updated_at
           FROM reg_udi_item u
           ${whereSql}
           ORDER BY u.publish_date DESC, u.udi_di ASC
           LIMIT ? OFFSET ?`,
        )
        .bind(...filterBindings, limit, offset);

      countStmt =
        filterBindings.length > 0
          ? db.prepare(`SELECT COUNT(*) AS total FROM reg_udi_item u ${whereSql}`).bind(...filterBindings)
          : db.prepare(`SELECT COUNT(*) AS total FROM reg_udi_item u ${whereSql}`);
    }

    const [pageRes, countRes] = await db.batch<Record<string, unknown>>([pageStmt, countStmt]);
    const items = (pageRes.results as unknown as RegUdiRow[]).map(mapUdiItemRow);
    const total = Number(countRes.results[0]?.total ?? 0);

    const body: RegUdiListResponse = {
      items,
      total,
      limit,
      offset,
    };
    return c.json(body);
  });

  app.post("/api/registrations/import", async (c) => {
    requireTradeWriteAccess(c);
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "body",
        reason: "request body must be valid JSON",
      });
    }

    if (!isPlainObject(rawBody)) {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "body",
        reason: "request body must be a JSON object",
      });
    }

    const rawTarget = rawBody.target;
    if (typeof rawTarget !== "string" || !(REG_IMPORT_TARGETS as readonly string[]).includes(rawTarget)) {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "target",
        reason: "target must be 'special_reviews', 'udi', or 'bundle'",
      });
    }
    const target = rawTarget as RegImportTarget;

    let filename = "registrations_import.json";
    if (rawBody.filename !== undefined) {
      if (typeof rawBody.filename !== "string" || rawBody.filename.trim().length === 0) {
        throw new AppError(400, "REG_PAYLOAD_INVALID", {
          field: "filename",
          reason: "filename must be a non-empty string",
        });
      }
      filename = rawBody.filename.trim();
    }

    let dryRun = false;
    if (rawBody.dry_run !== undefined) {
      if (typeof rawBody.dry_run !== "boolean") {
        throw new AppError(400, "REG_PAYLOAD_INVALID", {
          field: "dry_run",
          reason: "dry_run must be a boolean",
        });
      }
      dryRun = rawBody.dry_run;
    }

    const parseArrayField = (key: "source_docs" | "special_reviews" | "udi_items"): unknown[] => {
      const val = rawBody[key];
      if (val === undefined) return [];
      if (!Array.isArray(val)) {
        throw new AppError(400, "REG_PAYLOAD_INVALID", {
          field: key,
          reason: `${key} must be an array`,
        });
      }
      return val;
    };

    const rawSourceDocs = parseArrayField("source_docs");
    const rawSpecialReviews = parseArrayField("special_reviews");
    const rawUdiItems = parseArrayField("udi_items");

    const totalItems = rawSourceDocs.length + rawSpecialReviews.length + rawUdiItems.length;
    if (totalItems > REG_IMPORT_MAX_ITEMS) {
      throw new AppError(400, "ROW_LIMIT_EXCEEDED", {
        max: REG_IMPORT_MAX_ITEMS,
        actual: totalItems,
      });
    }

    if (target === "special_reviews" && rawSpecialReviews.length === 0) {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "special_reviews",
        reason: "special_reviews must contain at least one item",
      });
    }
    if (target === "udi" && rawUdiItems.length === 0) {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "udi_items",
        reason: "udi_items must contain at least one item",
      });
    }
    if (target === "bundle" && totalItems === 0) {
      throw new AppError(400, "REG_PAYLOAD_INVALID", {
        field: "payload",
        reason: "bundle must contain at least one item",
      });
    }

    const db = c.get("db");
    // dry_run 严格只读：仅对照 payload 与 D1 现存行做预检，绝不触发冷启动自举写入
    if (!dryRun) {
      await ensureRegSeededOnce(db);
    }

    const errors: RegImportErrorItem[] = [];
    const validDocs: RegSourceDocument[] = [];
    const payloadDocMap = new Map<string, RegSourceDocument>();

    for (let i = 0; i < rawSourceDocs.length; i++) {
      const item = rawSourceDocs[i];
      const itemId = readOptionalId(item, "doc_id");
      const checked = validateSourceDocPayload(item);
      if (!checked.ok) {
        for (const err of checked.errors) {
          errors.push({
            section: "source_docs",
            index: i,
            id: itemId,
            field: err.field,
            reason: err.reason,
          });
        }
        continue;
      }
      if (payloadDocMap.has(checked.value.doc_id)) {
        errors.push({
          section: "source_docs",
          index: i,
          id: checked.value.doc_id,
          field: "doc_id",
          reason: `duplicate doc_id in payload: ${checked.value.doc_id}`,
        });
        continue;
      }
      payloadDocMap.set(checked.value.doc_id, checked.value);
      validDocs.push(checked.value);
    }

    const validReviews: Array<{ index: number; value: RegSpecialReview }> = [];
    const payloadReviewIds = new Set<string>();

    for (let i = 0; i < rawSpecialReviews.length; i++) {
      const item = rawSpecialReviews[i];
      const itemId = readOptionalId(item, "id");
      const checked = validateSpecialReviewPayload(item);
      if (!checked.ok) {
        for (const err of checked.errors) {
          errors.push({
            section: "special_reviews",
            index: i,
            id: itemId,
            field: err.field,
            reason: err.reason,
          });
        }
        continue;
      }
      if (payloadReviewIds.has(checked.value.id)) {
        errors.push({
          section: "special_reviews",
          index: i,
          id: checked.value.id,
          field: "id",
          reason: `duplicate special review id in payload: ${checked.value.id}`,
        });
        continue;
      }
      payloadReviewIds.add(checked.value.id);
      validReviews.push({ index: i, value: checked.value });
    }

    // 外键引用与类型校验：primary_doc_id / review_report_doc_id 必须存在于本次 source_docs 或 D1 已有 reg_source_document，
    // 且 review_report_doc_id 必须为 cmde_review_report_pdf 类型。
    const externalDocIdsNeeded = new Set<string>();
    for (const { value } of validReviews) {
      if (!payloadDocMap.has(value.primary_doc_id)) {
        externalDocIdsNeeded.add(value.primary_doc_id);
      }
      if (value.review_report_doc_id && !payloadDocMap.has(value.review_report_doc_id)) {
        externalDocIdsNeeded.add(value.review_report_doc_id);
      }
    }

    const existingExternalDocs = new Map<
      string,
      { doc_type: RegDocType; title: string; excerpt_text: string }
    >();
    if (externalDocIdsNeeded.size > 0) {
      const lookupRes = await db
        .prepare(
          `SELECT doc_id, doc_type, title, excerpt_text
           FROM reg_source_document
           WHERE doc_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify([...externalDocIdsNeeded]))
        .all<{ doc_id: string; doc_type: RegDocType; title: string; excerpt_text: string }>();
      for (const r of lookupRes.results) {
        existingExternalDocs.set(r.doc_id, {
          doc_type: r.doc_type,
          title: r.title,
          excerpt_text: r.excerpt_text ?? "",
        });
      }
    }

    const getDocMeta = (
      docId: string,
    ): { doc_type: RegDocType; title: string; excerpt_text: string } | undefined => {
      const inPayload = payloadDocMap.get(docId);
      if (inPayload) {
        return {
          doc_type: inPayload.doc_type,
          title: inPayload.title,
          excerpt_text: inPayload.excerpt_text ?? "",
        };
      }
      return existingExternalDocs.get(docId);
    };

    for (const { index, value } of validReviews) {
      if (!getDocMeta(value.primary_doc_id)) {
        errors.push({
          section: "special_reviews",
          index,
          id: value.id,
          field: "primary_doc_id",
          reason: `referenced source document not found: ${value.primary_doc_id}`,
        });
      }
      if (value.review_report_doc_id) {
        const reportDoc = getDocMeta(value.review_report_doc_id);
        if (!reportDoc) {
          errors.push({
            section: "special_reviews",
            index,
            id: value.id,
            field: "review_report_doc_id",
            reason: `referenced review report document not found: ${value.review_report_doc_id}`,
          });
        } else if (reportDoc.doc_type !== "cmde_review_report_pdf") {
          errors.push({
            section: "special_reviews",
            index,
            id: value.id,
            field: "review_report_doc_id",
            reason: `referenced doc '${value.review_report_doc_id}' must have doc_type 'cmde_review_report_pdf' (got '${reportDoc.doc_type}')`,
          });
        }
      }
    }

    const validUdi: RegUdiItem[] = [];
    const payloadUdiIds = new Set<string>();

    for (let i = 0; i < rawUdiItems.length; i++) {
      const item = rawUdiItems[i];
      const itemId = readOptionalId(item, "udi_di");
      const checked = validateUdiPayload(item);
      if (!checked.ok) {
        for (const err of checked.errors) {
          errors.push({
            section: "udi_items",
            index: i,
            id: itemId,
            field: err.field,
            reason: err.reason,
          });
        }
        continue;
      }
      if (payloadUdiIds.has(checked.value.udi_di)) {
        errors.push({
          section: "udi_items",
          index: i,
          id: checked.value.udi_di,
          field: "udi_di",
          reason: `duplicate udi_di in payload: ${checked.value.udi_di}`,
        });
        continue;
      }
      payloadUdiIds.add(checked.value.udi_di);
      validUdi.push(checked.value);
    }

    const counts = {
      source_docs: rawSourceDocs.length,
      special_reviews: rawSpecialReviews.length,
      udi_items: rawUdiItems.length,
    };

    if (dryRun) {
      const preview: RegImportResponse = {
        dry_run: true,
        batch_id: null,
        status: errors.length === 0 ? "valid" : "invalid",
        counts,
        errors,
      };
      return c.json(preview);
    }

    if (errors.length > 0) {
      const first = errors[0]!;
      const params = {
        field: `${first.section}[${first.index}].${first.field}`,
        reason: first.reason,
        error_count: errors.length,
      };
      return c.json({ ...errorBody("REG_PAYLOAD_INVALID", params), errors }, 400);
    }

    const batchId = crypto.randomUUID();
    const now = new Date().toISOString();
    const rowOk = validDocs.length + validReviews.length + validUdi.length;

    const batchInsertStmt = db
      .prepare(
        `INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at)
         VALUES (?1, ?2, 'completed', ?3, 0, '[]', ?4)`,
      )
      .bind(batchId, filename, rowOk, now);

    const upsertStmts = buildUpsertRegBundleStatements(
      db,
      {
        source_docs: validDocs,
        special_reviews: validReviews.map((r) => r.value),
        udi_items: validUdi,
      },
      { batchId, chunkSize: REG_IMPORT_MAX_ITEMS, docLookup: existingExternalDocs },
    );

    // 若本批次更新了 source_docs，同步刷新引用这些原件（primary_doc_id / review_report_doc_id）的既有审评 FTS 条目
    let affectedReviewFtsStmts: D1PreparedStatement[] = [];
    if (validDocs.length > 0) {
      const updatedDocIds = validDocs.map((d) => d.doc_id);
      const affectedRes = await db
        .prepare(
          `SELECT r.id, r.channel_type, r.v3_seq, r.indicator_id, r.acceptance_or_batch_no,
                  r.product_name, r.product_category, r.applicant_name, r.enterprise_slug, r.region,
                  r.apply_year, r.apply_or_publicity_date, r.review_stage, r.approval_year, r.approval_date,
                  r.reg_no, r.reason_or_highlight, r.primary_doc_id, r.review_report_doc_id, r.batch_id, r.updated_at,
                  p.title AS p_title, p.excerpt_text AS p_excerpt_text,
                  rr.title AS rr_title, rr.excerpt_text AS rr_excerpt_text
           FROM reg_special_review r
           LEFT JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
           LEFT JOIN reg_source_document rr ON rr.doc_id = r.review_report_doc_id
           WHERE r.primary_doc_id IN (SELECT value FROM json_each(?1))
              OR r.review_report_doc_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify(updatedDocIds))
        .all<
          RegSpecialReviewRow & {
            p_title: string | null;
            p_excerpt_text: string | null;
            rr_title: string | null;
            rr_excerpt_text: string | null;
          }
        >();

      const affectedFtsEntries = affectedRes.results
        .filter((row) => !payloadReviewIds.has(row.id))
        .map((row) => {
          const review = mapSpecialReviewRow(row);
          const updatedPrimary = payloadDocMap.get(review.primary_doc_id);
          const updatedReport = review.review_report_doc_id
            ? payloadDocMap.get(review.review_report_doc_id)
            : undefined;
          return buildRegReviewFtsEntry(review, {
            primaryDoc: updatedPrimary
              ? { title: updatedPrimary.title, excerpt_text: updatedPrimary.excerpt_text }
              : row.p_title !== null || row.p_excerpt_text !== null
                ? { title: row.p_title, excerpt_text: row.p_excerpt_text }
                : null,
            reviewReportDoc: updatedReport
              ? { title: updatedReport.title, excerpt_text: updatedReport.excerpt_text }
              : row.rr_title !== null || row.rr_excerpt_text !== null
                ? { title: row.rr_title, excerpt_text: row.rr_excerpt_text }
                : null,
          });
        });

      if (affectedFtsEntries.length > 0) {
        affectedReviewFtsStmts = buildRefreshRegFtsStatements(
          db,
          "reviews",
          affectedFtsEntries,
          REG_IMPORT_MAX_ITEMS,
        );
      }
    }

    // 单次 db.batch() 事务原子写入 import_batch、目标领域表并刷新 reg_search_fts
    await db.batch([batchInsertStmt, ...upsertStmts, ...affectedReviewFtsStmts]);

    const completed: RegImportResponse = {
      dry_run: false,
      batch_id: batchId,
      status: "completed",
      counts,
      errors: [],
    };
    return c.json(completed);
  });
}
