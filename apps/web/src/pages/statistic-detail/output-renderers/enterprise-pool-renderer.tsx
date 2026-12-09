import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type {
  Statistic,
  StatisticEnterprisePoolEntry,
  StatisticEnterprisePoolGroup,
} from "@mdes/shared";
import { IconExternalLink, IconLayoutGrid, IconList, IconRotate, IconSearch, IconX } from "@tabler/icons-react";
import { EmptyState } from "@/components/itei";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

type PoolGroupFilter = "all" | StatisticEnterprisePoolGroup["key"];
type PoolViewMode = "grid" | "table";

const ALL_REGIONS = "__ALL_REGIONS__";
const INITIAL_GROUP_LIMIT = 20;
const INITIAL_TABLE_LIMIT = 50;

const GROUP_SHORT_LABEL: Record<StatisticEnterprisePoolGroup["key"], string> = {
  big100: "全球百强",
  a_share: "A 股上市",
  hk_share: "港股上市",
};

export function downloadEnterprisePoolCsv(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "enterprise_pool") return;
  const header = ["板块", "排名/证券代码", "企业名称", "中文简称", "国家/地区", "主营领域", "官网地址"];
  const rows = payload.items.map((entry: StatisticEnterprisePoolEntry) => [
    GROUP_SHORT_LABEL[entry.group],
    entry.rank_or_ticker,
    entry.name,
    entry.sub_name ?? "",
    entry.region,
    entry.domain,
    entry.website_url,
  ]);
  downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.csv`, toCsv(header, rows));
}

export function EnterprisePoolRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  const [activeGroup, setActiveGroup] = useState<PoolGroupFilter>("all");
  const [viewMode, setViewMode] = useState<PoolViewMode>("grid");
  const [regionFilter, setRegionFilter] = useState<string>(ALL_REGIONS);
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, true>>({});
  const [tableExpanded, setTableExpanded] = useState(false);
  const isComposingRef = useRef(false);
  const [failedLogos, setFailedLogos] = useState<Record<string, true>>({});

  const items = payload?.kind === "enterprise_pool" ? payload.items : [];

  const groupScopedItems = useMemo(
    () => (activeGroup === "all" ? items : items.filter((item) => item.group === activeGroup)),
    [items, activeGroup],
  );

  const regionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of groupScopedItems) {
      if (item.region) counts.set(item.region, (counts.get(item.region) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
      .map(([name]) => name);
  }, [groupScopedItems]);

  const filteredItems = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return groupScopedItems.filter((item) => {
      if (regionFilter !== ALL_REGIONS && item.region !== regionFilter) return false;
      if (!kw) return true;
      const hay = [item.name, item.sub_name ?? "", item.rank_or_ticker, item.region, item.domain]
        .join(" ")
        .toLowerCase();
      return hay.includes(kw);
    });
  }, [groupScopedItems, regionFilter, searchQuery]);

  if (!payload || payload.kind !== "enterprise_pool") return null;

  const isFilteredByTextOrRegion = regionFilter !== ALL_REGIONS || searchQuery.trim() !== "";
  const hasActiveFilters = activeGroup !== "all" || isFilteredByTextOrRegion;

  const handleGroupChange = (next: PoolGroupFilter) => {
    setActiveGroup(next);
    setRegionFilter(ALL_REGIONS);
    setTableExpanded(false);
  };

  const resetFilters = () => {
    setActiveGroup("all");
    setRegionFilter(ALL_REGIONS);
    setInputValue("");
    setSearchQuery("");
    setTableExpanded(false);
  };

  const renderGridCell = (entry: StatisticEnterprisePoolEntry) => {
    const hasValidLogo = Boolean(entry.logo_url) && !failedLogos[entry.id];
    const displayTitle = entry.sub_name ? `${entry.name}（${entry.sub_name}）` : entry.name;
    const primaryName = entry.sub_name || entry.name;
    const secondaryName = entry.sub_name && entry.sub_name !== entry.name ? entry.name : null;

    return (
      <article
        key={entry.id}
        className="flex min-w-0 flex-col justify-between gap-3 border-r border-b border-border bg-surface p-4 transition-colors duration-150 hover:bg-surface-sunken"
      >
        <div className="flex items-center justify-between gap-2 caption tabular-nums text-ink-muted">
          <span className="truncate font-semibold">{entry.rank_or_ticker}</span>
          <span className="truncate">{entry.region}</span>
        </div>

        <a
          href={entry.website_url}
          target="_blank"
          rel="noopener noreferrer"
          title={`访问 ${displayTitle} 官网`}
          className="flex h-12 items-center justify-center focus-ring"
        >
          {hasValidLogo ? (
            <img
              src={entry.logo_url}
              alt={`${displayTitle} 标识`}
              loading="lazy"
              onError={() => setFailedLogos((prev) => ({ ...prev, [entry.id]: true }))}
              className="max-h-10 max-w-full object-contain"
            />
          ) : (
            <span className="line-clamp-2 text-center caption font-semibold text-brand-navy">{entry.name}</span>
          )}
        </a>

        <div className="grid min-w-0 gap-0.5">
          {entry.enterprise_slug ? (
            <Link
              to={`/enterprises/${encodeURIComponent(entry.enterprise_slug)}`}
              title={displayTitle}
              className="truncate body-sm font-semibold text-link hover:underline focus-ring"
            >
              {primaryName}
            </Link>
          ) : (
            <a
              href={entry.website_url}
              target="_blank"
              rel="noopener noreferrer"
              title={displayTitle}
              className="truncate body-sm font-semibold text-ink hover:text-brand-navy hover:underline focus-ring"
            >
              {primaryName}
            </a>
          )}
          {secondaryName && <span className="truncate caption text-ink-muted">{secondaryName}</span>}
        </div>
      </article>
    );
  };

  const groupsToRender =
    activeGroup === "all"
      ? payload.groups.map((grp) => ({
          key: grp.key,
          label: GROUP_SHORT_LABEL[grp.key],
          items: filteredItems.filter((it) => it.group === grp.key),
        }))
      : [
          {
            key: activeGroup,
            label: GROUP_SHORT_LABEL[activeGroup],
            items: filteredItems,
          },
        ];

  const visibleTableItems =
    isFilteredByTextOrRegion || tableExpanded ? filteredItems : filteredItems.slice(0, INITIAL_TABLE_LIMIT);
  const remainingTableCount = filteredItems.length - visibleTableItems.length;

  return (
    <div aria-label="企业名录" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <div role="tablist" aria-label="企业板块切换" className="flex flex-wrap items-center gap-6">
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === "all"}
            onClick={() => handleGroupChange("all")}
            className={cn(
              "-mb-px cursor-pointer border-b-2 pb-2.5 body-sm tabular-nums transition-colors focus-ring",
              activeGroup === "all"
                ? "border-brand-navy font-semibold text-brand-navy"
                : "border-transparent text-ink-muted hover:text-brand-navy",
            )}
          >
            全部（{payload.total_count}）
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
                  "-mb-px cursor-pointer border-b-2 pb-2.5 body-sm tabular-nums transition-colors focus-ring",
                  active
                    ? "border-brand-navy font-semibold text-brand-navy"
                    : "border-transparent text-ink-muted hover:text-brand-navy",
                )}
              >
                {GROUP_SHORT_LABEL[grp.key]}（{grp.count}）
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2">
          <div className="relative flex items-center">
            <IconSearch size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 text-ink-muted" />
            <Input
              type="search"
              aria-label="按企业名称、证券代码、国家省市或领域检索"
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
              placeholder="检索企业名、代码或地区…"
              className="h-8 w-52 rounded-sm border-border-strong pr-7 pl-8 body-sm"
            />
            {inputValue && (
              <button
                type="button"
                aria-label="清空检索词"
                onClick={() => {
                  setInputValue("");
                  setSearchQuery("");
                }}
                className="absolute right-2 inline-flex size-4 cursor-pointer items-center justify-center text-ink-muted hover:text-brand-navy focus-ring"
              >
                <IconX size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <Select value={regionFilter} onValueChange={setRegionFilter}>
            <SelectTrigger size="sm" aria-label="按国家或地区筛选" className="h-8 w-32 rounded-sm border-border-strong caption">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_REGIONS}>全部地区</SelectItem>
              {regionOptions.map((region) => (
                <SelectItem key={region} value={region}>
                  {region}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div
            role="group"
            aria-label="名录视图切换"
            className="inline-flex h-7 overflow-hidden rounded-sm border border-border-strong bg-surface"
          >
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 px-2.5 caption font-semibold transition-colors focus-ring-inset",
                viewMode === "grid" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
              )}
            >
              <IconLayoutGrid size={13} aria-hidden="true" />
              <span>标识</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 border-l border-border-strong px-2.5 caption font-semibold transition-colors focus-ring-inset",
                viewMode === "table" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
              )}
            >
              <IconList size={13} aria-hidden="true" />
              <span>名录</span>
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink hover:border-brand-navy hover:text-brand-navy focus-ring"
            >
              <IconRotate size={13} aria-hidden="true" />
              重置
            </button>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title="未找到匹配的企业记录"
          description="请切换板块、地区筛选或清空关键词后重试。"
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8 cursor-pointer items-center rounded-sm border border-brand-navy bg-brand-navy px-3 body-sm font-semibold text-on-brand focus-ring"
              >
                清空筛选
              </button>
            ) : undefined
          }
        />
      ) : viewMode === "grid" ? (
        <div className="grid gap-8">
          {groupsToRender
            .filter((g) => g.items.length > 0)
            .map((grp) => {
              const isExpanded = isFilteredByTextOrRegion || Boolean(expandedGroups[grp.key]);
              const shownItems = isExpanded ? grp.items : grp.items.slice(0, INITIAL_GROUP_LIMIT);
              const remaining = grp.items.length - shownItems.length;

              return (
                <section key={grp.key} aria-label={grp.label} className="grid gap-3">
                  {activeGroup === "all" && (
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="body-sm font-bold text-brand-navy">{grp.label}</h2>
                      <span className="caption tabular-nums text-ink-muted">共 {grp.items.length} 家</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 border-t border-l border-border md:grid-cols-4 lg:grid-cols-5">
                    {shownItems.map(renderGridCell)}
                  </div>

                  {remaining > 0 && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((prev) => ({ ...prev, [grp.key]: true }))}
                        className="inline-flex h-8 cursor-pointer items-center rounded-sm border border-border-strong bg-surface px-4 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                      >
                        展开其余 {remaining} 家
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border-t-2 border-t-ink border-b-2 border-b-ink body-sm text-ink">
              <thead>
                <tr className="border-b border-border-strong bg-surface caption font-semibold text-ink-muted">
                  <th scope="col" className="w-32 px-3 py-2.5 text-left whitespace-nowrap">
                    排名 / 代码
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left">
                    企业名称
                  </th>
                  <th scope="col" className="w-28 px-3 py-2.5 text-left whitespace-nowrap">
                    市场板块
                  </th>
                  <th scope="col" className="w-32 px-3 py-2.5 text-left whitespace-nowrap">
                    国家 / 地区
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left">
                    主营领域
                  </th>
                  <th scope="col" className="w-20 px-3 py-2.5 text-right whitespace-nowrap">
                    官网
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleTableItems.map((entry) => {
                  const displayTitle = entry.sub_name ? `${entry.name}（${entry.sub_name}）` : entry.name;
                  return (
                    <tr key={entry.id} className="transition-colors duration-150 hover:bg-surface-sunken">
                      <td className="px-3 py-2.5 align-middle font-semibold tabular-nums whitespace-nowrap text-ink-muted">
                        {entry.rank_or_ticker}
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        {entry.enterprise_slug ? (
                          <Link
                            to={`/enterprises/${encodeURIComponent(entry.enterprise_slug)}`}
                            className="font-semibold text-link hover:underline focus-ring"
                          >
                            {displayTitle}
                          </Link>
                        ) : (
                          <span className="font-semibold text-ink">{displayTitle}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-middle whitespace-nowrap text-ink-muted">
                        {GROUP_SHORT_LABEL[entry.group]}
                      </td>
                      <td className="px-3 py-2.5 align-middle whitespace-nowrap text-ink-muted">{entry.region}</td>
                      <td className="px-3 py-2.5 align-middle text-ink-muted">{entry.domain}</td>
                      <td className="px-3 py-2.5 text-right align-middle whitespace-nowrap">
                        <a
                          href={entry.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`打开 ${displayTitle} 官网`}
                          className="inline-flex items-center gap-0.5 caption font-semibold text-link hover:underline focus-ring"
                        >
                          <span>访问</span>
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {remainingTableCount > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setTableExpanded(true)}
                className="inline-flex h-8 cursor-pointer items-center rounded-sm border border-border-strong bg-surface px-4 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
              >
                展开其余 {remainingTableCount} 家
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
