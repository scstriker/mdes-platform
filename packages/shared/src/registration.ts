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
  "nmpa_reg_cert",
] as const;
export type RegDocType = (typeof REG_DOC_TYPES)[number];

export const REG_SOURCE_ORGS = ["CMDE", "NMPA", "NMPA-UDID"] as const;
export type RegSourceOrg = (typeof REG_SOURCE_ORGS)[number];

export const REG_CHANNEL_TYPES = ["innovation", "priority", "regular"] as const;
export type RegChannelType = (typeof REG_CHANNEL_TYPES)[number];

export const REG_V3_SEQS = ["01", "02", "03"] as const;
export type RegV3Seq = (typeof REG_V3_SEQS)[number];

export const REG_INDICATOR_IDS = ["REG-012", "REG-013", "INN-029", "INN-030", "REG-025"] as const;
export type RegIndicatorId = (typeof REG_INDICATOR_IDS)[number];

export const REG_REVIEW_STAGES = ["publicized", "under_review", "approved", "withdrawn"] as const;
export type RegReviewStage = (typeof REG_REVIEW_STAGES)[number];

export const REG_SEARCH_ENTRY_KINDS = ["innovation", "priority", "regular", "udi"] as const;
export type RegSearchEntryKind = (typeof REG_SEARCH_ENTRY_KINDS)[number];

export interface RegProductImage {
  url: string;
  caption: string;
  source_label: string;
  source_url?: string;
  model_spec?: string;
}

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
  "当前收录国家药监局及器审中心代表性注册审批解析样本（常规 25 项、创新 15 项、优先 12 项），公示/审评在途与正式获批分开统计，不代表全国全量注册证总数。";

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
  product_image?: RegProductImage | null;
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
  publicized?: number;
  under_review?: number;
  approved?: number;
  withdrawn?: number;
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
  publicized?: number;
  under_review?: number;
  withdrawn?: number;
}

export interface RegChannelSummary {
  total: number;
  by_stage: RegStageCounts;
  with_review_report: number;
  unique_applicants: number;
  domestic_count: number;
  import_count: number;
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
  all: RegChannelSummary;
  innovation: RegChannelSummary;
  priority: RegChannelSummary;
  regular: RegChannelSummary;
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
  const expectedSeq: RegV3Seq =
    channel_type === "regular" ? "01" : channel_type === "innovation" ? "02" : "03";
  if (rawSeq !== "01" && rawSeq !== "02" && rawSeq !== "03") {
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
  const validRegularIndicator =
    channel_type === "regular" && (rawIndicator === "REG-012" || rawIndicator === "REG-013");
  const expectedIndicator: RegIndicatorId =
    channel_type === "regular"
      ? rawIndicator === "REG-013"
        ? "REG-013"
        : "REG-012"
      : channel_type === "priority"
        ? "REG-025"
        : review_stage === "approved"
          ? "INN-030"
          : "INN-029";
  if (!(REG_INDICATOR_IDS as readonly string[]).includes(String(rawIndicator))) {
    errors.push({ field: "indicator_id", reason: `invalid indicator_id: ${String(rawIndicator ?? "")}` });
  } else if (channelValid && stageValid && !validRegularIndicator && rawIndicator !== expectedIndicator) {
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

function isImportReview(review: Pick<RegSpecialReview, "region" | "indicator_id" | "reg_no">): boolean {
  if (review.region.trim().startsWith("进口")) return true;
  if (review.indicator_id === "REG-013") return true;
  if (review.reg_no) {
    const normalized = normalizeRegNo(review.reg_no);
    if (normalized.ok && normalized.originType === "IMPORT") return true;
  }
  return false;
}

function summarizeChannelReviews(reviews: readonly RegSpecialReview[]): RegChannelSummary {
  const by_stage: RegStageCounts = {
    publicized: 0,
    under_review: 0,
    approved: 0,
    withdrawn: 0,
  };
  let with_review_report = 0;
  let domestic_count = 0;
  let import_count = 0;
  const applicantSet = new Set<string>();
  const applyYearMap = new Map<number, RegYearCount>();
  const approvalYearMap = new Map<number, RegYearCount>();
  const categoryMap = new Map<string, RegCategoryStageCount>();
  const regionMap = new Map<string, RegRegionStageCount>();

  for (const r of reviews) {
    by_stage[r.review_stage] += 1;
    if (r.review_report_doc_id) {
      with_review_report += 1;
    }

    const applicantKey = r.applicant_name.trim();
    if (applicantKey) {
      applicantSet.add(applicantKey);
    }

    if (isImportReview(r)) {
      import_count += 1;
    } else {
      domestic_count += 1;
    }

    let applyEntry = applyYearMap.get(r.apply_year);
    if (!applyEntry) {
      applyEntry = {
        year: r.apply_year,
        count: 0,
        publicized: 0,
        under_review: 0,
        approved: 0,
        withdrawn: 0,
      };
      applyYearMap.set(r.apply_year, applyEntry);
    }
    applyEntry.count += 1;
    applyEntry[r.review_stage] = (applyEntry[r.review_stage] ?? 0) + 1;

    // 严格隔离阶段口径：仅 review_stage === 'approved' 且 approval_year 非空时计入获批年度
    if (r.review_stage === "approved" && r.approval_year !== null) {
      let approvalEntry = approvalYearMap.get(r.approval_year);
      if (!approvalEntry) {
        approvalEntry = {
          year: r.approval_year,
          count: 0,
          publicized: 0,
          under_review: 0,
          approved: 0,
          withdrawn: 0,
        };
        approvalYearMap.set(r.approval_year, approvalEntry);
      }
      approvalEntry.count += 1;
      approvalEntry.approved = (approvalEntry.approved ?? 0) + 1;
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
      reg = {
        region: regionKey,
        total: 0,
        approved: 0,
        publicized: 0,
        under_review: 0,
        withdrawn: 0,
      };
      regionMap.set(regionKey, reg);
    }
    reg.total += 1;
    reg[r.review_stage] = (reg[r.review_stage] ?? 0) + 1;
  }

  return {
    total: reviews.length,
    by_stage,
    with_review_report,
    unique_applicants: applicantSet.size,
    domestic_count,
    import_count,
    by_apply_year: [...applyYearMap.values()].sort((a, b) => a.year - b.year),
    by_approval_year: [...approvalYearMap.values()].sort((a, b) => a.year - b.year),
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

function parseProductImageCandidate(raw: unknown): RegProductImage | null {
  if (!isPlainObject(raw)) return null;
  const url = typeof raw.url === "string" ? raw.url.trim() : "";
  const caption = typeof raw.caption === "string" ? raw.caption.trim() : "";
  const source_label = typeof raw.source_label === "string" ? raw.source_label.trim() : "";
  if (!url || !caption || !source_label) return null;
  const source_url =
    typeof raw.source_url === "string" && raw.source_url.trim().length > 0 ? raw.source_url.trim() : undefined;
  const model_spec =
    typeof raw.model_spec === "string" && raw.model_spec.trim().length > 0 ? raw.model_spec.trim() : undefined;
  return {
    url,
    caption,
    source_label,
    ...(source_url ? { source_url } : {}),
    ...(model_spec ? { model_spec } : {}),
  };
}

/**
 * 从主原件或审评报告的 parsed_json 中提取经过核验的产品真实图片元数据（无真源图片则返回 null）。
 */
export function extractProductImageFromDocs(
  itemId: string,
  primaryDoc?: Pick<RegSourceDocument, "parsed_json"> | null,
  reviewReportDoc?: Pick<RegSourceDocument, "parsed_json"> | null,
): RegProductImage | null {
  const candidates: unknown[] = [];
  if (reviewReportDoc && isPlainObject(reviewReportDoc.parsed_json)) {
    candidates.push(reviewReportDoc.parsed_json.product_image);
  }
  if (primaryDoc && isPlainObject(primaryDoc.parsed_json)) {
    if (isPlainObject(primaryDoc.parsed_json.product_images)) {
      candidates.push(primaryDoc.parsed_json.product_images[itemId]);
    }
    candidates.push(primaryDoc.parsed_json.product_image);
  }
  for (const cand of candidates) {
    const parsed = parseProductImageCandidate(cand);
    if (parsed) return parsed;
  }
  return null;
}

/**
 * 判断官方原件 URL 是否仅为官网栏目列表页/首页（如 /index.html、/index_11.html），用于前端诚实降级链接文案。
 */
export function isRegListOrColumnUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    const p = parsed.pathname || "/";
    if (p === "/" || /\/index(?:_\d+)?\.html?$/i.test(p)) {
      return true;
    }
    return false;
  } catch {
    return /\/index(?:_\d+)?\.html?(?:[?#]|$)/i.test(trimmed);
  }
}

/**
 * 聚合 01 常规注册、02 创新审批、03 优先审批与 05 磁共振 UDI 的实时统计（与 GET /api/registrations/summary 响应契约一致）。
 * 严格分离四类审评阶段，仅对已获批项统计获批年度。
 */
export function computeReviewStageStats(
  reviews: readonly RegSpecialReview[],
  udiItems: readonly RegUdiItem[] = [],
): RegSummaryResponse {
  const innovationReviews = reviews.filter((r) => r.channel_type === "innovation");
  const priorityReviews = reviews.filter((r) => r.channel_type === "priority");
  const regularReviews = reviews.filter((r) => r.channel_type === "regular");

  const distinctReportIds = new Set<string>();
  for (const r of reviews) {
    if (r.review_report_doc_id) {
      distinctReportIds.add(r.review_report_doc_id);
    }
  }

  return {
    scope_notice: REG_SCOPE_NOTICE,
    all: summarizeChannelReviews(reviews),
    innovation: summarizeChannelReviews(innovationReviews),
    priority: summarizeChannelReviews(priorityReviews),
    regular: summarizeChannelReviews(regularReviews),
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
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html",
    "source_sha256": "78a15d10db9e181c988d43c4271838a6f4b4ac11afcfe9eb161363d628d8d716",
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
      ],
      "product_images": {
        "innov:2026-19-tingsheng": {
          "url": "/images/products/innov-tingsheng-4d-ice.png",
          "caption": "霆升科技 TINGSN 4D ICE 心脏内超声成像系统实时三维容积成像与多平面切面界面",
          "source_label": "霆升科技官方临床研究发布（新浪财经转载）",
          "source_url": "https://finance.sina.com.cn/roll/2025-04-30/doc-ineuxwey7106422.shtml",
          "model_spec": "TINGSN 4D ICE"
        }
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2026-18",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2026年第18号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html",
    "source_sha256": "07a05be0a781f2e22db985e96b13f046578f7551d5b092838f59c1d61d18f11e",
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
      ],
      "product_images": {
        "innov:2026-18-dishi": {
          "url": "/images/products/innov-dishi-microsurgery.jpg",
          "caption": "迪视医疗 迪视灵锋 超显微外科手术机器人系统与超微吻合可视化操作台",
          "source_label": "杭州市上城区融媒体报道",
          "source_url": "https://www.hzsc.com.cn/content/content_9896560.html",
          "model_spec": "迪视灵锋"
        }
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2026-01",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2026年第1号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html",
    "source_sha256": "f6236eed2e66367ef94b04c8cafe4d53fe2e45056d0796a35d1bdfb8cc2edb20",
    "published_date": "2026-01-06",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "公示期 2026 年 1 月 6 日至 1 月 20 日，拟同意通用电气医疗系统（天津）有限公司申报的「磁共振成像系统」进入创新医疗器械特别审查程序。",
    "parsed_json": {
      "batch_no": "2026年第1号",
      "publicity_window": "2026-01-06 至 2026-01-20",
      "applicant": "通用电气医疗系统（天津）有限公司",
      "product_name": "磁共振成像系统",
      "product_image": {
        "url": "/images/products/innov-ge-signa-magnus.jpg",
        "caption": "GE 医疗 SIGNA MAGNUS 非对称超高梯度（300 mT/m）头部磁共振成像系统",
        "source_label": "GE HealthCare 官网产品页",
        "source_url": "https://www.gehealthcare.com/en-us/products/magnetic-resonance-imaging/3t-mri-scanners/signa-magnus-head-only-mri-scanner",
        "model_spec": "SIGNA MAGNUS"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  {
    "doc_id": "doc:cmde-pub:innov-2025-08",
    "doc_type": "cmde_publicity",
    "title": "创新医疗器械特别审查申请审查结果公示（2025年第8号）",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html",
    "source_sha256": "30bf8a5f34a9e59a2cd4511f8fd611a91986250c1f5a099ddc44f6e958ab105c",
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
    "source_url": "https://www.ccfdie.org/zryyxxw/ylqx/jgdt/webinfo/2022/09/1653725132413318.htm",
    "source_sha256": "c18dbd59370466134b00cf2c28e95940b1d6701f600d5e31a13f2fe7ab16d047",
    "published_date": "2022-08-31",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准上海联影医疗科技股份有限公司生产的「磁共振成像系统」（国械注准20223061141）创新产品注册申请。该产品采用全身临床 5.0T 超导磁体与多通道射频并行发射控制，首次在超高场磁共振系统中将全身体激发线圈应用于临床扫描。",
    "parsed_json": {
      "reg_no": "国械注准20223061141",
      "model_spec": "uMR Jupiter",
      "field_strength": "5.0T",
      "approval_date": "2022-08-31",
      "nmpa_compiled_list_url": "https://www.nmpa.gov.cn/directory/web/nmpa/images/1796191760538007332.docx",
      "product_image": {
        "url": "/images/products/innov-umr-jupiter.png",
        "caption": "联影医疗 uMR Jupiter 5.0T 全身临床超导磁共振成像系统",
        "source_label": "联影医疗官网产品页",
        "source_url": "https://global.united-imaging.com/en/product-service/products/mr/umr-jupiter",
        "model_spec": "uMR Jupiter 5.0T"
      }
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
    "source_sha256": "1e984116956d9f202bbbc4ec386b2c193d3f2268626415f94048e50747fcfe5b",
    "published_date": "2022-01-27",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局经审查，批准上海微创医疗机器人（集团）股份有限公司生产的「腹腔内窥镜手术系统」（图迈 MT-1000，国械注准20223010108）创新产品注册申请，由医生控制台、患者手术平台、图像平台及配套手术器械组成，用于泌尿外科腹腔镜手术操作。",
    "parsed_json": {
      "reg_no": "国械注准20223010108",
      "model_spec": "图迈 MT-1000",
      "approval_date": "2022-01-27",
      "product_image": {
        "url": "/images/products/innov-toumai-mt1000.png",
        "caption": "微创医疗机器人 图迈® Toumai® MT-1000 四臂腔镜手术系统（患者手术平台、图像平台与医生控制台）",
        "source_label": "微创医疗官网产品中心",
        "source_url": "https://www.microport.com.cn/products/yljqrszhyl/wjssxt/185.html",
        "model_spec": "图迈 MT-1000"
      }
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
    "source_sha256": "625142d2ce90ba6e2e90f48f6c2bf8cf7b09d571efa949f4fbf17a692d0eb2a8",
    "published_date": "2022-12-15",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准深圳开立生物医疗科技股份有限公司「血管内超声诊断设备」（国械注准20223061658）注册申请，由主机、导管控制器与打印机组成，与配套一次性使用血管内超声诊断导管联用，用于冠状动脉血管内病变超声成像检查。",
    "parsed_json": {
      "reg_no": "国械注准20223061658",
      "applicant": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2022-12-15",
      "product_image": {
        "url": "/images/products/innov-sonoscape-ivus.png",
        "caption": "开立医疗 V-reader® V10 血管内超声诊断设备（IVUS 主机与影像界面）",
        "source_label": "开立医疗官网产品页",
        "source_url": "https://www.sonoscape.com.cn/products/intravascular-intervention/cardiovascular-intervention/5",
        "model_spec": "V-reader V10"
      }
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
    "source_sha256": "07b8f2f7a22d0a7b315f4648dc5707b112e25fd2ce75f6d3dc4e26e8e1281c00",
    "published_date": "2023-08-16",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准武汉中科极化医疗科技有限公司生产的「磁共振成像系统」（国械注准20233061160）创新产品注册申请。该产品在常规磁共振基础上增加氙核成像功能，与医用氙气体发生器联用，实现无创无辐射的肺部气体通气与交换功能成像。",
    "parsed_json": {
      "reg_no": "国械注准20233061160",
      "applicant": "武汉中科极化医疗科技有限公司",
      "feature": "肺部氙核多核磁共振成像",
      "approval_date": "2023-08-16",
      "product_image": {
        "url": "/images/products/innov-zhongkejihua-mri.jpg",
        "caption": "武汉中科极化 uMR 780(Xe) verImagin 肺部氙核多核磁共振成像系统",
        "source_label": "中国科学院精密测量科学与技术创新研究院官网",
        "source_url": "http://www.apm.cas.cn/ttxw/202310/t20231010_6896351.html",
        "model_spec": "uMR 780(Xe) / verImagin"
      }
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
    "source_sha256": "0fbc9bda97cdc2871be5ebe285821c579f73bf822a4fa924d2c507bf6b5a3df2",
    "published_date": "2024-11-27",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准深圳迈瑞生物医疗电子股份有限公司「超声诊断系统」（国械注准20243062383）创新产品注册申请。该产品为国内首个融合超声和光声成像技术的双模态成像产品，可在一个成像周期内同时显示超声组织结构图像与组织血氧光声图像。",
    "parsed_json": {
      "reg_no": "国械注准20243062383",
      "applicant": "深圳迈瑞生物医疗电子股份有限公司",
      "feature": "超声+光声双模态成像",
      "approval_date": "2024-11-27",
      "product_image": {
        "url": "/images/products/innov-mindray-pai-us.png",
        "caption": "迈瑞医疗 Resona Y·盘古 超声+光声双模态超声诊断系统（主机与近红外激光发射单元）",
        "source_label": "迈瑞医疗官网新闻中心",
        "source_url": "https://www.mindray.com/cn/media-center/news/mindray-and-pumch-join-the-wave-of-technology-and-medical-treatment-follow-the-light-of-new-sound",
        "model_spec": "Resona Y·盘古"
      }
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
    "source_sha256": "3566adceee3ab9bd1b09b7bbdfd221dcad51234f62fc89f3762c17e254875df4",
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
      "approval_date": "2025-04-18",
      "product_image": {
        "url": "/images/products/innov-uigs-brain.jpg",
        "caption": "联影智融 uIGS Brain 730/750 神经外科手术导航定位系统（智能机械臂与颅脑手术计划软件界面）",
        "source_label": "联影智融产品公开资料",
        "source_url": "https://www.hanfeiyl.com/news-i28232.html",
        "model_spec": "uIGS Brain 730 / 750"
      }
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
    "source_sha256": "6a1c9001254f8d3b56b19429b8210aa7363679ed0dfb02921d1d4c2645c4f66d",
    "published_date": "2025-10-29",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准杭州佳量医疗科技有限公司「磁共振监测半导体激光治疗设备」（国械注准20253012081，创新受理号 CQTS2300366）注册申请，配合一次性使用激光光纤套件与立体定向手术计划软件，用于药物难治性局灶性癫痫患者的微创激光热消融治疗。",
    "parsed_json": {
      "acceptance_no": "CQZ2401139",
      "innovation_no": "CQTS2300366",
      "reg_no": "国械注准20253012081",
      "review_date": "2025-10-13",
      "product_image": {
        "url": "/images/products/innov-genlight-laserro.jpg",
        "caption": "佳量医疗 LaserRO（AP101）磁共振监测半导体激光治疗设备（LITT 主机、双屏温度监控与脚踏）",
        "source_label": "佳量脑科学（Genlight）官网",
        "source_url": "https://www.genlight.com/zh/",
        "model_spec": "LaserRO AP101"
      }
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
    "source_sha256": "f67d913d11e2e99774838c5455db24b5d387bc27cf0664d198f46bcbe34ee008",
    "published_date": "2025-11-05",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局批准上海西门子医疗器械有限公司「前列腺癌磁共振图像辅助检测软件」（国械注准20253212197，创新受理号 CQTS2300223）注册申请，采用深度学习算法对未治疗 40 岁及以上成人患者前列腺磁共振图像中的疑似前列腺腺癌病变进行辅助检测。",
    "parsed_json": {
      "acceptance_no": "CQZ2401376",
      "innovation_no": "CQTS2300223",
      "reg_no": "国械注准20253212197",
      "approval_date": "2025-11-05",
      "product_image": {
        "url": "/images/products/innov-siemens-prostate-mr.jpg",
        "caption": "西门子医疗 AI-Rad Companion Prostate MR VA11 前列腺癌磁共振图像辅助检测软件界面",
        "source_label": "西门子医疗官网产品页",
        "source_url": "https://www.siemens-healthineers.com/en-us/magnetic-resonance-imaging/clinical-specialities/prostate-mri",
        "model_spec": "AI-Rad Companion Prostate MR VA11"
      }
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
    "source_sha256": "fa9d93cfef2c2f226bd25dd5cb87fb1d176e8f3764751c5c05a718a9b71bb480",
    "published_date": "2026-03-13",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "国家药监局于 2026 年 3 月 13 日批准博睿康医疗科技（上海）有限公司「植入式脑机接口手部运动功能代偿系统」（国械注准20263120537，创新编号 CQTS2400209）注册申请，采用硬脑膜外微创植入与无线供能通信技术，适用于颈段脊髓损伤所致四肢瘫患者手部抓握功能代偿。",
    "parsed_json": {
      "acceptance_no": "CQZ2600324",
      "innovation_no": "CQTS2400209",
      "reg_no": "国械注准20263120537",
      "approval_date": "2026-03-13",
      "product_image": {
        "url": "/images/products/innov-boruikang-neo-bci.png",
        "caption": "博睿康 NEO（NEO-M / NEO-M Pro）硬脑膜外微创植入式脑机接口系统结构与硬币尺寸对比图",
        "source_label": "清华大学官网新闻",
        "source_url": "https://www.tsinghua.edu.cn/info/1175/109595.htm",
        "model_spec": "NEO-M / NEO-M Pro"
      }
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
    "source_sha256": "945dbfb01b64b02201492f7c6c1dfb08638734ddf972b25b9970d2ecca18340a",
    "published_date": "2026-11-09",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JSZ2600047（文塔纳医疗系统公司「PTEN (SP218) 抗体试剂（免疫组织化学法）」）予以优先审批，理由：临床急需，且在我国尚无同品种产品获准注册的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第24号",
      "acceptance_nos": [
        "JSZ2600047"
      ],
      "statutory_ground": "临床急需且我国尚无同品种产品获准注册",
      "product_image": {
        "url": "/images/products/pri-ventana-pten.jpg",
        "caption": "Ventana / Roche VENTANA® PTEN (SP218) 兔单克隆抗体免疫组化检测试剂（RxDx）",
        "source_label": "Roche Diagnostics 官方产品目录",
        "source_url": "https://diagnostics.roche.com/global/en/products/lab/ventana-pten-sp218-rxdx-assay-pid00001312.html",
        "model_spec": "VENTANA PTEN (SP218) RxDx Assay"
      }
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
    "source_sha256": "a13a7de9fd460723ed0ac788574336b6ef012994879ba34428dde6b095ab3ea6",
    "published_date": "2026-10-19",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JQZ2600273（法国手术器械股份有限公司 FCI「上睑下垂矫正系统」）予以优先审批，理由：临床急需，且在我国尚无同品种产品获准注册的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第23号",
      "acceptance_nos": [
        "JQZ2600273"
      ],
      "statutory_ground": "临床急需且我国尚无同品种产品获准注册",
      "product_image": {
        "url": "/images/products/pri-fci-ptosis.jpg",
        "caption": "FCI Ophthalmics 上睑下垂硅胶额肌悬吊矫正系统（Ptosis Sling）",
        "source_label": "FCI Ophthalmics 官方网站产品页",
        "source_url": "https://fci-ophthalmics.com/products/ptosis-sling/",
        "model_spec": "Ptosis Sling Suspension Set"
      }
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
    "source_sha256": "3abfbaab0083b468feb8a8bb83bd023b4b35ffb2bebfff7fb79d7142332e00c8",
    "published_date": "2026-08-28",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 CQZ2601445（航天新长征医疗器械（北京）有限公司「一次性使用膜式氧合器套包」）予以优先审批，理由：列入《优先审批高端医疗器械目录（2025版）》的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第18号",
      "acceptance_nos": [
        "CQZ2601445"
      ],
      "statutory_ground": "优先审批高端医疗器械目录（2025版）",
      "product_image": {
        "url": "/images/products/pri-rocketmedical-ecmo.jpg",
        "caption": "航天新长征（RocketMedical）辉昇-I型体外心肺支持辅助设备及一次性膜式氧合器套包",
        "source_label": "中国运载火箭技术研究院（航天一院）官网产品发布",
        "source_url": "http://www.calt.com/n484/n2661/n2668/c35579/content.html",
        "model_spec": "辉昇-I型 ECMO / 膜式氧合器套包"
      }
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
    "source_sha256": "e217b0e60197ed0a4c51a103874371e8cb373c545fecd2c5bc0b6a451d78a99d",
    "published_date": "2026-07-29",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "拟同意受理号 JQZ2600218（Glaukos Corporation「青光眼引流装置」）予以优先审批，理由：列入《优先审批高端医疗器械目录（2025版）》的医疗器械。",
    "parsed_json": {
      "batch_no": "2026年第16号",
      "acceptance_nos": [
        "JQZ2600218"
      ],
      "statutory_ground": "优先审批高端医疗器械目录（2025版）",
      "product_image": {
        "url": "/images/products/pri-glaukos-istent.png",
        "caption": "Glaukos iStent inject® W 微创青光眼小梁微旁路引流支架系统",
        "source_label": "Glaukos Corporation 官方网站产品页",
        "source_url": "https://www.glaukos.com/glaucoma/products/istent-inject-w/",
        "model_spec": "iStent inject W"
      }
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
    "source_sha256": "4253238e594d2ad05de87a8db0659189b9c2c0c787f7c58af1b51042a953fdec",
    "published_date": "2026-07-21",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2502370，深圳闪量科技有限公司「全自动PCR分析系统」（国械注准20263221455）经优先审批通道（国家重点研发计划，2025年第14号公示）获批上市，批准日期 2026-07-16。",
    "parsed_json": {
      "acceptance_no": "CQZ2502370",
      "reg_no": "国械注准20263221455",
      "approval_date": "2026-07-16",
      "publicity_batch": "2025年第14号",
      "product_image": {
        "url": "/images/products/pri-flashdx-ssprt.jpg",
        "caption": "深圳闪量 FlashDx® sSPRT™ 4T/8T/12T 模块化全自动 PCR 分析系统",
        "source_label": "FlashDx 官方产品手册（MEDICA 2026）",
        "source_url": "https://www.medica.de/vis-content/event-medica2026/exh-medica2026.3069760/MEDICA-2026-FlashDx-Inc.-Product-medica2026.3069760-6gzAONUoRMSHu4fIxSRyAg.pdf",
        "model_spec": "FlashDx sSPRT 4T/8T/12T"
      }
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
    "source_sha256": "3d6d5cb00e964d0ae56b1f7f6db2f84044269622563984f940d79e46a417ad5b",
    "published_date": "2025-01-26",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2301813，宁波健世科技股份有限公司「经导管人工主动脉瓣膜系统」（国械注准20253130269）按照《医疗器械优先审批程序》审评通过并获准注册。",
    "parsed_json": {
      "acceptance_no": "CQZ2301813",
      "reg_no": "国械注准20253130269",
      "approval_date": "2025-01-26",
      "product_image": {
        "url": "/images/products/pri-kenvalve.png",
        "caption": "健世科技 Ken-Valve 经导管人工主动脉瓣膜系统（含一体化定位锚定臂与防瓣周漏裙边）",
        "source_label": "宁波健世科技官网（Ken-Valve 优先审批官方发布）",
        "source_url": "https://www.jenscare.com/new/445.html",
        "model_spec": "Ken-Valve (JS/TAVI-23~33)"
      }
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
    "source_sha256": "c466cea531f7183de32f07994d541bc3293f13f9f9c80d9a084d6fdb81049010",
    "published_date": "2025-02-11",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "受理号 CQZ2400150，鑫高益医疗设备股份有限公司「磁共振成像系统（Spin MRI）」（国械注准20253060346）经国家重点研发计划优先审批通道，于 2025 年 2 月 7 日审评建议予以注册并于 2 月 11 日送达批准证明文件。",
    "parsed_json": {
      "acceptance_no": "CQZ2400150",
      "reg_no": "国械注准20253060346",
      "review_completed_date": "2025-02-07",
      "approval_date": "2025-02-11",
      "product_image": {
        "url": "/images/products/pri-spin-mri.jpg",
        "caption": "鑫高益 Spin MRI 可旋转多体位无液氦超导磁共振成像系统实机图",
        "source_label": "科技日报官方报道（鑫高益/宁波诺丁汉大学联合发布）",
        "source_url": "https://www.stdaily.com/web/gdxw/2025-03/27/content_315784.html",
        "model_spec": "Spin MRI"
      }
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
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20213060700",
    "doc_type": "nmpa_udi_detail",
    "title": "国家药监局医疗器械唯一标识数据库（UDID）：磁共振成像系统 uMR 880",
    "source_org": "NMPA-UDID",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351",
    "source_sha256": "eca591d5034ee75c99ee86f3b2f3ffa23091cdb37fa18e9e70ca25eb5b66a0c5",
    "published_date": "2021-09-05",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海联影医疗科技股份有限公司「磁共振成像系统」（型号规格：uMR 880，注册证编号：国械注准20213060700）于 2021-09-05 获国家药监局常规第三类医疗器械注册批准。3.0T 超高性能科研型大孔径超导磁共振系统，面向神经、体部及心血管高分辨临床诊断与前沿成像研究。",
    "parsed_json": {
      "reg_no": "国械注准20213060700",
      "model_spec": "uMR 880",
      "product_name": "磁共振成像系统",
      "applicant_name": "上海联影医疗科技股份有限公司",
      "approval_date": "2021-09-05",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-umr-880.png",
        "caption": "联影医疗 uMR 880 全身高性能科研型 3.0T 磁共振成像系统",
        "source_label": "联影医疗（United Imaging）官方网站",
        "source_url": "https://global.united-imaging.com/zh-cn/product-service/products/mr/umr-880",
        "model_spec": "uMR 880"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20223060064",
    "doc_type": "nmpa_udi_detail",
    "title": "国家药监局医疗器械唯一标识数据库（UDID）：磁共振成像系统 i_Vision 1.5T",
    "source_org": "NMPA-UDID",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0693896432212520220406041817371",
    "source_sha256": "51ee5d2969ae97ed82930c39bbb225f1fdeef3d0ccd92bd147b682df971cf3ba",
    "published_date": "2022-01-20",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "北京万东医疗科技股份有限公司「磁共振成像系统」（型号规格：i_Vision 1.5T，注册证编号：国械注准20223060064）于 2022-01-20 获国家药监局常规第三类医疗器械注册批准。1.5T 无液氦超导磁共振成像系统，通过制冷机直接传导冷却摆脱对稀缺液氦的依赖，降低医院安装与运维门槛。",
    "parsed_json": {
      "reg_no": "国械注准20223060064",
      "model_spec": "i_Vision 1.5T",
      "product_name": "磁共振成像系统",
      "applicant_name": "北京万东医疗科技股份有限公司",
      "approval_date": "2022-01-20",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-ivision-15t.jpg",
        "caption": "万东医疗 无液氦 i_Vision 1.5T 超导磁共振成像系统（国械注准20223060064）",
        "source_label": "北京万东医疗科技股份有限公司官方网站",
        "source_url": "https://www.wandong.com.cn/list-65-1.html",
        "model_spec": "i_Vision 1.5T"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20253062737",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年1月5日医疗器械批准证明文件送达信息（东软医疗磁共振成像系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20260105162852135.html",
    "source_sha256": "434a4a2dfcee78b251a70fe6c384aaa061b728c961c6d63aeb041f9aed46c1d0",
    "published_date": "2025-12-31",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "东软医疗系统股份有限公司「磁共振成像系统」（型号规格：NeuMR Luna，注册证编号：国械注准20253062737）于 2025-12-31 获国家药监局常规第三类医疗器械注册批准。东软医疗新一代临床超导磁共振平台，面向全身多部位快速扫描与智能化临床影像诊断。",
    "parsed_json": {
      "reg_no": "国械注准20253062737",
      "model_spec": "NeuMR Luna",
      "product_name": "磁共振成像系统",
      "applicant_name": "东软医疗系统股份有限公司",
      "approval_date": "2025-12-31",
      "channel": "regular"
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注进20193060345",
    "doc_type": "nmpa_udi_detail",
    "title": "国家药监局医疗器械唯一标识数据库（UDID）：磁共振成像系统 MAGNETOM Vida",
    "source_org": "NMPA-UDID",
    "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=04056869039176202108241010505",
    "source_sha256": "7d33a2b4de57b95639f81a5ac9142559d7288fe70fbcc57c68b0130593d57a23",
    "published_date": "2019-07-05",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "西门子医疗有限公司 Siemens Healthcare GmbH「磁共振成像系统」（型号规格：MAGNETOM Vida，注册证编号：国械注进20193060345）于 2019-07-05 获国家药监局常规第三类医疗器械注册批准。搭载 BioMatrix 生命矩阵感知技术的 3.0T 70 cm 大孔径进口旗舰磁共振系统，支持自动呼吸感知与自由呼吸腹部成像。",
    "parsed_json": {
      "reg_no": "国械注进20193060345",
      "model_spec": "MAGNETOM Vida",
      "product_name": "磁共振成像系统",
      "applicant_name": "西门子医疗有限公司 Siemens Healthcare GmbH",
      "approval_date": "2019-07-05",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-magnetom-vida.jpg",
        "caption": "西门子医疗 MAGNETOM Vida 3.0T BioMatrix 磁共振成像系统",
        "source_label": "Siemens Healthineers 官方网站",
        "source_url": "https://www.siemens-healthineers.com/en-us/magnetic-resonance-imaging/3t-mri-scanner/magnetom-vida",
        "model_spec": "MAGNETOM Vida"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20243061456",
    "doc_type": "nmpa_reg_cert",
    "title": "2024年8月12日医疗器械批准证明文件送达信息（上海联影 X射线计算机体层摄影设备）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20240812144859181.html",
    "source_sha256": "89d480252eedf11d2b28dad72813df2088dff251602afa257231f1e6d8497798",
    "published_date": "2024-08-09",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海联影医疗科技股份有限公司「X射线计算机体层摄影设备」（型号规格：uCT Orion Extra，注册证编号：国械注准20243061456）于 2024-08-09 获国家药监局常规第三类医疗器械注册批准。常规第三类高端螺旋 CT 系统，用于全身常规及心血管、神经等精细部位 X 射线体层扫描与临床影像诊断。",
    "parsed_json": {
      "reg_no": "国械注准20243061456",
      "model_spec": "uCT Orion Extra",
      "product_name": "X射线计算机体层摄影设备",
      "applicant_name": "上海联影医疗科技股份有限公司",
      "approval_date": "2024-08-09",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-uct-orion.png",
        "caption": "联影医疗 uCT Orion Extra 天启系列 X 射线计算机体层摄影设备",
        "source_label": "联影医疗（United Imaging）官方网站产品页",
        "source_url": "https://global.united-imaging.com/en/product-service/products/ct/uct-orion-extra",
        "model_spec": "uCT Orion Extra"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20223061798",
    "doc_type": "nmpa_reg_cert",
    "title": "国家药监局医疗器械批准证明文件送达信息（深圳迈瑞彩色多普勒超声诊断系统 国械注准20223061798）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20241031131139183.html",
    "source_sha256": "24188c0c904b0ebc53d7b62cb1a8a85d8310a946bf9c4bd7aee641a277d9a9d2",
    "published_date": "2022-12-23",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳迈瑞生物医疗电子股份有限公司「彩色多普勒超声诊断系统」（型号规格：Resona I9 Easi / Resona I9 Nasa，注册证编号：国械注准20223061798）于 2022-12-23 获国家药监局常规第三类医疗器械注册批准。基于域扫描声学架构的全身高端台式彩色多普勒超声系统，支持腹部、妇产、浅表及心血管多科室临床超声成像。",
    "parsed_json": {
      "reg_no": "国械注准20223061798",
      "model_spec": "Resona I9 Easi / Resona I9 Nasa",
      "product_name": "彩色多普勒超声诊断系统",
      "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
      "approval_date": "2022-12-23",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-mindray-resona-i9.jpg",
        "caption": "迈瑞医疗 Resona I9 全新智能高端彩色多普勒超声诊断系统",
        "source_label": "迈瑞医疗（Mindray）官方网站产品页",
        "source_url": "https://www.mindray.com/en/products/ultrasound/general-imaging/resona-i9",
        "model_spec": "Resona I9"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20203080582",
    "doc_type": "nmpa_reg_cert",
    "title": "2020年6月29日医疗器械批准证明文件送达信息（深圳迈瑞自动体外除颤器）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20200629162301753.html",
    "source_sha256": "13f7134dbe529a7796a68bf5f9f64c9bc3531cc9599753f7c3a8356ac7f3b9d3",
    "published_date": "2020-06-19",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳迈瑞生物医疗电子股份有限公司「自动体外除颤器」（型号规格：BeneHeart S1 / S2，注册证编号：国械注准20203080582）于 2020-06-19 获国家药监局常规第三类医疗器械注册批准。国产第三类自动体外除颤器（AED），面向院前与公共场所心脏骤停患者实施快速心律分析与体外电击除颤抢救。",
    "parsed_json": {
      "reg_no": "国械注准20203080582",
      "model_spec": "BeneHeart S1 / S2",
      "product_name": "自动体外除颤器",
      "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
      "approval_date": "2020-06-19",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-mindray-beneheart-s.jpg",
        "caption": "迈瑞医疗 BeneHeart S1 / S2 系列便携式自动体外除颤器（AED）",
        "source_label": "迈瑞医疗（Mindray）中国官方网站 BeneHeart S 系列产品页",
        "source_url": "https://www.mindray.com/cn/products/aed/beneheart-s-series",
        "model_spec": "BeneHeart S1 / S2"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20223130739",
    "doc_type": "nmpa_reg_cert",
    "title": "2022年6月15日医疗器械批准证明文件送达信息（上海微创冠脉雷帕霉素靶向洗脱支架系统）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20220615154818137.html",
    "source_sha256": "202d8b59264eae243f9085bb762eb3805e26cefd5f72faed485e4cc813803e4e",
    "published_date": "2022-06-13",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海微创医疗器械（集团）有限公司「冠脉雷帕霉素靶向洗脱支架系统」（型号规格：Firehawk（直径 2.25–4.0 mm / 长度 13–38 mm），注册证编号：国械注准20223130739）于 2022-06-13 获国家药监局常规第三类医疗器械注册批准。采用钴铬合金微盲槽靶向载药设计的冠脉药物洗脱支架系统，用于经皮冠状动脉介入术（PCI）改善原发冠状动脉狭窄血流。",
    "parsed_json": {
      "reg_no": "国械注准20223130739",
      "model_spec": "Firehawk（直径 2.25–4.0 mm / 长度 13–38 mm）",
      "product_name": "冠脉雷帕霉素靶向洗脱支架系统",
      "applicant_name": "上海微创医疗器械（集团）有限公司",
      "approval_date": "2022-06-13",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-microport-firehawk.webp",
        "caption": "微创医疗 Firehawk® 火鹰冠脉雷帕霉素靶向洗脱支架系统",
        "source_label": "微创医疗（MicroPort）官方网站",
        "source_url": "https://microport.com/healthcare-professional/cardiovascular/percutaneous-coronary-intervention",
        "model_spec": "Firehawk"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注进20203120345",
    "doc_type": "nmpa_reg_cert",
    "title": "国家药监局医疗器械公开信息文件（美敦力植入式心脏起搏器 国械注进20203120345）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/images/1775011667593075478.pdf",
    "source_sha256": "df3b927e94d458532ebbe8f830400b45e5b5adf7b96f6dec98e18d8925b64011",
    "published_date": "2020-07-08",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "美敦力公司 Medtronic Inc.「植入式心脏起搏器」（型号规格：Azure MRI（X2SR01 / X2DR01 / X3SR01 / X3DR01），注册证编号：国械注进20203120345）于 2020-07-08 获国家药监局常规第三类医疗器械注册批准。磁共振环境条件安全（支持 1.5T/3.0T 全身 MRI 扫描）的进口单腔/双腔植入式心脏起搏器，用于心动过缓及传导紊乱节律管理。",
    "parsed_json": {
      "reg_no": "国械注进20203120345",
      "model_spec": "Azure MRI（X2SR01 / X2DR01 / X3SR01 / X3DR01）",
      "product_name": "植入式心脏起搏器",
      "applicant_name": "美敦力公司 Medtronic Inc.",
      "approval_date": "2020-07-08",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-medtronic-azure.png",
        "caption": "美敦力 Azure™ MRI SureScan™ 植入式心脏起搏器（BlueSync 无线远程监测）",
        "source_label": "Medtronic Azure 官方发布配图（ETHealthworld）",
        "source_url": "https://etimg.etb2bimg.com/photo/78549411.cms",
        "model_spec": "Azure MRI SureScan"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20223061555",
    "doc_type": "nmpa_reg_cert",
    "title": "2022年12月08日医疗器械批准证明文件送达信息发布（深圳开立内窥镜用超声诊断设备 EU-10）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20221208155257195.html",
    "published_date": "2022-12-08",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「内窥镜用超声诊断设备」（型号规格：EU-10、EU-10 Pro、EU-25、EU-25 Pro，受理号：CQD2201942，注册证编号：国械注准20223061555）于 2022-12-06 获国家药监局常规第三类医疗器械注册批准，2026-02-03 获准变更注册（CQX2501251），有效期至 2027-12-05，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20223061555",
      "acceptance_no": "CQD2201942",
      "model_spec": "EU-10、EU-10 Pro、EU-25、EU-25 Pro",
      "product_name": "内窥镜用超声诊断设备",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2022-12-06",
      "valid_until": "2027-12-05",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局《2026年02月04日医疗器械批准证明文件送达信息》（变更注册 CQX2501251）",
          "url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260204153441169.html"
        },
        {
          "label": "国家药监局 UDID 官方详情（EU-10 · UDI-DI 06945868607753）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860775320230412060526185"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-eu10.png",
        "caption": "开立医疗 EU-10 内窥镜用超声微探头诊断主机",
        "source_label": "开立医疗（SonoScape）中国官方网站产品页",
        "source_url": "https://www.sonoscape.com.cn/products/endoscopy/endoscopic-ultrasound/55",
        "model_spec": "EU-10"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "7a5d70be37b2517ecc16e1ead5c7bea9f014010329b95200e945859afd477999"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20253220056",
    "doc_type": "nmpa_reg_cert",
    "title": "2025年1月13日医疗器械批准证明文件送达信息（青岛华大智造基因测序仪 DNBSEQ-E25）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20250113144726142.html",
    "source_sha256": "b067137a08771be1bccab3c2cadae102c20923afa3f76afb4208e969e3fde1f2",
    "published_date": "2025-01-10",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "青岛华大智造科技有限责任公司「基因测序仪」（型号规格：DNBSEQ-E25，注册证编号：国械注准20253220056）于 2025-01-10 获国家药监局常规第三类医疗器械注册批准。基于自发光测序生化原理的小型台式临床基因测序仪，适用于人体样本 DNA 测序以辅助疾病及易感性诊断。",
    "parsed_json": {
      "reg_no": "国械注准20253220056",
      "model_spec": "DNBSEQ-E25",
      "product_name": "基因测序仪",
      "applicant_name": "青岛华大智造科技有限责任公司",
      "approval_date": "2025-01-10",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-mgi-dnbseq-e25.png",
        "caption": "华大智造 DNBSEQ-E25 便携式桌面基因测序仪",
        "source_label": "华大智造（MGI Tech）官方网站产品页",
        "source_url": "https://global-mgitech.com/seqall/dnbseq-e25/",
        "model_spec": "DNBSEQ-E25"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20243131260",
    "doc_type": "nmpa_reg_cert",
    "title": "2024年7月15日医疗器械批准证明文件送达信息（北京爱康宜诚膝关节假体组件）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20240715144526187.html",
    "source_sha256": "1465dc2d8bf27387d449c81b6bdb0b53de9f9fd6fd2e5cea5677b201ba09443d",
    "published_date": "2024-07-11",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "北京爱康宜诚医疗器材有限公司「膝关节假体组件」（型号规格：爱康膝关节假体组件系统，注册证编号：国械注准20243131260）于 2024-07-11 获国家药监局常规第三类医疗器械注册批准。国产第三类全膝关节置换植入假体组件，用于退行性骨关节炎及严重膝关节损伤患者的初次及复杂关节功能重建。",
    "parsed_json": {
      "reg_no": "国械注准20243131260",
      "model_spec": "爱康膝关节假体组件系统",
      "product_name": "膝关节假体组件",
      "applicant_name": "北京爱康宜诚医疗器材有限公司",
      "approval_date": "2024-07-11",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-ak-knee.png",
        "caption": "爱康医疗 A3 人工膝关节假体组件系统",
        "source_label": "爱康医疗（AK Medical）官方网站产品页",
        "source_url": "https://www.ak-medical.net/en/product/detail-2082-20012.html",
        "model_spec": "A3 膝关节假体组件"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20243160424",
    "doc_type": "nmpa_reg_cert",
    "title": "2024年3月5日医疗器械批准证明文件送达信息（爱博诺德预装式非球面人工晶状体）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20240305153550137.html",
    "source_sha256": "69567441793dbfd49836a308a3d6e9d1c76cc4c78c66cd78427e5a81e4f4ac38",
    "published_date": "2024-03-04",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "爱博诺德（北京）医疗科技股份有限公司「预装式非球面人工晶状体」（型号规格：A1ULP22 / A1ULP24 / A1ULP28，注册证编号：国械注准20243160424）于 2024-03-04 获国家药监局常规第三类医疗器械注册批准。将疏水性可折叠一件式非球面人工晶状体预装于一次性植入系统，减少白内障术中手动装载污染风险并提升植入一致性。",
    "parsed_json": {
      "reg_no": "国械注准20243160424",
      "model_spec": "A1ULP22 / A1ULP24 / A1ULP28",
      "product_name": "预装式非球面人工晶状体",
      "applicant_name": "爱博诺德（北京）医疗科技股份有限公司",
      "approval_date": "2024-03-04",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-eyebright-iol.png",
        "caption": "爱博诺德（爱博医疗）普诺明® A1ULP 预装式高次非球面人工晶状体系统",
        "source_label": "爱博医疗（Eyebright Medical）官方网站 A1ULP 产品页",
        "source_url": "http://ebmedical.com/en/proc/surgery/pnm/2024-05-08/53.html",
        "model_spec": "A1ULP"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20203050387",
    "doc_type": "nmpa_reg_cert",
    "title": "国家药监局医疗器械批准证明文件送达信息（上海联影医用直线加速器系统 国械注准20203050387）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/directory/web/nmpa/zwfw/sdxx/sdxxylqx/qxpjfb/20241101134418124.html",
    "source_sha256": "309aee79590765ca8df08b9fb57ea27ee216231d0a9fad6ad7b103026f8a9ada",
    "published_date": "2020-04-16",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海联影医疗科技股份有限公司「医用直线加速器系统」（型号规格：uRT-linac 306，注册证编号：国械注准20203050387）于 2020-04-16 获国家药监局常规第三类医疗器械注册批准。国产第三类高能医用电子直线加速器放射治疗系统，面向全身各部位恶性肿瘤的精准调强放疗与影像引导放疗。",
    "parsed_json": {
      "reg_no": "国械注准20203050387",
      "model_spec": "uRT-linac 306",
      "product_name": "医用直线加速器系统",
      "applicant_name": "上海联影医疗科技股份有限公司",
      "approval_date": "2020-04-16",
      "channel": "regular",
      "product_image": {
        "url": "/images/products/reg-urt-linac-306.png",
        "caption": "联影医疗 uRT-linac 306 智能化图像引导医用直线加速器系统",
        "source_label": "联影医疗（United Imaging）官方网站产品页",
        "source_url": "https://global.united-imaging.com/zh-cn/product-service/products/rt/urt-linac-306",
        "model_spec": "uRT-linac 306"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20263062544",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年12月16日医疗器械批准证明文件送达信息（深圳开立超声电子支气管内窥镜 EB-UC5S）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20261216163101177.html",
    "published_date": "2026-12-16",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「超声电子支气管内窥镜」（型号规格：EB-UC5S，受理号：CQZ2502235，注册证编号：国械注准20263062544）于 2026-12-15 获国家药监局常规第三类医疗器械注册批准，有效期至 2031-12-14，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20263062544",
      "acceptance_no": "CQZ2502235",
      "model_spec": "EB-UC5S",
      "product_name": "超声电子支气管内窥镜",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2026-12-15",
      "valid_until": "2031-12-14",
      "cert_status": "有效",
      "channel": "regular"
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "37ad0be658715330262eaf34c3f2629a83f827996ea5528435cccd3cb269e51f"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20263061738",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年08月18日医疗器械批准证明文件送达信息（深圳开立彩色多普勒超声诊断系统 Autra RS 系列）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260818152038180.html",
    "published_date": "2026-08-18",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「彩色多普勒超声诊断系统」（型号规格：Autra RS 等 45 个型号，受理号：CQZ2502046，注册证编号：国械注准20263061738）于 2026-08-17 获国家药监局常规第三类医疗器械注册批准，有效期至 2031-08-16，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20263061738",
      "acceptance_no": "CQZ2502046",
      "model_spec": "Autra RS 等 45 个型号（含 Autra 90 / 85 / 70 / 65 系列）",
      "product_name": "彩色多普勒超声诊断系统",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2026-08-17",
      "valid_until": "2031-08-16",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（Autra RS · UDI-DI 06945868613396）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686133962026090403112657"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-autra.png",
        "caption": "开立医疗 Autra 系列等 2026 年获批三类彩色多普勒超声诊断系统新品发布图",
        "source_label": "开立医疗（SonoScape）中国官方网站新闻中心",
        "source_url": "https://www.sonoscape.com.cn/media-center/sonoscape-news/211",
        "model_spec": "Autra RS 系列"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "c364c0289541789eaeb00eb968943abdd4c31eea2bf3642550f378093b979515"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20263061168",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年06月03日医疗器械批准证明文件送达信息（深圳开立超声电子支气管内窥镜 EB-UC5）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260603130334171.html",
    "published_date": "2026-06-03",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「超声电子支气管内窥镜」（型号规格：EB-UC5，受理号：CQZ2501271，注册证编号：国械注准20263061168）于 2026-06-02 获国家药监局常规第三类医疗器械注册批准，有效期至 2031-06-01，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20263061168",
      "acceptance_no": "CQZ2501271",
      "model_spec": "EB-UC5",
      "product_name": "超声电子支气管内窥镜",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2026-06-02",
      "valid_until": "2031-06-01",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（EB-UC5 · UDI-DI 06945868610074）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861007420260604040320722"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-eb-uc5.png",
        "caption": "开立医疗 EB-UC5 超声电子支气管内窥镜（EBUS）",
        "source_label": "开立医疗（SonoScape）官方网站产品页",
        "source_url": "https://www.sonoscape.com/en/products/endoscopy/pulmonology/2026/1230/557.html",
        "model_spec": "EB-UC5"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "95498955eb6b9feb759b4d98d1dbc1f375e05dca2b9e45694d729b732ecd61d6"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20263060730",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年04月10日医疗器械批准证明文件送达信息（深圳开立超声电子上消化道内窥镜 EG-UC6T-U）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260410160637191.html",
    "published_date": "2026-04-10",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「超声电子上消化道内窥镜」（型号规格：EG-UC6T-U，受理号：CQZ2500912，注册证编号：国械注准20263060730）于 2026-04-09 获国家药监局常规第三类医疗器械注册批准，有效期至 2031-04-08，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20263060730",
      "acceptance_no": "CQZ2500912",
      "model_spec": "EG-UC6T-U",
      "product_name": "超声电子上消化道内窥镜",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2026-04-09",
      "valid_until": "2031-04-08",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（EG-UC6T-U · UDI-DI 06945868611156）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861115620260507091950925"
        }
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "70672cd4b9f000e7b6860b4fc73356131c4633a3d6a489cfb262e21f48ec1e46"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20263060417",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年02月27日医疗器械批准证明文件送达信息（深圳开立内窥镜用超声诊断设备 U8 系列）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260227155204146.html",
    "published_date": "2026-02-27",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「内窥镜用超声诊断设备」（型号规格：U8 Exp、U8、U8 Pro、U7 Exp、U7、U7 Pro、U6 Exp、U6、U6 Pro，受理号：CQZ2501020，注册证编号：国械注准20263060417）于 2026-02-26 获国家药监局常规第三类医疗器械注册批准，有效期至 2031-02-25，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20263060417",
      "acceptance_no": "CQZ2501020",
      "model_spec": "U8 Exp、U8、U8 Pro、U7 Exp、U7、U7 Pro、U6 Exp、U6、U6 Pro",
      "product_name": "内窥镜用超声诊断设备",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2026-02-26",
      "valid_until": "2031-02-25",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（U8 Exp · UDI-DI 06945868612559）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861255920260302032911519"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-u8-exp.png",
        "caption": "开立医疗 U8 Exp 模块化超声内镜诊断设备（2026 德国红点设计奖获奖机型）",
        "source_label": "开立医疗（SonoScape）中国官方网站新闻中心",
        "source_url": "https://www.sonoscape.com.cn/media-center/sonoscape-news/212",
        "model_spec": "U8 Exp"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "a676dd407d1b2121736d051347ee1aa77fb128cc157cabab04dbba2aba0d7cb7"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20253061696",
    "doc_type": "nmpa_reg_cert",
    "title": "2025年08月26日医疗器械批准证明文件送达信息（开立武汉内窥镜用超声诊断设备 EU-20 系列）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250826153202198.html",
    "published_date": "2025-08-26",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "开立生物医疗科技（武汉）有限公司（深圳开立医疗全资子公司）「内窥镜用超声诊断设备」（型号规格：EU-20、EU-20 Exp、EU-20 Pro、EU-20S、EU-12、EU-11、EU-10S，受理号：CQZ2401755，注册证编号：国械注准20253061696）于 2025-08-25 获国家药监局常规第三类医疗器械注册批准，有效期至 2030-08-24，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20253061696",
      "acceptance_no": "CQZ2401755",
      "model_spec": "EU-20、EU-20 Exp、EU-20 Pro、EU-20S、EU-12、EU-11、EU-10S",
      "product_name": "内窥镜用超声诊断设备",
      "applicant_name": "开立生物医疗科技（武汉）有限公司",
      "approval_date": "2025-08-25",
      "valid_until": "2030-08-24",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（EU-20 · UDI-DI 06976724270217）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069767242702172026060505084162"
        }
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "964d08a55b0b26c14582f87e5143372969bd5f23c57d850d220893deb401ed94"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20253061203",
    "doc_type": "nmpa_reg_cert",
    "title": "2025年06月23日医疗器械批准证明文件送达信息（深圳开立腹腔镜超声探头 LAP8 系列）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250623133633106.html",
    "published_date": "2025-06-23",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「腹腔镜超声探头」（型号规格：LAP8C、LAP8C1、LAP8L，受理号：CQZ2401357，注册证编号：国械注准20253061203）于 2025-06-20 获国家药监局常规第三类医疗器械注册批准，有效期至 2030-06-19，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20253061203",
      "acceptance_no": "CQZ2401357",
      "model_spec": "LAP8C、LAP8C1、LAP8L（含 H05/H06/G53/H07/G55/H08 规格）",
      "product_name": "腹腔镜超声探头",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2025-06-20",
      "valid_until": "2030-06-19",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（LAP8C · UDI-DI 06945868609771）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686097712025122511592076"
        }
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "374750808e4ba8721f3f87692d60d9649a2732853bfab42ddb3ee4c1f312da72"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20233060850",
    "doc_type": "nmpa_reg_cert",
    "title": "2023年12月22日医疗器械批准证明文件送达信息发布（上海爱声消化道内窥镜用超声探头 UM-2420 / UM-2412）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231222144121170.html",
    "published_date": "2023-12-22",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海爱声生物医疗科技有限公司（深圳开立医疗全资子公司）「消化道内窥镜用超声探头」（型号规格：UM-2412、UM-2420，受理号：CQD2302906，注册证编号：国械注准20233060850）于 2023-12-18 获国家药监局常规第三类医疗器械注册批准，2025-12-03 获准变更注册（CQX2501086），有效期至 2028-12-17，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20233060850",
      "acceptance_no": "CQD2302906",
      "model_spec": "UM-2412、UM-2420",
      "product_name": "消化道内窥镜用超声探头",
      "applicant_name": "上海爱声生物医疗科技有限公司",
      "approval_date": "2023-12-18",
      "valid_until": "2028-12-17",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局《2025年12月04日医疗器械批准证明文件送达信息》（变更注册 CQX2501086）",
          "url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20251204162345191.html"
        },
        {
          "label": "国家药监局 UDID 官方详情（UM-2420 · UDI-DI 06973614991016）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499101620230626060956931"
        }
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "5161adfaf6f3656d7b3a51203f1283ae355310fc968bae5195cd8e5d0c2d7c19"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20233060454",
    "doc_type": "nmpa_reg_cert",
    "title": "2023年12月12日医疗器械批准证明文件送达信息发布（上海爱声支气管内窥镜用超声探头 UM-1720）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231212142716117.html",
    "published_date": "2023-12-12",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "上海爱声生物医疗科技有限公司（深圳开立医疗全资子公司）「支气管内窥镜用超声探头」（型号规格：UM-1720，受理号：CQD2302814，注册证编号：国械注准20233060454）于 2023-12-08 获国家药监局常规第三类医疗器械注册批准，有效期至 2028-12-07，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20233060454",
      "acceptance_no": "CQD2302814",
      "model_spec": "UM-1720",
      "product_name": "支气管内窥镜用超声探头",
      "applicant_name": "上海爱声生物医疗科技有限公司",
      "approval_date": "2023-12-08",
      "valid_until": "2028-12-07",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（UM-1720 · UDI-DI 06973614991023）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499102320230605093447680"
        }
      ]
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "147ef1b490722d31605e75a0a6ede52b8a3535fd2d7dde16f6f15271b7ab845f"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20223061120",
    "doc_type": "nmpa_reg_cert",
    "title": "2025年09月04日医疗器械批准证明文件送达信息（深圳开立超声电子上消化道内窥镜 EG-UC5T 变更注册）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250904105134190.html",
    "published_date": "2025-09-04",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「超声电子上消化道内窥镜」（型号规格：EG-UC5T，注册证编号：国械注准20223061120）首次批准日期 2022-08-26，2025-09-01 获准变更注册（受理号：CQX2401704），有效期至 2027-08-25，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20223061120",
      "acceptance_no": "CQX2401704",
      "model_spec": "EG-UC5T",
      "product_name": "超声电子上消化道内窥镜",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2022-08-26",
      "valid_until": "2027-08-25",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（EG-UC5T · UDI-DI 06945868606589）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860658920230412060929535"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-eg-uc5t.png",
        "caption": "开立医疗 EG-UC5T 凸阵超声电子上消化道内窥镜",
        "source_label": "开立医疗（SonoScape）中国官方网站产品页",
        "source_url": "https://www.sonoscape.com.cn/products/endoscopy/endoscopic-ultrasound/57",
        "model_spec": "EG-UC5T"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "eb38b3f1c119a24a10b8fca4f9dc57b85e6ba17d8ffd3fe8c38c940dac06ef31"
  },
  {
    "doc_id": "doc:nmpa-reg:国械注准20213060598",
    "doc_type": "nmpa_reg_cert",
    "title": "2026年03月24日医疗器械批准证明文件送达信息（深圳开立超声电子上消化道内窥镜 EG-UR5 延续注册）",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260324162712145.html",
    "published_date": "2026-03-24",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "深圳开立生物医疗科技股份有限公司「超声电子上消化道内窥镜」（型号规格：EG-UR5，注册证编号：国械注准20213060598）于 2021-08-05 首次批准，2026-03-23 获国家药监局延续注册批准（受理号：CQY2600187），有效期至 2031-08-04，证照状态：有效。",
    "parsed_json": {
      "reg_no": "国械注准20213060598",
      "acceptance_no": "CQY2600187",
      "model_spec": "EG-UR5",
      "product_name": "超声电子上消化道内窥镜",
      "applicant_name": "深圳开立生物医疗科技股份有限公司",
      "approval_date": "2021-08-05",
      "renewal_date": "2026-03-23",
      "valid_until": "2031-08-04",
      "cert_status": "有效",
      "channel": "regular",
      "extra_official_links": [
        {
          "label": "国家药监局 UDID 官方详情（EG-UR5 · UDI-DI 06945868603472）",
          "url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860347220211018115544256"
        }
      ],
      "product_image": {
        "url": "/images/products/reg-sonoscape-eg-ur5.png",
        "caption": "开立医疗 EG-UR5 360° 环阵超声电子上消化道内窥镜",
        "source_label": "开立医疗（SonoScape）中国官方网站产品页",
        "source_url": "https://www.sonoscape.com.cn/products/endoscopy/endoscopic-ultrasound/56",
        "model_spec": "EG-UR5"
      }
    },
    "parser_version": "v1",
    "fetched_at": "2027-01-01T00:00:00.000Z",
    "source_sha256": "53972aa02d0c253c27897f3d8e791f360d117940029cc27976204613b22d3503"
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
  },
  {
    "id": "regular:国械注准20213060700",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20213060700",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "region": "上海",
    "apply_year": 2021,
    "apply_or_publicity_date": "2021-09-05",
    "review_stage": "approved",
    "approval_year": 2021,
    "approval_date": "2021-09-05",
    "reg_no": "国械注准20213060700",
    "reason_or_highlight": "uMR 880：3.0T 超高性能科研型大孔径超导磁共振系统，面向神经、体部及心血管高分辨临床诊断与前沿成像研究。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20213060700",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20223060064",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20223060064",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "北京万东医疗科技股份有限公司",
    "enterprise_slug": "wandong",
    "region": "北京",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-01-20",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-01-20",
    "reg_no": "国械注准20223060064",
    "reason_or_highlight": "i_Vision 1.5T：1.5T 无液氦超导磁共振成像系统，通过制冷机直接传导冷却摆脱对稀缺液氦的依赖，降低医院安装与运维门槛。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20223060064",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20253062737",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20253062737",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "东软医疗系统股份有限公司",
    "enterprise_slug": null,
    "region": "辽宁",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-12-31",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-12-31",
    "reg_no": "国械注准20253062737",
    "reason_or_highlight": "NeuMR Luna：东软医疗新一代临床超导磁共振平台，面向全身多部位快速扫描与智能化临床影像诊断。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20253062737",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注进20193060345",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-013",
    "acceptance_or_batch_no": "国械注进20193060345",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "西门子医疗有限公司 Siemens Healthcare GmbH",
    "enterprise_slug": null,
    "region": "进口（德国）",
    "apply_year": 2019,
    "apply_or_publicity_date": "2019-07-05",
    "review_stage": "approved",
    "approval_year": 2019,
    "approval_date": "2019-07-05",
    "reg_no": "国械注进20193060345",
    "reason_or_highlight": "MAGNETOM Vida：搭载 BioMatrix 生命矩阵感知技术的 3.0T 70 cm 大孔径进口旗舰磁共振系统，支持自动呼吸感知与自由呼吸腹部成像。",
    "primary_doc_id": "doc:nmpa-reg:国械注进20193060345",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20243061456",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20243061456",
    "product_name": "X射线计算机体层摄影设备",
    "product_category": "医学影像",
    "applicant_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "region": "上海",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-08-09",
    "review_stage": "approved",
    "approval_year": 2024,
    "approval_date": "2024-08-09",
    "reg_no": "国械注准20243061456",
    "reason_or_highlight": "uCT Orion Extra：常规第三类高端螺旋 CT 系统，用于全身常规及心血管、神经等精细部位 X 射线体层扫描与临床影像诊断。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20243061456",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20223061798",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20223061798",
    "product_name": "彩色多普勒超声诊断系统",
    "product_category": "医学影像",
    "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
    "enterprise_slug": "mindray",
    "region": "广东",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-12-23",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-12-23",
    "reg_no": "国械注准20223061798",
    "reason_or_highlight": "Resona I9 Easi / Resona I9 Nasa：基于域扫描声学架构的全身高端台式彩色多普勒超声系统，支持腹部、妇产、浅表及心血管多科室临床超声成像。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20223061798",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20203080582",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20203080582",
    "product_name": "自动体外除颤器",
    "product_category": "生命支持",
    "applicant_name": "深圳迈瑞生物医疗电子股份有限公司",
    "enterprise_slug": "mindray",
    "region": "广东",
    "apply_year": 2020,
    "apply_or_publicity_date": "2020-06-19",
    "review_stage": "approved",
    "approval_year": 2020,
    "approval_date": "2020-06-19",
    "reg_no": "国械注准20203080582",
    "reason_or_highlight": "BeneHeart S1 / S2：国产第三类自动体外除颤器（AED），面向院前与公共场所心脏骤停患者实施快速心律分析与体外电击除颤抢救。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20203080582",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20223130739",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20223130739",
    "product_name": "冠脉雷帕霉素靶向洗脱支架系统",
    "product_category": "心血管植介入",
    "applicant_name": "上海微创医疗器械（集团）有限公司",
    "enterprise_slug": null,
    "region": "上海",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-06-13",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-06-13",
    "reg_no": "国械注准20223130739",
    "reason_or_highlight": "Firehawk（直径 2.25–4.0 mm / 长度 13–38 mm）：采用钴铬合金微盲槽靶向载药设计的冠脉药物洗脱支架系统，用于经皮冠状动脉介入术（PCI）改善原发冠状动脉狭窄血流。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20223130739",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注进20203120345",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-013",
    "acceptance_or_batch_no": "国械注进20203120345",
    "product_name": "植入式心脏起搏器",
    "product_category": "心血管植介入",
    "applicant_name": "美敦力公司 Medtronic Inc.",
    "enterprise_slug": null,
    "region": "进口（美国）",
    "apply_year": 2020,
    "apply_or_publicity_date": "2020-07-08",
    "review_stage": "approved",
    "approval_year": 2020,
    "approval_date": "2020-07-08",
    "reg_no": "国械注进20203120345",
    "reason_or_highlight": "Azure MRI（X2SR01 / X2DR01 / X3SR01 / X3DR01）：磁共振环境条件安全（支持 1.5T/3.0T 全身 MRI 扫描）的进口单腔/双腔植入式心脏起搏器，用于心动过缓及传导紊乱节律管理。",
    "primary_doc_id": "doc:nmpa-reg:国械注进20203120345",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20223061555",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQD2201942",
    "product_name": "内窥镜用超声诊断设备",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-12-06",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-12-06",
    "reg_no": "国械注准20223061555",
    "reason_or_highlight": "EU-10（受理号 CQD2201942）：国产首台同时覆盖消化道与支气管腔内超声成像检查的第三类超声内镜诊断主机，2026-02-03 获准变更注册（CQX2501251），证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20223061555",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20253220056",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20253220056",
    "product_name": "基因测序仪",
    "product_category": "体外诊断",
    "applicant_name": "青岛华大智造科技有限责任公司",
    "enterprise_slug": null,
    "region": "山东",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-01-10",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-01-10",
    "reg_no": "国械注准20253220056",
    "reason_or_highlight": "DNBSEQ-E25：基于自发光测序生化原理的小型台式临床基因测序仪，适用于人体样本 DNA 测序以辅助疾病及易感性诊断。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20253220056",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20243131260",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20243131260",
    "product_name": "膝关节假体组件",
    "product_category": "骨科植介入",
    "applicant_name": "北京爱康宜诚医疗器材有限公司",
    "enterprise_slug": null,
    "region": "北京",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-07-11",
    "review_stage": "approved",
    "approval_year": 2024,
    "approval_date": "2024-07-11",
    "reg_no": "国械注准20243131260",
    "reason_or_highlight": "爱康膝关节假体组件系统：国产第三类全膝关节置换植入假体组件，用于退行性骨关节炎及严重膝关节损伤患者的初次及复杂关节功能重建。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20243131260",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20243160424",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20243160424",
    "product_name": "预装式非球面人工晶状体",
    "product_category": "眼科与植入器械",
    "applicant_name": "爱博诺德（北京）医疗科技股份有限公司",
    "enterprise_slug": null,
    "region": "北京",
    "apply_year": 2024,
    "apply_or_publicity_date": "2024-03-04",
    "review_stage": "approved",
    "approval_year": 2024,
    "approval_date": "2024-03-04",
    "reg_no": "国械注准20243160424",
    "reason_or_highlight": "A1ULP22 / A1ULP24 / A1ULP28：将疏水性可折叠一件式非球面人工晶状体预装于一次性植入系统，减少白内障术中手动装载污染风险并提升植入一致性。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20243160424",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20203050387",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "国械注准20203050387",
    "product_name": "医用直线加速器系统",
    "product_category": "放疗与有源治疗",
    "applicant_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "region": "上海",
    "apply_year": 2020,
    "apply_or_publicity_date": "2020-04-16",
    "review_stage": "approved",
    "approval_year": 2020,
    "approval_date": "2020-04-16",
    "reg_no": "国械注准20203050387",
    "reason_or_highlight": "uRT-linac 306：国产第三类高能医用电子直线加速器放射治疗系统，面向全身各部位恶性肿瘤的精准调强放疗与影像引导放疗。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20203050387",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2026-12-09T04:30:00.000Z"
  },
  {
    "id": "regular:国械注准20263062544",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2502235",
    "product_name": "超声电子支气管内窥镜",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-12-15",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-12-15",
    "reg_no": "国械注准20263062544",
    "reason_or_highlight": "EB-UC5S（受理号 CQZ2502235）：深圳开立新一代第三类超声电子支气管内窥镜，用于气管、支气管及肺周边组织光学观察与实时超声成像诊断，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20263062544",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20263061738",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2502046",
    "product_name": "彩色多普勒超声诊断系统",
    "product_category": "医学影像",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-08-17",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-08-17",
    "reg_no": "国械注准20263061738",
    "reason_or_highlight": "Autra RS 系列（受理号 CQZ2502046）：深圳开立 2026 年获批的第三类高端彩色多普勒超声诊断系统，涵盖 Autra RS、Autra 90/85/70/65 等 45 个型号，支持全身、介入及超声内镜协同诊断，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20263061738",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20263061168",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2501271",
    "product_name": "超声电子支气管内窥镜",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-06-02",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-06-02",
    "reg_no": "国械注准20263061168",
    "reason_or_highlight": "EB-UC5（受理号 CQZ2501271）：深圳开立电子凸阵扫描超声电子支气管内窥镜（EBUS），配合超声主机实现气道内光学观察与实时超声引导经支气管针吸活检（EBUS-TBNA），证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20263061168",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20263060730",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2500912",
    "product_name": "超声电子上消化道内窥镜",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-04-09",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-04-09",
    "reg_no": "国械注准20263060730",
    "reason_or_highlight": "EG-UC6T-U（受理号 CQZ2500912）：深圳开立新一代一体式超声电子上消化道内窥镜，用于上消化道黏膜观察、诊断、治疗及黏膜下层与周边器官超声检查，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20263060730",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20263060417",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2501020",
    "product_name": "内窥镜用超声诊断设备",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2026,
    "apply_or_publicity_date": "2026-02-26",
    "review_stage": "approved",
    "approval_year": 2026,
    "approval_date": "2026-02-26",
    "reg_no": "国械注准20263060417",
    "reason_or_highlight": "U8 系列（受理号 CQZ2501020，原研名称：超声内窥镜图像处理装置）：深圳开立模块化超声内镜诊断主机平台（U8 Exp / U8 / U8 Pro 等 9 个型号），兼容消化超声内镜、超声支气管镜与体表超声探头，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20263060417",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20253061696",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2401755",
    "product_name": "内窥镜用超声诊断设备",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "开立生物医疗科技（武汉）有限公司",
    "enterprise_slug": "sonoscape",
    "region": "湖北",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-08-25",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-08-25",
    "reg_no": "国械注准20253061696",
    "reason_or_highlight": "EU-20 系列（受理号 CQZ2401755，开立医疗全资子公司武汉开立注册）：新一代内窥镜用超声微探头诊断主机系列，覆盖 EU-20 / EU-12 / EU-11 / EU-10S 等 7 个型号，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20253061696",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20253061203",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQZ2401357",
    "product_name": "腹腔镜超声探头",
    "product_category": "医学影像",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2025,
    "apply_or_publicity_date": "2025-06-20",
    "review_stage": "approved",
    "approval_year": 2025,
    "approval_date": "2025-06-20",
    "reg_no": "国械注准20253061203",
    "reason_or_highlight": "LAP8 系列（受理号 CQZ2401357）：深圳开立第三类腹腔镜超声探头（LAP8C / LAP8C1 / LAP8L），用于微创腹腔镜手术中肝胆胰等腹腔脏器术中实时超声引导定位与扫查，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20253061203",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20233060850",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQD2302906",
    "product_name": "消化道内窥镜用超声探头",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "上海爱声生物医疗科技有限公司",
    "enterprise_slug": "sonoscape",
    "region": "上海",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-12-18",
    "review_stage": "approved",
    "approval_year": 2023,
    "approval_date": "2023-12-18",
    "reg_no": "国械注准20233060850",
    "reason_or_highlight": "UM-2420 / UM-2412（受理号 CQD2302906，开立医疗全资子公司上海爱声注册）：高频消化道内窥镜用超声微探头，与内窥镜超声诊断设备配合用于消化道黏膜及黏膜下病变扫查（2025-12-03 完成变更 CQX2501086），证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20233060850",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20233060454",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQD2302814",
    "product_name": "支气管内窥镜用超声探头",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "上海爱声生物医疗科技有限公司",
    "enterprise_slug": "sonoscape",
    "region": "上海",
    "apply_year": 2023,
    "apply_or_publicity_date": "2023-12-08",
    "review_stage": "approved",
    "approval_year": 2023,
    "approval_date": "2023-12-08",
    "reg_no": "国械注准20233060454",
    "reason_or_highlight": "UM-1720（受理号 CQD2302814，开立医疗全资子公司上海爱声注册）：超细支气管内窥镜用超声微探头，用于肺外周及支气管腔内超声扫查定位，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20233060454",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20223061120",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQX2401704",
    "product_name": "超声电子上消化道内窥镜",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-08-26",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-08-26",
    "reg_no": "国械注准20223061120",
    "reason_or_highlight": "EG-UC5T（变更受理号 CQX2401704）：深圳开立凸阵超声电子上消化道内窥镜，配备 4.0mm 器械通道与 150° 超声扫描视角，2025-09-01 获准变更注册，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20223061120",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
  },
  {
    "id": "regular:国械注准20213060598",
    "channel_type": "regular",
    "v3_seq": "01",
    "indicator_id": "REG-012",
    "acceptance_or_batch_no": "CQY2600187",
    "product_name": "超声电子上消化道内窥镜",
    "product_category": "内窥镜与微创器械",
    "applicant_name": "深圳开立生物医疗科技股份有限公司",
    "enterprise_slug": "sonoscape",
    "region": "广东",
    "apply_year": 2021,
    "apply_or_publicity_date": "2021-08-05",
    "review_stage": "approved",
    "approval_year": 2021,
    "approval_date": "2021-08-05",
    "reg_no": "国械注准20213060598",
    "reason_or_highlight": "EG-UR5（延续受理号 CQY2600187）：深圳开立 360° 环阵超声电子上消化道内窥镜，2021-08-05 首次获批，已于 2026-03-23 完成延续注册，有效期延至 2031-08-04，证照状态：有效。",
    "primary_doc_id": "doc:nmpa-reg:国械注准20213060598",
    "review_report_doc_id": null,
    "batch_id": null,
    "updated_at": "2027-01-01T00:00:00.000Z"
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
