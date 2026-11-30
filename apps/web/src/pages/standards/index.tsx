import { useMemo } from "react";
import { useQueryState } from "nuqs";
import {
  detectCatalogAliasCorrection,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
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
  Tag,
  TextLink,
} from "@/components/itei";
import { FilterSelect, type FilterOption } from "@/components/layout/filter-select";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogList } from "@/lib/api";

const NATURE_OPTIONS: FilterOption[] = [
  { value: "强制性行业标准", label: "强制性行业标准（YY）" },
  { value: "强制性国家标准", label: "强制性国家标准（GB）" },
];

const SEED_STANDARDS = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "standard");

type ReferencedByItem = { label: string; href: string };

export default function StandardsQueryPage() {
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });
  const [subkind, setSubkind] = useQueryState("subkind", { defaultValue: "", shallow: false });

  const catalogQuery = useCatalogList({
    kind: "standard",
    q: q.trim() || undefined,
    subkind: subkind || undefined,
    limit: 100,
  });

  const aliasCorrection = useMemo(
    () => catalogQuery.data?.alias_correction ?? detectCatalogAliasCorrection(q, SEED_STANDARDS),
    [catalogQuery.data?.alias_correction, q],
  );

  const items = useMemo(() => catalogQuery.data?.items ?? [], [catalogQuery.data]);
  const hasFilters = Boolean(q.trim() || subkind);

  function resetFilters() {
    void setQ(null);
    void setSubkind(null);
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="技术标准"
        link={{ label: "检验检测机构 →", to: "/institutions?subkind=检验检测" }}
      />

      {/* 单行编号优先检索栏 */}
      <section aria-label="技术标准筛选条件" className="grid gap-3 border-b border-border pb-4">
        <div className="grid gap-4 md:grid-cols-12">
          <Field label="标准编号或器械关键词" className="md:col-span-8">
            <div className="relative flex items-center">
              <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-ink-muted" />
              <Input
                type="search"
                value={q}
                onChange={(e) => void setQ(e.target.value || null)}
                placeholder="输入标准编号（如 YY 9706.233-2021、GB 9706.1-2020）或器械名称（如 磁共振）…"
                className="pl-9"
              />
            </div>
          </Field>

          <FilterSelect
            label="标准性质"
            value={subkind}
            onChange={(val) => void setSubkind(val || null)}
            options={NATURE_OPTIONS}
            allLabel="全部标准性质"
            className="md:col-span-4"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
          <span>常用检索：YY 9706.233-2021 · GB 9706.1-2020 · 磁共振</span>

          <div className="flex items-center gap-3">
            <span>
              匹配 <strong className="font-semibold tabular-nums text-ink">{formatNumber(items.length)}</strong> 项标准
            </span>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <IconFilterOff size={15} aria-hidden="true" />
                重置条件
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* 历史废止或常见误写标准号自动纠偏提示 */}
      {aliasCorrection && (
        <Notice
          tone="warning"
          title={`标准编号纠偏提示：您输入的「${aliasCorrection.queried}」现行规范编号为 ${aliasCorrection.canonical_code}`}
          action={
            <Button variant="secondary" size="sm" onClick={() => void setQ(aliasCorrection.canonical_code)}>
              切换为 {aliasCorrection.canonical_code}
            </Button>
          }
        >
          {aliasCorrection.explanation}
        </Notice>
      )}

      {catalogQuery.isError ? (
        <QueryError error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />
      ) : catalogQuery.isPending && items.length === 0 ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="未检索到匹配的技术标准条目"
          description="请核对标准编号中的点号与年代号，或输入器械品类关键词（如 磁共振、医用电气设备）。"
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                显示全部现行标准
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-border border-b border-border">
          {items.map((std) => (
            <StandardRecordRow
              key={std.id}
              record={std}
              isCorrectedTarget={Boolean(aliasCorrection && aliasCorrection.canonical_code === std.code)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function StandardRecordRow({
  record,
  isCorrectedTarget,
}: {
  record: CatalogRecord;
  isCorrectedTarget: boolean;
}) {
  const detail = record.detail ?? {};
  const nature = typeof detail.standard_nature === "string" ? detail.standard_nature : record.subkind ?? "技术标准";
  const status = typeof detail.status === "string" ? detail.status : "现行";
  const replaces = typeof detail.replaces === "string" ? detail.replaces : null;
  const effectiveDate = typeof detail.effective_date === "string" ? detail.effective_date : record.period ?? null;
  const referencedBy = Array.isArray(detail.referenced_by) ? (detail.referenced_by as ReferencedByItem[]) : [];

  const metaParts = [
    nature,
    status,
    replaces ? `代替 ${replaces}` : null,
    effectiveDate ? `${effectiveDate} 实施` : null,
  ].filter(Boolean);

  return (
    <li data-testid={`std-row-${record.id}`} className="grid gap-3.5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 caption text-ink-muted">
            {record.code && <span className="code font-semibold text-brand-navy">{record.code}</span>}
            {isCorrectedTarget && (
              <Tag size="sm" tone="warning">
                标准纠偏
              </Tag>
            )}
            {record.code && metaParts.length > 0 && <span aria-hidden="true">·</span>}
            <span>{metaParts.join(" · ")}</span>
          </div>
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
            全国标准平台登记
            <IconExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-2 border-t border-border pt-3 sm:grid-cols-2">
        {record.summary_fields.map((f) => (
          <div key={f.label} className="grid gap-0.5">
            <dt className="caption text-ink-muted">{f.label}</dt>
            <dd className="body-sm text-ink">
              {f.href ? (
                f.href.startsWith("http") ? (
                  <a
                    href={f.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                  >
                    {f.value}
                    <IconExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : (
                  <TextLink to={f.href} className="font-semibold">
                    {f.value}
                  </TextLink>
                )
              ) : (
                f.value
              )}
            </dd>
          </div>
        ))}
      </dl>

      {referencedBy.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 caption text-ink-muted">
          <span>平台关联引用：</span>
          {referencedBy.map((ref) => (
            <TextLink key={ref.href} to={ref.href} className="inline-flex items-center gap-1 caption font-semibold">
              {ref.label}
              <IconArrowRight size={12} aria-hidden="true" />
            </TextLink>
          ))}
        </div>
      )}
    </li>
  );
}
