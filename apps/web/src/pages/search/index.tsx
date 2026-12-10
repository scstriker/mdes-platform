import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { detectCatalogAliasCorrection, V2_SEED_CATALOG_RECORDS } from "@mdes/shared";
import { IconArrowRight, IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { EmptyState, Notice, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { useGlobalSearch, useTradeOverview } from "@/lib/api";
import {
  buildPublicSearchUrl,
  parseScopeParam,
  PUBLIC_SCOPES,
  queryAllPublicGrouped,
  resolveCatalogSearchScope,
  scopeToParam,
  type PublicScopeParam,
  type PublicSearchGroup,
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
  "/swg26": "",
};

function formatRecalledCount(count: number, capped: boolean): string {
  if (!capped) return String(count);
  return count >= SEARCH_SERVER_LIMIT ? "30+" : `${count}+`;
}

/**
 * 解析分组页头的「进入筛选」跳转目标：
 * - `reports-stats` 聚合了 `/reports`、`/statistics`、`/system` 三类命中，而 `/reports` 目录页仅展示旗舰出版物且不消费 `?q=`；
 * - 命中含统计成果时直达 `/statistics?q=...`；仅命中指标体系时直达 `/system?q=...`；
 * - 其余情形（如仅命中报告或报告+指标）在多分组总览页切至 `scope=reports-stats`，在单分组视图直达对应可筛选页或报告目录，避免拼出无效的 `/reports?q=`。
 */
function resolveGroupHeaderCta(
  group: PublicSearchGroup,
  q: string,
  isSingleGroup: boolean,
): { to: string; label: string } | null {
  if (!q || group.items.length === 0) return null;

  if (group.param === "reports-stats") {
    const hasStats = group.items.some((item) => item.scope === "/statistics");
    const hasSystem = group.items.some((item) => item.scope === "/system");
    const hasReports = group.items.some((item) => item.scope === "/reports");

    if (hasStats) {
      return {
        to: `/statistics?q=${encodeURIComponent(q)}`,
        label: "进入统计成果库筛选 →",
      };
    }
    if (hasSystem && !hasReports) {
      return {
        to: `/system?q=${encodeURIComponent(q)}`,
        label: "进入指标体系筛选 →",
      };
    }
    if (!isSingleGroup) {
      if (group.items.length > 8) {
        return hasSystem
          ? { to: `/system?q=${encodeURIComponent(q)}`, label: "进入指标体系筛选 →" }
          : null;
      }
      return {
        to: buildPublicSearchUrl({ q, scope: "reports-stats" }),
        label: "查看报告与统计结果 →",
      };
    }
    if (hasSystem) {
      return {
        to: `/system?q=${encodeURIComponent(q)}`,
        label: "进入指标体系筛选 →",
      };
    }
    return {
      to: "/reports",
      label: "进入研究报告目录 →",
    };
  }

  return {
    to: `${group.scope}?q=${encodeURIComponent(q)}${SUBPAGE_TABLE_ANCHOR[group.scope] ?? ""}`,
    label: `进入${group.label}筛选 →`,
  };
}

/**
 * 独立全站搜索结果页（/search?q=...&scope=...&item=...）：
 * - 直接复用页眉常驻搜索框，页面正文不再叠放第二条搜索栏；
 * - 加载后绝不自动重定向离开，保持结果页稳定可核验；
 * - 公开结果彻底隐藏内部后台「实时入库观测记录」，严格按新业务栏目分组且仅显示有命中的栏目；
 * - 切分栏目 Tab 使用 replace + preventScrollReset: true 杜绝跳回页顶。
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

  const { total: combinedTotal, allGroups, groups } = useMemo(
    () => queryAllPublicGrouped(q, liveTrade.data, freshLiveSearch?.v2_hits, freshLiveSearch?.reg_hits),
    [q, liveTrade.data, freshLiveSearch?.v2_hits, freshLiveSearch?.reg_hits],
  );

  const v2Capped = (freshLiveSearch?.v2_hits?.length ?? 0) >= SEARCH_SERVER_LIMIT;
  const regCapped = (freshLiveSearch?.reg_hits?.length ?? 0) >= SEARCH_SERVER_LIMIT;
  const anyServerCapped = v2Capped || regCapped;

  const cappedParams = useMemo(() => {
    const set = new Set<PublicScopeParam>();
    if (v2Capped && freshLiveSearch?.v2_hits) {
      for (const hit of freshLiveSearch.v2_hits) {
        if (hit.group === "statistics") {
          set.add("reports-stats");
        } else {
          set.add(scopeToParam(resolveCatalogSearchScope(hit.group, hit.subkind).scope));
        }
      }
    }
    if (regCapped && freshLiveSearch?.reg_hits) {
      for (const hit of freshLiveSearch.reg_hits) {
        set.add(hit.kind === "udi" ? "products" : "registrations");
      }
    }
    return set;
  }, [v2Capped, regCapped, freshLiveSearch]);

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
    setParams(next, { replace: true, preventScrollReset: true });
  }

  // 有匹配的业务栏目才出现（若 URL 显式指定了无命中的 scope，则保留该激活项便于恢复至全部）
  const visibleGroupsForTabs = useMemo(
    () => allGroups.filter((g) => g.items.length > 0 || g.param === activeScope),
    [allGroups, activeScope],
  );

  const scopeTabs: { key: PublicScopeParam; label: string; countLabel: string }[] = [
    {
      key: "all",
      label: "全部结果",
      countLabel: anyServerCapped ? "30+" : String(combinedTotal),
    },
    ...visibleGroupsForTabs.map((g) => ({
      key: g.param as PublicScopeParam,
      label: g.label,
      countLabel: formatRecalledCount(g.items.length, cappedParams.has(g.param)),
    })),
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

  const orderedGroups = useMemo(() => {
    if (!focusedItemId) return groups;
    const idx = groups.findIndex((g) => g.items.some((i) => i.id === focusedItemId));
    if (idx <= 0) return groups;
    const copy = [...groups];
    const [target] = copy.splice(idx, 1);
    copy.unshift(target!);
    return copy;
  }, [groups, focusedItemId]);

  const singleGroup =
    activeScope !== "all"
      ? allGroups.find((g) => g.param === activeScope) ?? null
      : null;

  const autoExpandAll =
    (q.length > 0 && combinedTotal > 0 && combinedTotal <= 4) ||
    (singleGroup !== null && singleGroup.items.length > 0 && singleGroup.items.length <= 3);

  function resolveDirectActionLabel(item: SearchSuggestionItem): string {
    if (item.subpageHref?.includes("section=technology")) return "查看型号技术路线";
    if (item.subpageHref?.startsWith("/swg26")) return "进入工作组首页";
    if (item.scope === "/statistics") return "查看统计成果";
    if (item.scope === "/system") return "查看指标口径";
    if (item.subpageHref?.startsWith("/products?channel=udi")) return "查看唯一标识";
    if (item.subpageHref?.startsWith("/products/")) return "查看型号档案";
    if (item.subpageHref?.startsWith("/enterprises/")) return "查看企业档案";
    if (item.subpageHref?.startsWith("/reports/")) return "阅读研究报告";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=innovation")) return "查看创新审批";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=priority")) return "查看优先审批";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=regular")) return "查看常规注册";
    if (item.subpageHref?.startsWith("/regulation/registrations?tab=guideline")) return "查看审查指导原则";
    if (item.subpageHref?.startsWith("/regulation/registrations")) return "查看注册审批";
    if (item.subpageHref?.startsWith("/institutions")) return "查看机构名录";
    if (item.subpageHref?.startsWith("/standards")) return "查看标准目录";
    if (item.subpageHref?.startsWith("/papers")) return "查看论文目录";
    if (item.subpageHref?.startsWith("/patents")) return "查看专利目录";
    if (item.subpageHref?.startsWith("/policies")) return "查看产业政策";
    if (item.subpageHref?.startsWith("/sources")) return "查看官方文件";
    if (item.subpageHref?.startsWith("/markets")) return "查看采购记录";
    return `进入${item.scopeLabel}`;
  }

  function renderResultItem(item: SearchSuggestionItem) {
    const isExpanded = autoExpandAll || expandedIds.has(item.id);
    const isFocused = focusedItemId === item.id;
    const directTarget = item.subpageHref;
    const isModelDetail = Boolean(directTarget?.startsWith("/products/") && !directTarget.includes("section=technology"));
    const metaParts = [
      item.badge,
      activeScope === "all" && item.scopeLabel !== item.badge ? item.scopeLabel : null,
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
        <div className="px-4 py-3.5">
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
              {isModelDetail && directTarget && (
                <TextLink
                  to={`${directTarget}?section=technology`}
                  className="inline-flex items-center gap-1 caption font-semibold"
                >
                  查看型号技术路线
                  <IconArrowRight size={13} aria-hidden="true" />
                </TextLink>
              )}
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

  return (
    <div className="w-full">
      {/* 顶部白底刊头与业务栏目筛选带 */}
      <div className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 pt-6 pb-5 md:px-8">
          <PageHead
            title={q ? `「${q}」的搜索结果` : "全站检索"}
            lead={
              q ? (
                <span>
                  共{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {anyServerCapped ? "30+" : String(combinedTotal)}
                  </strong>{" "}
                  条记录
                </span>
              ) : (
                "检索研究报告、统计成果、注册审批、产品型号、企业机构、政策标准、海关税号及 SWG26 工作组"
              )
            }
            className="border-b-0 pb-0"
          />

          <div
            role="tablist"
            aria-label="搜索结果领域筛选"
            className="flex flex-wrap items-center gap-2"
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
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border px-3 body-sm transition-colors duration-150 focus-ring",
                    selected
                      ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                      : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "caption tabular-nums",
                      selected ? "text-on-brand" : "text-ink-muted",
                    )}
                  >
                    {tab.countLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 结果主体浅灰通栏 */}
      <div className="border-t border-border bg-surface-sunken py-6 md:py-8">
        <div
          id="search-results-panel"
          role="tabpanel"
          aria-labelledby={`search-tab-${activeScope}`}
          className="mx-auto grid w-full max-w-content gap-6 px-4 md:px-8"
        >
          {liveSearch.isError && q && (
            <Notice tone="warning" title="在线检索引擎暂时不可用">
              当前仅展示已加载的基础目录与统计匹配结果，可稍后刷新重试。
            </Notice>
          )}

          {aliasCorrection && (
            <Notice
              tone="warning"
              title={`标准编号对应提示：「${aliasCorrection.queried}」现行规范编号为 ${aliasCorrection.canonical_code}（${aliasCorrection.canonical_title}）`}
              action={
                <TextLink
                  to={`/standards?q=${encodeURIComponent(aliasCorrection.canonical_code)}`}
                  className="body-sm font-semibold"
                >
                  前往标准目录 →
                </TextLink>
              }
            >
              {aliasCorrection.explanation}
            </Notice>
          )}

          {q && combinedTotal === 0 && !liveSearch.isPending ? (
            <div className="border-t-2 border-t-brand-navy bg-surface p-6">
              <EmptyState
                title={`未找到与「${q}」匹配的记录`}
                description="请修改页眉搜索框中的关键词重试，或尝试检索以下常用名称、主题与编号。"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {hotQueries.map((h) => (
                      <Link
                        key={h.label}
                        to={buildPublicSearchUrl({ q: h.query })}
                        className="rounded-sm border border-border-strong bg-surface px-3 py-1.5 body-sm text-brand-navy hover:border-brand-navy hover:bg-info-bg focus-ring"
                      >
                        {h.label}
                      </Link>
                    ))}
                  </div>
                }
              />
            </div>
          ) : singleGroup ? (
            <section
              id={`group-${singleGroup.param}`}
              className="border-t-2 border-t-brand-navy bg-surface"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
                <h2 className="title-nav text-ink">
                  {singleGroup.label}{" "}
                  <span className="body-sm font-normal tabular-nums text-ink-muted">
                    （共 {formatRecalledCount(singleGroup.items.length, cappedParams.has(singleGroup.param))} 条）
                  </span>
                </h2>
                {(() => {
                  const cta = resolveGroupHeaderCta(singleGroup, q, true);
                  return cta ? <TextLink to={cta.to}>{cta.label}</TextLink> : null;
                })()}
              </div>
              {singleGroup.items.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={`「${singleGroup.label}」下未匹配到「${q}」`}
                    description="可切换至「全部结果」查看其他业务栏目中的相关记录。"
                    action={
                      <button
                        type="button"
                        onClick={() => selectScopeTab("all")}
                        className="inline-flex h-8 cursor-pointer items-center rounded-sm border border-brand-navy bg-brand-navy px-4 body-sm font-semibold text-on-brand hover:bg-brand-navy-deep focus-ring"
                      >
                        查看全部结果
                      </button>
                    }
                  />
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-border">
                    {prioritizeFocused(singleGroup.items).map((item) => renderResultItem(item))}
                  </ul>
                  {cappedParams.has(singleGroup.param) && (
                    <p className="border-t border-border px-4 py-2.5 caption text-ink-muted">
                      已按相关度展示前 30 条，进入专题页可检索全库
                    </p>
                  )}
                </>
              )}
            </section>
          ) : (
            <div className="grid gap-6">
              {orderedGroups.map((group) => {
                const ordered = prioritizeFocused(group.items);
                const groupCapped = cappedParams.has(group.param);
                const countDisplay = formatRecalledCount(group.items.length, groupCapped);
                return (
                  <section
                    key={group.param}
                    id={`group-${group.param}`}
                    className="border-t-2 border-t-brand-navy bg-surface"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
                      <h2 className="title-nav text-ink">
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
                        {(() => {
                          const cta = resolveGroupHeaderCta(group, q, false);
                          return cta ? <TextLink to={cta.to}>{cta.label}</TextLink> : null;
                        })()}
                      </div>
                    </div>

                    <ul className="divide-y divide-border">
                      {ordered.slice(0, 8).map((item) => renderResultItem(item))}
                    </ul>

                    {groupCapped && (
                      <p className="border-t border-border px-4 py-2.5 caption text-ink-muted">
                        已按相关度展示前 30 条，进入专题页可检索全库
                      </p>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
