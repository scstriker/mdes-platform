import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type {
  Statistic,
  StatisticEnterprisePoolEntry,
  StatisticEnterprisePoolGroup,
} from "@mdes/shared";
import {
  IconArrowUpRight,
  IconDownload,
  IconExternalLink,
  IconMoon,
  IconRotate,
  IconSearch,
  IconSun,
  IconX,
} from "@tabler/icons-react";
import { EmptyState } from "@/components/itei";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

type PoolGroupFilter = "all" | StatisticEnterprisePoolGroup["key"];

const ALL_REGIONS = "__ALL_REGIONS__";
const ALL_DOMAINS = "__ALL_DOMAINS__";

const GROUP_SHORT_LABEL: Record<StatisticEnterprisePoolGroup["key"], string> = {
  big100: "Medtech Big 100",
  a_share: "A股",
  hk_share: "港股",
};

export function EnterprisePoolRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  const [activeGroup, setActiveGroup] = useState<PoolGroupFilter>("all");
  const [regionFilter, setRegionFilter] = useState<string>(ALL_REGIONS);
  const [domainFilter, setDomainFilter] = useState<string>(ALL_DOMAINS);
  const [logoBackdrop, setLogoBackdrop] = useState<"light" | "dark">("light");
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const isComposingRef = useRef(false);
  const [failedLogos, setFailedLogos] = useState<Record<string, true>>({});

  const items = payload?.kind === "enterprise_pool" ? payload.items : [];

  const groupScopedItems = useMemo(() => {
    if (activeGroup === "all") return items;
    return items.filter((item) => item.group === activeGroup);
  }, [items, activeGroup]);

  const regionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of groupScopedItems) {
      if (item.region) counts.set(item.region, (counts.get(item.region) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"))
      .map(([name]) => name);
  }, [groupScopedItems]);

  const domainOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of groupScopedItems) {
      if (item.domain) counts.set(item.domain, (counts.get(item.domain) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"))
      .map(([name]) => name);
  }, [groupScopedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groupScopedItems.filter((item) => {
      if (regionFilter !== ALL_REGIONS && item.region !== regionFilter) return false;
      if (domainFilter !== ALL_DOMAINS && item.domain !== domainFilter) return false;
      if (q) {
        const haystack = [
          item.name,
          item.sub_name ?? "",
          item.rank_or_ticker,
          item.region,
          item.domain,
          item.market_label,
          item.exchange ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [groupScopedItems, regionFilter, domainFilter, searchQuery]);

  if (!payload || payload.kind !== "enterprise_pool") return null;

  const hasActiveFilters =
    activeGroup !== "all" ||
    regionFilter !== ALL_REGIONS ||
    domainFilter !== ALL_DOMAINS ||
    searchQuery.trim().length > 0;

  const handleGroupChange = (nextGroup: PoolGroupFilter) => {
    setActiveGroup(nextGroup);
    setRegionFilter(ALL_REGIONS);
    setDomainFilter(ALL_DOMAINS);
  };

  const resetFilters = () => {
    setActiveGroup("all");
    setRegionFilter(ALL_REGIONS);
    setDomainFilter(ALL_DOMAINS);
    setInputValue("");
    setSearchQuery("");
  };

  const handleExportCsv = () => {
    const header = [
      "分组",
      "排名/股票代码",
      "企业名称",
      "副名称",
      "国家/省市",
      "市场板块",
      "交易所",
      "主营领域",
      "年度营收(亿美元)",
      "官网地址",
    ];
    const rows = filteredItems.map((entry: StatisticEnterprisePoolEntry) => [
      GROUP_SHORT_LABEL[entry.group],
      entry.rank_or_ticker,
      entry.name,
      entry.sub_name ?? "",
      entry.region,
      entry.market_label,
      entry.exchange ?? "",
      entry.domain,
      entry.revenue_usd_100m !== undefined ? entry.revenue_usd_100m.toFixed(2) : "",
      entry.website_url,
    ]);
    const csv = toCsv(header, rows);
    const groupSuffix = activeGroup === "all" ? "all" : activeGroup;
    downloadText(`${statistic.slug || statistic.statistic_id}-${groupSuffix}-v${statistic.version}.csv`, csv);
  };

  const activeGroupMeta =
    activeGroup === "all" ? null : payload.groups.find((g) => g.key === activeGroup) ?? null;

  const isDarkBackdrop = logoBackdrop === "dark";

  return (
    <section aria-label="标杆企业池名录" className="grid gap-4">
      <div className="grid gap-3 border border-border border-t-2 border-t-brand-navy bg-surface-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="企业池分组切换" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={activeGroup === "all"}
              onClick={() => handleGroupChange("all")}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm border px-3 body-sm tabular-nums transition-colors duration-150 focus-ring",
                activeGroup === "all"
                  ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                  : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
              )}
            >
              <span>全部</span>
              <span>（{payload.total_count}）</span>
            </button>
            {payload.groups.map((grp) => {
              const active = activeGroup === grp.key;
              return (
                <button
                  key={grp.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleGroupChange(grp.key)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm border px-3 body-sm tabular-nums transition-colors duration-150 focus-ring",
                    active
                      ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                      : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
                  )}
                >
                  <span>{GROUP_SHORT_LABEL[grp.key]}</span>
                  <span>（{grp.count}）</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={isDarkBackdrop}
              onClick={() => setLogoBackdrop((prev) => (prev === "light" ? "dark" : "light"))}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border px-3 body-sm transition-colors duration-150 focus-ring",
                isDarkBackdrop
                  ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                  : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
              )}
            >
              {isDarkBackdrop ? (
                <>
                  <IconSun size={15} aria-hidden="true" />
                  <span>切回浅色 Logo 底板</span>
                </>
              ) : (
                <>
                  <IconMoon size={15} aria-hidden="true" />
                  <span>切换深色 Logo 底板</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
            >
              <IconDownload size={15} aria-hidden="true" />
              <span>下载当前企业名录（UTF-8 CSV）</span>
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 md:grid-cols-12">
          <div className="relative flex items-center md:col-span-6">
            <IconSearch
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 text-ink-muted"
            />
            <Input
              type="search"
              aria-label="按企业中英文名、股票代码、排名、国家省市或主营领域检索"
              value={inputValue}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = e.currentTarget.value;
                setInputValue(val);
                setSearchQuery(val);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setInputValue(val);
                const nativeComposing = Boolean((e.nativeEvent as { isComposing?: boolean }).isComposing);
                if (!isComposingRef.current && !nativeComposing) {
                  setSearchQuery(val);
                }
              }}
              placeholder="检索中英文名、排名/股票代码、国家/省市或主营领域…"
              className="h-8 border-border-strong pr-8 pl-8 body-sm md:h-8"
            />
            {inputValue && (
              <button
                type="button"
                aria-label="清空检索词"
                onClick={() => {
                  setInputValue("");
                  setSearchQuery("");
                }}
                className="absolute right-2 inline-flex size-5 cursor-pointer items-center justify-center rounded-sm text-ink-muted hover:text-brand-navy focus-ring"
              >
                <IconX size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <Select value={regionFilter} onValueChange={setRegionFilter}>
              <SelectTrigger size="sm" aria-label="按国家或省市筛选" className="border-border-strong">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_REGIONS}>全部国家 / 省市</SelectItem>
                {regionOptions.map((region) => (
                  <SelectItem key={region} value={region}>
                    {region}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-3">
            <Select value={domainFilter} onValueChange={setDomainFilter}>
              <SelectTrigger size="sm" aria-label="按主营领域筛选" className="border-border-strong">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_DOMAINS}>全部主营领域</SelectItem>
                {domainOptions.map((domain) => (
                  <SelectItem key={domain} value={domain}>
                    {domain}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption text-ink-muted tabular-nums">
            {activeGroupMeta ? `${activeGroupMeta.title}：${activeGroupMeta.subtitle} · ` : ""}
            当前展示 {filteredItems.length} / {payload.total_count} 家企业
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
            >
              <IconRotate size={13} aria-hidden="true" />
              <span>重置筛选</span>
            </button>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title="未找到匹配的标杆企业"
          description="请放宽分组、国家/省市、主营领域筛选条件或更换关键词。"
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-brand-navy bg-surface px-3 body-sm font-semibold text-brand-navy transition-colors duration-150 hover:bg-info-bg focus-ring"
            >
              <IconRotate size={14} aria-hidden="true" />
              <span>重置并显示全部 {payload.total_count} 家</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredItems.map((entry) => {
            const logoFailed = Boolean(failedLogos[entry.id]);
            const showImage = Boolean(entry.logo_url) && !logoFailed;
            const subLine = entry.sub_name ? `${entry.sub_name} · ${entry.domain}` : entry.domain;

            return (
              <article
                key={entry.id}
                className="flex min-w-0 flex-col border border-border bg-surface p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-1.5">
                  <span className="truncate caption font-semibold text-ink-muted tabular-nums">
                    {entry.rank_or_ticker}
                  </span>
                  <span
                    className="shrink-0 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 caption text-ink-muted"
                    title={entry.region}
                  >
                    {entry.region}
                  </span>
                </div>

                <div
                  className={cn(
                    "mb-2.5 flex h-20 items-center justify-center border border-border p-3 transition-colors duration-150",
                    isDarkBackdrop ? "bg-brand-navy text-on-brand" : "bg-surface-sunken text-ink",
                  )}
                >
                  {showImage ? (
                    <img
                      src={entry.logo_url}
                      alt={`${entry.name} Logo`}
                      loading="lazy"
                      onError={() =>
                        setFailedLogos((prev) => (prev[entry.id] ? prev : { ...prev, [entry.id]: true }))
                      }
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span
                      className={cn(
                        "line-clamp-2 text-center body-sm font-semibold",
                        isDarkBackdrop ? "text-on-brand" : "text-brand-navy",
                      )}
                    >
                      {entry.sub_name || entry.name}
                    </span>
                  )}
                </div>

                <div className="mt-auto grid min-w-0 gap-1">
                  {entry.website_url ? (
                    <a
                      href={entry.website_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={entry.name}
                      className="inline-flex min-w-0 items-center gap-1 body-sm font-semibold text-ink hover:text-link hover:underline focus-ring"
                    >
                      <span className="truncate">{entry.name}</span>
                      <IconExternalLink size={12} aria-hidden="true" className="shrink-0 text-ink-muted" />
                    </a>
                  ) : (
                    <span className="truncate body-sm font-semibold text-ink" title={entry.name}>
                      {entry.name}
                    </span>
                  )}

                  <p className="truncate caption text-ink-muted" title={subLine}>
                    {subLine}
                  </p>

                  {(entry.revenue_usd_100m !== undefined || entry.enterprise_slug) && (
                    <div className="flex min-w-0 items-center justify-between gap-2 pt-0.5">
                      {entry.revenue_usd_100m !== undefined ? (
                        <span className="truncate caption text-ink-muted tabular-nums">
                          {entry.revenue_usd_100m.toFixed(2)} 亿美元
                        </span>
                      ) : (
                        <span className="truncate caption text-ink-muted">{entry.market_label}</span>
                      )}

                      {entry.enterprise_slug && (
                        <Link
                          to={`/enterprises/${encodeURIComponent(entry.enterprise_slug)}`}
                          className="inline-flex shrink-0 items-center gap-0.5 caption font-semibold text-link hover:underline focus-ring"
                        >
                          <span>企业档案</span>
                          <IconArrowUpRight size={12} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
