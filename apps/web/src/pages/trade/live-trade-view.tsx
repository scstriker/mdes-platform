import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useLocation, useSearchParams } from "react-router";
import type { SortingState } from "@tanstack/react-table";
import {
  IconArrowRight,
  IconChevronDown,
  IconDownload,
  IconFileSpreadsheet,
  IconFileText,
} from "@tabler/icons-react";
import {
  getTopStructureRankingByFlow,
  matchesQuery,
  normalizeTradeOverviewSnapshot,
  type TradeCategoryStat,
  type TradeFlow,
  type TradeHsItemStat,
  type TradeOverviewPublished,
  type TradePartnerStat,
  type TradeRegimeStat,
  type TradeRegionStat,
} from "@mdes/shared";
import { DataTable, formatNumber, Tag, TextLink, type DataTableColumn } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { StatistaFigure, type StatistaTableColumn } from "@/components/layout/statista-figure";
import type { ChartOption } from "@/lib/charts/echarts";
import type { ChartTheme } from "@/lib/charts/theme";
import {
  formatBalanceYi,
  formatKpiUsdYi,
  formatQtyStat,
  formatRawUsd,
  formatSharePct,
  formatUsdToYi,
  formatYoyPct,
} from "@/lib/trade-format";
import { cn } from "@/lib/utils";
import {
  buildAnnualTrendOption,
  buildCategoryShareBarOption,
  buildCr3ChartOption,
  buildCr3RankingItems,
  buildMonthlyTrendOption,
  buildSameWindowTrendOption,
  buildStructureRankingOption,
  buildTrendChartOption,
  filterAnnualTrendByYearRange,
  hasUsableSameWindowTrend,
  type StructureRankingDimension,
  type TrendGranularity,
} from "./trade-chart-options";
import {
  exportFilteredTradeCsv,
  exportTradeReportHtml,
  exportTradeSummaryDualCsv,
  type LiveTradeExportTab,
} from "./trade-report-export";

export {
  buildAnnualTrendOption,
  buildCategoryShareBarOption,
  buildMonthlyTrendOption,
  buildSameWindowTrendOption,
  buildStructureRankingOption,
  filterAnnualTrendByYearRange,
  hasUsableSameWindowTrend,
  type StructureRankingDimension,
  type TrendGranularity,
};

type LiveTradeTab = LiveTradeExportTab;
const VALID_LIVE_TABS: readonly LiveTradeTab[] = ["hs", "categories", "partners", "regimes", "regions"];

function parseLiveTab(raw: string | null): LiveTradeTab {
  if (raw && (VALID_LIVE_TABS as readonly string[]).includes(raw)) {
    return raw as LiveTradeTab;
  }
  return "hs";
}

function formatKpiYoy(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "—";
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function resolveDefaultTrendMode(snap: TradeOverviewPublished): TrendGranularity {
  const fullYears = (snap.annualTrend ?? []).filter((p) => !p.isPartial);
  if (fullYears.length >= 2) return "annual";
  if (hasUsableSameWindowTrend(snap)) return "same-window";
  return "monthly";
}

function applyClientSorting<T>(
  rows: readonly T[],
  sorting: SortingState,
  getValue: (row: T, colId: string) => unknown,
): T[] {
  if (sorting.length === 0) return [...rows];
  const primary = sorting[0];
  if (!primary) return [...rows];
  const dir = primary.desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = getValue(a, primary.id);
    const vb = getValue(b, primary.id);
    if (va === vb) return 0;
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    if (typeof va === "number" && typeof vb === "number") {
      return (va - vb) * dir;
    }
    return String(va).localeCompare(String(vb), "zh-CN") * dir;
  });
}

function resolveMonthlyFigureCopy(snap: TradeOverviewPublished): {
  title: string;
  subtitle: string;
} {
  const mMatch = /^(\d{4})-(\d{2})$/.exec(snap.period);
  if (mMatch) {
    const year = mMatch[1]!;
    const monthNum = Number(mMatch[2]!);
    if (monthNum === 1 || snap.trend.length <= 1) {
      return {
        title: `${year} 年 ${monthNum} 月单月读数`,
        subtitle: `字典 ${snap.dictVersion} · 当月海关报关金额（单位：亿美元）`,
      };
    }
    const present = new Set(snap.trend.map((p) => p.period));
    const missing: string[] = [];
    for (let mm = 1; mm <= monthNum; mm += 1) {
      const key = `${year}-${String(mm).padStart(2, "0")}`;
      if (!present.has(key)) missing.push(key);
    }
    return {
      title: `${year} 年 1–${monthNum} 月逐月走势`,
      subtitle: `字典 ${snap.dictVersion} · 单位：亿美元${missing.length > 0 ? ` · 缺 ${missing.join("、")}` : ""}`,
    };
  }
  return {
    title: `${snap.period} 期内月度进出口走势`,
    subtitle: `字典 ${snap.dictVersion} · 单位：亿美元`,
  };
}

function HsDetailPanel({ item, period }: { item: TradeHsItemStat; period: string }) {
  return (
    <div data-testid={`hs-detail-${item.hs8}`} className="grid gap-3 body-sm text-ink">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="code font-semibold text-brand-navy">{item.hs8}</span>
          <span className="font-semibold text-ink">{item.itemName}</span>
          <span className="caption text-ink-muted">6 位税号 {item.hs6} · {item.category}</span>
        </div>
        <span className="caption text-ink-muted">统计期间 {period}</span>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid content-start gap-1">
          <dt className="caption font-semibold text-ink-muted">原始美元总金额</dt>
          <dd className="grid gap-0.5 tabular-nums">
            <span>
              进口：{formatUsdToYi(item.importUsd, 4)} 亿美元（{formatRawUsd(item.importUsd)}，同比{" "}
              {formatYoyPct(item.importYoyPct)}）
            </span>
            <span>
              出口：{formatUsdToYi(item.exportUsd, 4)} 亿美元（{formatRawUsd(item.exportUsd)}，同比{" "}
              {formatYoyPct(item.exportYoyPct)}）
            </span>
            <span>
              差额：{formatBalanceYi(item.balanceUsd, 4)} 亿美元（{formatRawUsd(item.balanceUsd)}）
            </span>
          </dd>
        </div>

        <div className="grid content-start gap-1">
          <dt className="caption font-semibold text-ink-muted">双计量数量</dt>
          <dd className="grid gap-0.5 tabular-nums">
            <span>
              进口第一量：{formatQtyStat(item.importQty1)}
              {item.importQty1YoyPct !== null ? `（同比 ${formatYoyPct(item.importQty1YoyPct)}）` : ""}
            </span>
            <span>进口第二量：{formatQtyStat(item.importQty2)}</span>
            <span>
              出口第一量：{formatQtyStat(item.exportQty1)}
              {item.exportQty1YoyPct !== null ? `（同比 ${formatYoyPct(item.exportQty1YoyPct)}）` : ""}
            </span>
            <span>出口第二量：{formatQtyStat(item.exportQty2)}</span>
          </dd>
        </div>

        <div className="grid content-start gap-1">
          <dt className="caption font-semibold text-ink-muted">分流向伙伴集中度与前三伙伴</dt>
          <dd className="grid gap-0.5 tabular-nums">
            <span>
              进口集中度：CR1 {formatSharePct(item.importConcentration.cr1)} · CR3{" "}
              {formatSharePct(item.importConcentration.cr3)} · CR5{" "}
              {formatSharePct(item.importConcentration.cr5)} · HHI {item.importConcentration.hhi ?? "—"}
            </span>
            <span>
              前三位进口来源：{item.topImportPartners.join(" / ") || "暂无数据"}
            </span>
            <span>
              出口集中度：CR1 {formatSharePct(item.exportConcentration.cr1)} · CR3{" "}
              {formatSharePct(item.exportConcentration.cr3)} · CR5{" "}
              {formatSharePct(item.exportConcentration.cr5)} · HHI {item.exportConcentration.hhi ?? "—"}
            </span>
            <span>
              前三位出口目的：{item.topExportPartners.join(" / ") || "暂无数据"}
            </span>
          </dd>
        </div>
      </dl>

      <p className="caption text-ink-muted">
        口径说明：快照按 8 位海关税号归集总金额、双计量数量、分流向集中度及前三位伙伴名称，不含单税号逐伙伴拆分美元额。
      </p>
    </div>
  );
}

export function LiveTradeView({
  snap: rawSnap,
  isLockedRelease = false,
}: {
  snap: TradeOverviewPublished;
  isLockedRelease?: boolean;
}) {
  const snap = useMemo(() => normalizeTradeOverviewSnapshot(rawSnap), [rawSnap]);
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryText = searchParams.get("q") ?? "";
  const normalizedQ = queryText.trim().toLowerCase();
  const explicitTab = searchParams.get("tab");
  const requestedTab = parseLiveTab(explicitTab);
  const selectedFlow: TradeFlow = searchParams.get("flow") === "export" ? "export" : "import";

  const fullAnnualPoints = useMemo(
    () => (snap.annualTrend ?? []).filter((p) => !p.isPartial),
    [snap.annualTrend],
  );
  const partialAnnualPoints = useMemo(
    () => (snap.annualTrend ?? []).filter((p) => p.isPartial),
    [snap.annualTrend],
  );
  const availableFullYears = useMemo(
    () => fullAnnualPoints.map((p) => p.year),
    [fullAnnualPoints],
  );
  const minFullYear = availableFullYears[0] ?? Number(snap.period.slice(0, 4));
  const maxFullYear = availableFullYears[availableFullYears.length - 1] ?? minFullYear;
  const canShowSameWindow = hasUsableSameWindowTrend(snap);

  const [trendMode, setTrendMode] = useState<TrendGranularity>(() => resolveDefaultTrendMode(snap));
  const [startYear, setStartYear] = useState<number>(minFullYear);
  const [endYear, setEndYear] = useState<number>(maxFullYear);
  const [rankingDim, setRankingDim] = useState<StructureRankingDimension>("partners");
  const [activeSorting, setActiveSorting] = useState<SortingState>([]);
  const [sourceOpen, setSourceOpen] = useState(false);

  // 原生 WAI-ARIA Disclosure「导出」菜单状态
  const [exportOpen, setExportOpen] = useState(false);
  const exportPanelId = useId();
  const exportContainerRef = useRef<HTMLDivElement | null>(null);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const exportOpenRef = useRef(exportOpen);
  exportOpenRef.current = exportOpen;
  const sourceDetailsRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    setStartYear(minFullYear);
    setEndYear(maxFullYear);
    setTrendMode(resolveDefaultTrendMode(snap));
  }, [minFullYear, maxFullYear, snap.period, snap.releaseId, canShowSameWindow, fullAnnualPoints.length]);

  useEffect(() => {
    if (location.hash === "#trade-source") {
      setSourceOpen(true);
      if (sourceDetailsRef.current) {
        sourceDetailsRef.current.open = true;
      }
    }
  }, [location.hash, snap.period]);

  useEffect(() => {
    if (!exportOpen) return;

    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !exportOpenRef.current) return;
      e.preventDefault();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }

    function handleDocMouseDown(e: MouseEvent) {
      if (!exportOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && exportContainerRef.current && !exportContainerRef.current.contains(target)) {
        setExportOpen(false);
      }
    }

    function handleDocFocusIn(e: FocusEvent) {
      if (!exportOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && exportContainerRef.current && !exportContainerRef.current.contains(target)) {
        setExportOpen(false);
      }
    }

    document.addEventListener("keydown", handleDocKeyDown);
    document.addEventListener("mousedown", handleDocMouseDown);
    document.addEventListener("focusin", handleDocFocusIn);
    return () => {
      document.removeEventListener("keydown", handleDocKeyDown);
      document.removeEventListener("mousedown", handleDocMouseDown);
      document.removeEventListener("focusin", handleDocFocusIn);
    };
  }, [exportOpen]);

  const handleExportContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && exportOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }
  }, []);

  const handleExportContainerBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!exportOpenRef.current) return;
    const next = e.relatedTarget as Node | null;
    if (next && exportContainerRef.current && !exportContainerRef.current.contains(next)) {
      setExportOpen(false);
    }
  }, []);

  const scrollToSection = useCallback((targetId: string, openSource = false) => {
    if (openSource) {
      setSourceOpen(true);
      if (sourceDetailsRef.current) {
        sourceDetailsRef.current.open = true;
      }
    }
    const el = document.getElementById(targetId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const updateParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(searchParams);
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
      if (key === "period") {
        // 切换期间时清除旧锁版 releaseId，避免携带已失效的版本参数
        next.delete("releaseId");
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const setActiveTab = useCallback(
    (nextTab: LiveTradeTab) => {
      const next = new URLSearchParams(searchParams);
      next.set("tab", nextTab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const activeConc = selectedFlow === "export" ? snap.concentration.export : snap.concentration.import;
  const flowLabel = selectedFlow === "export" ? "出口目的地" : "进口来源";
  const flowShort = selectedFlow === "export" ? "出口" : "进口";
  const hasDistinctTrendRelease = Boolean(snap.trendReleaseId && snap.trendReleaseId !== snap.releaseId);
  const trendAnchorPeriod = snap.trendAnchorPeriod ?? snap.period;

  const filteredHs = useMemo(() => {
    if (!normalizedQ) return snap.hsItems;
    return snap.hsItems.filter((r) =>
      matchesQuery(
        `${r.hs8} ${r.hs6} ${r.itemName} ${r.category} ${r.topImportPartners.join(" ")} ${r.topExportPartners.join(" ")}`,
        normalizedQ,
      ),
    );
  }, [normalizedQ, snap.hsItems]);

  const filteredCategories = useMemo(() => {
    if (!normalizedQ) return snap.categories;
    return snap.categories.filter((r) =>
      matchesQuery(`${r.category} ${r.hsRange} ${r.topImportPartners.join(" ")} ${r.topExportPartners.join(" ")}`, normalizedQ),
    );
  }, [normalizedQ, snap.categories]);

  const filteredPartners = useMemo(() => {
    if (!normalizedQ) return snap.partners;
    return snap.partners.filter((r) =>
      matchesQuery(`${r.partnerCode} ${r.partnerName} ${r.topCategory}`, normalizedQ),
    );
  }, [normalizedQ, snap.partners]);

  const filteredRegimes = useMemo(() => {
    if (!normalizedQ) return snap.regimes;
    return snap.regimes.filter((r) => matchesQuery(`${r.regimeCode} ${r.regimeName}`, normalizedQ));
  }, [normalizedQ, snap.regimes]);

  const filteredRegions = useMemo(() => {
    if (!normalizedQ) return snap.regions;
    return snap.regions.filter((r) => matchesQuery(`${r.regionCode} ${r.regionName}`, normalizedQ));
  }, [normalizedQ, snap.regions]);

  const tableTabs: { key: LiveTradeTab; label: string; count: number }[] = [
    { key: "hs", label: "8 位海关税号", count: filteredHs.length },
    { key: "categories", label: "医疗器械品类结构", count: filteredCategories.length },
    { key: "partners", label: "贸易伙伴流向", count: filteredPartners.length },
    { key: "regimes", label: "贸易方式结构", count: filteredRegimes.length },
    { key: "regions", label: "收发货人注册地", count: filteredRegions.length },
  ];

  const activeTab: LiveTradeTab =
    !explicitTab && normalizedQ && (tableTabs.find((t) => t.key === requestedTab)?.count ?? 0) === 0
      ? (tableTabs.find((t) => t.count > 0)?.key ?? requestedTab)
      : requestedTab;

  useEffect(() => {
    setActiveSorting([]);
  }, [activeTab]);

  const activeTabMeta = tableTabs.find((t) => t.key === activeTab) ?? tableTabs[0];
  const fallbackTab = useMemo(() => {
    if (!normalizedQ || activeTabMeta.count > 0) return null;
    return tableTabs.find((t) => t.key !== activeTab && t.count > 0) ?? null;
  }, [normalizedQ, activeTabMeta.count, activeTab, tableTabs]);

  const handleExportFilteredCsv = useCallback(() => {
    const exportOpts = { query: queryText, flow: selectedFlow };
    switch (activeTab) {
      case "hs": {
        const sorted = applyClientSorting(filteredHs, activeSorting, (r, id) =>
          id === "importUsd" ? r.importUsd : id === "exportUsd" ? r.exportUsd : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "hs", rows: sorted }, exportOpts);
        break;
      }
      case "categories": {
        const sorted = applyClientSorting(filteredCategories, activeSorting, (r, id) =>
          id === "exportUsd"
            ? r.exportUsd
            : id === "importUsd"
              ? r.importUsd
              : id === "balanceUsd"
                ? r.balanceUsd
                : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "categories", rows: sorted }, exportOpts);
        break;
      }
      case "partners": {
        const sorted = applyClientSorting(filteredPartners, activeSorting, (r, id) =>
          id === "importUsd" ? r.importUsd : id === "exportUsd" ? r.exportUsd : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "partners", rows: sorted }, exportOpts);
        break;
      }
      case "regimes": {
        const sorted = applyClientSorting(filteredRegimes, activeSorting, (r, id) =>
          id === "importUsd" ? r.importUsd : id === "exportUsd" ? r.exportUsd : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "regimes", rows: sorted }, exportOpts);
        break;
      }
      case "regions": {
        const sorted = applyClientSorting(filteredRegions, activeSorting, (r, id) =>
          id === "importUsd" ? r.importUsd : id === "exportUsd" ? r.exportUsd : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "regions", rows: sorted }, exportOpts);
        break;
      }
    }
  }, [
    activeSorting,
    activeTab,
    filteredCategories,
    filteredHs,
    filteredPartners,
    filteredRegimes,
    filteredRegions,
    queryText,
    selectedFlow,
    snap,
  ]);

  const totalUsdValue = snap.totals.totalUsd;
  const kpis = [
    {
      id: "total",
      label: `${snap.period} 进出口总额`,
      value: formatKpiUsdYi(totalUsdValue),
      unit: "亿美元",
      subline: `同比 ${formatKpiYoy(snap.totals.totalYoyPct)}`,
    },
    {
      id: "export",
      label: `${snap.period} 出口额`,
      value: formatKpiUsdYi(snap.totals.exportUsd),
      unit: "亿美元",
      subline: `同比 ${formatKpiYoy(snap.totals.exportYoyPct)}`,
    },
    {
      id: "import",
      label: `${snap.period} 进口额`,
      value: formatKpiUsdYi(snap.totals.importUsd),
      unit: "亿美元",
      subline: `同比 ${formatKpiYoy(snap.totals.importYoyPct)}`,
    },
    {
      id: "balance",
      label: "贸易顺逆差",
      value: formatKpiUsdYi(snap.totals.balanceUsd, { signed: true }),
      unit: "亿美元",
      subline: snap.totals.balanceUsd >= 0 ? "贸易顺差（出口减进口）" : "贸易逆差（出口减进口）",
    },
    {
      id: "concentration",
      label: `${flowLabel}集中度 CR3`,
      value: formatSharePct(activeConc.cr3),
      subline: `CR1 ${formatSharePct(activeConc.cr1)} · CR5 ${formatSharePct(activeConc.cr5)} · HHI ${activeConc.hhi ?? "—"}`,
    },
  ];

  const periodOptions = useMemo(() => {
    if (snap.availablePeriods.includes(snap.period)) return snap.availablePeriods;
    return [...snap.availablePeriods, snap.period];
  }, [snap.availablePeriods, snap.period]);

  const effectiveTrendMode: TrendGranularity =
    trendMode === "same-window" && !canShowSameWindow
      ? fullAnnualPoints.length >= 2
        ? "annual"
        : "monthly"
      : trendMode === "annual" && fullAnnualPoints.length === 0
        ? "monthly"
        : trendMode;

  const filteredFullAnnualPoints = useMemo(
    () => filterAnnualTrendByYearRange(fullAnnualPoints, startYear, endYear),
    [fullAnnualPoints, startYear, endYear],
  );

  const monthlyCopy = useMemo(() => resolveMonthlyFigureCopy(snap), [snap]);

  const trendFigureTitle = useMemo(() => {
    if (effectiveTrendMode === "annual" && filteredFullAnnualPoints.length > 0) {
      const firstY = filteredFullAnnualPoints[0]!.year;
      const lastY = filteredFullAnnualPoints[filteredFullAnnualPoints.length - 1]!.year;
      return firstY === lastY
        ? `${firstY} 年完整自然年医疗器械进出口与差额`
        : `${firstY}—${lastY} 年完整自然年医疗器械进出口与差额走势`;
    }
    if (effectiveTrendMode === "same-window" && snap.sameWindowTrend) {
      return `历年同期（${snap.sameWindowTrend.windowLabel}）医疗器械进出口与差额对齐走势`;
    }
    return monthlyCopy.title;
  }, [effectiveTrendMode, filteredFullAnnualPoints, monthlyCopy.title, snap.sameWindowTrend]);

  const trendFigureSubtitle = useMemo(() => {
    if (effectiveTrendMode === "annual") {
      return `字典 ${snap.dictVersion} · 仅连接完整自然年 · 单位：亿美元`;
    }
    if (effectiveTrendMode === "same-window" && snap.sameWindowTrend) {
      return `以 ${snap.sameWindowTrend.anchorYear} 年已发布月份（${snap.sameWindowTrend.windowLabel}）为共同窗口 · 单位：亿美元`;
    }
    return monthlyCopy.subtitle;
  }, [effectiveTrendMode, monthlyCopy.subtitle, snap.dictVersion, snap.sameWindowTrend]);

  const trendFigureNote = useMemo(() => {
    if (effectiveTrendMode === "annual") {
      return partialAnnualPoints.length > 0
        ? "完整自然年折线不连接非完整当年，非完整当年累计单独列于图上方；同比按上年同期可比税号计算"
        : "完整自然年按 1–12 月全量汇总，同比按上年同期可比税号计算";
    }
    if (effectiveTrendMode === "same-window" && snap.sameWindowTrend) {
      const missingNotes = snap.sameWindowTrend.points
        .filter((pt) => pt.isPartial && pt.missingMonths.length > 0)
        .map((pt) => `缺 ${pt.missingMonths.map((mm) => `${pt.year}-${mm}`).join("、")}`);
      if (missingNotes.length > 0) {
        return `空心断连点代表窗口缺月年份（${missingNotes.join("；")}），缺月年同比留空不伪造完整窗口值`;
      }
      return "历年按相同月份窗口聚合，同比按两年可比税号交集计算";
    }
    return "按海关月度美元原件逐码对账汇总";
  }, [effectiveTrendMode, partialAnnualPoints.length, snap.sameWindowTrend]);

  const activeTrendRows = useMemo(() => {
    if (effectiveTrendMode === "annual" && filteredFullAnnualPoints.length > 0) {
      return filteredFullAnnualPoints.map((pt) => ({
        period: pt.period,
        totalYi: formatUsdToYi(pt.totalUsd, 4),
        exportYi: formatUsdToYi(pt.exportUsd, 4),
        importYi: formatUsdToYi(pt.importUsd, 4),
        balanceYi: formatBalanceYi(pt.balanceUsd, 4),
        exportRawUsd: pt.exportUsd,
        importRawUsd: pt.importUsd,
      }));
    }
    if (effectiveTrendMode === "same-window" && snap.sameWindowTrend) {
      const sw = snap.sameWindowTrend;
      return sw.points.map((pt) => ({
        period: pt.isPartial
          ? `${pt.year}年${sw.windowLabel}（缺 ${pt.missingMonths.map((mm) => `${pt.year}-${mm}`).join("、")}）`
          : `${pt.year}年${sw.windowLabel}`,
        totalYi: formatUsdToYi(pt.totalUsd, 4),
        exportYi: formatUsdToYi(pt.exportUsd, 4),
        importYi: formatUsdToYi(pt.importUsd, 4),
        balanceYi: formatBalanceYi(pt.balanceUsd, 4),
        exportRawUsd: pt.exportUsd,
        importRawUsd: pt.importUsd,
      }));
    }
    const monthlyPts =
      snap.trend.length > 0
        ? snap.trend
        : [
            {
              period: snap.period,
              importUsd: snap.totals.importUsd,
              exportUsd: snap.totals.exportUsd,
              balanceUsd: snap.totals.balanceUsd,
              importYoyPct: snap.totals.importYoyPct,
              exportYoyPct: snap.totals.exportYoyPct,
              isPartial: false,
            },
          ];
    return monthlyPts.map((pt) => ({
      period: pt.period,
      totalYi: formatUsdToYi(pt.importUsd + pt.exportUsd, 4),
      exportYi: formatUsdToYi(pt.exportUsd, 4),
      importYi: formatUsdToYi(pt.importUsd, 4),
      balanceYi: formatBalanceYi(pt.balanceUsd, 4),
      exportRawUsd: pt.exportUsd,
      importRawUsd: pt.importUsd,
    }));
  }, [effectiveTrendMode, filteredFullAnnualPoints, snap]);

  const trendColumns: readonly StatistaTableColumn[] = [
    { key: "period", title: "统计期间", align: "left" },
    { key: "totalYi", title: "总额(亿美元)", align: "right" },
    { key: "exportYi", title: "出口额(亿美元)", align: "right" },
    { key: "importYi", title: "进口额(亿美元)", align: "right" },
    { key: "balanceYi", title: "差额(亿美元)", align: "right" },
    { key: "exportRawUsd", title: "出口原额(美元)", align: "right" },
    { key: "importRawUsd", title: "进口原额(美元)", align: "right" },
  ];

  const categoryShareColumns: readonly StatistaTableColumn[] = [
    { key: "category", title: "一级类别", align: "left" },
    { key: "hs8Count", title: "税号数", align: "right" },
    { key: "amountYi", title: `${flowShort}额(亿美元)`, align: "right" },
    { key: "rawUsd", title: `${flowShort}原额(美元)`, align: "right" },
    { key: "sharePct", title: `占${flowShort}比重`, align: "right" },
    { key: "yoyPct", title: `${flowShort}同比`, align: "right" },
  ];

  const categoryShareRows = useMemo(() => {
    const denom = selectedFlow === "export" ? snap.totals.exportUsd : snap.totals.importUsd;
    return [...snap.categories]
      .sort((a, b) =>
        selectedFlow === "export" ? b.exportUsd - a.exportUsd : b.importUsd - a.importUsd,
      )
      .map((c) => {
        const amt = selectedFlow === "export" ? c.exportUsd : c.importUsd;
        const pct = denom > 0 ? (amt / denom) * 100 : null;
        const yoy = selectedFlow === "export" ? c.exportYoyPct : c.importYoyPct;
        return {
          category: c.category,
          hs8Count: c.hs8Count,
          amountYi: formatUsdToYi(amt, 4),
          rawUsd: amt,
          sharePct: formatSharePct(pct),
          yoyPct: formatYoyPct(yoy),
        };
      });
  }, [selectedFlow, snap.categories, snap.totals.exportUsd, snap.totals.importUsd]);

  const rankingColumns: readonly StatistaTableColumn[] = [
    { key: "name", title: rankingDim === "partners" ? "贸易伙伴" : rankingDim === "regions" ? "收发货人注册地" : "贸易方式", align: "left" },
    { key: "importYi", title: "进口额(亿美元)", align: "right" },
    { key: "importRawUsd", title: "进口原额(美元)", align: "right" },
    { key: "importShare", title: "占进口比重", align: "right" },
    { key: "exportYi", title: "出口额(亿美元)", align: "right" },
    { key: "exportRawUsd", title: "出口原额(美元)", align: "right" },
    { key: "exportShare", title: "占出口比重", align: "right" },
  ];

  const rankingRows = useMemo(() => {
    const ranked = getTopStructureRankingByFlow(snap, rankingDim, selectedFlow, 10);
    return ranked.map((item) => ({
      name: `${item.name} (${item.code})`,
      importYi: formatUsdToYi(item.importUsd, 4),
      importRawUsd: item.importUsd,
      importShare: formatSharePct(item.importSharePct),
      exportYi: formatUsdToYi(item.exportUsd, 4),
      exportRawUsd: item.exportUsd,
      exportShare: formatSharePct(item.exportSharePct),
    }));
  }, [rankingDim, selectedFlow, snap]);

  const cr3RankingItems = useMemo(
    () => buildCr3RankingItems(snap.categories, selectedFlow),
    [selectedFlow, snap.categories],
  );

  const cr3Columns: readonly StatistaTableColumn[] = [
    { key: "name", title: "医疗器械一级类别", align: "left" },
    { key: "cr3Text", title: `${flowLabel} CR3`, align: "right" },
    { key: "hhi", title: "HHI 指数", align: "right" },
    { key: "topPartners", title: "前三位伙伴", align: "left" },
  ];

  const trendOption = useCallback(
    (t: ChartTheme): ChartOption =>
      buildTrendChartOption(t, snap, { trendMode: effectiveTrendMode, startYear, endYear }),
    [effectiveTrendMode, endYear, snap, startYear],
  );

  const categoryShareBarOption = useCallback(
    (t: ChartTheme): ChartOption =>
      buildCategoryShareBarOption(
        t,
        snap.categories,
        selectedFlow,
        selectedFlow === "export" ? snap.totals.exportUsd : snap.totals.importUsd,
      ),
    [selectedFlow, snap.categories, snap.totals.exportUsd, snap.totals.importUsd],
  );

  const structureRankingOption = useCallback(
    (t: ChartTheme): ChartOption => buildStructureRankingOption(t, snap, rankingDim, selectedFlow),
    [rankingDim, selectedFlow, snap],
  );

  const cr3Option = useCallback(
    (t: ChartTheme): ChartOption => buildCr3ChartOption(t, snap.categories, selectedFlow),
    [selectedFlow, snap.categories],
  );

  const isCrossYearChartMode = effectiveTrendMode === "annual" || effectiveTrendMode === "same-window";
  const trendSourceFull =
    isCrossYearChartMode && hasDistinctTrendRelease
      ? `中国海关月度美元统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId} · 跨年趋势版本 ${snap.trendReleaseId}（锚点 ${trendAnchorPeriod}）`
      : `中国海关月度美元统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`;

  const trendCsvMetaLines = useMemo(
    () => [
      `# 图表标题=${trendFigureTitle}`,
      `# 统计期间=${snap.period}`,
      `# 字典版本=${snap.dictVersion}`,
      `# 发布版本=${snap.releaseId}`,
      ...(isCrossYearChartMode && hasDistinctTrendRelease
        ? [
            `# 跨年趋势版本=${snap.trendReleaseId}`,
            `# 趋势锚点期间=${trendAnchorPeriod}`,
          ]
        : []),
    ],
    [
      hasDistinctTrendRelease,
      isCrossYearChartMode,
      snap.dictVersion,
      snap.period,
      snap.releaseId,
      snap.trendReleaseId,
      trendAnchorPeriod,
      trendFigureTitle,
    ],
  );

  const categoryFigureTitle = `${snap.period} 医疗器械 ${snap.categories.length} 大类${flowShort}构成`;
  const rankingTitleMap: Record<StructureRankingDimension, string> = {
    partners: `前十大贸易伙伴${flowShort}额与双边比重`,
    regions: `国内收发货人注册地省市${flowShort}前 10`,
    regimes: `海关贸易方式${flowShort}构成排名`,
  };
  const rankingFigureTitle = `${snap.period} ${rankingTitleMap[rankingDim]}`;
  const cr3FigureTitle = `${snap.period} 医疗器械一级类别${flowLabel} CR3 集中度`;

  const hsColumns: DataTableColumn<TradeHsItemStat>[] = useMemo(
    () => [
      { key: "hs8", title: "8 位海关税号", type: "code", colClassName: "w-32" },
      {
        key: "itemName",
        title: "海关商品名称与计量数量（含数量同比）",
        primary: true,
        cell: (r) => (
          <div className="grid gap-0.5">
            <span className="font-semibold text-ink">{r.itemName}</span>
            <span className="caption text-ink-muted">
              进口量：{formatQtyStat(r.importQty1)}
              {r.importQty2.value !== null ? ` / ${formatQtyStat(r.importQty2)}` : ""}
              {r.importQty1YoyPct !== null && r.importQty1YoyPct !== undefined
                ? `（量同比 ${formatYoyPct(r.importQty1YoyPct)}）`
                : ""}{" "}
              · 出口量：{formatQtyStat(r.exportQty1)}
              {r.exportQty1YoyPct !== null && r.exportQty1YoyPct !== undefined
                ? `（量同比 ${formatYoyPct(r.exportQty1YoyPct)}）`
                : ""}
            </span>
          </div>
        ),
      },
      { key: "category", title: "一级类别", colClassName: "w-36" },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.importUsd,
        cell: (r) => (
          <div className="grid gap-0.5 text-right tabular-nums">
            <span className="text-ink">{formatUsdToYi(r.importUsd, 4)}</span>
            <span className="caption text-ink-muted">{formatYoyPct(r.importYoyPct)}</span>
          </div>
        ),
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.exportUsd,
        cell: (r) => (
          <div className="grid gap-0.5 text-right tabular-nums">
            <span className="text-ink">{formatUsdToYi(r.exportUsd, 4)}</span>
            <span className="caption text-ink-muted">{formatYoyPct(r.exportYoyPct)}</span>
          </div>
        ),
      },
      {
        key: "cr3",
        title: `${flowLabel} CR3`,
        align: "right",
        colClassName: "w-28",
        cell: (r) => {
          const c = selectedFlow === "export" ? r.exportConcentration : r.importConcentration;
          const v = c.cr3;
          return v !== null && v >= 70 ? (
            <Tag size="sm" tone="warning">
              {formatSharePct(v)}
            </Tag>
          ) : (
            <span className="tabular-nums text-ink-muted">{formatSharePct(v)}</span>
          );
        },
      },
    ],
    [flowLabel, selectedFlow],
  );

  const categoryColumns: DataTableColumn<TradeCategoryStat>[] = useMemo(
    () => [
      {
        key: "category",
        title: "一级类别",
        primary: true,
        cell: (r) => <span className="font-semibold text-ink">{r.category}</span>,
      },
      { key: "hs8Count", title: "税号数", type: "number", digits: 0, colClassName: "w-24" },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.exportUsd, 4)}</span>,
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.importUsd, 4)}</span>,
      },
      {
        key: "balanceUsd",
        title: "差额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.balanceUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatBalanceYi(r.balanceUsd, 4)}</span>,
      },
      {
        key: "cr3",
        title: `${flowLabel} CR3`,
        align: "right",
        colClassName: "w-28",
        cell: (r) => {
          const c = selectedFlow === "export" ? r.exportConcentration : r.importConcentration;
          return <span className="font-semibold text-brand-navy tabular-nums">{formatSharePct(c.cr3)}</span>;
        },
      },
      {
        key: "yoy",
        title: selectedFlow === "export" ? "出口同比" : "进口同比",
        align: "right",
        colClassName: "w-28",
        cell: (r) => (
          <span className="whitespace-nowrap text-ink-muted tabular-nums">
            {formatYoyPct(selectedFlow === "export" ? r.exportYoyPct : r.importYoyPct)}
          </span>
        ),
      },
      {
        key: "tops",
        title: "前三位伙伴",
        colClassName: "w-44",
        cell: (r) => (
          <span className="body-sm text-ink-muted">
            {(selectedFlow === "export" ? r.topExportPartners : r.topImportPartners).join(" / ") || "暂无数据"}
          </span>
        ),
      },
    ],
    [flowLabel, selectedFlow],
  );

  const partnerColumns: DataTableColumn<TradePartnerStat>[] = useMemo(
    () => [
      {
        key: "partnerName",
        title: "贸易伙伴（海关原码）",
        primary: true,
        colClassName: "w-44",
        cell: (r) => (
          <span className="font-semibold text-ink">
            {r.partnerName} <span className="code text-ink-muted">{r.partnerCode}</span>
          </span>
        ),
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.importUsd, 4)}</span>,
      },
      {
        key: "importSharePct",
        title: "占我国进口",
        align: "right",
        colClassName: "w-28",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.importSharePct)}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        colClassName: "w-36",
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.exportUsd, 4)}</span>,
      },
      {
        key: "exportSharePct",
        title: "占我国出口",
        align: "right",
        colClassName: "w-28",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.exportSharePct)}</span>,
      },
      { key: "topCategory", title: "双边主导类别" },
    ],
    [],
  );

  const regimeColumns: DataTableColumn<TradeRegimeStat>[] = useMemo(
    () => [
      {
        key: "regimeName",
        title: "贸易方式（海关代码）",
        primary: true,
        cell: (r) => (
          <span className="font-semibold text-ink">
            {r.regimeName} <span className="code text-ink-muted">{r.regimeCode}</span>
          </span>
        ),
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.importUsd, 4)}</span>,
      },
      {
        key: "importSharePct",
        title: "占进口比重",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.importSharePct)}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.exportUsd, 4)}</span>,
      },
      {
        key: "exportSharePct",
        title: "占出口比重",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.exportSharePct)}</span>,
      },
    ],
    [],
  );

  const regionColumns: DataTableColumn<TradeRegionStat>[] = useMemo(
    () => [
      {
        key: "regionName",
        title: "收发货人注册地（海关代码）",
        primary: true,
        cell: (r) => (
          <span className="font-semibold text-ink">
            {r.regionName} <span className="code text-ink-muted">{r.regionCode}</span>
          </span>
        ),
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.importUsd, 4)}</span>,
      },
      {
        key: "importSharePct",
        title: "占进口比重",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.importSharePct)}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatUsdToYi(r.exportUsd, 4)}</span>,
      },
      {
        key: "exportSharePct",
        title: "占出口比重",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.exportSharePct)}</span>,
      },
    ],
    [],
  );

  const clientPaginationConfig = useMemo(
    () => ({
      defaultPageSize: 12,
      pageSizeOptions: [12, 20, 50] as const,
      resetDeps: [normalizedQ, activeTab, selectedFlow, snap.period] as const,
    }),
    [activeTab, normalizedQ, selectedFlow, snap.period],
  );

  const emptyHsMessage =
    snap.hsItems.length === 0
      ? isLockedRelease
        ? "当前历史锁定版本样本不含 8 位海关税号逐码明细，仅保留汇总读数与趋势口径（绝不混入静态基准数据）。"
        : "当前快照暂无 8 位海关税号逐码明细"
      : "没有匹配当前检索词的 8 位海关税号";

  const emptyCategoriesMessage =
    snap.categories.length === 0
      ? isLockedRelease
        ? "当前历史锁定版本样本不含一级类别明细（绝不混入静态基准数据）。"
        : "当前快照暂无医疗器械类别明细"
      : "没有匹配当前检索词的医疗器械类别";

  const emptyPartnersMessage =
    snap.partners.length === 0
      ? isLockedRelease
        ? "当前历史锁定版本样本不含贸易伙伴明细（绝不混入静态基准数据）。"
        : "当前快照暂无贸易伙伴明细"
      : "没有匹配当前检索词的贸易伙伴";

  const emptyRegimesMessage =
    snap.regimes.length === 0
      ? isLockedRelease
        ? "当前历史锁定版本样本不含贸易方式明细（绝不混入静态基准数据）。"
        : "当前快照暂无贸易方式明细"
      : "没有匹配当前检索词的贸易方式";

  const emptyRegionsMessage =
    snap.regions.length === 0
      ? isLockedRelease
        ? "当前历史锁定版本样本不含注册地明细（绝不混入静态基准数据）。"
        : "当前快照暂无收发货人注册地明细"
      : "没有匹配当前检索词的收发货人注册地";

  return (
    <div>
      {/* 1. 页头、期间与流向条、五项核心读数、一句核心观察与页内锚点 */}
      <section className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-8 md:px-8 md:py-10">
          <PageHead
            title="医疗器械进出口贸易"
            action={
              <>
                <div
                  ref={exportContainerRef}
                  onKeyDown={handleExportContainerKeyDown}
                  onBlur={handleExportContainerBlur}
                  className="relative"
                >
                  <button
                    ref={exportTriggerRef}
                    type="button"
                    data-testid="btn-trade-export-menu"
                    aria-expanded={exportOpen}
                    aria-controls={exportPanelId}
                    onClick={() => setExportOpen((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-brand-navy bg-brand-navy px-3 py-1.5 body-sm font-semibold text-on-brand transition-colors focus-ring"
                  >
                    <IconDownload size={16} aria-hidden="true" />
                    <span>导出</span>
                    <IconChevronDown
                      size={15}
                      aria-hidden="true"
                      className={cn(
                        "shrink-0 transition-transform duration-150 ease-out",
                        exportOpen && "rotate-180",
                      )}
                    />
                  </button>

                  {exportOpen && (
                    <div
                      id={exportPanelId}
                      data-slot="trade-export-menu"
                      className="absolute left-0 top-full z-(--z-dropdown) mt-1.5 min-w-56 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal md:left-auto md:right-0"
                    >
                      <ul className="divide-y divide-border py-1">
                        <li>
                          <button
                            type="button"
                            data-testid="btn-export-trade-report"
                            onClick={() => {
                              setExportOpen(false);
                              void exportTradeReportHtml(snap, {
                                flow: selectedFlow,
                                rankingDimension: rankingDim,
                                trendMode: effectiveTrendMode,
                                startYear,
                                endYear,
                              });
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-left body-sm text-ink transition-colors hover:bg-info-bg hover:text-brand-navy focus-ring-inset"
                          >
                            <IconFileText size={16} aria-hidden="true" className="shrink-0 text-brand-navy" />
                            <span>导出 A4 分析报告</span>
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            data-testid="btn-export-trade-summary-csv"
                            onClick={() => {
                              setExportOpen(false);
                              exportTradeSummaryDualCsv(snap);
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-left body-sm text-ink transition-colors hover:bg-info-bg hover:text-brand-navy focus-ring-inset"
                          >
                            <IconFileSpreadsheet size={16} aria-hidden="true" className="shrink-0 text-brand-navy" />
                            <span>导出双表汇总 CSV</span>
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            data-testid="btn-export-trade-filtered-csv"
                            onClick={() => {
                              setExportOpen(false);
                              handleExportFilteredCsv();
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-left body-sm text-ink transition-colors hover:bg-info-bg hover:text-brand-navy focus-ring-inset"
                          >
                            <IconFileSpreadsheet size={16} aria-hidden="true" className="shrink-0 text-brand-navy" />
                            <span>导出当前筛选明细 CSV</span>
                          </button>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>

                <TextLink
                  to={`/system/38?period=${encodeURIComponent(snap.period)}`}
                  className="body-sm"
                >
                  统计口径
                </TextLink>
              </>
            }
          />

          {/* 期间与流向条（完整 releaseId / 对账明细收敛至文末默认折叠溯源区） */}
          <div
            data-testid="trade-release-meta"
            className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface-sunken px-4 py-2.5 body-sm text-ink"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                统计期间 <strong className="code text-brand-navy">{snap.period}</strong>
              </span>
              {isLockedRelease && (
                <Tag size="sm" tone="warning" data-testid="trade-locked-release-badge">
                  历史锁定版本
                </Tag>
              )}
              <span aria-hidden="true" className="text-ink-muted">
                ·
              </span>
              <span>中国海关总署</span>
              <span className="caption text-ink-muted">
                · 覆盖 {snap.coverage.coveredHs8Count}/{snap.coverage.applicableHs8Count} 项 8 位海关税号
                {snap.coverage.months.length > 0
                  ? `（${snap.coverage.months[0]} 至 ${snap.coverage.months[snap.coverage.months.length - 1]}）`
                  : ""}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 body-sm">
                <span className="text-ink-muted">已发布期间</span>
                <select
                  aria-label="选择已发布统计期间"
                  value={snap.period}
                  onChange={(e) => updateParam("period", e.target.value)}
                  className="h-8 rounded-sm border border-border-strong bg-surface px-2 body-sm text-ink focus-ring"
                >
                  {periodOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>

              <div role="group" aria-label="切换集中度流向" className="inline-flex items-center gap-1">
                {(["import", "export"] as const).map((fl) => {
                  const active = selectedFlow === fl;
                  return (
                    <button
                      key={fl}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateParam("flow", fl === "import" ? null : "export")}
                      className={cn(
                        "cursor-pointer rounded-sm border px-2.5 py-1 caption font-semibold transition-colors focus-ring",
                        active
                          ? "border-brand-navy bg-brand-navy text-on-brand"
                          : "border-border-strong bg-surface text-ink hover:border-brand-navy",
                      )}
                    >
                      {fl === "import" ? "进口侧" : "出口侧"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 五项核心读数（formatKpiUsdYi 单阈值跨精度 + 同比副行） */}
          <div
            aria-label="进出口贸易核心指标"
            className="grid grid-cols-2 border-t-2 border-brand-navy border-b border-border md:grid-cols-5 md:divide-x md:divide-border"
          >
            {kpis.map((kpi, idx) => (
              <div
                key={kpi.id}
                className={cn(
                  "grid content-start gap-1 px-4 py-4 first:md:pl-0 last:md:pr-0",
                  idx < 4 && "max-md:border-b max-md:border-border",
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

          {/* 一句核心观察 + 四个 HashRouter 安全页内滚动按钮 */}
          <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
            <p data-testid="trade-core-insight" className="min-w-0 flex-1 body-sm text-ink">
              {snap.period} 医疗器械进出口总额{" "}
              <strong className="font-semibold text-brand-navy tabular-nums">
                {formatKpiUsdYi(totalUsdValue)}
              </strong>{" "}
              亿美元（出口 {formatKpiUsdYi(snap.totals.exportUsd)} 亿、进口{" "}
              {formatKpiUsdYi(snap.totals.importUsd)} 亿，
              {snap.totals.balanceUsd >= 0 ? "顺差" : "逆差"}{" "}
              {formatKpiUsdYi(Math.abs(snap.totals.balanceUsd))} 亿美元），{flowLabel} CR3 为{" "}
              {formatSharePct(activeConc.cr3)}。
            </p>
            <nav aria-label="贸易页内快速定位" className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection("trade-query")}
                className="cursor-pointer rounded-sm border border-border bg-surface-sunken px-2.5 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
              >
                数据查询
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("trade-figures")}
                className="cursor-pointer rounded-sm border border-border bg-surface-sunken px-2.5 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
              >
                统计图表
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("trade-analysis")}
                className="cursor-pointer rounded-sm border border-border bg-surface-sunken px-2.5 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
              >
                态势研判
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("trade-source", true)}
                className="cursor-pointer rounded-sm border border-border bg-surface-sunken px-2.5 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
              >
                来源与口径
              </button>
            </nav>
          </div>
        </div>
      </section>

      {/* 2. 通栏查询台（默认激活 hs 8 位海关税号，支持客户端分页与税号行内展开） */}
      <section
        id="trade-query"
        className="scroll-mt-20 bg-surface"
        aria-labelledby="trade-directory-heading"
      >
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 pb-8 md:px-8 md:pb-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="grid gap-1">
              <h2 id="trade-directory-heading" className="title-sub text-brand-navy">
                医疗器械贸易结构与税号明细查询台（{snap.period}）
              </h2>
              <p className="caption text-ink-muted">
                明细表保留 4 位亿美元精度，点选 8 位海关税号行「详情」可查看原始美元、双计量数量与前三伙伴；上方支持导出分页前全量筛选明细 CSV。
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
                onChange={(e) => updateParam("q", e.target.value.trim() ? e.target.value : null)}
                placeholder="筛选 8 位海关税号、品类、伙伴、方式或注册地…"
                className="h-9 w-64 rounded-sm border border-border-strong bg-surface px-3 body-sm text-ink outline-none focus:border-brand-navy"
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
                caption="海关 8 位商品编码进出口额与双数量明细表"
                columns={hsColumns}
                data={filteredHs}
                getRowId={(r) => r.hs8}
                empty={emptyHsMessage}
                clientPagination={clientPaginationConfig}
                onSortingChange={setActiveSorting}
                renderDetail={(r) => <HsDetailPanel item={r} period={snap.period} />}
                detailToggleLabel={(r) => `查看税号 ${r.hs8} ${r.itemName} 详情`}
                fixedLayout
                dense
              />
            </div>
          )}

          {activeTab === "categories" && (
            <div id="trade-dir-panel-categories" role="tabpanel" aria-labelledby="trade-dir-tab-categories">
              <DataTable
                caption="医疗器械一级类别进出口与集中度明细表"
                columns={categoryColumns}
                data={filteredCategories}
                getRowId={(r) => r.categoryId}
                empty={emptyCategoriesMessage}
                clientPagination={clientPaginationConfig}
                onSortingChange={setActiveSorting}
                fixedLayout
                dense
              />
            </div>
          )}

          {activeTab === "partners" && (
            <div id="trade-dir-panel-partners" role="tabpanel" aria-labelledby="trade-dir-tab-partners">
              <DataTable
                caption="中国医疗器械贸易伙伴流向与份额表"
                columns={partnerColumns}
                data={filteredPartners}
                getRowId={(r) => r.partnerCode}
                empty={emptyPartnersMessage}
                clientPagination={clientPaginationConfig}
                onSortingChange={setActiveSorting}
                fixedLayout
                dense
              />
            </div>
          )}

          {activeTab === "regimes" && (
            <div id="trade-dir-panel-regimes" role="tabpanel" aria-labelledby="trade-dir-tab-regimes">
              <DataTable
                caption="中国医疗器械贸易方式结构表"
                columns={regimeColumns}
                data={filteredRegimes}
                getRowId={(r) => r.regimeCode}
                empty={emptyRegimesMessage}
                clientPagination={clientPaginationConfig}
                onSortingChange={setActiveSorting}
                dense
              />
            </div>
          )}

          {activeTab === "regions" && (
            <div id="trade-dir-panel-regions" role="tabpanel" aria-labelledby="trade-dir-tab-regions">
              <DataTable
                caption="中国医疗器械收发货人注册地结构表"
                columns={regionColumns}
                data={filteredRegions}
                getRowId={(r) => r.regionCode}
                empty={emptyRegionsMessage}
                clientPagination={clientPaginationConfig}
                onSortingChange={setActiveSorting}
                dense
              />
            </div>
          )}
        </div>
      </section>

      {/* 3. 四维统计图表矩阵（搜索筛选期间保持挂载，不卸载 DOM，且开启视口懒加载） */}
      <section
        id="trade-figures"
        className="scroll-mt-20 border-y border-border bg-surface-sunken"
        aria-labelledby="trade-figures-heading"
      >
        <div className="mx-auto w-full max-w-content px-4 py-8 md:px-8 md:py-10">
          <h2 id="trade-figures-heading" className="sr-only">
            进出口规模走势、产品构成与供应链集中度四维图表矩阵
          </h2>

          <div className="grid gap-6 lg:grid-cols-2">
            <StatistaFigure
              id="fig-trade-trend"
              title={trendFigureTitle}
              subtitle={trendFigureSubtitle}
              controls={
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="group" aria-label="切换贸易趋势口径" className="flex flex-wrap items-center gap-2">
                      {fullAnnualPoints.length > 0 && (
                        <button
                          type="button"
                          aria-pressed={effectiveTrendMode === "annual"}
                          onClick={() => setTrendMode("annual")}
                          className={cn(
                            "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                            effectiveTrendMode === "annual"
                              ? "border-brand-navy bg-brand-navy text-on-brand"
                              : "border-border bg-surface text-ink-muted hover:text-ink",
                          )}
                        >
                          完整自然年
                        </button>
                      )}
                      {canShowSameWindow && snap.sameWindowTrend && (
                        <button
                          type="button"
                          aria-pressed={effectiveTrendMode === "same-window"}
                          onClick={() => setTrendMode("same-window")}
                          className={cn(
                            "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                            effectiveTrendMode === "same-window"
                              ? "border-brand-navy bg-brand-navy text-on-brand"
                              : "border-border bg-surface text-ink-muted hover:text-ink",
                          )}
                        >
                          历年同期（{snap.sameWindowTrend.windowLabel}）
                        </button>
                      )}
                      <button
                        type="button"
                        aria-pressed={effectiveTrendMode === "monthly"}
                        onClick={() => setTrendMode("monthly")}
                        className={cn(
                          "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                          effectiveTrendMode === "monthly"
                            ? "border-brand-navy bg-brand-navy text-on-brand"
                            : "border-border bg-surface text-ink-muted hover:text-ink",
                        )}
                      >
                        期内月度
                      </button>
                    </div>

                    {effectiveTrendMode === "annual" && availableFullYears.length >= 2 && (
                      <div className="flex flex-wrap items-center gap-2 caption text-ink-muted">
                        <label className="inline-flex items-center gap-1">
                          <span>起始年</span>
                          <select
                            aria-label="选择跨年趋势起始年份"
                            value={startYear}
                            onChange={(e) => setStartYear(Number(e.target.value))}
                            className="h-7 rounded-sm border border-border-strong bg-surface px-1.5 caption text-ink focus-ring"
                          >
                            {availableFullYears.map((y) => (
                              <option key={y} value={y}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="inline-flex items-center gap-1">
                          <span>截止年</span>
                          <select
                            aria-label="选择跨年趋势截止年份"
                            value={endYear}
                            onChange={(e) => setEndYear(Number(e.target.value))}
                            className="h-7 rounded-sm border border-border-strong bg-surface px-1.5 caption text-ink focus-ring"
                          >
                            {availableFullYears.map((y) => (
                              <option key={y} value={y}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    )}
                  </div>

                  {effectiveTrendMode === "annual" && partialAnnualPoints.length > 0 && (
                    <div
                      data-testid="trade-partial-year-strip"
                      className="flex flex-wrap items-center justify-between gap-2 border border-border border-l-2 border-l-brand-navy bg-surface px-3 py-1.5 caption text-ink"
                    >
                      {partialAnnualPoints.map((pt) => (
                        <span key={pt.period} className="tabular-nums">
                          <strong className="font-semibold text-brand-navy">
                            {pt.period}（非完整当年累计，覆盖 {pt.coveredMonths} 个月）
                          </strong>
                          ：总额 {formatKpiUsdYi(pt.totalUsd)} 亿美元（出口 {formatKpiUsdYi(pt.exportUsd)} 亿 / 进口{" "}
                          {formatKpiUsdYi(pt.importUsd)} 亿 / 差额 {formatKpiUsdYi(pt.balanceUsd, { signed: true })}{" "}
                          亿）· 已脱离完整自然年折线
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              }
              option={trendOption}
              ariaLabel={`${snap.period}海关医疗器械贸易统计趋势图`}
              height={292}
              tableColumns={trendColumns}
              tableRows={activeTrendRows}
              exportName={`mdes-trade-trend-${snap.period}`}
              source={trendSourceFull}
              displaySource="中国海关月度统计"
              csvMetaLines={trendCsvMetaLines}
              note={trendFigureNote}
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-category-share"
              title={categoryFigureTitle}
              subtitle={`${flowShort}总额 ${formatUsdToYi(selectedFlow === "export" ? snap.totals.exportUsd : snap.totals.importUsd, 4)} 亿美元 · 降序排列（单位：亿美元）`}
              option={categoryShareBarOption}
              ariaLabel={`${snap.period}医疗器械${snap.categories.length}大类${flowShort}构成降序横向条形图`}
              height={316}
              tableColumns={categoryShareColumns}
              tableRows={categoryShareRows}
              exportName={`mdes-trade-categories-${selectedFlow}-${snap.period}`}
              source={`中国海关 8 位海关税号统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关 8 位海关税号统计"
              csvMetaLines={[
                `# 图表标题=${categoryFigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-structure-ranking"
              title={rankingFigureTitle}
              subtitle={`按${flowShort}金额降序排列 · 单位：亿美元（括号内为占全国${flowShort}比重）`}
              controls={
                <div role="group" aria-label="切换贸易结构排名维度" className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["partners", "贸易伙伴前 10"],
                      ["regions", "国内省市前 10"],
                      ["regimes", "贸易方式结构"],
                    ] as const
                  ).map(([dimKey, label]) => (
                    <button
                      key={dimKey}
                      type="button"
                      aria-pressed={rankingDim === dimKey}
                      onClick={() => setRankingDim(dimKey)}
                      className={cn(
                        "cursor-pointer rounded-sm border px-3 py-1 caption font-semibold transition-colors focus-ring",
                        rankingDim === dimKey
                          ? "border-brand-navy bg-brand-navy text-on-brand"
                          : "border-border bg-surface text-ink-muted hover:text-ink",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
              option={structureRankingOption}
              ariaLabel={`${snap.period}${rankingTitleMap[rankingDim]}横向条形图`}
              height={316}
              tableColumns={rankingColumns}
              tableRows={rankingRows}
              exportName={`mdes-trade-${rankingDim}-${selectedFlow}-${snap.period}`}
              source={`中国海关分组明细对账快照 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关分组明细对账快照"
              csvMetaLines={[
                `# 图表标题=${rankingFigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-concentration"
              title={cr3FigureTitle}
              subtitle={`全行业 CR3 ${formatSharePct(activeConc.cr3)} · HHI ${activeConc.hhi ?? "—"}（0–10,000 刻度）`}
              option={cr3Option}
              ariaLabel={`${snap.period}医疗器械${flowLabel}集中度 CR3 横向条形图`}
              height={316}
              tableColumns={cr3Columns}
              tableRows={cr3RankingItems}
              exportName={`mdes-trade-cr3-${snap.period}`}
              source={`中国海关 8 位海关税号统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关 8 位海关税号统计"
              csvMetaLines={[
                `# 图表标题=${cr3FigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              note="跨月期间先合并同一伙伴美元金额，再计算份额、CR1/CR3/CR5 与 HHI"
              deferChartUntilVisible
            />
          </div>
        </div>
      </section>

      {/* 4. 完整态势研判与统计边界提示 */}
      <section id="trade-analysis" className="scroll-mt-20 bg-surface" aria-labelledby="trade-analysis-heading">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          {snap.narrativeSummary && (
            <div
              data-testid="trade-narrative-summary"
              className="grid gap-2 border border-border border-l-2 border-l-brand-navy bg-surface-sunken px-4 py-4 md:px-5"
            >
              <h2 id="trade-analysis-heading" className="title-sub text-brand-navy">
                {snap.narrativeSummary.headline}
              </h2>
              <p className="body-sm text-ink">{snap.narrativeSummary.scaleParagraph}</p>
              <p className="body-sm text-ink">{snap.narrativeSummary.multiYearParagraph}</p>
              <p className="body-sm text-ink-muted">{snap.narrativeSummary.structureParagraph}</p>
              <p className="caption font-semibold text-brand-navy">{snap.narrativeSummary.concentrationAlert}</p>
            </div>
          )}

          <p className="caption text-ink-muted">
            统计边界说明：集中度指标（CR3 / HHI）反映海关伙伴分布集中程度，不等同于进口依赖率或国产替代率；收发货人注册地反映报关企业注册地，不等同于实际生产地；海关报关口径不同于上市企业年报境外营业收入；汇总金额按原始美元独立复算，四舍五入可能存在末位尾差。
          </p>
        </div>
      </section>

      {/* 5. 默认折叠的来源、版本溯源与四分组原始美元逐码对账 */}
      <section className="border-t border-border bg-surface-sunken">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
          <details
            id="trade-source"
            ref={sourceDetailsRef}
            open={sourceOpen}
            onToggle={(e) => setSourceOpen(e.currentTarget.open)}
            className="scroll-mt-20 border border-border bg-surface"
          >
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 body-sm font-semibold text-brand-navy focus-ring">
              <span>数据来源、版本溯源与四分组原始美元对账</span>
              <span className="caption font-normal text-ink-muted">
                展开核查发布版本、字典版本、月份完整度与四分组对账金额
              </span>
            </summary>

            <div className="grid gap-4 border-t border-border px-4 py-4 body-sm text-ink">
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="grid content-start gap-0.5">
                  <dt className="caption text-ink-muted">当期主体发布版本</dt>
                  <dd className="code break-all text-brand-navy">{snap.releaseId}</dd>
                </div>

                {hasDistinctTrendRelease && (
                  <div className="grid content-start gap-0.5">
                    <dt className="caption text-ink-muted">跨年趋势发布版本</dt>
                    <dd className="code break-all text-brand-navy">{snap.trendReleaseId}</dd>
                  </div>
                )}

                {hasDistinctTrendRelease && (
                  <div className="grid content-start gap-0.5">
                    <dt className="caption text-ink-muted">跨年趋势锚点期间</dt>
                    <dd className="code text-ink">{trendAnchorPeriod}</dd>
                  </div>
                )}

                <div className="grid content-start gap-0.5">
                  <dt className="caption text-ink-muted">海关税号字典版本</dt>
                  <dd className="code text-ink">{snap.dictVersion}</dd>
                </div>

                <div className="grid content-start gap-0.5">
                  <dt className="caption text-ink-muted">月份完整度</dt>
                  <dd className="tabular-nums text-ink">
                    已覆盖 {snap.coverage.coveredMonths} / {snap.coverage.expectedMonths} 个月
                    {snap.coverage.months.length > 0 ? `（${snap.coverage.months.join("、")}）` : ""}
                  </dd>
                </div>

                <div className="grid content-start gap-0.5">
                  <dt className="caption text-ink-muted">税号覆盖概况</dt>
                  <dd className="tabular-nums text-ink">
                    适用 {snap.coverage.applicableHs8Count} 项 · 已覆盖 {snap.coverage.coveredHs8Count} 项 · 不适用{" "}
                    {snap.coverage.notApplicableHs8Count} 项
                  </dd>
                </div>
              </dl>

              <div className="grid gap-1.5 border-t border-border pt-3">
                <p className="caption font-semibold text-ink-muted">四分组原始美元逐码对账</p>
                <div className="grid gap-1.5 caption tabular-nums text-ink sm:grid-cols-2">
                  <span>
                    全国商品分组：进口 {formatRawUsd(snap.groupingTotals.product.importUsd)} / 出口{" "}
                    {formatRawUsd(snap.groupingTotals.product.exportUsd)}
                  </span>
                  <span>
                    贸易伙伴分组（{snap.groupingTotals.partner.count} 项）：进口{" "}
                    {formatRawUsd(snap.groupingTotals.partner.importUsd)} / 出口{" "}
                    {formatRawUsd(snap.groupingTotals.partner.exportUsd)}
                  </span>
                  <span>
                    贸易方式分组（{snap.groupingTotals.regime.count} 项）：进口{" "}
                    {formatRawUsd(snap.groupingTotals.regime.importUsd)} / 出口{" "}
                    {formatRawUsd(snap.groupingTotals.regime.exportUsd)}
                  </span>
                  <span>
                    收发货人注册地分组（{snap.groupingTotals.region.count} 项）：进口{" "}
                    {formatRawUsd(snap.groupingTotals.region.importUsd)} / 出口{" "}
                    {formatRawUsd(snap.groupingTotals.region.exportUsd)}
                  </span>
                </div>
              </div>
            </div>
          </details>
        </div>
      </section>
    </div>
  );
}
