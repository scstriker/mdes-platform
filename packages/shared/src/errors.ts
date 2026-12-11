/**
 * API 错误码（ADR-002「错误码与中文文案」、阶段 2 补充约定及贸易一期契约）。
 *
 * - 接口错误统一返回 { error: { code, message, params } }；message 是给开发者看的英文说明，
 *   界面文案由前端按 code 生成（apps/web/src/lib/api/errors.ts）。
 * - CSV 行错误为 { line, code, params }，line 是表格行号（表头为第 1 行，空行也计数）。
 */

/** 文件级错误：不建批次，返回 400 */
export const FILE_ERROR_CODES = [
  "FILE_REQUIRED",
  "EMPTY_CSV",
  "MISSING_HEADER",
  "ROW_LIMIT_EXCEEDED",
  "INVALID_WRITE_MODE",
] as const;

/** 行级错误：该行跳过，其余行照常导入 */
export const ROW_ERROR_CODES = [
  "REQUIRED_FIELD_MISSING",
  "INVALID_VALUE_NUM",
  "VALUE_MISSING",
  "DIMS_INVALID_JSON",
  "DIMS_NOT_OBJECT",
  "UNKNOWN_INDICATOR",
] as const;

/** 贸易一期专属错误码 */
export const TRADE_ERROR_CODES = [
  "TRADE_MANIFEST_INVALID",
  "TRADE_CURRENCY_INVALID",
  "TRADE_EVIDENCE_INVALID",
  "TRADE_CSV_INVALID",
  "TRADE_SCOPE_CONFLICT",
  "TRADE_PERIOD_INVALID",
  "TRADE_WRITE_DISABLED",
] as const;

/** 注册与准入解析域专属错误码 */
export const REG_ERROR_CODES = [
  "REG_QUERY_INVALID",
  "REG_PAYLOAD_INVALID",
] as const;

export const ERROR_CODES = [
  ...FILE_ERROR_CODES,
  ...ROW_ERROR_CODES,
  ...TRADE_ERROR_CODES,
  ...REG_ERROR_CODES,
  "CSV_IMPORT_FORBIDDEN",
  "NOT_FOUND",
  "INTERNAL_ERROR",
] as const;

export type FileErrorCode = (typeof FILE_ERROR_CODES)[number];
export type RowErrorCode = (typeof ROW_ERROR_CODES)[number];
export type TradeErrorCode = (typeof TRADE_ERROR_CODES)[number];
export type RegErrorCode = (typeof REG_ERROR_CODES)[number];
export type ErrorCode = (typeof ERROR_CODES)[number];

/** 各错误码携带的参数 */
export type ErrorParamsMap = {
  FILE_REQUIRED: Record<string, never>;
  EMPTY_CSV: Record<string, never>;
  MISSING_HEADER: { header: string };
  ROW_LIMIT_EXCEEDED: { max: number; actual: number };
  INVALID_WRITE_MODE: { value: string };
  REQUIRED_FIELD_MISSING: { field: string };
  INVALID_VALUE_NUM: { value: string };
  VALUE_MISSING: Record<string, never>;
  DIMS_INVALID_JSON: Record<string, never>;
  DIMS_NOT_OBJECT: Record<string, never>;
  UNKNOWN_INDICATOR: { indicator_id: string };
  TRADE_MANIFEST_INVALID: { field: string; reason?: string };
  TRADE_CURRENCY_INVALID: { currency: string };
  TRADE_EVIDENCE_INVALID: { reason: string };
  TRADE_CSV_INVALID: { line: number; field: string; reason?: string };
  TRADE_SCOPE_CONFLICT: { existingBatchId: string; existingHs8: string; requestedHs8: string };
  TRADE_PERIOD_INVALID: { period: string };
  TRADE_WRITE_DISABLED: { reason?: string };
  REG_QUERY_INVALID: { param: string; value: string };
  REG_PAYLOAD_INVALID: { field: string; reason: string; error_count?: number };
  CSV_IMPORT_FORBIDDEN: { reason: "disabled" | "token_required" };
  NOT_FOUND: { resource: string; id: string };
  INTERNAL_ERROR: Record<string, never>;
};

export type ErrorParams = Record<string, string | number>;

export type ApiErrorBody = {
  error: { code: ErrorCode; message: string; params: ErrorParams };
};

export type RowError<C extends RowErrorCode = RowErrorCode> = {
  line: number;
  code: C;
  params: ErrorParamsMap[C];
};

export type FileError<C extends FileErrorCode = FileErrorCode> = {
  code: C;
  params: ErrorParamsMap[C];
};

/** 给开发者看的英文说明（API 响应的 message 字段，保持纯 ASCII） */
export function developerMessage(code: ErrorCode, params: ErrorParams = {}): string {
  switch (code) {
    case "CSV_IMPORT_FORBIDDEN":
      return params.reason === "disabled" ? "CSV import is disabled" : "CSV import requires a valid administrator token";
    case "FILE_REQUIRED":
      return "multipart field 'file' or JSON field 'csvText' is required";
    case "EMPTY_CSV":
      return "csv has no rows";
    case "MISSING_HEADER":
      return `missing required header: ${params.header}`;
    case "ROW_LIMIT_EXCEEDED":
      return `row limit exceeded: ${params.actual} > ${params.max}`;
    case "INVALID_WRITE_MODE":
      return `invalid write mode '${params.value ?? ""}': expected 'upsert' or 'append'`;
    case "REQUIRED_FIELD_MISSING":
      return `${params.field} is required`;
    case "INVALID_VALUE_NUM":
      return `invalid value_num: ${params.value}`;
    case "VALUE_MISSING":
      return "either value_num or value_text is required";
    case "DIMS_INVALID_JSON":
      return "dims is not valid JSON";
    case "DIMS_NOT_OBJECT":
      return "dims must be a JSON object";
    case "UNKNOWN_INDICATOR":
      return `unknown indicator_id: ${params.indicator_id}`;
    case "TRADE_MANIFEST_INVALID":
      return `invalid trade manifest field '${params.field ?? "manifest"}'${params.reason ? `: ${params.reason}` : ""}`;
    case "TRADE_CURRENCY_INVALID":
      return `trade currency must be USD, got '${params.currency ?? "unknown"}'`;
    case "TRADE_EVIDENCE_INVALID":
      return `invalid trade file or empty evidence: ${params.reason ?? "missing"}`;
    case "TRADE_CSV_INVALID":
      return `invalid trade csv at line ${params.line ?? 0} (${params.field ?? "row"})${params.reason ? `: ${params.reason}` : ""}`;
    case "TRADE_SCOPE_CONFLICT":
      return `partial hs8 scope overlap with batch ${params.existingBatchId ?? "existing"}`;
    case "TRADE_PERIOD_INVALID":
      return `invalid trade period format: ${params.period ?? ""}`;
    case "TRADE_WRITE_DISABLED":
      return `trade write operations are disabled${params.reason ? `: ${params.reason}` : ""}`;
    case "REG_QUERY_INVALID":
      return `invalid registration query parameter '${params.param ?? "param"}': ${params.value ?? ""}`.trim();
    case "REG_PAYLOAD_INVALID":
      return params.error_count !== undefined
        ? `registration import payload failed validation (${params.error_count} error${Number(params.error_count) === 1 ? "" : "s"}): ${params.field ?? "payload"} - ${params.reason ?? "invalid"}`
        : `invalid registration payload field '${params.field ?? "payload"}'${params.reason ? `: ${params.reason}` : ""}`;
    case "NOT_FOUND":
      return `${params.resource ?? "resource"} not found: ${params.id ?? ""}`.trim();
    case "INTERNAL_ERROR":
      return "internal server error";
  }
}

export function errorBody(code: ErrorCode, params: ErrorParams = {}, message?: string): ApiErrorBody {
  return { error: { code, message: message ?? developerMessage(code, params), params } };
}
