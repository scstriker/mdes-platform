import { useMemo, useState } from "react";
import { useQueryState } from "nuqs";
import type { CatalogRecord } from "@mdes/shared";
import {
  IconChevronDown,
  IconChevronUp,
  IconExternalLink,
  IconFilterOff,
  IconSearch,
} from "@tabler/icons-react";
import { EmptyState, Field, formatNumber } from "@/components/itei";
import { FilterSelect, type FilterOption } from "@/components/layout/filter-select";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogList } from "@/lib/api";

const REGION_OPTIONS: FilterOption[] = [
  { value: "全国", label: "国家级" },
  { value: "上海", label: "上海" },
  { value: "北京", label: "北京" },
  { value: "广东", label: "广东" },
];

const SUBKIND_OPTIONS: FilterOption[] = [
  { value: "国家级行政规范文件", label: "国家级行政规范文件" },
  { value: "揭榜挂帅专项政策", label: "揭榜挂帅专项政策" },
];

type PolicyClauseItem = {
  clause_no: string;
  target: string;
  summary: string;
  batches?: string[];
};

export default function PoliciesQueryPage() {
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });
  const [region, setRegion] = useQueryState("region", { defaultValue: "", shallow: false });
  const [subkind, setSubkind] = useQueryState("subkind", { defaultValue: "", shallow: false });
  const [focusedId, setFocusedId] = useQueryState("id", { defaultValue: "", shallow: false });

  const [manualCollapsed, setManualCollapsed] = useState<Set<string>>(() => new Set());

  const catalogQuery = useCatalogList({
    kind: "policy",
    q: q.trim() || undefined,
    region: region || undefined,
    subkind: subkind || undefined,
    limit: 100,
  });

  const items = useMemo(() => catalogQuery.data?.items ?? [], [catalogQuery.data]);
  const hasFilters = Boolean(q.trim() || region || subkind || focusedId);

  function resetFilters() {
    void setQ(null);
    void setRegion(null);
    void setSubkind(null);
    void setFocusedId(null);
  }

  function toggleRow(id: string) {
    setManualCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="产业政策"
        link={{ label: "注册审查指导原则 →", to: "/regulation/registrations?subkind=guideline" }}
      />

      {/* 单行筛选栏 */}
      <section aria-label="产业政策筛选条件" className="grid gap-3 border-b border-border pb-4">
        <div className="grid gap-4 md:grid-cols-12">
          <Field label="发文字号 / 政策标题 / 关键词" className="md:col-span-6">
            <div className="relative flex items-center">
              <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-ink-muted" />
              <Input
                type="search"
                value={q}
                onChange={(e) => void setQ(e.target.value || null)}
                placeholder="输入发文字号（如 国发〔2024〕7号）、设备更新或揭榜挂帅…"
                className="pl-9"
              />
            </div>
          </Field>

          <FilterSelect
            label="发文层级 / 地域"
            value={region}
            onChange={(val) => void setRegion(val || null)}
            options={REGION_OPTIONS}
            allLabel="全部层级"
            className="md:col-span-3"
          />

          <FilterSelect
            label="政策类型"
            value={subkind}
            onChange={(val) => void setSubkind(val || null)}
            options={SUBKIND_OPTIONS}
            allLabel="全部类型"
            className="md:col-span-3"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
          <span>
            收录 <strong className="font-semibold tabular-nums text-ink">{formatNumber(items.length)}</strong> 份政策文件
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
      ) : catalogQuery.isPending && items.length === 0 ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="未找到符合条件的产业政策"
          description="请尝试调整发文字号关键词或清空筛选条件。"
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                查看全部政策
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-border border-b border-border">
          {items.map((pol) => {
            const isExpanded = focusedId === pol.id || focusedId === pol.slug || !manualCollapsed.has(pol.id);
            return (
              <PolicyRow
                key={pol.id}
                record={pol}
                expanded={isExpanded}
                onToggle={() => toggleRow(pol.id)}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PolicyRow({
  record,
  expanded,
  onToggle,
}: {
  record: CatalogRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  const detail = record.detail ?? {};
  const clauses = Array.isArray(detail.clauses) ? (detail.clauses as PolicyClauseItem[]) : [];
  const metaParts = [record.subkind, record.region, record.period].filter(Boolean);

  return (
    <li id={`policy-entry-${record.id}`} data-testid={`policy-row-${record.id}`} className="grid gap-3.5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 caption text-ink-muted">
            {record.code && <span className="code font-semibold text-brand-navy">{record.code}</span>}
            {record.code && metaParts.length > 0 && <span aria-hidden="true">·</span>}
            <span>{metaParts.join(" · ")}</span>
          </p>
          <h2 className="title-sub text-brand-navy">{record.title}</h2>
          <p className="body-sm text-ink-muted">{record.subtitle}</p>
        </div>

        {clauses.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onToggle} aria-expanded={expanded}>
            {expanded ? (
              <>
                收起条款
                <IconChevronUp size={15} aria-hidden="true" />
              </>
            ) : (
              <>
                展开条款
                <IconChevronDown size={15} aria-hidden="true" />
              </>
            )}
          </Button>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
        {record.summary_fields.map((f) => (
          <div key={f.label} className="grid gap-0.5">
            <dt className="caption text-ink-muted">{f.label}</dt>
            <dd className="body-sm font-semibold text-ink">{f.value}</dd>
          </div>
        ))}
      </dl>

      {expanded && clauses.length > 0 && (
        <div className="grid gap-2.5 border border-border bg-surface-sunken p-4">
          <p className="caption font-semibold text-brand-navy">核心条款与实施批次</p>
          <ul className="divide-y divide-border border border-border bg-surface">
            {clauses.map((cl) => (
              <li key={cl.clause_no} className="grid gap-1.5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="code font-semibold text-brand-navy">{cl.clause_no}</span>
                  <span className="caption text-ink-muted">适用对象：{cl.target}</span>
                </div>
                <p className="body-sm text-ink">{cl.summary}</p>
                {cl.batches && cl.batches.length > 0 && (
                  <p className="caption text-ink-muted">
                    关联实施批次：{cl.batches.join("；")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
        <span>来源：{record.source_title}</span>
        {record.source_url && (
          <a
            href={record.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
          >
            查看原文
            <IconExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  );
}
