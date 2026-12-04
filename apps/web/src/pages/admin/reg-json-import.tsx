import { useMemo, useState } from "react";
import { Link } from "react-router";
import { IconArrowLeft, IconCheck, IconFileImport } from "@tabler/icons-react";
import {
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  type RegImportErrorItem,
  type RegImportPayload,
  type RegImportResponse,
  type RegImportTarget,
} from "@mdes/shared";
import {
  DataTable,
  Dropzone,
  Field,
  formatNumber,
  Notice,
  SectionTitle,
  Tag,
  type DataTableColumn,
} from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { ApiError, useImportRegistrations } from "@/lib/api";
import type { IndicatorMapper } from "@/lib/import-mappers";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const VALID_IMPORT_TARGETS: readonly RegImportTarget[] = ["special_reviews", "udi", "bundle"];
const ARRAY_SECTION_KEYS = ["source_docs", "special_reviews", "udi_items"] as const;

export type ParseRegImportResult =
  | { ok: true; payload: RegImportPayload; error: null }
  | { ok: false; payload: null; error: string };

/**
 * 解析并校验注册域 / UDI 轻量导入 JSON 文本：
 * - 严格校验顶层对象、target 枚举以及 source_docs / special_reviews / udi_items 必须为数组；
 * - 任一分段格式非法时整体拒绝并返回明确字段错误，杜绝静默丢弃损坏分段后提交其余部分。
 */
export function parseRegImportJsonText(
  rawText: string,
  defaultTarget: RegImportTarget,
  fallbackFilename: string,
): ParseRegImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      payload: null,
      error: "请输入或上传合法的 JSON 对象（包含 target 与记录数组）。",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      payload: null,
      error: "JSON 语法不合法，请检查括号、逗号与引号后重试。",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      payload: null,
      error: "顶层结构必须为 JSON 对象（例如 {\"target\":\"bundle\",\"source_docs\":[...]}）。",
    };
  }

  const rec = parsed as Record<string, unknown>;

  let target: RegImportTarget = defaultTarget;
  if (rec.target !== undefined) {
    if (typeof rec.target !== "string" || !VALID_IMPORT_TARGETS.includes(rec.target as RegImportTarget)) {
      return {
        ok: false,
        payload: null,
        error: "字段 target 必须为 special_reviews、udi 或 bundle，已阻止提交。",
      };
    }
    target = rec.target as RegImportTarget;
  }

  const invalidSections = ARRAY_SECTION_KEYS.filter(
    (key) => rec[key] !== undefined && !Array.isArray(rec[key]),
  );
  if (invalidSections.length > 0) {
    return {
      ok: false,
      payload: null,
      error: `字段 ${invalidSections.join("、")} 必须为数组，已阻止提交。`,
    };
  }

  return {
    ok: true,
    payload: {
      target,
      filename: typeof rec.filename === "string" && rec.filename.trim() ? rec.filename.trim() : fallbackFilename,
      source_docs: rec.source_docs as RegImportPayload["source_docs"],
      special_reviews: rec.special_reviews as RegImportPayload["special_reviews"],
      udi_items: rec.udi_items as RegImportPayload["udi_items"],
    },
    error: null,
  };
}

function buildSamplePayload(seq: string): RegImportPayload {
  if (seq === "05") {
    const sample = REG_SEED_MRI_UDI[0]!;
    return {
      target: "udi",
      filename: "mri_udi_sample.json",
      udi_items: [{ ...sample }],
    };
  }
  const channel = seq === "03" ? "priority" : "innovation";
  const sampleReview = REG_SEED_SPECIAL_REVIEWS.find((r) => r.channel_type === channel) ?? REG_SEED_SPECIAL_REVIEWS[0]!;
  const primaryDoc = REG_SEED_SOURCE_DOCS.find((d) => d.doc_id === sampleReview.primary_doc_id);
  const reportDoc = sampleReview.review_report_doc_id
    ? REG_SEED_SOURCE_DOCS.find((d) => d.doc_id === sampleReview.review_report_doc_id)
    : undefined;

  return {
    target: "special_reviews",
    filename: seq === "03" ? "priority_review_sample.json" : "innovation_review_sample.json",
    source_docs: [primaryDoc, reportDoc].filter((d): d is NonNullable<typeof d> => Boolean(d)),
    special_reviews: [{ ...sampleReview }],
  };
}

function defaultTargetForSeq(seq: string): RegImportTarget {
  return seq === "05" ? "udi" : "special_reviews";
}

function extractBodyErrors(err: unknown): RegImportErrorItem[] {
  if (!(err instanceof ApiError)) return [];
  const raw = (err.body as { errors?: unknown } | null)?.errors;
  return Array.isArray(raw) ? (raw as RegImportErrorItem[]) : [];
}

/**
 * 02 创新审批 / 03 优先审批 / 05 磁共振 UDI 轻量解析 JSON 导入向导：
 * - 第一步载入或编辑 JSON 负载；
 * - 调用 POST /api/registrations/import (dry_run: true) 执行后端同构预检并呈现错误表；
 * - 预检全部通过后调用 dry_run: false 原子幂等写入，支持跳转前台核验。
 */
export function RegJsonImportFlow({
  mapper,
  step,
  setStep,
  onReset,
}: {
  mapper: IndicatorMapper;
  step: number;
  setStep: (n: number) => void;
  onReset: () => void;
}) {
  const defaultTarget = defaultTargetForSeq(mapper.seq);
  const [filename, setFilename] = useState(`${mapper.seq === "05" ? "udi" : "special_reviews"}_import.json`);
  const [file, setFile] = useState<File | null>(null);
  const [jsonText, setJsonText] = useState<string>("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<RegImportResponse | null>(null);
  const [commitResult, setCommitResult] = useState<RegImportResponse | null>(null);

  const mutation = useImportRegistrations();

  const parseResult = useMemo<ParseRegImportResult | null>(() => {
    if (!jsonText.trim()) return null;
    return parseRegImportJsonText(jsonText, defaultTarget, filename);
  }, [jsonText, defaultTarget, filename]);

  const parsedPayload = parseResult?.ok ? parseResult.payload : null;
  const liveParseError = parseResult && !parseResult.ok ? parseResult.error : null;
  const effectiveParseError = parseError ?? liveParseError;

  async function handleFileChoose(chosen: File | null) {
    setFile(chosen);
    setDryRunResult(null);
    setCommitResult(null);
    setParseError(null);
    mutation.reset();
    if (!chosen) return;
    setFilename(chosen.name);
    try {
      const content = await chosen.text();
      setJsonText(content);
      const checked = parseRegImportJsonText(content, defaultTarget, chosen.name);
      if (!checked.ok) {
        setParseError(checked.error);
        return;
      }
      if (step < 2) setStep(2);
    } catch {
      setParseError("所选文件读取失败，请检查文件编码后重试。");
    }
  }

  function loadSample() {
    const sample = buildSamplePayload(mapper.seq);
    setFilename(sample.filename ?? `${mapper.seq}_sample.json`);
    setFile(null);
    setJsonText(JSON.stringify(sample, null, 2));
    setParseError(null);
    setDryRunResult(null);
    setCommitResult(null);
    mutation.reset();
    setStep(2);
  }

  function runDryRun() {
    setParseError(null);
    setCommitResult(null);
    if (!parsedPayload) {
      setParseError(liveParseError ?? "请输入或上传合法的 JSON 对象（包含 target 与记录数组）。");
      return;
    }
    setStep(2);
    mutation.mutate(
      { ...parsedPayload, dry_run: true },
      {
        onSuccess: (res) => {
          setDryRunResult(res);
          setStep(2);
        },
      },
    );
  }

  function runCommit() {
    if (!parsedPayload) {
      setParseError(liveParseError ?? "请输入或上传合法的 JSON 对象（包含 target 与记录数组）。");
      return;
    }
    setStep(3);
    mutation.mutate(
      { ...parsedPayload, dry_run: false },
      {
        onSuccess: (res) => {
          setCommitResult(res);
          setStep(4);
        },
      },
    );
  }

  const errorColumns: DataTableColumn<RegImportErrorItem>[] = useMemo(
    () => [
      { key: "section", title: "分段", type: "code", colClassName: "w-32" },
      { key: "index", title: "序号", type: "number", colClassName: "w-16" },
      { key: "id", title: "记录标识", type: "code", colClassName: "w-44", value: (e) => e.id ?? "—" },
      { key: "field", title: "字段", type: "code", colClassName: "w-36" },
      { key: "reason", title: "校验原因", primary: true },
    ],
    [],
  );

  const serverErrors = extractBodyErrors(mutation.error);
  const displayErrors = dryRunResult?.errors.length ? dryRunResult.errors : serverErrors;
  const canCommit =
    Boolean(parsedPayload) &&
    dryRunResult !== null &&
    dryRunResult.status === "valid" &&
    dryRunResult.errors.length === 0 &&
    !mutation.isPending;

  const destinationHref =
    mapper.seq === "05"
      ? "/products?channel=udi"
      : mapper.seq === "03"
        ? "/regulation/registrations?tab=priority"
        : "/regulation/registrations?tab=innovation";

  return (
    <div className="grid gap-6" data-testid="reg-json-import-flow">
      <Notice
        tone="info"
        title={`指标 ${mapper.seq} · ${mapper.seq === "05" ? "UDI 最小字段 JSON 轻量导入" : "创新/优先解析 JSON 轻量导入"}`}
      >
        对接 <span className="code">POST /api/registrations/import</span>（单次上限 200 条），支持先执行{" "}
        <span className="code">dry_run</span> 预检核验 V3.0 必填字段、阶段口径与原件溯源外键，通过后再原子写入。
      </Notice>

      {commitResult ? (
        <section className="grid gap-4" aria-label="注册域 JSON 导入结果" data-testid="reg-import-receipt">
          <SectionTitle level={2}>写入完成</SectionTitle>
          <Notice tone="success" title={`原子写入完成（批次 ${commitResult.batch_id?.slice(0, 8) ?? "已记录"}）`}>
            已同步写入 {formatNumber(commitResult.counts.source_docs)} 份原件、
            {formatNumber(commitResult.counts.special_reviews)} 条审评记录与{" "}
            {formatNumber(commitResult.counts.udi_items)} 条 UDI-DI，并刷新全文检索索引。
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to={destinationHref}>前往前台页面查看</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link to="/admin/batches">查看导入批次</Link>
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setCommitResult(null);
                setDryRunResult(null);
                setJsonText("");
                setFile(null);
                setStep(1);
              }}
            >
              继续导入
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="grid content-start gap-3 lg:col-span-5">
              <Dropzone
                file={file}
                onFileChange={(f) => void handleFileChoose(f)}
                accept=".json,application/json"
                maxSize={MAX_FILE_BYTES}
                label="选择解析 JSON 文件"
                hint="支持 .json（UTF-8），单次不超过 200 条记录"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={loadSample}>
                  载入 V3.0 契约示例
                </Button>
                {parsedPayload && (
                  <Tag size="sm" tone="info">
                    target: {parsedPayload.target}
                  </Tag>
                )}
              </div>
            </div>

            <Field
              label="解析 JSON 内容（支持直接编辑并执行 dry_run 预检）"
              className="lg:col-span-7"
            >
              <textarea
                aria-label="解析 JSON 内容"
                rows={12}
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setDryRunResult(null);
                  setParseError(null);
                }}
                placeholder='{"target":"special_reviews","source_docs":[...],"special_reviews":[...]}'
                className="w-full rounded-sm border border-border-strong bg-surface p-3 code text-ink focus-ring"
              />
            </Field>
          </div>

          {effectiveParseError && <Notice tone="danger" title={effectiveParseError} />}
          {mutation.isError && <QueryError error={mutation.error} onRetry={runDryRun} />}

          {dryRunResult && (
            <section
              aria-label="预检校验结果"
              data-testid="reg-dry-run-result"
              className="grid gap-3 border border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="title-nav text-brand-navy">预检结果（dry_run）</h3>
                <Tag size="sm" tone={dryRunResult.status === "valid" ? "success" : "danger"}>
                  {dryRunResult.status === "valid" ? "校验通过" : `校验未通过（${dryRunResult.errors.length} 处错误）`}
                </Tag>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 body-sm text-ink">
                <span>
                  原件溯源：<strong>{formatNumber(dryRunResult.counts.source_docs)}</strong> 份
                </span>
                <span>
                  审评记录：<strong>{formatNumber(dryRunResult.counts.special_reviews)}</strong> 条
                </span>
                <span>
                  UDI-DI：<strong>{formatNumber(dryRunResult.counts.udi_items)}</strong> 条
                </span>
              </div>
              {dryRunResult.status === "valid" ? (
                <Notice tone="success" title="全部记录通过 V3.0 契约与外键校验，可执行原子写入" />
              ) : (
                <Notice tone="danger" title="存在未通过校验的字段，请对照下方清单修正后重新预检" />
              )}
            </section>
          )}

          {displayErrors.length > 0 && (
            <DataTable
              caption="注册与 UDI 导入校验错误清单"
              dense
              columns={errorColumns}
              data={displayErrors}
              getRowId={(e, idx) => `${e.section}-${e.index}-${e.field}-${idx}`}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button variant="secondary" onClick={onReset} disabled={mutation.isPending}>
              <IconArrowLeft aria-hidden="true" />
              重选指标
            </Button>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={runDryRun}
                disabled={!parsedPayload || mutation.isPending}
              >
                <IconCheck aria-hidden="true" />
                {mutation.isPending ? "校验中…" : "预检校验（dry_run）"}
              </Button>
              <Button type="button" onClick={runCommit} disabled={!canCommit}>
                <IconFileImport aria-hidden="true" />
                确认原子写入
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
