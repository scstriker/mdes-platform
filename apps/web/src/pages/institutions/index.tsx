import { useMemo } from "react";
import { useQueryState } from "nuqs";
import type { CatalogRecord } from "@mdes/shared";
import { IconExternalLink, IconFilterOff, IconSearch } from "@tabler/icons-react";
import { EmptyState, Field, formatNumber, TextLink } from "@/components/itei";
import { FilterSelect, type FilterOption } from "@/components/layout/filter-select";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogList } from "@/lib/api";
import { cn } from "@/lib/utils";

const SERVICE_TYPES = [
  { key: "", label: "全部" },
  { key: "检验检测", label: "检验检测" },
  { key: "临床试验", label: "临床试验" },
  { key: "研发与临床研究", label: "研发与临床研究" },
] as const;

const REGION_OPTIONS: FilterOption[] = [
  { value: "湖北", label: "湖北" },
  { value: "上海", label: "上海" },
  { value: "北京", label: "北京" },
  { value: "广东", label: "广东" },
];

const SPECIALTY_OPTIONS: FilterOption[] = [
  { value: "医用超声设备", label: "医用超声设备" },
  { value: "磁共振", label: "磁共振" },
  { value: "手术机器人", label: "手术机器人" },
  { value: "医学影像", label: "医学影像" },
];

export default function InstitutionsQueryPage() {
  const [subkind, setSubkind] = useQueryState("subkind", { defaultValue: "", shallow: false });
  const [region, setRegion] = useQueryState("region", { defaultValue: "", shallow: false });
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });

  const catalogQuery = useCatalogList({
    kind: "institution",
    subkind: subkind || undefined,
    region: region || undefined,
    q: q.trim() || undefined,
    limit: 100,
  });

  const items = useMemo(() => catalogQuery.data?.items ?? [], [catalogQuery.data]);
  const hasFilters = Boolean(subkind || region || q.trim());
  const activeSubkind = SERVICE_TYPES.some((st) => st.key === subkind) ? subkind : "";
  const selectedSpecialty = SPECIALTY_OPTIONS.some((opt) => opt.value === q) ? q : "";

  function resetFilters() {
    void setSubkind(null);
    void setRegion(null);
    void setQ(null);
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="机构名录"
        link={{ label: "企业研究库 →", to: "/enterprises" }}
      />

      {/* 服务类型页签 */}
      <div
        role="tablist"
        aria-label="服务类型筛选"
        className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border"
      >
        {SERVICE_TYPES.map((st) => {
          const selected = activeSubkind === st.key;
          const tabId = `inst-tab-${st.key || "all"}`;
          return (
            <button
              key={st.label}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="inst-results-panel"
              onClick={() => void setSubkind(st.key || null)}
              className={cn(
                "-mb-px cursor-pointer border-b-2 py-2.5 body-sm transition-colors focus-ring",
                selected
                  ? "border-brand-navy font-semibold text-brand-navy"
                  : "border-transparent text-ink-muted hover:border-border-strong hover:text-ink",
              )}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      <div
        id="inst-results-panel"
        role="tabpanel"
        aria-labelledby={`inst-tab-${activeSubkind || "all"}`}
        className="grid gap-6"
      >
        {/* 单行地区 + 专业 + 关键词筛选栏 */}
      <section aria-label="机构名录筛选条件" className="grid gap-3 border-b border-border pb-4">
        <div className="grid gap-4 md:grid-cols-12">
          <FilterSelect
            label="所在省市（地区）"
            value={region}
            onChange={(val) => void setRegion(val || null)}
            options={REGION_OPTIONS}
            allLabel="全部地区"
            className="md:col-span-3"
          />

          <FilterSelect
            label="专业方向"
            value={selectedSpecialty}
            onChange={(val) => void setQ(val || null)}
            options={SPECIALTY_OPTIONS}
            allLabel="全部专业"
            className="md:col-span-3"
          />

          <Field label="专业方向 / 机构名称关键词" className="md:col-span-6">
            <div className="relative flex items-center">
              <IconSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-ink-muted" />
              <Input
                type="search"
                value={q}
                onChange={(e) => void setQ(e.target.value || null)}
                placeholder="输入专业方向（如 医用超声设备、磁共振）或机构名称…"
                className="pl-9"
              />
            </div>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
          <span>
            匹配 <strong className="font-semibold tabular-nums text-ink">{formatNumber(items.length)}</strong> 家机构
          </span>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <IconFilterOff size={15} aria-hidden="true" />
              重置筛选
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
          title="当前筛选条件下暂无匹配的机构记录"
          description="请尝试调整地区、服务类型或专业关键词。"
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                清空筛选条件
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-border border-b border-border">
          {items.map((inst) => (
            <InstitutionRow key={inst.id} record={inst} />
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}

function InstitutionRow({ record }: { record: CatalogRecord }) {
  const detail = record.detail ?? {};
  const city = typeof detail.city === "string" ? detail.city : null;
  const hostOrg = typeof detail.host_organization === "string" ? detail.host_organization : null;
  const specialties = Array.isArray(detail.specialties) ? (detail.specialties as string[]) : [];
  const capabilityNote = typeof detail.capability_note === "string" ? detail.capability_note : null;
  const officialUrl =
    typeof detail.official_url === "string"
      ? detail.official_url
      : record.source_url ?? null;

  const locationText =
    record.region && city && city !== record.region
      ? `${record.region} ${city}`
      : (record.region ?? city ?? null);
  const metaParts = [record.subkind, locationText].filter(Boolean);

  return (
    <li data-testid={`inst-row-${record.id}`} className="grid gap-3 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 caption text-ink-muted">
            {metaParts.length > 0 && <span>{metaParts.join(" · ")}</span>}
            {metaParts.length > 0 && record.code && <span aria-hidden="true">·</span>}
            {record.code && <span className="code">{record.code}</span>}
          </p>
          <h2 className="title-sub text-brand-navy">{record.title}</h2>
          <p className="body-sm text-ink-muted">{record.subtitle}</p>
        </div>

        {officialUrl && (
          <a
            href={officialUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            主管部门公开资料
            <IconExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      {specialties.length > 0 && (
        <p className="body-sm text-ink">
          <span className="text-ink-muted">覆盖专业：</span>
          {specialties.join("、")}
        </p>
      )}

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
        {hostOrg && !record.summary_fields.some((f) => f.label.includes("主管") || f.label.includes("依托")) && (
          <div className="grid gap-0.5">
            <dt className="caption text-ink-muted">依托 / 主管部门</dt>
            <dd className="body-sm text-ink">{hostOrg}</dd>
          </div>
        )}
      </dl>

      {capabilityNote && (
        <p className="border-l-2 border-border-strong pl-3 body-sm text-ink-muted">
          <span className="font-semibold text-ink">职责与能力说明：</span>
          {capabilityNote}
        </p>
      )}
    </li>
  );
}
