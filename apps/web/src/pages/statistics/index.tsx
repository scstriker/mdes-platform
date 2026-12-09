import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { parseAsString, useQueryState } from "nuqs";
import { IconArrowRight, IconRotate, IconSearch } from "@tabler/icons-react";
import {
  formatStatPeriodLabel,
  STATISTIC_OUTPUT_FORM_LABEL,
  STATISTIC_PROVENANCE_LABEL,
  type StatisticOutputForm,
} from "@mdes/shared";
import { EmptyState, Sparkline, Tag } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { LEVEL1_SECTIONS, SYSTEM_INDICATORS } from "@/content/system-v3";
import { useStatisticsList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";

const FORM_OPTIONS: readonly { value: "" | StatisticOutputForm; label: string }[] = [
  { value: "", label: "全部成果" },
  { value: "chart", label: "统计图表" },
  { value: "briefing", label: "监测简报" },
  { value: "matrix_table", label: "结构化表单" },
  { value: "product_gallery", label: "产品图鉴" },
  { value: "specification", label: "技术规格" },
  { value: "enterprise_pool", label: "企业名录" },
];

const V3_INDICATOR_BY_SEQ = new Map(SYSTEM_INDICATORS.map((ind) => [ind.seq, ind] as const));
const LEVEL1_BY_NAME = new Map(LEVEL1_SECTIONS.map((sec) => [sec.name, sec] as const));

const ACTIVE_V3_OPTIONS = SYSTEM_INDICATORS.filter((ind) => ind.phase === "phase1" || ind.phase === "partial").map(
  (ind) => ({
    value: ind.seq,
    label: `${ind.seq} ${ind.name}`,
  }),
);

function stripCommas(raw: string): string {
  return raw.replace(/,/g, "");
}

function formatKpiLine(value: string, unit: string): string {
  const clean = stripCommas(value).trim();
  if (!clean) return "—";
  if (!unit) return clean;
  if (unit === "%" && clean.endsWith("%")) return clean;
  return unit === "%" ? `${clean}%` : `${clean} ${unit}`;
}

/**
 * DIKW 第二层 · ITEI 研判（成果库 `/statistics`）：
 * - 白 / 浅灰通栏交替 + L1（h-8）成果形态切换与 IME 守卫检索栏；
 * - 统一承载由指标簇自动派生或公开年报/名录核验的 6 大多形态信息成果；
 * - 每条成果底部常显「指标回溯」，精确上溯至第一层指标簇工作台与 V3.0 指标口径页。
 */
export default function StatisticsIndexPage() {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [form, setForm] = useQueryState("form", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [cluster, setCluster] = useQueryState("cluster", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [v3Seq, setV3Seq] = useQueryState("v3_seq", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [topic, setTopic] = useQueryState("topic", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [entity, setEntity] = useQueryState("entity", parseAsString.withDefault("").withOptions({ scroll: false }));

  // 中文输入法合成保护：合成态仅更新受控输入，避免字母回弹与频繁 URL 写入
  const [inputText, setInputText] = useState(q);
  const composingRef = useRef(false);

  useEffect(() => {
    if (!composingRef.current) {
      setInputText(q);
    }
  }, [q]);

  const activeForm = (
    FORM_OPTIONS.some((o) => o.value === form) ? form : ""
  ) as "" | StatisticOutputForm;

  const queryParams = useMemo(
    () => ({
      q: q.trim() || undefined,
      form: activeForm || undefined,
      cluster: cluster || undefined,
      v3_seq: v3Seq || undefined,
      topic: topic || undefined,
      entity: entity || undefined,
      limit: 50,
    }),
    [q, activeForm, cluster, v3Seq, topic, entity],
  );

  const listQuery = useStatisticsList(queryParams);
  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const hasFilters = Boolean(q || activeForm || cluster || v3Seq || topic || entity);

  function resetAll() {
    setInputText("");
    void setQ(null);
    void setForm(null);
    void setCluster(null);
    void setV3Seq(null);
    void setTopic(null);
    void setEntity(null);
  }

  return (
    <div className="bg-surface">
      {/* 顶栏白底通栏：DIKW 信息层定位 + 指标体系/深度报告双轻链 */}
      <section className="border-b border-border bg-surface">
        <div className="container-itei py-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl space-y-1.5">
              <PageHead
                title="ITEI 研判 · 成果库"
                className="border-b-0 pb-0"
                link={{ label: "V3.0 指标与口径", to: "/system" }}
              />
              <p className="body-sm text-ink-muted">
                由第一层六大指标簇实采数据自动生成与权威核验汇编的监测简报、统计图表、结构化表单、产品图鉴、技术规格与标杆企业名录；每项成果均可精确回溯至指标簇工作台与对应指标口径。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 caption">
              <Link to="/reports" className="font-semibold text-link hover:underline focus-ring">
                进入深度报告库（知识层） →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 浅灰通栏筛选区：成果形态 L1 切换 + IME 检索与指标簇/指标筛查 */}
      <section aria-label="成果筛选" className="border-b border-border bg-surface-sunken">
        <div className="container-itei space-y-3 py-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按成果形态筛选">
            {FORM_OPTIONS.map((opt) => {
              const active = activeForm === opt.value;
              return (
                <button
                  key={opt.value || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void setForm(opt.value || null)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 caption font-semibold transition-colors focus-ring",
                    active
                      ? "border-brand-navy bg-brand-navy text-on-brand"
                      : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            <label className="relative md:col-span-5">
              <span className="sr-only">搜索成果标题、指标、企业或税号</span>
              <IconSearch
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={inputText}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  composingRef.current = false;
                  const val = e.currentTarget.value;
                  setInputText(val);
                  void setQ(val || null);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setInputText(val);
                  if (!composingRef.current) {
                    void setQ(val || null);
                  }
                }}
                placeholder="检索成果标题、海关税号、产品型号或企业名…"
                className={cn(controlClass, "h-8 w-full rounded-sm pl-8 body-sm")}
              />
            </label>

            <label className="md:col-span-3">
              <span className="sr-only">按一级指标簇筛选</span>
              <select
                value={cluster}
                onChange={(e) => void setCluster(e.target.value || null)}
                className={cn(controlClass, "h-8 w-full rounded-sm body-sm")}
              >
                <option value="">全部一级指标簇</option>
                {LEVEL1_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="md:col-span-3">
              <span className="sr-only">按 V3.0 具体指标筛选</span>
              <select
                value={v3Seq}
                onChange={(e) => void setV3Seq(e.target.value || null)}
                className={cn(controlClass, "h-8 w-full rounded-sm body-sm")}
              >
                <option value="">全部已上线 V3.0 指标</option>
                {ACTIVE_V3_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center justify-end md:col-span-1">
              {hasFilters && (
                <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 w-full rounded-sm">
                  <IconRotate size={14} aria-hidden="true" />
                  重置
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 白底通栏成果列表 */}
      <section className="bg-surface">
        <div className="container-itei space-y-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
            <span className="tabular-nums">
              共 <strong className="font-semibold text-ink">{total}</strong> 项成果
              {entity ? ` · 关联对象：${entity}` : ""}
            </span>
            <span>数据更新按第一层指标库实采发布批次同步</span>
          </div>

          {listQuery.isLoading ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink-muted">
              正在加载成果目录…
            </div>
          ) : listQuery.isError ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink">
              成果目录加载失败：{listQuery.error.message}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="未找到匹配的成果条目"
              description="请尝试放宽关键词或切换成果形态与指标簇筛选条件。"
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 rounded-sm">
                    清空全部筛选
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-border border-t-2 border-t-brand-navy border-b border-border bg-surface">
              {items.map((item) => {
                const detailHref = `/statistics/${encodeURIComponent(item.statistic_id)}`;
                const itemForm = item.output_form ?? "chart";
                const formLabel = STATISTIC_OUTPUT_FORM_LABEL[itemForm] ?? "统计图表";
                const provLabel =
                  item.provenance_tier ? STATISTIC_PROVENANCE_LABEL[item.provenance_tier] : "公开年报与名录核验";
                const kpiLine = formatKpiLine(item.summary_kpi.headline_value, item.summary_kpi.unit);
                const periodText = formatStatPeriodLabel(item.summary_kpi.period);
                const sparkValues = (item.summary_kpi.sparkline ?? []).filter(
                  (v): v is number => typeof v === "number" && Number.isFinite(v),
                );
                const tracedIndicators = item.v3_seqs
                  .map((seq) => V3_INDICATOR_BY_SEQ.get(seq))
                  .filter((ind): ind is NonNullable<typeof ind> => Boolean(ind));
                const primaryCluster = tracedIndicators[0]
                  ? LEVEL1_BY_NAME.get(tracedIndicators[0].level1)
                  : undefined;

                return (
                  <article
                    key={item.statistic_id}
                    data-testid={`stat-row-${item.statistic_id}`}
                    className="grid grid-cols-1 gap-4 py-4 transition-colors hover:bg-surface-sunken md:grid-cols-12 md:items-start md:px-3"
                  >
                    <div className="min-w-0 space-y-1.5 md:col-span-9">
                      <div className="flex flex-wrap items-center gap-2 caption text-ink-muted">
                        <Tag tone={itemForm === "chart" ? "brand" : "neutral"}>{formLabel}</Tag>
                        <span>{provLabel}</span>
                        <span>·</span>
                        <span>{item.source_org}</span>
                        {item.has_methodology_break && (
                          <>
                            <span>·</span>
                            <span className="text-brand-navy">含口径说明</span>
                          </>
                        )}
                      </div>

                      <h2 className="title-card text-ink">
                        <Link to={detailHref} className="hover:text-brand-navy hover:underline focus-ring">
                          {item.title}
                        </Link>
                      </h2>

                      <p className="body-sm text-ink-muted line-clamp-2">{item.insight}</p>

                      {tracedIndicators.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 caption text-ink-muted">
                          <span className="font-semibold text-brand-navy">指标回溯：</span>
                          {primaryCluster && (
                            <>
                              <Link
                                to={primaryCluster.subpageHref}
                                className="font-medium text-link hover:underline focus-ring"
                              >
                                {primaryCluster.name}
                              </Link>
                              <span aria-hidden="true">›</span>
                            </>
                          )}
                          {tracedIndicators.map((ind, idx) => (
                            <span key={ind.seq} className="inline-flex items-center gap-1">
                              {idx > 0 && <span aria-hidden="true">、</span>}
                              <Link
                                to={`/system/${ind.seq}`}
                                className="text-link hover:underline focus-ring"
                              >
                                {ind.seq} {ind.name}
                              </Link>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-row items-center justify-between gap-3 border-t border-border pt-2.5 md:col-span-3 md:flex-col md:items-end md:justify-start md:border-t-0 md:pt-0">
                      <div className="text-left md:text-right">
                        <div className="title-sub tabular-nums text-brand-navy">{kpiLine}</div>
                        <div className="caption text-ink-muted">{periodText}</div>
                        {item.summary_kpi.delta_label && (
                          <div className="mt-0.5 caption text-ink-muted">{item.summary_kpi.delta_label}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        {sparkValues.length >= 2 && (
                          <div className="w-24 shrink-0">
                            <Sparkline values={sparkValues} label={`${item.title} 趋势`} className="h-6 w-24" />
                          </div>
                        )}
                        <Link
                          to={detailHref}
                          className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                        >
                          查看
                          <IconArrowRight size={13} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
