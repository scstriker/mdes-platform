/**
 * 注册与准入解析及磁共振 UDI 共享契约、规范化解析与校验器。
 * 严格遵循《指标体系 V3.0 简报》最小字段（D2）、0011 迁移表结构及 docs/API.md 响应契约。
 */
import { sha256HexSync } from "./statistics";
export { REG_ERROR_CODES, type RegErrorCode } from "./errors";

export const REG_DOC_TYPES = [
  "cmde_publicity",
  "nmpa_approval_notice",
  "cmde_review_report_pdf",
  "nmpa_udi_detail",
] as const;
export type RegDocType = (typeof REG_DOC_TYPES)[number];

export const REG_SOURCE_ORGS = ["CMDE", "NMPA", "NMPA-UDID"] as const;
export type RegSourceOrg = (typeof REG_SOURCE_ORGS)[number];

export const REG_CHANNEL_TYPES = ["innovation", "priority"] as const;
export type RegChannelType = (typeof REG_CHANNEL_TYPES)[number];

export const REG_V3_SEQS = ["02", "03"] as const;
export type RegV3Seq = (typeof REG_V3_SEQS)[number];

export const REG_INDICATOR_IDS = ["INN-029", "INN-030", "REG-025"] as const;
export type RegIndicatorId = (typeof REG_INDICATOR_IDS)[number];

export const REG_REVIEW_STAGES = ["publicized", "under_review", "approved", "withdrawn"] as const;
export type RegReviewStage = (typeof REG_REVIEW_STAGES)[number];

export const REG_SEARCH_ENTRY_KINDS = ["innovation", "priority", "udi"] as const;
export type RegSearchEntryKind = (typeof REG_SEARCH_ENTRY_KINDS)[number];

export interface RegSourceDocument {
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
  parsed_json: Record<string, unknown>;
  parser_version: string;
  fetched_at: string;
}

export interface RegSourceDocSummary {
  doc_id: string;
  doc_type: RegDocType;
  title: string;
  source_org: RegSourceOrg;
  source_url: string;
  published_date: string | null;
  page_count?: number | null;
  excerpt_page?: string | null;
}

export interface RegSpecialReview {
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
}

export interface RegUdiItem {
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
}

export interface RegUdiListResponse {
  items: RegUdiItem[];
  total: number;
  limit: number;
  offset: number;
}

export const REG_SCOPE_NOTICE =
  "当前为国家药监局及器审中心精选深度解析样本（创新 15 项、优先 12 项），公示阶段与正式获批分开统计，不代表全国全量注册证总数。";

export interface RegSpecialReviewListItem extends RegSpecialReview {
  primary_doc_summary: RegSourceDocSummary;
  review_report_summary: RegSourceDocSummary | null;
}

export interface RegSpecialReviewListResponse {
  items: RegSpecialReviewListItem[];
  total: number;
  limit: number;
  offset: number;
  scope_notice: string;
}

export interface RegSpecialReviewDetail {
  item: RegSpecialReview;
  primary_doc: RegSourceDocument;
  review_report_doc: RegSourceDocument | null;
  linked_udi: RegUdiItem[];
}

export interface RegStageCounts {
  publicized: number;
  under_review: number;
  approved: number;
  withdrawn: number;
}

export interface RegYearCount {
  year: number;
  count: number;
}

export interface RegCategoryStageCount {
  category: string;
  total: number;
  publicized: number;
  under_review: number;
  approved: number;
  withdrawn: number;
}

export interface RegRegionStageCount {
  region: string;
  total: number;
  approved: number;
}

export interface RegChannelSummary {
  total: number;
  by_stage: RegStageCounts;
  with_review_report: number;
  by_apply_year: RegYearCount[];
  by_approval_year: RegYearCount[];
  by_category: RegCategoryStageCount[];
  by_region: RegRegionStageCount[];
}

export interface RegUdiSummary {
  total: number;
  distinct_reg_nos: number;
  distinct_enterprises: number;
  by_category: Array<{ category_code: string; category_label: string; count: number }>;
  by_enterprise: Array<{ enterprise_name: string; enterprise_slug: string | null; count: number }>;
}

export interface RegSummaryResponse {
  scope_notice: string;
  innovation: RegChannelSummary;
  priority: RegChannelSummary;
  udi: RegUdiSummary;
  review_report_pdf_total: number;
}

export interface RegSearchHit {
  id: string;
  kind: RegSearchEntryKind;
  title: string;
  subtitle: string;
  code: string;
  region?: string;
  stage?: RegReviewStage;
  href: string;
  source_label: string;
}

export type RegImportTarget = "special_reviews" | "udi" | "bundle";

export interface RegImportPayload {
  target: RegImportTarget;
  filename?: string;
  dry_run?: boolean;
  source_docs?: RegSourceDocument[];
  special_reviews?: RegSpecialReview[];
  udi_items?: RegUdiItem[];
}

export interface RegImportErrorItem {
  section: "payload" | "source_docs" | "special_reviews" | "udi_items";
  index: number;
  id: string | null;
  field: string;
  reason: string;
}

export interface RegImportCounts {
  source_docs: number;
  special_reviews: number;
  udi_items: number;
}

export interface RegImportResponse {
  dry_run: boolean;
  batch_id: string | null;
  status: "valid" | "invalid" | "completed";
  counts: RegImportCounts;
  errors: RegImportErrorItem[];
}

export interface RegFieldValidationError {
  field: string;
  reason: string;
}

export type RegValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: RegFieldValidationError[] };

export type RegAuthorityScope = "NATIONAL" | "PROVINCIAL";
export type RegOriginType = "DOMESTIC" | "IMPORT" | "HKMT";
export type RegRiskClass = "II" | "III";

export type RegNoNormalizeSuccess = {
  ok: true;
  normalized: string;
  authorityScope: RegAuthorityScope;
  provincePrefix: string;
  originType: RegOriginType;
  approvalYear: number;
  riskClass: RegRiskClass;
  categoryPrefix: string;
  serialNo: string;
};

export type RegNoNormalizeFailure = {
  ok: false;
  error: {
    code: "INVALID_REG_NO";
    message: string;
  };
};

export type RegNoNormalizeResult = RegNoNormalizeSuccess | RegNoNormalizeFailure;

const PROVINCE_PREFIXES = "京津沪渝冀晋辽吉黑苏浙皖闽赣鲁豫鄂湘粤琼川贵云陕甘青蒙桂藏宁新";
const STANDARD_REG_NO_RE = new RegExp(
  `^(国|[${PROVINCE_PREFIXES}])械注([准进许])(\\d{4})([23])(\\d{2})(\\d{4})$`,
);

function toHalfwidthDigitsAndClean(raw: string): string {
  const halfwidth = raw.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  // 去除所有空白、全半角括号与常见分隔标点（例如「国械注准（2021）3060700」）
  return halfwidth.replace(/[\s\u3000（）()[\]【】「」『』·\-—–:：/\\,，.。;；]+/g, "");
}

/**
 * 规范化并拆解国家/省级医疗器械注册证编号（2014 年新规 11 位数字编码规则）。
 */
export function normalizeRegNo(raw: string): RegNoNormalizeResult {
  if (typeof raw !== "string") {
    return {
      ok: false,
      error: { code: "INVALID_REG_NO", message: "registration number must be a string" },
    };
  }

  const cleaned = toHalfwidthDigitsAndClean(raw);
  if (!cleaned) {
    return {
      ok: false,
      error: { code: "INVALID_REG_NO", message: "registration number is empty" },
    };
  }

  const match = STANDARD_REG_NO_RE.exec(cleaned);
  if (!match) {
    return {
      ok: false,
      error: {
        code: "INVALID_REG_NO",
        message: `invalid NMPA registration number format: ${raw}`,
      },
    };
  }

  const [, provincePrefix, originChar, yearStr, classChar, categoryPrefix, serialNo] = match;
  const approvalYear = Number(yearStr);
  if (!Number.isInteger(approvalYear) || approvalYear < 2014 || approvalYear > 2099) {
    return {
      ok: false,
      error: {
        code: "INVALID_REG_NO",
        message: `approval year out of valid range (2014-2099): ${yearStr}`,
      },
    };
  }

  const authorityScope: RegAuthorityScope = provincePrefix === "国" ? "NATIONAL" : "PROVINCIAL";
  const originType: RegOriginType =
    originChar === "准" ? "DOMESTIC" : originChar === "进" ? "IMPORT" : "HKMT";
  const riskClass: RegRiskClass = classChar === "3" ? "III" : "II";

  // 法规管辖权约束：省级药监局仅核发境内第二类（X械注准+2）；国家局境内注册（国械注准）仅核发第三类（3）
  if (authorityScope === "PROVINCIAL" && (originType !== "DOMESTIC" || riskClass !== "II")) {
    return {
      ok: false,
      error: {
        code: "INVALID_REG_NO",
        message: `provincial registration must be domestic class II: ${cleaned}`,
      },
    };
  }
  if (authorityScope === "NATIONAL" && originType === "DOMESTIC" && riskClass !== "III") {
    return {
      ok: false,
      error: {
        code: "INVALID_REG_NO",
        message: `national domestic registration must be class III: ${cleaned}`,
      },
    };
  }

  return {
    ok: true,
    normalized: cleaned,
    authorityScope,
    provincePrefix: provincePrefix!,
    originType,
    approvalYear,
    riskClass,
    categoryPrefix: categoryPrefix!,
    serialNo: serialNo!,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function readRequiredText(
  obj: Record<string, unknown>,
  field: string,
  errors: RegFieldValidationError[],
): string {
  const raw = obj[field];
  if (typeof raw !== "string" || raw.trim().length === 0) {
    errors.push({ field, reason: `${field} is required` });
    return "";
  }
  return raw.trim();
}

function readOptionalNullableText(
  obj: Record<string, unknown>,
  field: string,
  errors: RegFieldValidationError[],
): string | null {
  const raw = obj[field];
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    errors.push({ field, reason: `${field} must be a string or null` });
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function isValidNmpaUdiDetailUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname !== "udi.nmpa.gov.cn" || parsed.port !== "") return false;
    if (parsed.username !== "" || parsed.password !== "") return false;
    if (parsed.pathname !== "/showDetailCX.html") return false;
    const recordKey = parsed.searchParams.get("deviceRecordKey");
    return typeof recordKey === "string" && recordKey.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * 基于原件规范化元数据与正文摘录计算确定性 64 位 SHA-256 哈希（兼容 Workers、Node 与浏览器）。
 */
export function computeSourceDocSha256(
  doc: Omit<RegSourceDocument, "source_sha256"> & { source_sha256?: string },
): string {
  const canonical = JSON.stringify({
    doc_id: doc.doc_id,
    doc_type: doc.doc_type,
    title: doc.title,
    source_org: doc.source_org,
    source_url: doc.source_url,
    published_date: doc.published_date,
    page_count: doc.page_count,
    excerpt_page: doc.excerpt_page,
    excerpt_text: doc.excerpt_text,
    parsed_json: doc.parsed_json,
    parser_version: doc.parser_version,
  });
  return sha256HexSync(canonical);
}

/**
 * 校验单条原件溯源记录（reg_source_document）。
 */
export function validateSourceDocPayload(input: unknown): RegValidationResult<RegSourceDocument> {
  if (!isPlainObject(input)) {
    return { ok: false, errors: [{ field: "root", reason: "source document must be a JSON object" }] };
  }

  const errors: RegFieldValidationError[] = [];
  const doc_id = readRequiredText(input, "doc_id", errors);

  const rawDocType = input.doc_type;
  const doc_type = (REG_DOC_TYPES as readonly string[]).includes(String(rawDocType))
    ? (rawDocType as RegDocType)
    : (errors.push({ field: "doc_type", reason: `invalid doc_type: ${String(rawDocType ?? "")}` }),
      "cmde_publicity" as RegDocType);

  const title = readRequiredText(input, "title", errors);

  const rawOrg = input.source_org;
  const source_org = (REG_SOURCE_ORGS as readonly string[]).includes(String(rawOrg))
    ? (rawOrg as RegSourceOrg)
    : (errors.push({ field: "source_org", reason: `invalid source_org: ${String(rawOrg ?? "")}` }),
      "CMDE" as RegSourceOrg);

  const source_url = readRequiredText(input, "source_url", errors);
  if (source_url && !isValidHttpsUrl(source_url)) {
    errors.push({ field: "source_url", reason: "source_url must be a valid https URL" });
  }

  const source_sha256 = readRequiredText(input, "source_sha256", errors);
  if (source_sha256 && !SHA256_HEX_RE.test(source_sha256)) {
    errors.push({ field: "source_sha256", reason: "source_sha256 must be a 64-char lowercase hex SHA-256" });
  }

  const published_date = readOptionalNullableText(input, "published_date", errors);
  if (published_date !== null && !ISO_DATE_RE.test(published_date)) {
    errors.push({ field: "published_date", reason: "published_date must match YYYY-MM-DD" });
  }

  let page_count: number | null = null;
  if (input.page_count !== undefined && input.page_count !== null) {
    if (typeof input.page_count !== "number" || !Number.isInteger(input.page_count) || input.page_count <= 0) {
      errors.push({ field: "page_count", reason: "page_count must be a positive integer or null" });
    } else {
      page_count = input.page_count;
    }
  }

  const excerpt_page = readOptionalNullableText(input, "excerpt_page", errors);
  const excerpt_text =
    input.excerpt_text === undefined
      ? ""
      : typeof input.excerpt_text === "string"
        ? input.excerpt_text
        : (errors.push({ field: "excerpt_text", reason: "excerpt_text must be a string" }), "");

  let parsed_json: Record<string, unknown> = {};
  if (input.parsed_json !== undefined) {
    if (!isPlainObject(input.parsed_json)) {
      errors.push({ field: "parsed_json", reason: "parsed_json must be a plain JSON object" });
    } else {
      parsed_json = input.parsed_json;
    }
  }

  const parser_version =
    input.parser_version === undefined
      ? "v1"
      : readRequiredText(input, "parser_version", errors);
  const fetched_at =
    input.fetched_at === undefined
      ? new Date().toISOString()
      : readRequiredText(input, "fetched_at", errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      doc_id,
      doc_type,
      title,
      source_org,
      source_url,
      source_sha256,
      published_date,
      page_count,
      excerpt_page,
      excerpt_text,
      parsed_json,
      parser_version,
      fetched_at,
    },
  };
}

/**
 * 校验单条 02 创新审批 / 03 优先审批记录（reg_special_review）。
 * 强制校验 V3.0 必填字段、channel_type ↔ v3_seq / indicator_id 一致性、非获批阶段禁止写入获批年度/日期及 reg_no 格式。
 */
export function validateSpecialReviewPayload(input: unknown): RegValidationResult<RegSpecialReview> {
  if (!isPlainObject(input)) {
    return { ok: false, errors: [{ field: "root", reason: "special review payload must be a JSON object" }] };
  }

  const errors: RegFieldValidationError[] = [];
  const id = readRequiredText(input, "id", errors);

  const rawChannel = input.channel_type;
  const channelValid = (REG_CHANNEL_TYPES as readonly string[]).includes(String(rawChannel));
  const channel_type = channelValid
    ? (rawChannel as RegChannelType)
    : (errors.push({ field: "channel_type", reason: `invalid channel_type: ${String(rawChannel ?? "")}` }),
      "innovation" as RegChannelType);

  const rawSeq = input.v3_seq;
  const expectedSeq: RegV3Seq = channel_type === "innovation" ? "02" : "03";
  if (rawSeq !== "02" && rawSeq !== "03") {
    errors.push({ field: "v3_seq", reason: `invalid v3_seq: ${String(rawSeq ?? "")}` });
  } else if (channelValid && rawSeq !== expectedSeq) {
    errors.push({
      field: "v3_seq",
      reason: `v3_seq '${rawSeq}' mismatches channel_type '${channel_type}' (expected '${expectedSeq}')`,
    });
  }
  const v3_seq: RegV3Seq = expectedSeq;

  const rawStage = input.review_stage;
  const stageValid = (REG_REVIEW_STAGES as readonly string[]).includes(String(rawStage));
  const review_stage = stageValid
    ? (rawStage as RegReviewStage)
    : (errors.push({ field: "review_stage", reason: `invalid review_stage: ${String(rawStage ?? "")}` }),
      "publicized" as RegReviewStage);

  const rawIndicator = input.indicator_id;
  const expectedIndicator: RegIndicatorId =
    channel_type === "priority"
      ? "REG-025"
      : review_stage === "approved"
        ? "INN-030"
        : "INN-029";
  if (!(REG_INDICATOR_IDS as readonly string[]).includes(String(rawIndicator))) {
    errors.push({ field: "indicator_id", reason: `invalid indicator_id: ${String(rawIndicator ?? "")}` });
  } else if (channelValid && stageValid && rawIndicator !== expectedIndicator) {
    errors.push({
      field: "indicator_id",
      reason: `indicator_id '${String(rawIndicator)}' mismatches ${channel_type}/${review_stage} (expected '${expectedIndicator}')`,
    });
  }
  const indicator_id: RegIndicatorId = expectedIndicator;

  const acceptance_or_batch_no = readRequiredText(input, "acceptance_or_batch_no", errors);
  const product_name = readRequiredText(input, "product_name", errors);
  const product_category = readRequiredText(input, "product_category", errors);
  const applicant_name = readRequiredText(input, "applicant_name", errors);
  const enterprise_slug = readOptionalNullableText(input, "enterprise_slug", errors);

  const region =
    input.region === undefined
      ? ""
      : typeof input.region === "string"
        ? input.region.trim()
        : (errors.push({ field: "region", reason: "region must be a string" }), "");

  let apply_year = 0;
  if (
    typeof input.apply_year !== "number" ||
    !Number.isInteger(input.apply_year) ||
    input.apply_year < 2014 ||
    input.apply_year > 2099
  ) {
    errors.push({ field: "apply_year", reason: "apply_year must be a 4-digit integer (>= 2014)" });
  } else {
    apply_year = input.apply_year;
  }

  const apply_or_publicity_date = readRequiredText(input, "apply_or_publicity_date", errors);
  if (apply_or_publicity_date && !ISO_DATE_RE.test(apply_or_publicity_date)) {
    errors.push({ field: "apply_or_publicity_date", reason: "apply_or_publicity_date must match YYYY-MM-DD" });
  } else if (
    apply_or_publicity_date &&
    apply_year > 0 &&
    !apply_or_publicity_date.startsWith(`${apply_year}-`)
  ) {
    errors.push({
      field: "apply_or_publicity_date",
      reason: `apply_or_publicity_date '${apply_or_publicity_date}' does not match apply_year ${apply_year}`,
    });
  }

  let approval_year: number | null = null;
  let approval_date: string | null = null;

  if (stageValid && review_stage !== "approved") {
    if (input.approval_year !== undefined && input.approval_year !== null) {
      errors.push({
        field: "approval_year",
        reason: "non-approved review must have null approval_year",
      });
    }
    if (input.approval_date !== undefined && input.approval_date !== null) {
      errors.push({
        field: "approval_date",
        reason: "non-approved review must have null approval_date",
      });
    }
  } else if (stageValid && review_stage === "approved") {
    if (
      typeof input.approval_year !== "number" ||
      !Number.isInteger(input.approval_year) ||
      input.approval_year < 2014 ||
      input.approval_year > 2099
    ) {
      errors.push({ field: "approval_year", reason: "approved review requires a valid 4-digit approval_year" });
    } else {
      approval_year = input.approval_year;
    }

    const rawAppDate = readOptionalNullableText(input, "approval_date", errors);
    if (rawAppDate === null || !ISO_DATE_RE.test(rawAppDate)) {
      errors.push({ field: "approval_date", reason: "approved review requires approval_date in YYYY-MM-DD" });
    } else if (approval_year !== null && !rawAppDate.startsWith(`${approval_year}-`)) {
      errors.push({
        field: "approval_date",
        reason: `approval_date '${rawAppDate}' does not match approval_year ${approval_year}`,
      });
    } else {
      approval_date = rawAppDate;
    }
  }

  let reg_no: string | null = null;
  const rawRegNo = readOptionalNullableText(input, "reg_no", errors);
  if (rawRegNo !== null) {
    const normalized = normalizeRegNo(rawRegNo);
    if (!normalized.ok) {
      errors.push({ field: "reg_no", reason: normalized.error.message });
    } else {
      reg_no = normalized.normalized;
    }
  }

  const reason_or_highlight =
    input.reason_or_highlight === undefined
      ? ""
      : typeof input.reason_or_highlight === "string"
        ? input.reason_or_highlight.trim()
        : (errors.push({ field: "reason_or_highlight", reason: "reason_or_highlight must be a string" }), "");

  const primary_doc_id = readRequiredText(input, "primary_doc_id", errors);
  const review_report_doc_id = readOptionalNullableText(input, "review_report_doc_id", errors);
  const batch_id = readOptionalNullableText(input, "batch_id", errors);
  const updated_at =
    input.updated_at === undefined
      ? new Date().toISOString()
      : readRequiredText(input, "updated_at", errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      id,
      channel_type,
      v3_seq,
      indicator_id,
      acceptance_or_batch_no,
      product_name,
      product_category,
      applicant_name,
      enterprise_slug,
      region,
      apply_year,
      apply_or_publicity_date,
      review_stage,
      approval_year,
      approval_date,
      reg_no,
      reason_or_highlight,
      primary_doc_id,
      review_report_doc_id,
      batch_id,
      updated_at,
    },
  };
}

const UDI_DI_14_RE = /^\d{14}$/;
const CATEGORY_CODE_RE = /^\d{2}(-\d{2}){1,2}$/;

/**
 * 校验单条 05 医疗器械 UDI 最小字段记录（reg_udi_item）。
 */
export function validateUdiPayload(input: unknown): RegValidationResult<RegUdiItem> {
  if (!isPlainObject(input)) {
    return { ok: false, errors: [{ field: "root", reason: "UDI payload must be a JSON object" }] };
  }

  const errors: RegFieldValidationError[] = [];

  const udi_di = readRequiredText(input, "udi_di", errors);
  if (udi_di && !UDI_DI_14_RE.test(udi_di)) {
    errors.push({ field: "udi_di", reason: "udi_di must be a 14-digit numeric code" });
  }

  const issuing_agency =
    input.issuing_agency === undefined
      ? "GS1"
      : readRequiredText(input, "issuing_agency", errors);

  const rawRegNo = readRequiredText(input, "reg_no", errors);
  let reg_no = rawRegNo;
  if (rawRegNo) {
    const normalized = normalizeRegNo(rawRegNo);
    if (!normalized.ok) {
      errors.push({ field: "reg_no", reason: normalized.error.message });
    } else {
      reg_no = normalized.normalized;
    }
  }

  const product_name = readRequiredText(input, "product_name", errors);
  const model_spec = readRequiredText(input, "model_spec", errors);
  const package_level = readRequiredText(input, "package_level", errors);
  const enterprise_name = readRequiredText(input, "enterprise_name", errors);
  const enterprise_slug = readOptionalNullableText(input, "enterprise_slug", errors);
  const model_slug = readOptionalNullableText(input, "model_slug", errors);

  const category_code = readRequiredText(input, "category_code", errors);
  if (category_code && !CATEGORY_CODE_RE.test(category_code)) {
    errors.push({ field: "category_code", reason: "category_code must match XX-XX or XX-XX-XX" });
  }

  const category_label =
    input.category_label === undefined
      ? "磁共振成像系统"
      : readRequiredText(input, "category_label", errors);

  const publish_date = readOptionalNullableText(input, "publish_date", errors);
  if (publish_date !== null && !ISO_DATE_RE.test(publish_date)) {
    errors.push({ field: "publish_date", reason: "publish_date must match YYYY-MM-DD" });
  }

  const source_url = readRequiredText(input, "source_url", errors);
  if (source_url && !isValidNmpaUdiDetailUrl(source_url)) {
    errors.push({
      field: "source_url",
      reason: "source_url must be an official NMPA UDID detail URL (https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=...)",
    });
  }

  const batch_id = readOptionalNullableText(input, "batch_id", errors);
  const updated_at =
    input.updated_at === undefined
      ? new Date().toISOString()
      : readRequiredText(input, "updated_at", errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      udi_di,
      issuing_agency,
      reg_no,
      product_name,
      model_spec,
      package_level,
      enterprise_name,
      enterprise_slug,
      model_slug,
      category_code,
      category_label,
      publish_date,
      source_url,
      batch_id,
      updated_at,
    },
  };
}

function summarizeChannelReviews(reviews: readonly RegSpecialReview[]): RegChannelSummary {
  const by_stage: RegStageCounts = {
    publicized: 0,
    under_review: 0,
    approved: 0,
    withdrawn: 0,
  };
  let with_review_report = 0;
  const applyYearMap = new Map<number, number>();
  const approvalYearMap = new Map<number, number>();
  const categoryMap = new Map<string, RegCategoryStageCount>();
  const regionMap = new Map<string, RegRegionStageCount>();

  for (const r of reviews) {
    by_stage[r.review_stage] += 1;
    if (r.review_report_doc_id) {
      with_review_report += 1;
    }

    applyYearMap.set(r.apply_year, (applyYearMap.get(r.apply_year) ?? 0) + 1);

    // 严格隔离阶段口径：仅 review_stage === 'approved' 且 approval_year 非空时计入获批年度
    if (r.review_stage === "approved" && r.approval_year !== null) {
      approvalYearMap.set(r.approval_year, (approvalYearMap.get(r.approval_year) ?? 0) + 1);
    }

    let cat = categoryMap.get(r.product_category);
    if (!cat) {
      cat = {
        category: r.product_category,
        total: 0,
        publicized: 0,
        under_review: 0,
        approved: 0,
        withdrawn: 0,
      };
      categoryMap.set(r.product_category, cat);
    }
    cat.total += 1;
    cat[r.review_stage] += 1;

    const regionKey = r.region.trim() || "未标注";
    let reg = regionMap.get(regionKey);
    if (!reg) {
      reg = { region: regionKey, total: 0, approved: 0 };
      regionMap.set(regionKey, reg);
    }
    reg.total += 1;
    if (r.review_stage === "approved") {
      reg.approved += 1;
    }
  }

  return {
    total: reviews.length,
    by_stage,
    with_review_report,
    by_apply_year: [...applyYearMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, count]) => ({ year, count })),
    by_approval_year: [...approvalYearMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, count]) => ({ year, count })),
    by_category: [...categoryMap.values()].sort(
      (a, b) => b.total - a.total || a.category.localeCompare(b.category, "zh-CN"),
    ),
    by_region: [...regionMap.values()].sort(
      (a, b) => b.total - a.total || a.region.localeCompare(b.region, "zh-CN"),
    ),
  };
}

function summarizeUdiItems(udiItems: readonly RegUdiItem[]): RegUdiSummary {
  const regNoSet = new Set<string>();
  const enterpriseMap = new Map<string, { enterprise_name: string; enterprise_slug: string | null; count: number }>();
  const categoryMap = new Map<string, { category_code: string; category_label: string; count: number }>();

  for (const item of udiItems) {
    regNoSet.add(item.reg_no);

    let cat = categoryMap.get(item.category_code);
    if (!cat) {
      cat = {
        category_code: item.category_code,
        category_label: item.category_label,
        count: 0,
      };
      categoryMap.set(item.category_code, cat);
    }
    cat.count += 1;

    let ent = enterpriseMap.get(item.enterprise_name);
    if (!ent) {
      ent = {
        enterprise_name: item.enterprise_name,
        enterprise_slug: item.enterprise_slug,
        count: 0,
      };
      enterpriseMap.set(item.enterprise_name, ent);
    }
    ent.count += 1;
  }

  return {
    total: udiItems.length,
    distinct_reg_nos: regNoSet.size,
    distinct_enterprises: enterpriseMap.size,
    by_category: [...categoryMap.values()].sort(
      (a, b) => b.count - a.count || a.category_code.localeCompare(b.category_code),
    ),
    by_enterprise: [...enterpriseMap.values()].sort(
      (a, b) => b.count - a.count || a.enterprise_name.localeCompare(b.enterprise_name, "zh-CN"),
    ),
  };
}

/**
 * 聚合 02 创新审批、03 优先审批与 05 磁共振 UDI 的实时统计（与 GET /api/registrations/summary 响应契约一致）。
 * 严格分离四类审评阶段，仅对已获批项统计获批年度。
 */
export function computeReviewStageStats(
  reviews: readonly RegSpecialReview[],
  udiItems: readonly RegUdiItem[] = [],
): RegSummaryResponse {
  const innovationReviews = reviews.filter((r) => r.channel_type === "innovation");
  const priorityReviews = reviews.filter((r) => r.channel_type === "priority");

  const distinctReportIds = new Set<string>();
  for (const r of reviews) {
    if (r.review_report_doc_id) {
      distinctReportIds.add(r.review_report_doc_id);
    }
  }

  return {
    scope_notice: REG_SCOPE_NOTICE,
    innovation: summarizeChannelReviews(innovationReviews),
    priority: summarizeChannelReviews(priorityReviews),
    udi: summarizeUdiItems(udiItems),
    review_report_pdf_total: distinctReportIds.size,
  };
}

// ==================== Canonical Verified Seed Data ====================
// 以下 3 组常量与 data/registrations/{source_docs,special_reviews,mri_udi}.json 严格同源，
// 供 Cloudflare Workers（ensureRegSeededOnce）与浏览器离线 Demo（demo-api.ts）无 fs 直接导入。

export const REG_SEED_SOURCE_DOCS: readonly RegSourceDocument[] = [
  {
    "doc_id": "doc:cmde-pub:innov-2026-19",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2026年第19号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/index.html",
    "source_sha256": "a611999b5dcb665b4b96b5fa7f808a942767e2bc4f57f74bce67f1b2bad41661",
    "published_date": "2026-11-20",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "公示期 2026 年 11 月 20 日至 12 月 4 日，拟同意 4 个申请项目进入创新医疗器械特别审查程序，包括江苏霆升科技有限公司「心脏内超声成像系统」与杭州创心医学科技有限公司「三分支弓部介入覆膜支架系统」。",
    "parsed_json": {
      "batch_no": "2026年第19号",
      "publicity_window": "2026-11-20 至 2026-12-04",
      "included_products": [
        "心脏内超声成像系统",
        "三分支弓部介入覆膜支架系统"
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2026-18",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2026年第18号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/index.html",
    "source_sha256": "604ffc1fe7aa9dbc1c9790373513c00dacd0c27a20acb7ada1b7f4ac83f28d17",
    "published_date": "2026-11-09",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "公示期 2026 年 11 月 9 日至 11 月 23 日，拟同意 7 个申请项目进入创新医疗器械特别审查程序，包括微创神通医疗科技（上海）有限公司「自膨式动脉瘤瘤内栓塞器」与杭州迪视医疗生物科技有限公司「显微外科手术系统」。",
    "parsed_json": {
      "batch_no": "2026年第18号",
      "publicity_window": "2026-11-09 至 2026-11-23",
      "included_products": [
        "自膨式动脉瘤瘤内栓塞器",
        "显微外科手术系统"
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2026-01",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2026年第1号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/index.html",
    "source_sha256": "1c23ff4271386a513cf6c478ef0c93f6ccc1fac6d45ce237f14b279983a40cd0",
    "published_date": "2026-01-06",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "公示期 2026 年 1 月 6 日至 1 月 20 日，拟同意通用电气医疗系统（天津）有限公司申报的「磁共振成像系统」进入创新医疗器械特别审查程序。",
    "parsed_json": {
      "batch_no": "2026年第1号",
      "publicity_window": "2026-01-06 至 2026-01-20",
      "applicant": "通用电气医疗系统（天津）有限公司",
      "product_name": "磁共振成像系统"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2025-08",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2025年第8号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/index.html",
    "source_sha256": "d0be35206c465a23b1e3e4323e03185ac6cb4b070634a6c325fa85a174ccb5c2",
    "published_date": "2025-09-05",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "公示期 2025 年 9 月 5 日至 9 月 19 日，拟同意 8 个申请项目进入创新医疗器械特别审查程序，其中包括深圳迈瑞生物医疗电子股份有限公司申报的「麻醉系统」。",
    "parsed_json": {
      "batch_no": "2025年第8号",
      "publicity_window": "2025-09-05 至 2025-09-19",
      "applicant": "深圳迈瑞生物医疗电子股份有限公司",
      "product_name": "麻醉系统"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准上海联影医疗科技股份有限公司「磁共振成像系统」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zhuanti/cxylqx/cxylqxlm/index_11.html",
    "source_sha256": "9c2548cbcfc3281a2f9e48253b1f09915f05cf6cfa23db2cee12402c7550f0e2",
    "published_date": "2022-08-31",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准上海联影医疗科技股份有限公司生产的「磁共振成像系统」（国械注准20223061141）创新产品注册申请。该产品采用全身临床 5.0T 超导磁体与多通道射频并行发射控制，首次在超高场磁共振系统中将全身体激发线圈应用于临床扫描。",
    "parsed_json": {
      "reg_no": "国械注准20223061141",
      "model_spec": "uMR Jupiter",
      "field_strength": "5.0T",
      "approval_date": "2022-08-31"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2022-01-27-toumai",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准上海微创医疗机器人（集团）股份有限公司「腹腔内窥镜手术系统」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zhuanti/cxylqx/cxylqxlm/20220127082740169.html",
    "source_sha256": "00293ddd95c63774385b0452737f8a1d1f57f51edcc48d337fe115cc2b48f4aa",
    "published_date": "2022-01-27",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局经审查，批准上海微创医疗机器人（集团）股份有限公司生产的「腹腔内窥镜手术系统」（图迈 MT-1000，国械注准20223010108）创新产品注册申请，由医生控制台、患者手术平台、图像平台及配套手术器械组成，用于泌尿外科腹腔镜手术操作。",
    "parsed_json": {
      "reg_no": "国械注准20223010108",
      "model_spec": "图迈 MT-1000",
      "approval_date": "2022-01-27"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2022-12-15-sonoscape-ivus",
    "doc_type": "nmpa_approval_notice",
    "title": "2022年12月15日医疗器械批准证明文件送达信息（深圳开立血管内超声诊断设备）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20221215152225132.html",
    "source_sha256": "4734e2d72b7e8f8db0c85e6044646fa624660db561267c23f0bb780e4c36bac1",
    "published_date": "2022-12-15",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准深圳开立生物医疗科技股份有限公司「血管内超声诊断设备」（国械注准20223061658）注册申请，由主机、导管控制器与打印机组成，与配套一次性使用血管内超声诊断导管联用，用于冠状动脉血管内病变超声成像检查。",
    "parsed_json": {
      "reg_no": "国械注准20223061658",
      "applicant": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2022-12-15"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2023-08-16-zhongkejihua",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准武汉中科极化医疗科技有限公司「磁共振成像系统」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zhuanti/cxylqx/cxylqxlm/20230816170218120.html",
    "source_sha256": "e99e4de3df0caf72fa9a30e1cd102bfcfb96a9883e61bcafcf4def75bc315b5e",
    "published_date": "2023-08-16",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准武汉中科极化医疗科技有限公司生产的「磁共振成像系统」（国械注准20233061160）创新产品注册申请。该产品在常规磁共振基础上增加氙核成像功能，与医用氙气体发生器联用，实现无创无辐射的肺部气体通气与交换功能成像。",
    "parsed_json": {
      "reg_no": "国械注准20233061160",
      "applicant": "武汉中科极化医疗科技有限公司",
      "feature": "肺部氙核多核磁共振成像",
      "approval_date": "2023-08-16"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2024-11-27-mindray-pai",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准深圳迈瑞生物医疗电子股份有限公司「超声诊断系统」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zhuanti/cxylqx/cxylqxlm/20241127152727186.html",
    "source_sha256": "dbbb839b5d8f29a60aa68543b6824021f64c2a07100915cc80b87368776ebce8",
    "published_date": "2024-11-27",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准深圳迈瑞生物医疗电子股份有限公司「超声诊断系统」（国械注准20243062383）创新产品注册申请。该产品为国内首个融合超声和光声成像技术的双模态成像产品，可在一个成像周期内同时显示超声组织结构图像与组织血氧光声图像。",
    "parsed_json": {
      "reg_no": "国械注准20243062383",
      "applicant": "深圳迈瑞生物医疗电子股份有限公司",
      "feature": "超声+光声双模态成像",
      "approval_date": "2024-11-27"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2025-04-22-uigs-brain",
    "doc_type": "nmpa_approval_notice",
    "title": "2025年4月22日医疗器械批准证明文件送达信息（武汉联影智融神经外科手术导航定位系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20250422130402199.html",
    "source_sha256": "c76647031b8796404ff07900e702799246f59ae781e2dc24f88e8ae5813aa6b1",
    "published_date": "2025-04-22",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2401132，武汉联影智融医疗科技有限公司「神经外科手术导航定位系统」（国械注准20253010802，型号 uIGS Brain 730 / uIGS Brain 750）完成技术审评并送达批准证明文件。",
    "parsed_json": {
      "acceptance_no": "CQZ2401132",
      "reg_no": "国械注准20253010802",
      "models": [
        "uIGS Brain 730",
        "uIGS Brain 750"
      ],
      "approval_date": "2025-04-18"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2025-10-29-genlight-litt",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准杭州佳量医疗科技有限公司「磁共振监测半导体激光治疗设备」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zhuanti/cxylqx/cxylqxlm/20251029090941193.html",
    "source_sha256": "c145955fc28a0272d97283f802742f5ceaa0b68df204f49b24b5ecddc5b2b3a4",
    "published_date": "2025-10-29",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准杭州佳量医疗科技有限公司「磁共振监测半导体激光治疗设备」（国械注准20253012081，创新受理号 CQTS2300366）注册申请，配合一次性使用激光光纤套件与立体定向手术计划软件，用于药物难治性局灶性癫痫患者的微创激光热消融治疗。",
    "parsed_json": {
      "acceptance_no": "CQZ2401139",
      "innovation_no": "CQTS2300366",
      "reg_no": "国械注准20253012081",
      "review_date": "2025-10-13"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2025-11-05-siemens-prostate",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准上海西门子医疗器械有限公司「前列腺癌磁共振图像辅助检测软件」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zhuanti/zt2023/ypgzhlfzh/shypqxgg/ggjzcx/20251105163256191.html",
    "source_sha256": "94cd9eb9f8679e36797d6494c0ef187622115e0f6ea2c8d4f2be98e0db3c6a72",
    "published_date": "2025-11-05",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准上海西门子医疗器械有限公司「前列腺癌磁共振图像辅助检测软件」（国械注准20253212197，创新受理号 CQTS2300223）注册申请，采用深度学习算法对未治疗 40 岁及以上成人患者前列腺磁共振图像中的疑似前列腺腺癌病变进行辅助检测。",
    "parsed_json": {
      "acceptance_no": "CQZ2401376",
      "innovation_no": "CQTS2300223",
      "reg_no": "国械注准20253212197",
      "approval_date": "2025-11-05"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2026-03-13-boruikang-bci",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准博睿康医疗科技（上海）有限公司「植入式脑机接口手部运动功能代偿系统」创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zhuanti/cxylqx/cxylqxlm/20260313134742156.html",
    "source_sha256": "ba9447b7fb74a2515056ad4af4f3e2cbee85dcd60dfd71a4fdac4ca5c7dd1eff",
    "published_date": "2026-03-13",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局于 2026 年 3 月 13 日批准博睿康医疗科技（上海）有限公司「植入式脑机接口手部运动功能代偿系统」（国械注准20263120537，创新编号 CQTS2400209）注册申请，采用硬脑膜外微创植入与无线供能通信技术，适用于颈段脊髓损伤所致四肢瘫患者手部抓握功能代偿。",
    "parsed_json": {
      "acceptance_no": "CQZ2600324",
      "innovation_no": "CQTS2400209",
      "reg_no": "国械注准20263120537",
      "approval_date": "2026-03-13"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-26",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第26号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "631396af6f87fe66f88af28a3e98a305082a9fe98c43873b7d12d3aa237abb1e",
    "published_date": "2026-11-20",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CSZ2600358（江苏美克医学技术有限公司「登革病毒NS1/基孔肯雅病毒抗原检测试剂盒（胶体金法）」）予以优先审批，理由：列入国家重点研发计划的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第26号",
      "acceptance_nos": [
        "CSZ2600358"
      ],
      "statutory_ground": "国家重点研发计划"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-25",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第25号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "37880fdb88ddc19b4748820621c64008a08567a5fcba43139c08568fb95743dd",
    "published_date": "2026-11-16",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CQZ2601913（烟台海灵健康科技有限公司「等离子体治疗仪」，国家重点研发计划）与受理号 CSZ2600353（丹娜（天津）生物科技股份有限公司「念珠菌核酸检测试剂盒（荧光PCR法）」，国家科技重大专项）予以优先审批。",
    "parsed_json": {
      "batch_no": "2026年第25号",
      "acceptance_nos": [
        "CQZ2601913",
        "CSZ2600353"
      ],
      "statutory_grounds": [
        "国家重点研发计划",
        "国家科技重大专项"
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-24",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第24号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "256d5de8d67c78ddf3522f63d44ab42c70e908cc523954323ecd5edbb9fe3c52",
    "published_date": "2026-11-09",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JSZ2600047（文塔纳医疗系统公司「PTEN (SP218) 抗体试剂（免疫组织化学法）」）予以优先审批，理由：临床急需，且在我国尚无同品种产品获准注册的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第24号",
      "acceptance_nos": [
        "JSZ2600047"
      ],
      "statutory_ground": "临床急需且我国尚无同品种产品获准注册"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-23",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第23号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "6c99fd0be4ecf92ab04ba78c5fc522f028949e17e141bab85c6c9269ef5bbc00",
    "published_date": "2026-10-19",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JQZ2600273（法国手术器械股份有限公司 FCI「上睑下垂矫正系统」）予以优先审批，理由：临床急需，且在我国尚无同品种产品获准注册的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第23号",
      "acceptance_nos": [
        "JQZ2600273"
      ],
      "statutory_ground": "临床急需且我国尚无同品种产品获准注册"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-22",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第22号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "78c2bf816d778c945ea85b195348c6569cb8961cf1f74ce91d2540acebf96626",
    "published_date": "2026-10-13",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CQZ2601718（诺一迈尔（山东）医学科技有限公司「可降解子宫内膜修复膜」）予以优先审批，理由：列入国家重点研发计划的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第22号",
      "acceptance_nos": [
        "CQZ2601718"
      ],
      "statutory_ground": "国家重点研发计划"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-20",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第20号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "deaff7f74dbafe7399144d1d7d86990cc705ce9730410e744ad89b240107736d",
    "published_date": "2026-09-24",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CSZ2600278（广州燃石医学检验所有限公司「人循环肿瘤DNA多基因突变联合检测试剂盒（可逆末端终止测序法）」）予以优先审批，理由：诊断或者治疗恶性肿瘤，且具有明显临床优势。",
    "parsed_json": {
      "batch_no": "2026年第20号",
      "acceptance_nos": [
        "CSZ2600278"
      ],
      "statutory_ground": "诊断或者治疗恶性肿瘤且具有明显临床优势"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-18",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第18号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "45fd160790846a8abcdcba98f454486b1395645c6daa3aafa96ae3c170b8dee9",
    "published_date": "2026-08-28",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CQZ2601445（航天新长征医疗器械（北京）有限公司「一次性使用膜式氧合器套包」）予以优先审批，理由：列入《优先审批高端医疗器械目录（2025版）》的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第18号",
      "acceptance_nos": [
        "CQZ2601445"
      ],
      "statutory_ground": "优先审批高端医疗器械目录（2025版）"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:priority-2026-16",
    "doc_type": "cmde_publicity",
    "title": "医疗器械优先审批申请审核结果公示（2026年第16号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html",
    "source_sha256": "ceb4ac8119ca56536ed62a002518ea30dac4dfb8755bae084cb38388d4ce89e8",
    "published_date": "2026-07-29",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JQZ2600218（Glaukos Corporation「青光眼引流装置」）予以优先审批，理由：列入《优先审批高端医疗器械目录（2025版）》的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第16号",
      "acceptance_nos": [
        "JQZ2600218"
      ],
      "statutory_ground": "优先审批高端医疗器械目录（2025版）"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2026-07-21-flashdx",
    "doc_type": "nmpa_approval_notice",
    "title": "2026年7月21日医疗器械批准证明文件送达信息（深圳闪量全自动PCR分析系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260721162111136.html",
    "source_sha256": "c87ebb7d7f7188e1897734da64aa9afe2bfbfd93712db97fae53733b604aa550",
    "published_date": "2026-07-21",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2502370，深圳闪量科技有限公司「全自动PCR分析系统」（国械注准20263221455）经优先审批通道（国家重点研发计划，2025年第14号公示）获批上市，批准日期 2026-07-16。",
    "parsed_json": {
      "acceptance_no": "CQZ2502370",
      "reg_no": "国械注准20263221455",
      "approval_date": "2026-07-16",
      "publicity_batch": "2025年第14号"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2025-01-26-kenvalve",
    "doc_type": "nmpa_approval_notice",
    "title": "2025年1月26日医疗器械批准证明文件送达信息（宁波健世经导管人工主动脉瓣膜系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20250126154610103.html",
    "source_sha256": "8ded4f1b701fcc67c047e41500223829484dca95a8f8158c53d8a4d4ea91e471",
    "published_date": "2025-01-26",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2301813，宁波健世科技股份有限公司「经导管人工主动脉瓣膜系统」（国械注准20253130269）按照《医疗器械优先审批程序》审评通过并获准注册。",
    "parsed_json": {
      "acceptance_no": "CQZ2301813",
      "reg_no": "国械注准20253130269",
      "approval_date": "2025-01-26"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:nmpa:2025-02-11-spin-mri",
    "doc_type": "nmpa_approval_notice",
    "title": "2025年2月11日医疗器械批准证明文件送达信息（鑫高益磁共振成像系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250211134909199.html",
    "source_sha256": "5c3b20f722af0b2cbc7963c56cace54c77b1013f0c1211eb9d0be7f70e106f3b",
    "published_date": "2025-02-11",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2400150，鑫高益医疗设备股份有限公司「磁共振成像系统（Spin MRI）」（国械注准20253060346）经国家重点研发计划优先审批通道，于 2025 年 2 月 7 日审评建议予以注册并于 2 月 11 日送达批准证明文件。",
    "parsed_json": {
      "acceptance_no": "CQZ2400150",
      "reg_no": "国械注准20253060346",
      "review_completed_date": "2025-02-07",
      "approval_date": "2025-02-11"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2200057",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：磁共振成像系统（CQZ2200057）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf",
    "source_sha256": "30c23de374ab1dd2a67f15cddd57c57b3efe90acfb8c702442a1bb668bec5d88",
    "published_date": "2022-08-26",
    "page_count": 11,
    "excerpt_page": "第 4 页 / 第 11 页",
    "excerpt_text": "产品由超导磁体（5T）、梯度功率放大器、梯度线圈、射频功率放大器、射频线圈、检查床、谱仪、配电系统、对讲系统及生理信号门控单元组成；型号规格 uMR Jupiter；适用于体重大于 20 kg 患者的临床 MRI 诊断。该产品属于创新医疗器械（受理号 CQTS2100202），建议准予注册（2022-08-26）。",
    "parsed_json": {
      "acceptance_no": "CQZ2200057",
      "innovation_no": "CQTS2100202",
      "models": [
        "uMR Jupiter"
      ],
      "field_strength": "5.0T",
      "conclusion": "建议准予注册",
      "review_date": "2022-08-26"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2401132",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：神经外科手术导航定位系统（CQZ2401132）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1745732764934057787.pdf",
    "source_sha256": "529644fa159074b357c8c646584d759fea802594c2f6c5a563c8ced4aed0037a",
    "published_date": "2025-04-18",
    "page_count": 11,
    "excerpt_page": "第 4 页 / 第 11 页",
    "excerpt_text": "产品由推车（含机械臂）、附件及工具、神经外科手术计划软件（uIGS CPS，R001）和远程协助软件（uRemote Assistance，R001）组成；型号规格 uIGS Brain 730、uIGS Brain 750；用于 4 岁及以上儿童和成人神经外科手术中手术器械的导航定位。综合评价意见：建议予以注册（2025-04-18）。",
    "parsed_json": {
      "acceptance_no": "CQZ2401132",
      "models": [
        "uIGS Brain 730",
        "uIGS Brain 750"
      ],
      "indication": "4岁及以上儿童和成人神经外科手术中手术器械导航定位",
      "conclusion": "建议予以注册",
      "review_date": "2025-04-18"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2401139",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：磁共振监测半导体激光治疗设备（CQZ2401139）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1761699311784055801.pdf",
    "source_sha256": "4666bee8af19a20696c7d62148c929dc5c35a0a03a591655f7b250787efdca55",
    "published_date": "2025-10-13",
    "page_count": 14,
    "excerpt_page": "第 4 页 / 第 14 页",
    "excerpt_text": "磁共振监测半导体激光治疗设备由主机和配件组成，配合一次性使用激光光纤套件（CQZ2401133）与立体定向手术计划软件（CQZ2401136）用于药物难治性局灶性癫痫患者的局部病灶激光消融治疗。该产品为创新特别审批医疗器械（受理号 CQTS2300366），建议准予注册（2025-10-13）。",
    "parsed_json": {
      "acceptance_no": "CQZ2401139",
      "innovation_no": "CQTS2300366",
      "related_acceptances": [
        "CQZ2401133",
        "CQZ2401136"
      ],
      "conclusion": "建议准予注册",
      "review_date": "2025-10-13"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2401376",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：前列腺癌磁共振图像辅助检测软件（CQZ2401376）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1765243681648031434.pdf",
    "source_sha256": "ced10b3454b25cfd83f452c7166e80982834fca1f7a5098d7d2c316fdeab0322",
    "published_date": "2025-10-29",
    "page_count": 8,
    "excerpt_page": "第 4 页 / 第 8 页",
    "excerpt_text": "型号规格 AI-Rad Companion Prostate MR，发布版本 VA11，功能模块包括确认模块、设置模块（含基于深度学习的前列腺配置），用于未治疗 40 岁及以上成人患者疑似前列腺腺癌病变辅助检测。该产品属于创新医疗器械（CQTS2300223），建议予以注册（2025-10-29）。",
    "parsed_json": {
      "acceptance_no": "CQZ2401376",
      "innovation_no": "CQTS2300223",
      "model_spec": "AI-Rad Companion Prostate MR VA11",
      "conclusion": "建议予以注册",
      "review_date": "2025-10-29"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2600324",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：植入式脑机接口手部运动功能代偿系统（CQZ2600324）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1775031381651060289.pdf",
    "source_sha256": "d4c08e03fd8f28a6d733834123b462a42897d0e84033398ae68a3fee03feab2a",
    "published_date": "2026-03-09",
    "page_count": 17,
    "excerpt_page": "第 4 页 / 第 17 页",
    "excerpt_text": "由脑机接口植入体、植入式脑电电极套件、脑电信号收发器、气动手套设备、脑电解码软件（1.0）等组成，适用于 18–60 岁 C2–C6 颈段脊髓损伤 A–C 级四肢瘫患者手部抓握功能代偿。创新编号 CQTS2400209，建议予以注册，并要求上市后随访不少于 2 年（2026-03-09）。",
    "parsed_json": {
      "acceptance_no": "CQZ2600324",
      "innovation_no": "CQTS2400209",
      "post_market_followup_years": 2,
      "conclusion": "建议予以注册",
      "review_date": "2026-03-09"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2301813",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：经导管人工主动脉瓣膜系统（CQZ2301813）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1739166806951006084.pdf",
    "source_sha256": "e6174e27fa2ca746150ac4f0d6ba410112c6851be045cef999a6b9f961b25e7c",
    "published_date": "2025-01-24",
    "page_count": 18,
    "excerpt_page": "第 4 页 / 第 18 页",
    "excerpt_text": "由瓣膜（JS/TAVI-23 至 33）和经心尖瓣膜输送系统（JS/TAPSS-25/27）组成，适用于不适合常规外科手术置换、年龄≥70 岁的重度主动脉瓣反流或合并狭窄患者。该产品属按照《医疗器械优先审批程序》审批项目，建议准予注册（2025-01-24）。",
    "parsed_json": {
      "acceptance_no": "CQZ2301813",
      "channel": "priority",
      "models": [
        "JS/TAVI-23",
        "JS/TAVI-25",
        "JS/TAVI-27",
        "JS/TAVI-29",
        "JS/TAVI-31",
        "JS/TAVI-33"
      ],
      "conclusion": "建议准予注册",
      "review_date": "2025-01-24"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pdf:CQZ2502370",
    "doc_type": "cmde_review_report_pdf",
    "title": "医疗器械产品注册技术审评报告：全自动PCR分析系统（CQZ2502370）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/directory/web/cmde/images/1795402178488013768.pdf",
    "source_sha256": "cb2851ac8b25d6f99462f5858e51c13bba9d5265b6aa101ace6ac3f77e5d5898",
    "published_date": "2026-07-16",
    "page_count": 10,
    "excerpt_page": "第 4 页 / 第 10 页",
    "excerpt_text": "由控制模块、主机（4 个独立检测模块）和软件（V1）组成，型号 FlashDx sSPRT 4T/8T/12T/4S/8S/12S，基于实时荧光 PCR 检测原理与配套试剂联用，用于人体样本病原体核酸定性、定量检测。经综合评价认为临床获益大于风险。",
    "parsed_json": {
      "acceptance_no": "CQZ2502370",
      "channel": "priority",
      "models": [
        "FlashDx sSPRT 4T",
        "FlashDx sSPRT 8T",
        "FlashDx sSPRT 12T",
        "FlashDx sSPRT 4S",
        "FlashDx sSPRT 8S",
        "FlashDx sSPRT 12S"
      ],
      "conclusion": "获益大于风险"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  }
];

export const REG_SEED_SPECIAL_REVIEWS: readonly RegSpecialReview[] = [
  {
    "id": "innov:2026-19-tingsheng",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2026年第19号",
    "product_name": "心脏内超声成像系统",
    "product_category": "医学影像",
    "applicant_name": "江苏霆升科技有限公司",
    "enterprise_slug": null,
    "region": "江苏",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-20",
    "review_stage": "publicized",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "实时三维心腔内超声成像（4D ICE）导管与主机系统，拟同意进入创新特别审查程序（公示期 2026-11-20 至 12-04）",
    "primary_doc_id": "doc:cmde-pub:innov-2026-19",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2026-19-chuangxin",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2026年第19号",
    "product_name": "三分支弓部介入覆膜支架系统",
    "product_category": "心血管植介入",
    "applicant_name": "杭州创心医学科技有限公司",
    "enterprise_slug": null,
    "region": "浙江",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-20",
    "review_stage": "publicized",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "主动脉弓部三分支一体化介入覆膜支架结构，拟同意进入创新特别审查程序（公示期 2026-11-20 至 12-04）",
    "primary_doc_id": "doc:cmde-pub:innov-2026-19",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2026-18-microport-neuro",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2026年第18号",
    "product_name": "自膨式动脉瘤瘤内栓塞器",
    "product_category": "神经介入",
    "applicant_name": "微创神通医疗科技（上海）有限公司",
    "enterprise_slug": null,
    "region": "上海",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-09",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "双层网状构型瘤内血流调控设计，面向复杂宽颈与分叉部颅内动脉瘤，已完成第 18 号公示并进入创新审评通道",
    "primary_doc_id": "doc:cmde-pub:innov-2026-18",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2026-18-dishi",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2026年第18号",
    "product_name": "显微外科手术系统",
    "product_category": "手术机器人",
    "applicant_name": "杭州迪视医疗生物科技有限公司",
    "enterprise_slug": null,
    "region": "浙江",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-09",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "微米级主从控制与高精度滤抖超显微外科手术机器人，已完成第 18 号公示并进入创新审评通道",
    "primary_doc_id": "doc:cmde-pub:innov-2026-18",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2026-01-ge-tj",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2026年第1号",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "通用电气医疗系统（天津）有限公司",
    "enterprise_slug": null,
    "region": "天津",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-01-06",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "非对称超高梯度头部磁共振成像平台（300 mT/m 梯度场强），已进入创新医疗器械特别审查程序",
    "primary_doc_id": "doc:cmde-pub:innov-2026-01",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2025-08-mindray",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-029",
    "acceptance_or_batch_no": "2025年第8号",
    "product_name": "麻醉系统",
    "product_category": "生命支持",
    "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
    "enterprise_slug": "mindray",
    "region": "广东",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-09-05",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "面向围术期精准调控的自主创新麻醉系统，已完成 2025 年第 8 号创新特别审查公示并进入审评阶段",
    "primary_doc_id": "doc:cmde-pub:innov-2025-08",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2026-CQZ2600324",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2600324",
    "product_name": "植入式脑机接口手部运动功能代偿系统",
    "product_category": "脑机接口与神经调控",
    "applicant_name": "博睿康医疗科技（上海）有限公司",
    "enterprise_slug": null,
    "region": "上海",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-08-12",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-03-13",
    "reg_no": "国械注准20263120537",
    "reason_or_highlight": "采用硬脑膜外微创植入与无线供能通信技术（CQTS2400209），驱动气动手套辅助颈段脊髓损伤患者手部抓握功能代偿",
    "primary_doc_id": "doc:nmpa:2026-03-13-boruikang-bci",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2600324",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2025-CQZ2401376",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2401376",
    "product_name": "前列腺癌磁共振图像辅助检测软件",
    "product_category": "人工智能医用软件",
    "applicant_name": "上海西门子医疗器械有限公司",
    "enterprise_slug": null,
    "region": "上海",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-08-25",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-11-05",
    "reg_no": "国械注准20253212197",
    "reason_or_highlight": "基于深度学习的前列腺磁共振辅助检测软件（AI-Rad Companion Prostate MR VA11，CQTS2300223）",
    "primary_doc_id": "doc:nmpa:2025-11-05-siemens-prostate",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2401376",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2025-CQZ2401139",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2401139",
    "product_name": "磁共振监测半导体激光治疗设备",
    "product_category": "神经介入与激光治疗",
    "applicant_name": "杭州佳量医疗科技有限公司",
    "enterprise_slug": null,
    "region": "浙江",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-11-10",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-10-13",
    "reg_no": "国械注准20253012081",
    "reason_or_highlight": "结合磁共振实时温度成像监控的激光间质热疗（LITT）设备（CQTS2300366），用于药物难治性局灶性癫痫微创治疗",
    "primary_doc_id": "doc:nmpa:2025-10-29-genlight-litt",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2401139",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2025-CQZ2401132",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2401132",
    "product_name": "神经外科手术导航定位系统",
    "product_category": "手术机器人",
    "applicant_name": "武汉联影智融医疗科技有限公司",
    "enterprise_slug": null,
    "region": "湖北",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-06-18",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-04-18",
    "reg_no": "国械注准20253010802",
    "reason_or_highlight": "uIGS Brain 730/750 神经外科导航定位系统，融合 CT/MRI 影像配准与机械臂精准定位，覆盖 4 岁及以上神经外科手术",
    "primary_doc_id": "doc:nmpa:2025-04-22-uigs-brain",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2401132",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2024-mindray-pai-us",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "国械注准20243062383",
    "product_name": "超声诊断系统（超声+光声双模态）",
    "product_category": "医学影像",
    "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
    "enterprise_slug": "mindray",
    "region": "广东",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-09-20",
    "review_stage": "approved",
    "approval_year": 2024,
    "approval_date": "2024-11-27",
    "reg_no": "国械注准20243062383",
    "reason_or_highlight": "国内首个融合超声结构成像与近红外光声血氧功能成像的双模态超声诊断系统",
    "primary_doc_id": "doc:nmpa:2024-11-27-mindray-pai",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2023-zhongkejihua-mri",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "国械注准20233061160",
    "product_name": "磁共振成像系统（肺部氙核多核成像）",
    "product_category": "医学影像",
    "applicant_name": "武汉中科极化医疗科技有限公司",
    "enterprise_slug": null,
    "region": "湖北",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-07-12",
    "review_stage": "approved",
    "approval_year": 2023,
    "approval_date": "2023-08-16",
    "reg_no": "国械注准20233061160",
    "reason_or_highlight": "我国首款用于肺部气体成像的多核磁共振成像系统，联用超极化氙气体实现无创肺部通气与气血交换定量可视化",
    "primary_doc_id": "doc:nmpa:2023-08-16-zhongkejihua",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2022-sonoscape-ivus",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "国械注准20223061658",
    "product_name": "血管内超声诊断设备",
    "product_category": "医学影像",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-02-18",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-12-15",
    "reg_no": "国械注准20223061658",
    "reason_or_highlight": "自主研发高频冠状动脉血管内超声诊断主机，与一次性使用血管内超声诊断导管配套用于冠脉病变影像评价",
    "primary_doc_id": "doc:nmpa:2022-12-15-sonoscape-ivus",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2022-CQZ2200057",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2200057",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "region": "上海",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-03-15",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-08-31",
    "reg_no": "国械注准20223061141",
    "reason_or_highlight": "全球首款 5.0T 全身临床超导磁共振成像系统（uMR Jupiter，CQTS2100202），多通道均匀射频并行发射控制",
    "primary_doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2200057",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "innov:2022-toumai-mt1000",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "国械注准20223010108",
    "product_name": "腹腔内窥镜手术系统",
    "product_category": "手术机器人",
    "applicant_name": "上海微创医疗机器人（集团）股份有限公司",
    "enterprise_slug": "microport",
    "region": "上海",
    "apply_year": 2021,
    "apply_or_publicity_date": "2021-01-22",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-01-27",
    "reg_no": "国械注准20223010108",
    "reason_or_highlight": "首款获批上市的国产四臂腔镜手术机器人（图迈 MT-1000），具备完整主从遥操作与立体三维内窥镜成像能力",
    "primary_doc_id": "doc:nmpa:2022-01-27-toumai",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CSZ2600358",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CSZ2600358",
    "product_name": "登革病毒NS1/基孔肯雅病毒抗原检测试剂盒（胶体金法）",
    "product_category": "体外诊断",
    "applicant_name": "江苏美克医学技术有限公司",
    "enterprise_slug": null,
    "region": "江苏",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-20",
    "review_stage": "publicized",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入国家重点研发计划的医疗器械（2026年第26号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-26",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2601913",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2601913",
    "product_name": "等离子体治疗仪",
    "product_category": "有源手术与治疗设备",
    "applicant_name": "烟台海灵健康科技有限公司",
    "enterprise_slug": null,
    "region": "山东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-16",
    "review_stage": "publicized",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入国家重点研发计划的医疗器械（2026年第25号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-25",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CSZ2600353",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CSZ2600353",
    "product_name": "念珠菌核酸检测试剂盒（荧光PCR法）",
    "product_category": "体外诊断",
    "applicant_name": "丹娜（天津）生物科技股份有限公司",
    "enterprise_slug": null,
    "region": "天津",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-16",
    "review_stage": "publicized",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入国家科技重大专项的医疗器械（2026年第25号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-25",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:JSZ2600047",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "JSZ2600047",
    "product_name": "PTEN (SP218) 抗体试剂（免疫组织化学法）",
    "product_category": "体外诊断",
    "applicant_name": "文塔纳医疗系统公司（Ventana Medical Systems, Inc.）",
    "enterprise_slug": null,
    "region": "进口（美国）",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-11-09",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "临床急需，且在我国尚无同品种产品获准注册的医疗器械（2026年第24号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-24",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:JQZ2600273",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "JQZ2600273",
    "product_name": "上睑下垂矫正系统",
    "product_category": "眼科与植入器械",
    "applicant_name": "法国手术器械股份有限公司（FCI）",
    "enterprise_slug": null,
    "region": "进口（法国）",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-10-19",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "临床急需，且在我国尚无同品种产品获准注册的医疗器械（2026年第23号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-23",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2601718",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2601718",
    "product_name": "可降解子宫内膜修复膜",
    "product_category": "生物材料与修复器械",
    "applicant_name": "诺一迈尔（山东）医学科技有限公司",
    "enterprise_slug": null,
    "region": "山东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-10-13",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入国家重点研发计划的医疗器械（2026年第22号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-22",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CSZ2600278",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CSZ2600278",
    "product_name": "人循环肿瘤DNA多基因突变联合检测试剂盒（可逆末端终止测序法）",
    "product_category": "体外诊断",
    "applicant_name": "广州燃石医学检验所有限公司",
    "enterprise_slug": null,
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-09-24",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "诊断或者治疗恶性肿瘤，且具有明显临床优势的医疗器械（2026年第20号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-20",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2601445",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2601445",
    "product_name": "一次性使用膜式氧合器套包",
    "product_category": "生命支持",
    "applicant_name": "航天新长征医疗器械（北京）有限公司",
    "enterprise_slug": null,
    "region": "北京",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-08-28",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入《优先审批高端医疗器械目录（2025版）》的医疗器械（ECMO 膜式氧合器套包，2026年第18号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-18",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:JQZ2600218",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "JQZ2600218",
    "product_name": "青光眼引流装置",
    "product_category": "眼科与植入器械",
    "applicant_name": "Glaukos Corporation",
    "enterprise_slug": null,
    "region": "进口（美国）",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-07-29",
    "review_stage": "under_review",
    "approval_year": null,
    "approval_date": null,
    "reg_no": null,
    "reason_or_highlight": "列入《优先审批高端医疗器械目录（2025版）》的医疗器械（2026年第16号公示）",
    "primary_doc_id": "doc:cmde-pub:priority-2026-16",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2502370",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2502370",
    "product_name": "全自动PCR分析系统",
    "product_category": "体外诊断",
    "applicant_name": "深圳闪量科技有限公司",
    "enterprise_slug": null,
    "region": "广东",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-12-25",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-07-16",
    "reg_no": "国械注准20263221455",
    "reason_or_highlight": "列入国家重点研发计划的医疗器械（2025年第14号优先审批公示，已获批注册并公开 10 页技术审评报告）",
    "primary_doc_id": "doc:nmpa:2026-07-21-flashdx",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2502370",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2400150",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2400150",
    "product_name": "磁共振成像系统（Spin MRI）",
    "product_category": "医学影像",
    "applicant_name": "鑫高益医疗设备股份有限公司",
    "enterprise_slug": null,
    "region": "浙江",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-03-18",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-02-11",
    "reg_no": "国械注准20253060346",
    "reason_or_highlight": "列入国家重点研发计划的医疗器械（多体位无液氦磁共振系统，2025-02-07 审评建议予以注册）",
    "primary_doc_id": "doc:nmpa:2025-02-11-spin-mri",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "id": "priority:CQZ2301813",
    "channel_type": "priority",
    "v3_seq": "03",
    "indicator_id": "REG-025",
    "acceptance_or_batch_no": "CQZ2301813",
    "product_name": "经导管人工主动脉瓣膜系统",
    "product_category": "心血管植介入",
    "applicant_name": "宁波健世科技股份有限公司",
    "enterprise_slug": null,
    "region": "浙江",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-10-20",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-01-26",
    "reg_no": "国械注准20253130269",
    "reason_or_highlight": "临床急需，且在我国尚无同品种产品获准注册的医疗器械（心脏瓣膜优先审批获批并公开 18 页技术审评报告）",
    "primary_doc_id": "doc:nmpa:2025-01-26-kenvalve",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2301813",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  }
];

export const REG_SEED_MRI_UDI: readonly RegUdiItem[] = [
  {
    "udi_di": "06971576830336",
    "issuing_agency": "GS1",
    "reg_no": "国械注准20223061141",
    "product_name": "磁共振成像系统",
    "model_spec": "uMR Jupiter",
    "package_level": "最小销售单元（主机成套系统，1 套）",
    "enterprise_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "model_slug": "umr-jupiter",
    "category_code": "06-09-03",
    "category_label": "磁共振成像系统",
    "publish_date": "2022-09-20",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "udi_di": "06971576830268",
    "issuing_agency": "GS1",
    "reg_no": "国械注准20213060700",
    "product_name": "磁共振成像系统",
    "model_spec": "uMR 880",
    "package_level": "最小销售单元（主机成套系统，1 套）",
    "enterprise_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "model_slug": "umr-880",
    "category_code": "06-09-03",
    "category_label": "磁共振成像系统",
    "publish_date": "2022-04-15",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "udi_di": "06938964322125",
    "issuing_agency": "GS1",
    "reg_no": "国械注准20223060064",
    "product_name": "磁共振成像系统",
    "model_spec": "i_Vision 1.5T",
    "package_level": "最小销售单元（主机成套系统，1 套）",
    "enterprise_name": "北京万东医疗科技股份有限公司",
    "enterprise_slug": "wandong",
    "model_slug": null,
    "category_code": "06-09-03",
    "category_label": "磁共振成像系统",
    "publish_date": "2022-04-06",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0693896432212520220406041817371",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "udi_di": "06970167442248",
    "issuing_agency": "GS1",
    "reg_no": "国械注准20253062737",
    "product_name": "磁共振成像系统",
    "model_spec": "NeuMR Luna",
    "package_level": "最小销售单元（主机成套系统，1 套）",
    "enterprise_name": "东软医疗系统股份有限公司",
    "enterprise_slug": null,
    "model_slug": null,
    "category_code": "06-09-03",
    "category_label": "磁共振成像系统",
    "publish_date": "2026-01-08",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697016744224820260107095019815",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "udi_di": "04056869039176",
    "issuing_agency": "GS1",
    "reg_no": "国械注进20193060345",
    "product_name": "磁共振成像系统",
    "model_spec": "MAGNETOM Vida",
    "package_level": "最小销售单元（主机成套系统，1 套）",
    "enterprise_name": "西门子医疗有限公司 Siemens Healthcare GmbH",
    "enterprise_slug": null,
    "model_slug": null,
    "category_code": "06-09-03",
    "category_label": "磁共振成像系统",
    "publish_date": "2022-05-27",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=04056869039176202108241010505",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  }
];
