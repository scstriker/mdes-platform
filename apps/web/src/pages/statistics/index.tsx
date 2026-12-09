import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { parseAsString, useQueryState } from "nuqs";
import { IconRotate, IconSearch } from "@tabler/icons-react";
import {
  formatStatPeriodLabel,
  STATISTIC_OUTPUT_FORM_LABEL,
  type StatisticListItem,
  type StatisticOutputForm,
} from "@mdes/shared";
import { EmptyState } from "@/components/itei";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { LEVEL1_SECTIONS, SYSTEM_INDICATORS } from "@/content/system-v3";
import { useStatisticDetail, useStatisticsList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";
import { StatisticHoverPreviewCard } from "./hover-preview-card";

const FORM_OPTIONS: readonly { value: "" | StatisticOutputForm; label: string }[] = [
  { value: "", label: "全部" },
  { value: "briefing", label: STATISTIC_OUTPUT_FORM_LABEL.briefing },
  { value: "chart", label: STATISTIC_OUTPUT_FORM_LABEL.chart },
  { value: "matrix_table", label: STATISTIC_OUTPUT_FORM_LABEL.matrix_table },
  { value: "product_gallery", label: STATISTIC_OUTPUT_FORM_LABEL.product_gallery },
  { value: "specification", label: STATISTIC_OUTPUT_FORM_LABEL.specification },
  { value: "enterprise_pool", label: STATISTIC_OUTPUT_FORM_LABEL.enterprise_pool },
];

const V3_INDICATOR_BY_SEQ = new Map(SYSTEM_INDICATORS.map((ind) => [ind.seq, ind]));
const LEVEL1_BY_NAME = new Map(LEVEL1_SECTIONS.map((sec) => [sec.name, sec]));

function formatKpiLine(value: string, unit: string): string {
  const cleanVal = value.replace(/,/g, "");
  if (!unit) return cleanVal;
  if (unit === "%") return cleanVal.endsWith("%") ? cleanVal : `${cleanVal}%`;
  return `${cleanVal} ${unit}`;
}

function simplifySourceOrg(raw: string): string {
  if (raw.includes("Medical Design")) return "MDO 榜单 · 沪深北及港交所";
  if (raw.includes("国家药监局") && raw.includes("器审中心")) return "国家药监局 · 器审中心";
  if (raw.includes("NMPA") && raw.includes("CMDE")) return "国家药监局 · 注册人官图";
  return raw;
}

function formatShortClusterLabel(level1Name: string): string {
  return level1Name.replace(/^[一二三四五六]、/, "");
}

function formatCompactTraceLabel(v3Seqs: readonly string[]): { text: string; href: string } | null {
  const indicators = v3Seqs
    .map((seq) => V3_INDICATOR_BY_SEQ.get(seq))
    .filter((ind): ind is NonNullable<typeof ind> => Boolean(ind));
  if (indicators.length === 0) return null;
  const first = indicators[0]!;
  const seqSummary =
    indicators.length === 1
      ? first.seq
      : indicators.length === 2
        ? `${indicators[0]!.seq} / ${indicators[1]!.seq}`
        : `${indicators[0]!.seq}–${indicators[indicators.length - 1]!.seq}`;
  const shortDomain = formatShortClusterLabel(first.level1);
  return {
    text: `${seqSummary} ${shortDomain}`,
    href: `/system/${first.seq}`,
  };
}

export default function StatisticsIndexPage() {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [form, setForm] = useQueryState("form", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [cluster, setCluster] = useQueryState("cluster", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [v3Seq, setV3Seq] = useQueryState("v3_seq", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [topic, setTopic] = useQueryState("topic", parseAsString.withDefault("").withOptions({ scroll: false }));
  const [entity, setEntity] = useQueryState("entity", parseAsString.withDefault("").withOptions({ scroll: false }));

  // 中文输入法合成保护
  const [inputText, setInputText] = useState(q);
  const composingRef = useRef(false);

  useEffect(() => {
    if (!composingRef.current) {
      setInputText(q);
    }
  }, [q]);

  const activeForm = (FORM_OPTIONS.some((o) => o.value === form) ? form : "") as "" | StatisticOutputForm;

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

  // 悬停预览状态（130ms 防误触延迟 + 自动避让视口边界 + 详情预热）
  const [hovered, setHovered] = useState<{ item: StatisticListItem; left: number; top: number } | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hoveredDetailQuery = useStatisticDetail(
    hovered?.item.statistic_id ?? "",
    undefined,
    Boolean(hovered?.item.statistic_id),
  );

  const clearHover = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHovered(null);
  }, []);

  const scheduleHover = useCallback((item: StatisticListItem, anchor: HTMLElement, immediate = false) => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    const computeAndShow = () => {
      if (typeof window === "undefined") return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const estW = Math.min(512, vw - 32);
      const estH = 380;
      let left = Math.min(rect.right + 18, vw - estW - 16);
      if (left < rect.left + 120 && vw > estW + 40) {
        left = Math.max(16, vw - estW - 24);
      }
      let top = rect.top - 16;
      if (top + estH > vh - 16) {
        top = Math.max(64, vh - estH - 16);
      }
      if (top < 64) top = 64;
      setHovered({ item, left: Math.round(left), top: Math.round(top) });
    };
    if (immediate) {
      computeAndShow();
    } else {
      hoverTimerRef.current = setTimeout(computeAndShow, 130);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => clearHover();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, [clearHover]);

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
      {/* 白底单行刊头：对齐 /trade 与 /regulation/registrations 极简政务范式 */}
      <section className="bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3.5 gap-y-1">
              <h1 className="title-page-compact text-ink">统计成果库</h1>
              <p className="body text-ink-muted md:border-l md:border-border-strong md:pl-3.5">
                基于监测指标定期生成的运行简报、统计图表、技术规格与企业名录
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-5 body-sm">
              <Link to="/reports" className="font-semibold text-link hover:underline focus-ring">
                深度报告
              </Link>
              <Link to="/system" className="font-semibold text-link hover:underline focus-ring">
                指标口径
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 浅灰单行筛选带：形态切换 + 检索 + 领域 */}
      <section aria-label="成果筛选" className="border-t border-border bg-surface-sunken">
        <div className="mx-auto w-full max-w-content px-4 py-3.5 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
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
                      "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm font-semibold transition-colors duration-150 focus-ring",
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

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <span className="sr-only">搜索成果名称、税号或企业</span>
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
                  placeholder="检索成果名称、税号或企业…"
                  className={cn(controlClass, "h-8 w-56 rounded-sm pl-8 body-sm")}
                />
              </label>

              <label>
                <span className="sr-only">按业务领域筛选</span>
                <select
                  value={cluster}
                  onChange={(e) => void setCluster(e.target.value || null)}
                  className={cn(controlClass, "h-8 rounded-sm body-sm")}
                >
                  <option value="">全部领域</option>
                  {LEVEL1_SECTIONS.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {formatShortClusterLabel(sec.name)}
                    </option>
                  ))}
                </select>
              </label>

              {hasFilters && (
                <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 rounded-sm">
                  <IconRotate size={14} aria-hidden="true" />
                  重置
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 白底通栏：政务公报三线目录表（鼠标悬停名称弹出实景可视化预览） */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
          {listQuery.isLoading ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink-muted">
              正在加载统计成果目录…
            </div>
          ) : listQuery.isError ? (
            <div className="border-t-2 border-t-brand-navy border-b border-border bg-surface p-6 body-sm text-ink">
              成果目录加载失败：{listQuery.error.message}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="未找到匹配的统计成果"
              description="请尝试放宽关键词或切换成果形态与业务领域筛选条件。"
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={resetAll} className="h-8 rounded-sm">
                    清空筛选
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border-t-2 border-t-brand-navy border-b border-border-strong body-sm">
                <caption className="sr-only">医疗器械统计成果目录（共 {total} 项）</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-sunken caption font-bold text-brand-navy">
                    <th scope="col" className="px-3 py-2.5 text-left">
                      成果名称与数据来源
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5 text-left whitespace-nowrap">
                      形态
                    </th>
                    <th scope="col" className="w-44 px-3 py-2.5 text-right whitespace-nowrap">
                      核心读数
                    </th>
                    <th scope="col" className="w-44 px-3 py-2.5 text-left whitespace-nowrap">
                      溯源指标
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => {
                    const detailHref = `/statistics/${encodeURIComponent(item.statistic_id)}`;
                    const itemForm = item.output_form ?? "chart";
                    const formLabel = STATISTIC_OUTPUT_FORM_LABEL[itemForm] ?? "统计图表";
                    const kpiLine = formatKpiLine(item.summary_kpi.headline_value, item.summary_kpi.unit);
                    const periodText = formatStatPeriodLabel(item.summary_kpi.period);
                    const firstInd = item.v3_seqs
                      .map((seq) => V3_INDICATOR_BY_SEQ.get(seq))
                      .find((ind): ind is NonNullable<typeof ind> => Boolean(ind));
                    const clusterName = firstInd
                      ? formatShortClusterLabel(LEVEL1_BY_NAME.get(firstInd.level1)?.name ?? firstInd.level1)
                      : "";
                    const sourceLine = [simplifySourceOrg(item.source_org), clusterName].filter(Boolean).join(" · ");
                    const traceInfo = formatCompactTraceLabel(item.v3_seqs);
                    const isPreviewing = hovered?.item.statistic_id === item.statistic_id;

                    return (
                      <tr
                        key={item.statistic_id}
                        data-testid={`stat-row-${item.statistic_id}`}
                        className={cn(
                          "transition-colors duration-150 hover:bg-info-bg",
                          isPreviewing && "bg-info-bg",
                        )}
                      >
                        <td className="px-3 py-3.5 align-middle">
                          <Link
                            to={detailHref}
                            onMouseEnter={(e) => scheduleHover(item, e.currentTarget)}
                            onMouseLeave={clearHover}
                            onFocus={(e) => scheduleHover(item, e.currentTarget, true)}
                            onBlur={clearHover}
                            onClick={clearHover}
                            className="inline-block body font-semibold text-ink transition-colors hover:text-brand-navy hover:underline focus-ring"
                          >
                            {item.title}
                          </Link>
                          {sourceLine && <div className="mt-0.5 caption text-ink-muted">{sourceLine}</div>}
                        </td>

                        <td className="px-3 py-3.5 align-middle body-sm text-ink-muted whitespace-nowrap">
                          {formLabel}
                        </td>

                        <td className="px-3 py-3.5 text-right align-middle tabular-nums whitespace-nowrap">
                          <div className="body-sm font-bold text-brand-navy">{kpiLine}</div>
                          <div className="mt-0.5 caption text-ink-muted">{periodText}</div>
                        </td>

                        <td className="px-3 py-3.5 align-middle caption whitespace-nowrap">
                          {traceInfo ? (
                            <Link to={traceInfo.href} className="text-link hover:underline focus-ring">
                              {traceInfo.text}
                            </Link>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 悬停实景可视化预览浮窗 */}
      {hovered && (
        <StatisticHoverPreviewCard
          item={hovered.item}
          liveStat={hoveredDetailQuery.data?.statistic}
          position={{ left: hovered.left, top: hovered.top }}
        />
      )}
    </div>
  );
}
