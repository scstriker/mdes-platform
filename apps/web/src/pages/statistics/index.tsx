import { useMemo } from "react";
import { Link } from "react-router";
import { useQueryState } from "nuqs";
import { IconRotate } from "@tabler/icons-react";
import { EmptyState, formatNumber, Sparkline, Tag } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { controlClass } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SYSTEM_INDICATORS } from "@/content/system-v3";
import { useStatisticsList } from "@/lib/api";
import { cn } from "@/lib/utils";

const TOPIC_OPTIONS = [
  { value: "", label: "全部主题" },
  { value: "overview", label: "产业总览" },
  { value: "markets", label: "市场与招采" },
  { value: "products", label: "产品与型号" },
  { value: "enterprises", label: "企业经营与研发" },
  { value: "regulation", label: "审评注册准入" },
  { value: "trade", label: "海关进出口贸易" },
  { value: "policies", label: "产业政策与指导原则" },
  { value: "innovation", label: "技术创新与对标" },
] as const;

const V3_SEQ_OPTIONS = SYSTEM_INDICATORS.map((ind) => ({
  value: ind.seq,
  label: `${ind.seq} ${ind.name}`,
}));

const INDICATOR_BY_SEQ = new Map(SYSTEM_INDICATORS.map((ind) => [ind.seq, ind]));

function formatStatListKpi(headlineValue: string, unit: string): string {
  if (headlineValue.endsWith("%")) return headlineValue;
  if (unit === "%") return `${headlineValue}%`;
  return unit ? `${headlineValue} ${unit}` : headlineValue;
}

/**
 * 统计成果库列表页（/statistics）：
 * - 统一采用 PageHead + 单行筛选栏 + 极简列表；
 * - 每行仅保留结论标题、单行平实来源/期间/单位元信息（最多 1 枚关键警示标签）及右侧数值与趋势微图。
 */
export default function StatisticsLibraryPage() {
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });
  const [topic, setTopic] = useQueryState("topic", { defaultValue: "", shallow: false });
  const [v3Seq, setV3Seq] = useQueryState("v3_seq", { defaultValue: "", shallow: false });
  const [forecast, setForecast] = useQueryState("forecast", { defaultValue: "", shallow: false });
  const [hasBreak, setHasBreak] = useQueryState("break", { defaultValue: "", shallow: false });
  const [entity, setEntity] = useQueryState("entity", { defaultValue: "", shallow: false });

  const queryParams = useMemo(
    () => ({
      q: q.trim() || undefined,
      topic: topic || undefined,
      v3_seq: v3Seq || undefined,
      entity: entity || undefined,
      has_forecast: forecast === "1" ? true : undefined,
      has_break: hasBreak === "1" ? true : undefined,
      limit: 100,
    }),
    [q, topic, v3Seq, entity, forecast, hasBreak],
  );

  const listQuery = useStatisticsList(queryParams);
  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? items.length;

  const hasActiveFilters = Boolean(q.trim() || topic || v3Seq || forecast || hasBreak || entity);

  function resetAllFilters() {
    void setQ(null);
    void setTopic(null);
    void setV3Seq(null);
    void setForecast(null);
    void setHasBreak(null);
    void setEntity(null);
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
      <PageHead title="统计成果库" link={{ label: "指标与口径", to: "/system" }} />

      {/* 单行筛选栏 */}
      <div
        role="region"
        aria-label="统计成果筛选"
        className="grid grid-cols-1 gap-3 border border-border bg-surface-sunken p-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
      >
        <div className="grid gap-1 lg:col-span-4">
          <label htmlFor="statistics-keyword-input" className="caption font-semibold text-ink-muted">
            关键词检索
          </label>
          <input
            id="statistics-keyword-input"
            type="search"
            value={q}
            onChange={(e) => void setQ(e.target.value || null)}
            placeholder="检索统计标题、指标或来源机构…"
            className={cn(controlClass, "h-9 body-sm")}
          />
        </div>

        <div className="grid gap-1 lg:col-span-2">
          <label htmlFor="statistics-topic-select" className="caption font-semibold text-ink-muted">
            研究主题
          </label>
          <select
            id="statistics-topic-select"
            value={topic}
            onChange={(e) => void setTopic(e.target.value || null)}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {TOPIC_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1 lg:col-span-3">
          <label htmlFor="statistics-v3-select" className="caption font-semibold text-ink-muted">
            关联指标
          </label>
          <select
            id="statistics-v3-select"
            value={v3Seq}
            onChange={(e) => void setV3Seq(e.target.value || null)}
            className={cn(controlClass, "h-9 body-sm")}
          >
            <option value="">全部指标</option>
            {V3_SEQ_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:col-span-3 lg:h-9">
          <label className="inline-flex cursor-pointer items-center gap-2 body-sm text-ink">
            <Checkbox
              checked={forecast === "1"}
              onCheckedChange={(checked) => void setForecast(checked === true ? "1" : null)}
            />
            <span>含预测</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 body-sm text-ink">
            <Checkbox
              checked={hasBreak === "1"}
              onCheckedChange={(checked) => void setHasBreak(checked === true ? "1" : null)}
            />
            <span>含口径断点</span>
          </label>
        </div>
      </div>

      {/* 结果计数与重置 */}
      <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
        <span className="tabular-nums">
          共 {formatNumber(total)} 项统计{entity ? ` · 关联对象：${entity}` : ""}
        </span>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetAllFilters}>
            <IconRotate size={14} aria-hidden="true" />
            重置筛选
          </Button>
        )}
      </div>

      {/* 极简统计列表 */}
      {listQuery.isError ? (
        <QueryError error={listQuery.error} onRetry={() => void listQuery.refetch()} />
      ) : listQuery.isPending && items.length === 0 ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="未找到符合条件的统计成果"
          description="请调整研究主题、关联指标或关键词后重试。"
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={resetAllFilters}>
                重置筛选
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((item) => {
            const kpiValueText = formatStatListKpi(item.summary_kpi.headline_value, item.summary_kpi.unit);
            const metaText = [
              item.source_org,
              item.summary_kpi.period,
              item.summary_kpi.unit ? `单位：${item.summary_kpi.unit}` : "",
            ]
              .filter(Boolean)
              .join(" · ");

            const traceableIndicators = (item.v3_seqs ?? [])
              .map((seq) => INDICATOR_BY_SEQ.get(seq))
              .filter((ind): ind is NonNullable<typeof ind> => Boolean(ind));

            return (
              <li
                key={item.statistic_id}
                data-testid={`stat-row-${item.statistic_id}`}
                className="flex flex-col justify-between gap-3 py-4 transition-colors hover:bg-surface-sunken/50 md:flex-row md:items-center md:gap-6 md:px-3"
              >
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <h2 className="title-sub text-ink">
                    <Link
                      to={`/statistics/${encodeURIComponent(item.statistic_id)}`}
                      className="hover:text-brand-navy hover:underline focus-ring"
                    >
                      {item.title}
                    </Link>
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 caption text-ink-muted">
                    <span>{metaText}</span>
                    {traceableIndicators.length > 0 && (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <span aria-hidden="true">·</span>
                        <span>指标回溯：</span>
                        {traceableIndicators.map((ind, idx) => (
                          <span key={ind.seq} className="inline-flex items-center gap-1">
                            {idx > 0 && <span aria-hidden="true">/</span>}
                            <Link
                              to={ind.subpageHref}
                              className="text-ink hover:text-brand-navy hover:underline focus-ring"
                            >
                              {ind.level1}
                            </Link>
                            <span aria-hidden="true">›</span>
                            <Link
                              to={`/system/${ind.seq}`}
                              className="text-link hover:underline focus-ring"
                            >
                              {ind.seq} {ind.name}
                            </Link>
                          </span>
                        ))}
                      </span>
                    )}
                    {item.has_methodology_break ? (
                      <Tag size="sm" tone="warning">
                        含口径断点
                      </Tag>
                    ) : item.has_forecast ? (
                      <Tag size="sm" tone="info">
                        含预测
                      </Tag>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border pt-3 md:w-64 md:justify-end md:border-t-0 md:pt-0">
                  <div className="grid gap-0.5 md:text-right">
                    <span className="numeral-sm tabular-nums text-brand-navy">{kpiValueText}</span>
                    {item.summary_kpi.delta_label && (
                      <span className="caption text-ink-muted">{item.summary_kpi.delta_label}</span>
                    )}
                  </div>
                  {item.summary_kpi.sparkline && item.summary_kpi.sparkline.length >= 2 && (
                    <div className="w-24 shrink-0">
                      <Sparkline values={item.summary_kpi.sparkline} label={`${item.title}趋势微图`} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
