import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { IconArrowRight } from "@tabler/icons-react";
import { matchesQuery } from "@mdes/shared";
import { DataTable, formatNumber, Notice, Tag, TextLink, type DataTableColumn } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { StatistaFigure, type StatistaTableColumn } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, useTradeOverview, useTradePeriods } from "@/lib/api";
import type { ChartOption } from "@/lib/charts/echarts";
import {
  baseOption,
  categoryAxis,
  statistaHorizontalBarOption,
  statistaTrendWithPartialOption,
  valueAxis,
  type ChartTheme,
} from "@/lib/charts/theme";
import { cn } from "@/lib/utils";
import {
  HIGH_CONCENTRATION_HS,
  TRADE_ANNUAL_SERIES,
  TRADE_CATEGORIES,
  TRADE_CR3_RANKING,
  TRADE_KPIS,
  TRADE_PARTNER_ROWS,
  type HighConcentrationHsRow,
  type TradeCategoryRow,
  type TradePartnerRow,
} from "./data";
import { LiveTradeView } from "./live-trade-view";

type LeftFigureView = "trend" | "partners";
type TradeTableTab = "categories" | "hs" | "partners";

const VALID_TRADE_TABS: readonly TradeTableTab[] = ["categories", "hs", "partners"];
const TOP5_PARTNERS = TRADE_PARTNER_ROWS.slice(0, 5);

const TREND_TABLE_COLUMNS: readonly StatistaTableColumn[] = [
  { key: "period", title: "统计期间", align: "left" },
  { key: "exportUsd", title: "出口额(亿美元)", align: "right" },
  { key: "importUsd", title: "进口额(亿美元)", align: "right" },
  { key: "surplusUsd", title: "贸易顺差(亿美元)", align: "right" },
  { key: "exportYoy", title: "出口同比", align: "right" },
  { key: "importYoy", title: "进口同比", align: "right" },
];

const TREND_TABLE_ROWS: readonly Record<string, string | number>[] = TRADE_ANNUAL_SERIES.map((d) => ({
  period: d.period,
  exportUsd: d.exportUsd.toFixed(1),
  importUsd: d.importUsd.toFixed(1),
  surplusUsd: d.surplusUsd.toFixed(1),
  exportYoy: d.exportYoy,
  importYoy: d.importYoy,
}));

const PARTNER_FIG_COLUMNS: readonly StatistaTableColumn[] = [
  { key: "country", title: "伙伴国", align: "left" },
  { key: "importShare", title: "占进口份额", align: "right" },
  { key: "exportShare", title: "占出口份额", align: "right" },
  { key: "focusCategory", title: "双边核心品类", align: "left" },
];

const PARTNER_FIG_ROWS: readonly Record<string, string | number>[] = TOP5_PARTNERS.map((d) => ({
  country: `${d.country} (${d.iso})`,
  importShare: `${d.importShare.toFixed(1)}%`,
  exportShare: `${d.exportShare.toFixed(1)}%`,
  focusCategory: d.focusCategory,
}));

const CR3_TABLE_COLUMNS: readonly StatistaTableColumn[] = [
  { key: "name", title: "关键部件或品类", align: "left" },
  { key: "tier", title: "统计层级", align: "left" },
  { key: "cr3", title: "进口 CR3", align: "right" },
  { key: "topOrigins", title: "前三大来源国", align: "left" },
];

const CR3_TABLE_ROWS: readonly Record<string, string | number>[] = TRADE_CR3_RANKING.map((d) => ({
  name: d.name,
  tier: d.tier,
  cr3: `${d.cr3.toFixed(1)}%`,
  topOrigins: d.topOrigins,
}));

function parseTradeTab(raw: string | null): TradeTableTab {
  if (raw && (VALID_TRADE_TABS as readonly string[]).includes(raw)) {
    return raw as TradeTableTab;
  }
  return "hs";
}

export function TradeLoadingSkeleton() {
  return (
    <section className="bg-surface">
      <div
        data-testid="trade-loading-skeleton"
        aria-busy="true"
        aria-label="正在加载医疗器械进出口贸易快照"
        className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10"
      >
        <PageHead
          title="医疗器械进出口贸易"
          link={{ label: "统计口径与说明", to: "/system/38" }}
        />
        <Skeleton className="h-11 w-full" />
        <div className="grid grid-cols-2 gap-4 border-t-2 border-brand-navy border-b border-border py-4 md:grid-cols-5">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="grid gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-3.5 w-20" />
            </div>
          ))}
        </div>
        <div className="grid gap-3">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </section>
  );
}

export default function TradePage({
  demoModeOverride,
}: {
  demoModeOverride?: boolean;
} = {}) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPeriod = searchParams.get("period")?.trim() ?? "";
  const requestedDictVersion = searchParams.get("dictVersion")?.trim() ?? "";
  const requestedReleaseId = searchParams.get("releaseId")?.trim() ?? "";
  const isDemoMode = demoModeOverride ?? import.meta.env.MODE === "demo";

  const tradeOverview = useTradeOverview(
    requestedPeriod || undefined,
    requestedDictVersion || undefined,
    requestedReleaseId || undefined,
  );
  const tradePeriods = useTradePeriods(
    requestedDictVersion || undefined,
    Boolean(requestedPeriod),
  );

  const snapPeriod =
    tradeOverview.data?.status === "published" ? tradeOverview.data.period : undefined;

  // 兼容 BrowserRouter 与离线 HashRouter 的页内锚点定位（含历史别名 #trade-directory-heading）
  useEffect(() => {
    if (tradeOverview.isLoading) return;
    const rawHash = location.hash.replace(/^#/, "");
    if (!rawHash) return;

    const targetId = rawHash === "trade-directory-heading" ? "trade-query" : rawHash;
    const targetEl = document.getElementById(targetId) ?? document.getElementById(rawHash);
    if (!targetEl) return;

    if (targetId === "trade-source" && targetEl instanceof HTMLDetailsElement) {
      targetEl.open = true;
    }
    if (typeof targetEl.scrollIntoView === "function") {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash, snapPeriod, tradeOverview.isLoading, tradeOverview.data?.status]);

  // 状态 1：加载中（严格骨架占位，绝不闪现静态基准数字）
  if (tradeOverview.isLoading) {
    return <TradeLoadingSkeleton />;
  }

  // 状态 4 & 5：指定期间 404 / 其他请求失败
  if (tradeOverview.isError) {
    const err = tradeOverview.error;
    const isUnpublishedPeriod =
      Boolean(requestedPeriod) && err instanceof ApiError && err.status === 404;

    if (isUnpublishedPeriod) {
      const avail = tradePeriods.data?.availablePeriods ?? [];
      return (
        <section className="bg-surface">
          <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
            <PageHead
              title="医疗器械进出口贸易"
              link={{ label: "统计口径与说明", to: "/system/38" }}
            />
            <div data-testid="trade-unpublished-period" className="grid gap-4">
              <Notice
                tone="warning"
                title={`所选统计期间「${requestedPeriod}」尚未齐备发布`}
              >
                {requestedReleaseId
                  ? `未找到统计期间「${requestedPeriod}」对应的锁定发布版本（${requestedReleaseId}）。请选择下方已发布的实际可用期间，或检查引用链接。`
                  : "该期间所需的自然月或双流向四分组原件尚未全部对账发布。请选择下方已发布的实际可用期间，或前往 38 号导入向导补齐缺失月份。"}
              </Notice>

              {tradePeriods.isLoading ? (
                <div
                  data-testid="trade-periods-loading"
                  className="grid gap-2 border border-border bg-surface-sunken p-4"
                >
                  <p className="body-sm text-ink-muted">正在加载当前已发布的可用统计期间…</p>
                  <div className="flex flex-wrap gap-2">
                    <Skeleton className="h-8 w-24" />
                    <Skeleton className="h-8 w-24" />
                    <Skeleton className="h-8 w-24" />
                  </div>
                </div>
              ) : tradePeriods.isError ? (
                <div
                  data-testid="trade-periods-error"
                  className="flex flex-wrap items-center justify-between gap-3 border border-border border-l-2 border-l-brand-red bg-surface-sunken p-4"
                >
                  <p className="body-sm text-ink">
                    可用统计期间列表加载失败（错误：无法获取已发布期间目录），请重试后再切换。
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void tradePeriods.refetch()}
                  >
                    重试加载可用期间
                  </Button>
                </div>
              ) : avail.length > 0 ? (
                <div className="grid gap-2 border border-border bg-surface-sunken p-4">
                  <p className="label text-ink">当前实际可用已发布期间（共 {avail.length} 项）</p>
                  <div className="flex flex-wrap gap-2">
                    {avail.map((p) => (
                      <Button
                        key={p}
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const next = new URLSearchParams(searchParams);
                          next.set("period", p);
                          next.delete("releaseId");
                          setSearchParams(next);
                        }}
                      >
                        查看 {p}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <p data-testid="trade-periods-empty" className="body-sm text-ink-muted">
                  当前库中尚无任何已发布期间，请先前往{" "}
                  <TextLink to="/admin/import?seq=38">38 号导入向导</TextLink> 导入海关月度原件。
                </p>
              )}
            </div>
          </div>
        </section>
      );
    }

    return (
      <section className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
          <PageHead
            title="医疗器械进出口贸易"
            link={{ label: "统计口径与说明", to: "/system/38" }}
          />
          <QueryError error={err} onRetry={() => void tradeOverview.refetch()} />
        </div>
      </section>
    );
  }

  // 状态 2：已发布快照（含锁版回读）
  if (tradeOverview.data?.status === "published") {
    return (
      <LiveTradeView
        snap={tradeOverview.data}
        isLockedRelease={Boolean(requestedReleaseId)}
      />
    );
  }

  // 状态 3（及状态 6 离线演示默认空库态）：明确返回 status === "empty" 时才呈现不可正式引用的基准视图
  if (tradeOverview.data?.status === "empty") {
    return <BenchmarkTradeFallback isDemoMode={isDemoMode} />;
  }

  return <TradeLoadingSkeleton />;
}

function BenchmarkTradeFallback({ isDemoMode }: { isDemoMode: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryText = searchParams.get("q") ?? "";
  const normalizedQ = queryText.trim().toLowerCase();
  const explicitTab = searchParams.get("tab");
  const requestedTab = parseTradeTab(explicitTab);
  const [leftView, setLeftView] = useState<LeftFigureView>("trend");

  const setActiveTab = useCallback(
    (nextTab: TradeTableTab) => {
      const next = new URLSearchParams(searchParams);
      next.set("tab", nextTab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const filteredCategories = useMemo(() => {
    if (!normalizedQ) return TRADE_CATEGORIES;
    return TRADE_CATEGORIES.filter((row) =>
      matchesQuery(`${row.category} ${row.hsRange} ${row.topOrigins} ${row.importCr3}`, normalizedQ),
    );
  }, [normalizedQ]);

  const filteredHsRows = useMemo(() => {
    if (!normalizedQ) return HIGH_CONCENTRATION_HS;
    return HIGH_CONCENTRATION_HS.filter((row) =>
      matchesQuery(
        `${row.hsCode} ${row.hsCode.replace(/\./g, "")} ${row.itemName} ${row.category} ${row.topOrigins} ${row.supplyNote} ${row.cr3}`,
        normalizedQ,
      ),
    );
  }, [normalizedQ]);

  const filteredPartners = useMemo(() => {
    if (!normalizedQ) return TRADE_PARTNER_ROWS;
    return TRADE_PARTNER_ROWS.filter((row) =>
      matchesQuery(`${row.country} ${row.iso} ${row.focusCategory}`, normalizedQ),
    );
  }, [normalizedQ]);

  const tableTabs: { key: TradeTableTab; label: string; count: number }[] = [
    { key: "hs", label: "高集中度整机与核心部件税号", count: filteredHsRows.length },
    { key: "categories", label: "五大医疗器械品类结构", count: filteredCategories.length },
    { key: "partners", label: "主要贸易伙伴国流向", count: filteredPartners.length },
  ];

  // 若 URL 未显式指定 tab 且默认分栏无结果时，自动激活有命中的分栏
  const activeTab: TradeTableTab =
    !explicitTab && normalizedQ && (tableTabs.find((t) => t.key === requestedTab)?.count ?? 0) === 0
      ? (tableTabs.find((t) => t.count > 0)?.key ?? requestedTab)
      : requestedTab;

  const activeTabMeta = tableTabs.find((t) => t.key === activeTab) ?? tableTabs[0];
  const fallbackTab = useMemo(() => {
    if (!normalizedQ || activeTabMeta.count > 0) return null;
    return tableTabs.find((t) => t.key !== activeTab && t.count > 0) ?? null;
  }, [normalizedQ, activeTabMeta.count, activeTab, tableTabs]);

  const categoryColumns: DataTableColumn<TradeCategoryRow>[] = useMemo(
    () => [
      {
        key: "category",
        title: "医疗器械五大品类",
        primary: true,
        cell: (r) => <span className="font-semibold text-ink">{r.category}</span>,
      },
      { key: "hsRange", title: "海关税号范围", type: "code", colClassName: "w-44" },
      { key: "exportUsd", title: "出口额(亿美元)", type: "number", digits: 1, sortable: true, colClassName: "w-36" },
      { key: "importUsd", title: "进口额(亿美元)", type: "number", digits: 1, sortable: true, colClassName: "w-36" },
      {
        key: "surplusUsd",
        title: "顺逆差(亿美元)",
        type: "number",
        digits: 1,
        sortable: true,
        colClassName: "w-36",
        cell: (r) => (
          <span className="tabular-nums text-ink">
            {r.surplusUsd >= 0 ? `+${r.surplusUsd.toFixed(1)}` : r.surplusUsd.toFixed(1)}
          </span>
        ),
      },
      {
        key: "importCr3",
        title: "进口来源 CR3",
        align: "right",
        colClassName: "w-32",
        cell: (r) => <span className="font-semibold text-brand-navy tabular-nums">{r.importCr3}</span>,
      },
      {
        key: "yoy",
        title: "出口同比",
        align: "right",
        colClassName: "w-28",
        cell: (r) => <span className="whitespace-nowrap text-ink-muted tabular-nums">{r.yoy}</span>,
      },
      { key: "topOrigins", title: "前三位原产国", colClassName: "w-40" },
    ],
    [],
  );

  const hsColumns: DataTableColumn<HighConcentrationHsRow>[] = useMemo(
    () => [
      { key: "hsCode", title: "8 位海关税号", type: "code", colClassName: "w-32" },
      {
        key: "itemName",
        title: "装备与关键核心部件名称",
        primary: true,
        cell: (r) => (
          <div className="grid gap-0.5">
            <span className="font-semibold text-ink">{r.itemName}</span>
            <span className="caption text-ink-muted">{r.supplyNote}</span>
          </div>
        ),
      },
      { key: "category", title: "归属海关品类", colClassName: "w-44" },
      { key: "importUsd", title: "进口额(亿美元)", type: "number", digits: 1, sortable: true, colClassName: "w-36" },
      {
        key: "cr3",
        title: "进口 CR3",
        type: "status",
        align: "right",
        colClassName: "w-28",
        cell: (r) =>
          parseFloat(r.cr3) >= 70 ? (
            <Tag size="sm" tone="warning">
              {r.cr3}
            </Tag>
          ) : (
            <span className="tabular-nums text-ink-muted">{r.cr3}</span>
          ),
      },
      { key: "topOrigins", title: "前三大来源国", colClassName: "w-44" },
    ],
    [],
  );

  const partnerColumns: DataTableColumn<TradePartnerRow>[] = useMemo(
    () => [
      {
        key: "country",
        title: "贸易伙伴国家/地区",
        primary: true,
        colClassName: "w-44",
        cell: (r) => (
          <span className="font-semibold text-ink">
            {r.country} <span className="code text-ink-muted">{r.iso}</span>
          </span>
        ),
      },
      { key: "exportUsd", title: "对华市场出口(亿美元)", type: "number", digits: 1, sortable: true, colClassName: "w-40", value: (r) => r.importUsd },
      { key: "importShare", title: "占我国进口(%)", type: "number", digits: 1, sortable: true, colClassName: "w-36" },
      { key: "cnExportUsd", title: "自华进口额(亿美元)", type: "number", digits: 1, sortable: true, colClassName: "w-40", value: (r) => r.exportUsd },
      { key: "exportShare", title: "占我国出口(%)", type: "number", digits: 1, sortable: true, colClassName: "w-36" },
      { key: "focusCategory", title: "双边核心贸易品类" },
    ],
    [],
  );

  return (
    <div>
      {/* Band 1: Header, Empty-DB Notice (and Demo Banner), 4-Column Benchmark KPIs */}
      <section className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
          <PageHead
            title="医疗器械进出口贸易"
            link={{ label: "统计口径与说明", to: "/system/38" }}
          />

          {isDemoMode && (
            <div data-testid="trade-demo-banner">
              <Notice tone="info" title="当前处于离线演示模式">
                离线演示包未连接实时海关数据库，默认展示下方静态基准参考视图；点击研究报告或统计成果中的锁定版本引用链接可回读对应锁版样本。
              </Notice>
            </div>
          )}

          <div data-testid="trade-empty-status">
            <Notice
              tone="warning"
              title="当前尚无已发布的海关月度统计快照（静态基准参考，不可正式引用）"
              action={
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/admin/import?seq=38">前往 38 号导入向导</Link>
                </Button>
              }
            >
              下方仅展示行业静态基准参考视图，不可作为正式统计引用；在 38 号向导完成任一自然月双流向四分组原件对账发布后，本页将自动切换至正式发布快照。
            </Notice>
          </div>

          <div
            aria-label="进出口贸易核心指标"
            className="grid grid-cols-2 border-t-2 border-brand-navy border-b border-border md:grid-cols-4 md:divide-x md:divide-border"
          >
            {TRADE_KPIS.map((kpi, idx) => (
              <div
                key={kpi.id}
                className={cn(
                  "grid content-start gap-1 px-4 py-4 first:md:pl-0 last:md:pr-0",
                  idx < 2 && "max-md:border-b max-md:border-border",
                  idx % 2 === 0 && "max-md:border-r max-md:border-border",
                )}
              >
                <p className="label text-ink-muted">{kpi.label}</p>
                <p className="numeral text-brand-navy tabular-nums">
                  {kpi.value}
                  {kpi.unit && (
                    <span className="ml-1.5 whitespace-nowrap body font-normal text-ink-muted">
                      {kpi.unit}
                    </span>
                  )}
                </p>
                <p className="caption text-ink-muted">{kpi.subline}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Band 2: Full-Width Query Table (id="trade-query", before figures) */}
      <section id="trade-query" className="scroll-mt-20 bg-surface" aria-labelledby="trade-directory-heading">
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 pb-8 md:px-8 md:pb-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="grid gap-1">
              <h2 id="trade-directory-heading" className="title-sub text-brand-navy">
                医疗器械贸易品类与税号明细
              </h2>
              <p className="caption text-ink-muted">
                2026 年前三季度静态基准参考（不可正式引用）；海关报关口径不同于上市企业年报境外营业收入。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="trade-local-filter" className="sr-only">
                本表关键词筛选
              </label>
              <input
                id="trade-local-filter"
                type="search"
                value={queryText}
                onChange={(e) => {
                  const next = new URLSearchParams(searchParams);
                  if (e.target.value.trim()) next.set("q", e.target.value);
                  else next.delete("q");
                  setSearchParams(next, { replace: true });
                }}
                placeholder="筛选品类、8 位海关税号或国家…"
                className="h-9 w-56 rounded-sm border border-border-strong bg-surface px-3 body-sm text-ink outline-none focus:border-brand-navy"
              />
              <span className="caption text-ink-muted tabular-nums">
                当前栏目共 {formatNumber(activeTabMeta.count)} 条记录
              </span>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="贸易结构与关键税号目录切换"
            className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border"
          >
            {tableTabs.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  id={`trade-dir-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={selected ? `trade-dir-panel-${tab.key}` : undefined}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "cursor-pointer border-b-2 pb-3 body transition-colors focus-ring",
                    selected
                      ? "border-brand-navy font-semibold text-brand-navy"
                      : "border-transparent text-ink-muted hover:text-brand-navy",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {fallbackTab && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 border border-border border-l-2 border-l-brand-navy bg-info-bg px-4 py-3"
            >
              <p className="body-sm text-ink">
                当前「{activeTabMeta.label}」未命中「{queryText.trim()}」，但在「{fallbackTab.label}」中匹配到{" "}
                <span className="font-semibold text-brand-navy tabular-nums">
                  {formatNumber(fallbackTab.count)}
                </span>{" "}
                条。
              </p>
              <button
                type="button"
                onClick={() => setActiveTab(fallbackTab.key)}
                className="inline-flex cursor-pointer items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
              >
                点击切换至{fallbackTab.label}
                <IconArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          {activeTab === "hs" && (
            <div id="trade-dir-panel-hs" role="tabpanel" aria-labelledby="trade-dir-tab-hs">
              <DataTable
                caption="高集中度医疗装备整机与关键核心部件海关税号表"
                columns={hsColumns}
                data={filteredHsRows}
                getRowId={(r) => r.hsCode}
                empty="没有匹配当前检索词的高集中度关键税号"
                fixedLayout
                dense
              />
            </div>
          )}

          {activeTab === "categories" && (
            <div id="trade-dir-panel-categories" role="tabpanel" aria-labelledby="trade-dir-tab-categories">
              <DataTable
                caption="五大医疗器械品类进出口结构及来源集中度明细表"
                columns={categoryColumns}
                data={filteredCategories}
                getRowId={(r) => r.id}
                empty="没有匹配当前检索词的医疗器械贸易品类"
                fixedLayout
                dense
              />
            </div>
          )}

          {activeTab === "partners" && (
            <div id="trade-dir-panel-partners" role="tabpanel" aria-labelledby="trade-dir-tab-partners">
              <DataTable
                caption="中国医疗器械主要贸易伙伴国进出口流向表"
                columns={partnerColumns}
                data={filteredPartners}
                getRowId={(r) => r.iso}
                empty="没有匹配当前检索词的贸易伙伴国家或地区"
                fixedLayout
                dense
              />
            </div>
          )}
        </div>
      </section>

      {/* Band 3: Dual-Column Benchmark StatistaFigures (kept mounted during search, viewport-deferred) */}
      <section
        id="trade-figures"
        className="scroll-mt-20 border-y border-border bg-surface-sunken"
        aria-labelledby="trade-figures-heading"
      >
        <div className="mx-auto w-full max-w-content px-4 py-8 md:px-8 md:py-10">
          <h2 id="trade-figures-heading" className="sr-only">
            进出口规模走势与供应链集中度图表
          </h2>

          <div className="grid gap-6 lg:grid-cols-2">
            <StatistaFigure
              id="fig-trade-trend"
              title={
                leftView === "trend"
                  ? "医疗器械贸易顺差持续走阔，2026 前三季出口同比增长 6.6%"
                  : "美德日稳居前三大贸易伙伴，对美双边进出口份额均超两成"
              }
              subtitle={
                leftView === "trend"
                  ? "2021—2026年前三季度 · 中国海关医疗器械进出口额与顺差（单位：亿美元）"
                  : "2026年前三季度 · 前五大贸易伙伴占中国医疗器械进口与出口比重（单位：%）"
              }
              controls={
                <div
                  role="group"
                  aria-label="切换贸易趋势或伙伴国份额视图"
                  className="flex flex-wrap items-center gap-2"
                >
                  <button
                    type="button"
                    aria-pressed={leftView === "trend"}
                    onClick={() => setLeftView("trend")}
                    className={cn(
                      "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                      leftView === "trend"
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border bg-surface text-ink-muted hover:text-ink",
                    )}
                  >
                    进出口规模演变
                  </button>
                  <button
                    type="button"
                    aria-pressed={leftView === "partners"}
                    onClick={() => setLeftView("partners")}
                    className={cn(
                      "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                      leftView === "partners"
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border bg-surface text-ink-muted hover:text-ink",
                    )}
                  >
                    前五大伙伴国份额
                  </button>
                </div>
              }
              option={leftView === "trend" ? tradeTrendPartialOption : partnerShareBarOption}
              ariaLabel={
                leftView === "trend"
                  ? "2021至2026年前三季度中国海关医疗器械出口额、进口额与贸易顺差演变折线图，末尾前三季度以虚线与浅底色带区分非完整年度"
                  : "2026年前三季度前五大贸易伙伴占我国医疗器械进口与出口比重分组柱状图"
              }
              height={292}
              tableColumns={leftView === "trend" ? TREND_TABLE_COLUMNS : PARTNER_FIG_COLUMNS}
              tableRows={leftView === "trend" ? TREND_TABLE_ROWS : PARTNER_FIG_ROWS}
              exportName={leftView === "trend" ? "mdes-trade-trend" : "mdes-trade-partners"}
              source="中国海关总署统计快讯（8 位海关税号归并）"
              note={
                leftView === "trend"
                  ? "2021—2025 年为全年报关值，2026Q1-Q3 为 1—9 月累计值"
                  : "进口按申报原产国统计，出口按最终目的国统计"
              }
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-concentration"
              title="高端影像与内镜核心部件进口高度集中，前三来源国占比均逾七成"
              subtitle="2026年前三季度 · 关键整机零部件与五大品类进口来源国 CR3（单位：%）"
              option={tradeConcentrationBarOption}
              ariaLabel="2026年前三季度关键整机零部件与五大品类进口来源国集中度 CR3 横向排名条形图"
              height={328}
              tableColumns={CR3_TABLE_COLUMNS}
              tableRows={CR3_TABLE_ROWS}
              exportName="mdes-trade-cr3"
              source="中国海关 8 位海关税号原产国统计"
              note="CR3 指前三位进口原产国金额占同类进口总额比重"
              deferChartUntilVisible
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function tradeTrendPartialOption(t: ChartTheme): ChartOption {
  return statistaTrendWithPartialOption(t, {
    periods: TRADE_ANNUAL_SERIES.map((d) => d.period),
    lastIsPartial: true,
    partialLabel: "前三季累计",
    yMax: 600,
    series: [
      {
        name: "出口额",
        values: TRADE_ANNUAL_SERIES.map((d) => d.exportUsd),
        colorIndex: 0,
        showLabels: true,
      },
      {
        name: "进口额",
        values: TRADE_ANNUAL_SERIES.map((d) => d.importUsd),
        colorIndex: 1,
        showLabels: false,
      },
      {
        name: "贸易顺差",
        values: TRADE_ANNUAL_SERIES.map((d) => d.surplusUsd),
        colorIndex: 2,
        showLabels: true,
      },
    ],
  });
}

function partnerShareBarOption(t: ChartTheme): ChartOption {
  const countries = TOP5_PARTNERS.map((d) => d.country);
  const base = baseOption(t, 2);
  return {
    ...base,
    xAxis: categoryAxis(t, countries, { showAllLabels: true }),
    yAxis: valueAxis(t, { max: 30, scale: false }),
    series: [
      {
        type: "bar",
        name: "占我国进口份额 (%)",
        data: TOP5_PARTNERS.map((d) => d.importShare),
        barMaxWidth: 22,
        itemStyle: { color: t.series[0], borderRadius: 0 },
        label: {
          show: true,
          position: "top",
          distance: 4,
          color: t.ink,
          fontSize: 12,
          fontFamily: t.fontFamily,
          formatter: "{c}%",
        },
      },
      {
        type: "bar",
        name: "占我国出口份额 (%)",
        data: TOP5_PARTNERS.map((d) => d.exportShare),
        barMaxWidth: 22,
        itemStyle: { color: t.series[1], borderRadius: 0 },
        label: {
          show: true,
          position: "top",
          distance: 4,
          color: t.muted,
          fontSize: 12,
          fontFamily: t.fontFamily,
          formatter: "{c}%",
        },
      },
    ],
  };
}

function tradeConcentrationBarOption(t: ChartTheme): ChartOption {
  return statistaHorizontalBarOption(t, {
    categories: TRADE_CR3_RANKING.map((d) => d.name),
    values: TRADE_CR3_RANKING.map((d) => d.cr3),
    labels: TRADE_CR3_RANKING.map((d) => `${d.cr3.toFixed(1)}%`),
    emphasizeIndex: 0,
    highlightTopN: 3,
    max: 100,
    rightPadding: 72,
    referenceLine: { value: 70, label: "70% 高集中度线" },
  });
}
