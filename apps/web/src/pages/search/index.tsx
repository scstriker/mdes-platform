import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { detectCatalogAliasCorrection, V2_SEED_CATALOG_RECORDS } from "@mdes/shared";
import { IconArrowRight, IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { EmptyState, formatNumber, Notice, TextLink } from "@/components/itei";
import { ScopedSearchBar } from "@/components/layout/scoped-search-bar";
import { useGlobalSearch, useTradeOverview } from "@/lib/api";
import {
  buildPublicSearchUrl,
  mapObservationHitToSuggestion,
  parseScopeParam,
  PUBLIC_SCOPES,
  queryAllPublicGrouped,
  resolveCatalogSearchScope,
  type PublicScopeParam,
  type SearchSuggestionItem,
} from "@/lib/search/search-index";
import { isFreshGlobalSearchData } from "@/lib/search/use-public-search";
import { cn } from "@/lib/utils";

const SEARCH_SERVER_LIMIT = 30;

const SUBPAGE_TABLE_ANCHOR: Record<string, string> = {
  "/regulation/registrations": "",
  "/products": "",
  "/enterprises": "",
  "/policies": "",
  "/standards": "",
  "/trade": "#trade-query",
  "/statistics": "",
  "/reports": "",
  "/system": "",
};

function formatRecalledCount(count: number, capped: boolean): string {
  if (!capped) return formatNumber(count);
  return count >= SEARCH_SERVER_LIMIT ? "30+" : `${formatNumber(count)}+`;
}

/**
 * 独立全站搜索结果页（/search?q=...&scope=...&item=...）：
 * - 加载后绝不自动重定向离开，保持结果页稳定可核验；
 * - 顶部挂载公开模式 ScopedSearchBar（无搜前下拉、useId 绑定可访问标签）；
 * - 合并本地目录与经 `!isPlaceholderData && query.trim() === q` 校验的服务端结果，按 V3.0 六域与横向产出分栏呈现。
 */
export default function GlobalSearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const activeScope = parseScopeParam(params.get("scope"));
  const focusedItemId = params.get("item") ?? "";

  const liveTrade = useTradeOverview(undefined, undefined, true);
  const liveSearch = useGlobalSearch(q, SEARCH_SERVER_LIMIT, q.length > 0, false);

  const freshLiveSearch = isFreshGlobalSearchData(liveSearch.data, q, liveSearch.isPlaceholderData)
    ? liveSearch.data
    : null;

  const aliasCorrection = useMemo(
    () => detectCatalogAliasCorrection(q, V2_SEED_CATALOG_RECORDS),
    [q],
  );

  const { total: benchmarkTotal, allGroups, groups } = useMemo(
    () => queryAllPublicGrouped(q, liveTrade.data, freshLiveSearch?.v2_hits, freshLiveSearch?.reg_hits),
    [q, liveTrade.data, freshLiveSearch?.v2_hits, freshLiveSearch?.reg_hits],
  );

  const liveObsTotal = q && freshLiveSearch ? freshLiveSearch.observations.total : 0;
  const liveObsItems = useMemo(
    () =>
      q && freshLiveSearch
        ? freshLiveSearch.observations.items.map((hit) => mapObservationHitToSuggestion(hit, q))
        : [],
    [q, freshLiveSearch],
  );

  const v2Capped = (freshLiveSearch?.v2_hits?.length ?? 0) >= SEARCH_SERVER_LIMIT;
  const regCapped = (freshLiveSearch?.reg_hits?.length ?? 0) >= SEARCH_SERVER_LIMIT;
  const anyServerCapped = v2Capped || regCapped;

  const cappedScopes = useMemo(() => {
    const set = new Set<string>();
    if (v2Capped && freshLiveSearch?.v2_hits) {
      for (const hit of freshLiveSearch.v2_hits) {
        if (hit.group === "statistics") {
          set.add("/statistics");
        } else {
          set.add(resolveCatalogSearchScope(hit.group, hit.subkind).scope);
        }
      }
    }
    if (regCapped && freshLiveSearch?.reg_hits) {
      for (const hit of freshLiveSearch.reg_hits) {
        set.add(hit.kind === "udi" ? "/products" : "/regulation/registrations");
      }
    }
    return set;
  }, [v2Capped, regCapped, freshLiveSearch]);

  const combinedTotal = benchmarkTotal + liveObsTotal;
  const hotQueries = PUBLIC_SCOPES[0].hotQueries;

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    focusedItemId ? new Set([focusedItemId]) : new Set(),
  );

  useEffect(() => {
    if (!focusedItemId) return;
    setExpandedIds((prev) => {
      if (prev.has(focusedItemId)) return prev;
      const next = new Set(prev);
      next.add(focusedItemId);
      return next;
    });
  }, [focusedItemId]);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectScopeTab(nextScope: PublicScopeParam) {
    const next = new URLSearchParams(params);
    if (nextScope === "all") next.delete("scope");
    else next.set("scope", nextScope);
    next.delete("item");
    setParams(next, { replace: true });
  }

  const scopeTabs: { key: PublicScopeParam; label: string; countLabel: string }[] = [
    {
      key: "all",
      label: "全部结果",
      countLabel: anyServerCapped ? "30+" : formatNumber(combinedTotal),
    },
    ...allGroups.map((g) => ({
      key: g.param as PublicScopeParam,
      label: g.label,
      countLabel: formatRecalledCount(g.items.length, cappedScopes.has(g.scope)),
    })),
    ...(liveObsTotal > 0 || activeScope === "observations"
      ? [{ key: "observations" as const, label: "实时观测", countLabel: formatNumber(liveObsTotal) }]
      : []),
  ];

  function prioritizeFocused(items: readonly SearchSuggestionItem[]): SearchSuggestionItem[] {
    if (!focusedItemId) return [...items];
    const idx = items.findIndex((i) => i.id === focusedItemId);
    if (idx <= 0) return [...items];
    const copy = [...items];
    const [target] = copy.splice(idx, 1);
    copy.unshift(target!);
    return copy;
  }

  const focusLiveObservationsFirst = focusedItemId.startsWith("live-obs-");

  // 若 URL 带有 ?item=xxx，将命中词条所在的分组置于最前，确保深链定位首屏即见
  const orderedGroups = useMemo(() => {
    if (!focusedItemId || focusLiveObservationsFirst) return groups;
    const idx = groups.findIndex((g) => g.items.some((i) => i.id === focusedItemId));
    if (idx <= 0) return groups;
    const copy = [...groups];
    const [target] = copy.splice(idx, 1);
    copy.unshift(target!);
    return copy;
  }, [groups, focusedItemId, focusLiveObservationsFirst]);

  const singleGroup =
    activeScope !== "all" && activeScope !== "observations"
      ? allGroups.find((g) => g.param === activeScope) ?? null
      : null;

  const autoExpandAll =
    (q.length > 0 && combinedTotal > 0 && combinedTotal <= 4) ||
    (singleGroup !== null && singleGroup.items.length > 0 && singleGroup.items.length <= 3);

  function resolveDirectActionLabel(item: SearchSuggestionItem): string {
    if (item.scope === "/statistics") return "查看统计详情";
    if (item.scope === "/system") return "查看指标口径";
    if (item.subpageHref?.startsWith("/products?channel=udi")) return "查看磁共振 UDI";
    if (item.subpageHref?.startsWith("/products/")) return "查看型号详情";
    if (item.subpageHref?.startsWith("/enterprises/")) return "查看企业档案";
    if (item.subpageHref?.startsWith("/reports/")) return "阅读报告正文";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=innovation")) return "查看创新审批";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=priority")) return "查看优先审批";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=regular")) return "查看常规注册";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=guideline")) return "查看审查指导原则";
    if (item.subpageHref?.startsWith("/regulation/registrations")) return "查看注册与准入";
    if (item.subpageHref?.startsWith("/institutions")) return "查看机构名录";
    if (item.subpageHref?.startsWith("/standards")) return "查看技术标准";
    if (item.subpageHref?.startsWith("/policies")) return "查看产业政策";
    if (item.subpageHref?.startsWith("/sources")) return "查看官方来源";
    if (item.subpageHref?.startsWith("/technologies")) return "查看技术路线";
    if (item.subpageHref?.startsWith("/markets")) return "查看市场记录";
    return `进入${item.scopeLabel}`;
  }

  function renderResultItem(item: SearchSuggestionItem, isLive = false) {
    const isExpanded = autoExpandAll || expandedIds.has(item.id);
    const isFocused = focusedItemId === item.id;
    const directTarget = item.subpageHref;
    const metaParts = [
      item.badge,
      activeScope === "all" && !isLive && item.scopeLabel !== item.badge ? item.scopeLabel : null,
    ].filter(Boolean);

    return (
      <li
        key={item.id}
        id={`search-hit-${item.id}`}
        className={cn(
          "transition-colors",
          isFocused && "border-l-2 border-l-brand-navy bg-info-bg/40",
        )}
      >
        <div className="px-3 py-3.5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid min-w-0 flex-1 gap-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                {directTarget ? (
                  <Link
                    to={directTarget}
                    className="body font-semibold text-brand-navy hover:underline focus-ring"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <span className="body font-semibold text-brand-navy">{item.title}</span>
                )}
                {metaParts.length > 0 && (
                  <span className="caption text-ink-muted">{metaParts.join(" · ")}</span>
                )}
              </div>
              <p className="body-sm text-ink-muted">{item.subtitle}</p>
              {item.aliasNote && (
                <p className="caption font-semibold text-warning">{item.aliasNote}</p>
              )}
            </div>

            <div className="mt-0.5 flex shrink-0 flex-wrap items-center gap-3">
              {directTarget && (
                <TextLink
                  to={directTarget}
                  className="inline-flex items-center gap-1 caption font-semibold"
                >
                  {resolveDirectActionLabel(item)}
                  <IconArrowRight size={13} aria-hidden="true" />
                </TextLink>
              )}
              {item.fields && item.fields.length > 0 && (
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpand(item.id)}
                  className="inline-flex cursor-pointer items-center gap-1 caption font-semibold text-ink-muted hover:text-brand-navy focus-ring"
                >
                  {isExpanded ? (
                    <>
                      收起摘要
                      <IconChevronUp size={15} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      展开摘要
                      <IconChevronDown size={15} aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {isExpanded && item.fields && item.fields.length > 0 && (
            <div className="mt-3 border-t border-border bg-surface-sunken px-3.5 py-3">
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {item.fields.map((f) => (
                  <div
                    key={f.label}
                    className={cn(
                      "grid gap-0.5",
                      f.value.length > 36 && "sm:col-span-2",
                    )}
                  >
                    <dt className="caption text-ink-muted">{f.label}</dt>
                    <dd className="body-sm text-ink">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </li>
    );
  }

  const liveObservationsAllSection =
    liveObsTotal > 0 ? (
      <section
        id="group-live-observations"
        className="grid gap-3 border-t-2 border-brand-navy pt-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="title-sub text-ink">
            实时入库观测记录{" "}
            <span className="body-sm font-normal tabular-nums text-ink-muted">
              （共 {formatNumber(liveObsTotal)} 条）
            </span>
          </h2>
          {q && (
            <TextLink to={`/admin/observations?q=${encodeURIComponent(q)}`}>
              在观测值核查中查看全部 {formatNumber(liveObsTotal)} 条 →
            </TextLink>
          )}
        </div>

        <ul className="divide-y divide-border border-y border-border">
          {prioritizeFocused(liveObsItems)
            .slice(0, 8)
            .map((item) => renderResultItem(item, true))}
        </ul>
      </section>
    ) : null;

  return (
    <>
      <ScopedSearchBar mode="public" />
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
        <header className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="title-page text-brand-navy">
              {q ? `「${q}」的搜索结果` : "全站检索"}
            </h1>
            <p className="body-sm text-ink-muted">
              {q ? (
                <>
                  已召回{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {anyServerCapped ? "30+" : formatNumber(benchmarkTotal)}
                  </strong>{" "}
                  条档案与统计
                  {liveSearch.isPending ? (
                    <span>，正在同步实时观测…</span>
                  ) : (
                    <>
                      ，另匹配{" "}
                      <strong className="font-semibold tabular-nums text-ink">
                        {formatNumber(liveObsTotal)}
                      </strong>{" "}
                      条实时观测
                    </>
                  )}
                </>
              ) : (
                "覆盖产品型号、注册准入、企业与机构、政策与监管、知产与标准、8 位海关税号及统计成果"
              )}
            </p>
          </div>

          {/* 搜索结果页内分栏切换条 */}
          <div
            role="tablist"
            aria-label="搜索结果领域筛选"
            className="flex flex-wrap gap-x-5 gap-y-2 border-b border-border"
          >
            {scopeTabs.map((tab) => {
              const selected = activeScope === tab.key;
              return (
                <button
                  key={tab.key}
                  id={`search-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="search-results-panel"
                  onClick={() => selectScopeTab(tab.key)}
                  className={cn(
                    "-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-2.5 body-sm transition-colors focus-ring",
                    selected
                      ? "border-brand-navy font-semibold text-brand-navy"
                      : "border-transparent text-ink-muted hover:border-border-strong hover:text-ink",
                  )}
                >
                  <span>{tab.label}</span>
                  <span className="caption tabular-nums text-ink-muted">({tab.countLabel})</span>
                </button>
              );
            })}
          </div>
        </header>

        <div id="search-results-panel" role="tabpanel" aria-labelledby={`search-tab-${activeScope}`} className="grid gap-6">
          {/* 误写或废止标准/文号纠偏横幅 */}
          {aliasCorrection && (
            <Notice
              tone="warning"
              title={`标准编号纠偏提示：「${aliasCorrection.queried}」现行规范编号为 ${aliasCorrection.canonical_code}（${aliasCorrection.canonical_title}）`}
              action={
                <TextLink
                  to={`/standards?q=${encodeURIComponent(aliasCorrection.queried)}`}
                  className="body-sm font-semibold"
                >
                  前往技术标准页 →
                </TextLink>
              }
            >
              {aliasCorrection.explanation}
            </Notice>
          )}

          {q && combinedTotal === 0 && !liveSearch.isPending ? (
            <EmptyState
              title={`未找到与「${q}」直接匹配的记录`}
              description="请尝试输入产品型号（如 uMR Jupiter）、注册证号、受理号、标准号（如 YY 9706.233-2021）或企业机构简称。"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {hotQueries.map((h) => (
                    <Link
                      key={h.label}
                      to={buildPublicSearchUrl({ q: h.query })}
                      className="border border-border bg-surface-sunken px-3 py-1.5 body-sm text-brand-navy hover:border-brand-navy hover:bg-info-bg focus-ring"
                    >
                      {h.label}
                    </Link>
                  ))}
                </div>
              }
            />
          ) : activeScope === "observations" ? (
            <section id="group-live-observations" className="grid gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="title-sub text-ink">
                  实时入库观测记录{" "}
                  <span className="body-sm font-normal tabular-nums text-ink-muted">
                    （共 {formatNumber(liveObsTotal)} 条）
                  </span>
                </h2>
                {q && liveObsTotal > 0 && (
                  <TextLink to={`/admin/observations?q=${encodeURIComponent(q)}`}>
                    在观测值核查中查看全部 {formatNumber(liveObsTotal)} 条 →
                  </TextLink>
                )}
              </div>
              {liveObsItems.length === 0 ? (
                <EmptyState
                  title="当前检索词未命中实时入库观测记录"
                  description="可切换至「全部结果」查看其他分组结果。"
                />
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {prioritizeFocused(liveObsItems).map((item) => renderResultItem(item, true))}
                </ul>
              )}
            </section>
          ) : singleGroup ? (
            <section id={`group-${singleGroup.param}`} className="grid gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="title-sub text-ink">
                  {singleGroup.label}{" "}
                  <span className="body-sm font-normal tabular-nums text-ink-muted">
                    （共 {formatRecalledCount(singleGroup.items.length, cappedScopes.has(singleGroup.scope))} 条）
                  </span>
                </h2>
                {q && singleGroup.items.length > 0 && (
                  <TextLink
                    to={`${singleGroup.scope}?q=${encodeURIComponent(q)}${SUBPAGE_TABLE_ANCHOR[singleGroup.scope] ?? ""}`}
                  >
                    进入{singleGroup.label}深入筛选 →
                  </TextLink>
                )}
              </div>
              {singleGroup.items.length === 0 ? (
                <EmptyState
                  title={`「${singleGroup.label}」下没有匹配「${q}」的记录`}
                  description="可切换顶部「全部结果」查看其他领域命中结果。"
                />
              ) : (
                <>
                  <ul className="divide-y divide-border border-y border-border">
                    {prioritizeFocused(singleGroup.items).map((item) => renderResultItem(item))}
                  </ul>
                  {cappedScopes.has(singleGroup.scope) && (
                    <p className="caption text-ink-muted">
                      已按相关度召回前 30 条，进入专题页可检索全库
                    </p>
                  )}
                </>
              )}
            </section>
          ) : (
            <div className="grid gap-8">
              {/* 仅当 ?item=live-obs-... 显式聚焦观测条目时提至第 1 位 */}
              {focusLiveObservationsFirst && liveObservationsAllSection}

              {/* 各领域分组结果（确定性 V3.0 顺序，确保产品权威型号稳居全页前 8） */}
              {orderedGroups.map((group) => {
                const ordered = prioritizeFocused(group.items);
                const groupCapped = cappedScopes.has(group.scope);
                const countDisplay = formatRecalledCount(group.items.length, groupCapped);
                return (
                  <section
                    key={group.scope}
                    id={`group-${group.param}`}
                    className="grid gap-3 border-t-2 border-brand-navy pt-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="title-sub text-ink">
                        {group.label}{" "}
                        <span className="body-sm font-normal tabular-nums text-ink-muted">
                          （共 {countDisplay} 条）
                        </span>
                      </h2>
                      <div className="flex flex-wrap items-center gap-4">
                        {group.items.length > 8 && (
                          <button
                            type="button"
                            onClick={() => selectScopeTab(group.param)}
                            className="cursor-pointer body-sm font-semibold text-link hover:underline focus-ring"
                          >
                            查看全部 {countDisplay} 条
                          </button>
                        )}
                        {q && (
                          <TextLink
                            to={`${group.scope}?q=${encodeURIComponent(q)}${SUBPAGE_TABLE_ANCHOR[group.scope] ?? ""}`}
                          >
                            进入{group.label}深入筛选 →
                          </TextLink>
                        )}
                      </div>
                    </div>

                    <ul className="divide-y divide-border border-y border-border">
                      {ordered.slice(0, 8).map((item) => renderResultItem(item))}
                    </ul>

                    {groupCapped && (
                      <p className="caption text-ink-muted">
                        已按相关度召回前 30 条，进入专题页可检索全库
                      </p>
                    )}
                  </section>
                );
              })}

              {/* 实时入库观测记录默认排在 orderedGroups 之后 */}
              {!focusLiveObservationsFirst && liveObservationsAllSection}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
