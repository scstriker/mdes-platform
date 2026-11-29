import { useEffect, useMemo } from "react";
import { Link } from "react-router";
import { useQueryState } from "nuqs";
import {
  toStatisticListItem,
  V2_SEED_STATISTICS,
  type CatalogRecord,
  type StatisticListItem,
} from "@mdes/shared";
import {
  IconArrowRight,
  IconExternalLink,
  IconFilterOff,
  IconSearch,
} from "@tabler/icons-react";
import {
  EmptyState,
  Field,
  formatNumber,
  Notice,
  TextLink,
} from "@/components/itei";
import { FilterSelect, type FilterOption } from "@/components/layout/filter-select";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogList, useStatisticsList } from "@/lib/api";
import { cn } from "@/lib/utils";

const CATEGORY_OPTIONS: FilterOption[] = [
  { value: "监管年报", label: "官方监管统计年报" },
  { value: "上市公司财报", label: "上市公司年度报告" },
];

const AGENCY_OPTIONS: FilterOption[] = [
  { value: "国家药品监督管理局", label: "国家药品监督管理局" },
  { value: "联影医疗", label: "上海联影医疗（688271.SH）" },
];

const PERIOD_OPTIONS: FilterOption[] = [
  { value: "2026-04", label: "2026-04" },
  { value: "2026-02", label: "2026-02" },
];

const FALLBACK_STAT_MAP = new Map<string, StatisticListItem>(
  V2_SEED_STATISTICS.map((s) => [s.statistic_id, toStatisticListItem(s)]),
);

export default function SourcesQueryPage() {
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });
  const [category, setCategory] = useQueryState("category", { defaultValue: "", shallow: false });
  const [agency, setAgency] = useQueryState("agency", { defaultValue: "", shallow: false });
  const [period, setPeriod] = useQueryState("period", { defaultValue: "", shallow: false });
  const [focusedId, setFocusedId] = useQueryState("id", { defaultValue: "", shallow: false });

  const catalogQuery = useCatalogList({
    kind: "source",
    q: q.trim() || undefined,
    category: category || undefined,
    period: period || undefined,
    limit: 100,
  });

  const statsListQuery = useStatisticsList({ limit: 100 });

  const statById = useMemo(() => {
    const map = new Map<string, StatisticListItem>(FALLBACK_STAT_MAP);
    for (const item of statsListQuery.data?.items ?? []) {
      map.set(item.statistic_id, item);
    }
    return map;
  }, [statsListQuery.data]);

  const filteredItems = useMemo(() => {
    const raw = catalogQuery.data?.items ?? [];
    const byAgency = agency
      ? raw.filter((r) => {
          const text = `${r.title} ${r.subtitle} ${r.source_title} ${r.summary_fields.map((f) => f.value).join(" ")}`;
          return text.includes(agency);
        })
      : raw;

    if (!focusedId) return byAgency;
    const idx = byAgency.findIndex((r) => r.id === focusedId || r.slug === focusedId || r.code === focusedId);
    if (idx <= 0) return byAgency;
    const ordered = [...byAgency];
    const [target] = ordered.splice(idx, 1);
    ordered.unshift(target!);
    return ordered;
  }, [catalogQuery.data, agency, focusedId]);

  const focusedRecord = useMemo(
    () =>
      focusedId
        ? filteredItems.find((r) => r.id === focusedId || r.slug === focusedId || r.code === focusedId) ?? null
        : null,
    [filteredItems, focusedId],
  );

  useEffect(() => {
    if (!focusedRecord || typeof document === "undefined") return;
    const el = document.getElementById(`source-entry-${focusedRecord.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focusedRecord]);

  const hasFilters = Boolean(q.trim() || category || agency || period || focusedId);

  function resetFilters() {
    void setQ(null);
    void setCategory(null);
    void setAgency(null);
    void setPeriod(null);
    void setFocusedId(null);
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="官方来源"
        link={{ label: "全部统计成果 →", to: "/statistics" }}
      />

      {/* 定位提示横幅（通过 ?id=rep-ann-28 等旧链接直达时呈现） */}
      {focusedRecord && (
        <Notice
          tone="info"
          title={`已定位官方来源文献：${focusedRecord.title}（${focusedRecord.id}）`}
          action={
            <Button variant="secondary" size="sm" onClick={() => void setFocusedId(null)}>
              取消置顶
            </Button>
          }
        >
          已置顶展示该文献的原始发布信息及引用本来源的统计成果（共{" "}
          {Array.isArray(focusedRecord.detail?.cited_statistics) ? focusedRecord.detail.cited_statistics.length : 0}{" "}
          项）。
        </Notice>
      )}

      {/* 单行筛选栏 */}
      <section aria-label="官方来源筛选条件" className="grid gap-3 border-b border-border pb-4">
        <div className="grid gap-4 md:grid-cols-12">
          <Field label="来源标题 / 编号" className="md:col-span-5">
            <div className="relative flex items-center">
              <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-ink-muted" />
              <Input
                type="search"
                value={q}
                onChange={(e) => void setQ(e.target.value || null)}
                placeholder="输入报告名称、发布机构或编号（如 rep-ann-28）…"
                className="pl-9"
              />
            </div>
          </Field>

          <FilterSelect
            label="文献类别"
            value={category}
            onChange={(val) => void setCategory(val || null)}
            options={CATEGORY_OPTIONS}
            allLabel="全部类别"
            className="md:col-span-3"
          />

          <FilterSelect
            label="发布机构"
            value={agency}
            onChange={(val) => void setAgency(val || null)}
            options={AGENCY_OPTIONS}
            allLabel="全部机构"
            className="md:col-span-2"
          />

          <FilterSelect
            label="发布期次"
            value={period}
            onChange={(val) => void setPeriod(val || null)}
            options={PERIOD_OPTIONS}
            allLabel="全部期次"
            className="md:col-span-2"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
          <span>
            收录 <strong className="font-semibold tabular-nums text-ink">{formatNumber(filteredItems.length)}</strong> 份官方来源文献
          </span>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <IconFilterOff size={15} aria-hidden="true" />
              重置条件
            </Button>
          )}
        </div>
      </section>

      {catalogQuery.isError ? (
        <QueryError error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />
      ) : catalogQuery.isPending && filteredItems.length === 0 ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="未找到匹配的官方来源文献"
          description="请尝试调整发布机构、类别或期次筛选条件。"
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                查看全部官方来源
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-border border-b border-border">
          {filteredItems.map((src) => (
            <SourceRecordRow
              key={src.id}
              record={src}
              highlighted={focusedRecord?.id === src.id}
              statById={statById}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SourceRecordRow({
  record,
  highlighted,
  statById,
}: {
  record: CatalogRecord;
  highlighted: boolean;
  statById: ReadonlyMap<string, StatisticListItem>;
}) {
  const detail = record.detail ?? {};
  const citedIds = Array.isArray(detail.cited_statistics) ? (detail.cited_statistics as string[]) : [];
  const citedStats = citedIds
    .map((id) => statById.get(id))
    .filter((s): s is StatisticListItem => Boolean(s));

  const metaParts = [record.category, record.period, record.source_page].filter(Boolean);

  return (
    <li
      id={`source-entry-${record.id}`}
      data-testid={`source-row-${record.id}`}
      className={cn(
        "grid gap-4 py-5 transition-colors",
        highlighted && "border-l-4 border-l-brand-navy bg-info-bg/40 px-4",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 caption text-ink-muted">
            <span className="code font-semibold text-brand-navy">{record.code ?? record.id}</span>
            {metaParts.length > 0 && <span aria-hidden="true">·</span>}
            {metaParts.length > 0 && <span>{metaParts.join(" · ")}</span>}
          </p>
          <h2 className="title-sub text-brand-navy">{record.title}</h2>
          <p className="body-sm text-ink-muted">{record.subtitle}</p>
        </div>

        {record.source_url && (
          <a
            href={record.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            查看原文
            <IconExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {record.summary_fields.map((f) => (
          <div key={f.label} className="grid gap-0.5">
            <dt className="caption text-ink-muted">{f.label}</dt>
            <dd className="body-sm text-ink">
              {f.href ? (
                <TextLink to={f.href} className="font-semibold">
                  {f.value}
                </TextLink>
              ) : (
                f.value
              )}
            </dd>
          </div>
        ))}
      </dl>

      {citedStats.length > 0 && (
        <div className="grid gap-2 border-t border-border pt-3">
          <p className="caption font-semibold text-ink-muted">
            引用本来源的统计成果（{citedStats.length} 项）
          </p>
          <ul className="divide-y divide-border">
            {citedStats.map((st) => {
              const kpiText = st.summary_kpi.headline_value.endsWith("%")
                ? st.summary_kpi.headline_value
                : st.summary_kpi.unit === "%"
                  ? `${st.summary_kpi.headline_value}%`
                  : `${st.summary_kpi.headline_value} ${st.summary_kpi.unit}`;
              return (
                <li key={st.statistic_id} className="flex flex-wrap items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <Link
                    to={`/statistics/${encodeURIComponent(st.statistic_id)}`}
                    className="body-sm font-semibold text-brand-navy hover:underline focus-ring"
                  >
                    {st.title}
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="caption font-semibold tabular-nums text-ink-muted">
                      {st.summary_kpi.period} · {kpiText}
                    </span>
                    <IconArrowRight size={14} className="text-ink-muted" aria-hidden="true" />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}
