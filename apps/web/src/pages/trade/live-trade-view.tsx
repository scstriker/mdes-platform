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
  type TradeFlow,
  type TradeHsItemStat,
  type TradeOverviewPublished,
  type TradePartnerStat,
  type TradeRegionStat,
} from "@mdes/shared";
import { DataTable, formatNumber, Tag, type DataTableColumn } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { StatistaFigure, type StatistaTableColumn } from "@/components/layout/statista-figure";
import type { ChartOption } from "@/lib/charts/echarts";
import { LazyChart } from "@/lib/charts/lazy-chart";
import type { ChartTheme } from "@/lib/charts/theme";
import {
  formatBalanceYi,
  formatSharePct,
  formatTradePeriodLabel,
  formatUsdToYi,
  formatYoyPct,
} from "@/lib/trade-format";
import { cn } from "@/lib/utils";
import { TradePeriodPicker } from "./trade-period-picker";
import { buildTradeBriefing, exportTradeBriefingText } from "./trade-briefing";
import {
  buildAnnualTrendOption,
  buildBilateralBalanceChartOption,
  buildCategoryShareBarOption,
  buildCr3ChartOption,
  buildCr3RankingItems,
  buildMonthlyTrendOption,
  buildMonthlyTrendWithGrowth,
  buildSameWindowTrendOption,
  buildStructureRankingOption,
  buildTrendChartOption,
  filterAnnualTrendByYearRange,
  hasUsableSameWindowTrend,
  type StructureRankingDimension,
  type TrendGranularity,
  type TrendGrowthMetric,
} from "./trade-chart-options";
import {
  exportFilteredTradeCsv,
  exportTradeReportHtml,
  exportTradeSummaryDualCsv,
} from "./trade-report-export";

export {
  buildAnnualTrendOption,
  buildCategoryShareBarOption,
  buildMonthlyTrendOption,
  buildMonthlyTrendWithGrowth,
  buildSameWindowTrendOption,
  buildStructureRankingOption,
  filterAnnualTrendByYearRange,
  hasUsableSameWindowTrend,
  type StructureRankingDimension,
  type TrendGranularity,
  type TrendGrowthMetric,
};

type LiveTradeTab = "hs" | "partners" | "regions";
const VALID_LIVE_TABS: readonly LiveTradeTab[] = ["hs", "partners", "regions"];

function parseLiveTab(raw: string | null): LiveTradeTab {
  if (raw && (VALID_LIVE_TABS as readonly string[]).includes(raw)) {
    return raw as LiveTradeTab;
  }
  return "hs";
}

function formatTableYi(usd: number): string {
  if (!Number.isFinite(usd)) return "—";
  if (usd === 0) return "0.00";
  const absYi = Math.abs(usd) / 100_000_000;
  if (absYi < 0.01) return usd < 0 ? "-<0.01" : "<0.01";
  return (usd / 100_000_000).toFixed(2);
}

function formatTableBalanceYi(usd: number): string {
  if (!Number.isFinite(usd)) return "—";
  if (usd === 0) return "0.00";
  const absYi = Math.abs(usd) / 100_000_000;
  const body = absYi < 0.01 ? "<0.01" : absYi.toFixed(2);
  return usd > 0 ? `+${body}` : `-${body}`;
}

function resolveDefaultTrendMode(snap: TradeOverviewPublished): TrendGranularity {
  const fullYears = (snap.annualTrend ?? []).filter((p) => !p.isPartial);
  if (fullYears.length >= 2) return "annual";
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

function resolveMonthlyFigureTitle(snap: TradeOverviewPublished): string {
  const completePts = buildMonthlyTrendWithGrowth(snap);
  const mMatch = /^(\d{4})-(\d{2})$/.exec(snap.period);
  if (mMatch) {
    const year = mMatch[1]!;
    const monthNum = Number(mMatch[2]!);
    if (monthNum === 1 || completePts.length <= 1) {
      return `${year} 年 ${monthNum} 月医疗器械进出口规模与增速`;
    }
    return `${year} 年 1—${monthNum} 月医疗器械月度进出口与增速走势`;
  }
  return `${formatTradePeriodLabel(snap.period)}医疗器械月度进出口与增速走势`;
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
  const urlQueryText = searchParams.get("q") ?? "";
  const [localQuery, setLocalQuery] = useState<string>(urlQueryText);
  const [appliedQuery, setAppliedQuery] = useState<string>(urlQueryText);
  const isComposingRef = useRef(false);
  const querySyncTimerRef = useRef<number | null>(null);
  const queryText = appliedQuery;
  const normalizedQ = appliedQuery.trim().toLowerCase();
  const explicitTab = searchParams.get("tab");
  const [selectedTab, setSelectedTab] = useState<LiveTradeTab>(() => parseLiveTab(explicitTab));
  const selectedFlow: TradeFlow = searchParams.get("flow") === "export" ? "export" : "import";

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalQuery(urlQueryText);
      setAppliedQuery(urlQueryText);
    }
  }, [urlQueryText]);

  useEffect(() => {
    if (explicitTab) {
      setSelectedTab(parseLiveTab(explicitTab));
    }
  }, [explicitTab]);

  useEffect(
    () => () => {
      if (querySyncTimerRef.current !== null) {
        window.clearTimeout(querySyncTimerRef.current);
      }
    },
    [],
  );

  const fullAnnualPoints = useMemo(
    () => (snap.annualTrend ?? []).filter((p) => !p.isPartial),
    [snap.annualTrend],
  );
  const availableFullYears = useMemo(
    () => fullAnnualPoints.map((p) => p.year),
    [fullAnnualPoints],
  );
  const minFullYear = availableFullYears[0] ?? Number(snap.period.slice(0, 4));
  const maxFullYear = availableFullYears[availableFullYears.length - 1] ?? minFullYear;

  const [trendMode, setTrendMode] = useState<TrendGranularity>(() => resolveDefaultTrendMode(snap));
  const [growthMetric, setGrowthMetric] = useState<TrendGrowthMetric>("export");
  const [startYear, setStartYear] = useState<number>(minFullYear);
  const [endYear, setEndYear] = useState<number>(maxFullYear);
  const [rankingDim, setRankingDim] = useState<StructureRankingDimension>("partners");
  const [activeSorting, setActiveSorting] = useState<SortingState>([]);
  const [queryOpen, setQueryOpen] = useState<boolean>(() =>
    Boolean(
      urlQueryText.trim() ||
        location.hash === "#trade-query" ||
        (explicitTab && explicitTab !== "hs"),
    ),
  );

  // 原生 WAI-ARIA Disclosure「导出」与「下载简报」菜单状态
  const [exportOpen, setExportOpen] = useState(false);
  const exportPanelId = useId();
  const exportContainerRef = useRef<HTMLDivElement | null>(null);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const exportOpenRef = useRef(exportOpen);
  exportOpenRef.current = exportOpen;

  const [briefDownloadOpen, setBriefDownloadOpen] = useState(false);
  const briefPanelId = useId();
  const briefContainerRef = useRef<HTMLDivElement | null>(null);
  const briefTriggerRef = useRef<HTMLButtonElement | null>(null);
  const briefOpenRef = useRef(briefDownloadOpen);
  briefOpenRef.current = briefDownloadOpen;

  useEffect(() => {
    setStartYear(minFullYear);
    setEndYear(maxFullYear);
    setTrendMode(resolveDefaultTrendMode(snap));
  }, [minFullYear, maxFullYear, snap.period, snap.releaseId, fullAnnualPoints.length]);

  useEffect(() => {
    if (urlQueryText.trim() || location.hash === "#trade-query") {
      setQueryOpen(true);
    }
  }, [location.hash, urlQueryText]);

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

  useEffect(() => {
    if (!briefDownloadOpen) return;

    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !briefOpenRef.current) return;
      e.preventDefault();
      setBriefDownloadOpen(false);
      briefTriggerRef.current?.focus();
    }

    function handleDocMouseDown(e: MouseEvent) {
      if (!briefOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && briefContainerRef.current && !briefContainerRef.current.contains(target)) {
        setBriefDownloadOpen(false);
      }
    }

    function handleDocFocusIn(e: FocusEvent) {
      if (!briefOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && briefContainerRef.current && !briefContainerRef.current.contains(target)) {
        setBriefDownloadOpen(false);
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
  }, [briefDownloadOpen]);

  const handleBriefContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && briefOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setBriefDownloadOpen(false);
      briefTriggerRef.current?.focus();
    }
  }, []);

  const handleBriefContainerBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!briefOpenRef.current) return;
    const next = e.relatedTarget as Node | null;
    if (next && briefContainerRef.current && !briefContainerRef.current.contains(next)) {
      setBriefDownloadOpen(false);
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
      setSearchParams(next, { replace: true, preventScrollReset: true });
    },
    [searchParams, setSearchParams],
  );

  const setActiveTab = useCallback((nextTab: LiveTradeTab) => {
    setSelectedTab(nextTab);
  }, []);

  const commitQuery = useCallback(
    (rawVal: string, immediate = false) => {
      if (querySyncTimerRef.current !== null) {
        window.clearTimeout(querySyncTimerRef.current);
        querySyncTimerRef.current = null;
      }
      const apply = () => {
        setAppliedQuery(rawVal);
        updateParam("q", rawVal.trim() ? rawVal : null);
      };
      if (immediate || rawVal.trim() === "") {
        apply();
      } else {
        querySyncTimerRef.current = window.setTimeout(() => {
          querySyncTimerRef.current = null;
          apply();
        }, 180);
      }
    },
    [updateParam],
  );

  const flowLabel = selectedFlow === "export" ? "出口目的地" : "进口来源";
  const flowShort = selectedFlow === "export" ? "出口" : "进口";
  const hasDistinctTrendRelease = Boolean(snap.trendReleaseId && snap.trendReleaseId !== snap.releaseId);
  const trendAnchorPeriod = snap.trendAnchorPeriod ?? snap.period;

  const filteredHs = useMemo(() => {
    const base = normalizedQ
      ? snap.hsItems.filter((r) =>
          matchesQuery(
            `${r.hs8} ${r.hs6} ${r.itemName} ${r.category} ${r.topImportPartners.join(" ")} ${r.topExportPartners.join(" ")}`,
            normalizedQ,
          ),
        )
      : snap.hsItems;
    return [...base].sort((a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd));
  }, [normalizedQ, snap.hsItems]);

  const filteredPartners = useMemo(() => {
    const base = normalizedQ
      ? snap.partners.filter((r) =>
          matchesQuery(`${r.partnerCode} ${r.partnerName} ${r.topCategory}`, normalizedQ),
        )
      : snap.partners;
    return [...base].sort((a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd));
  }, [normalizedQ, snap.partners]);

  const filteredRegions = useMemo(() => {
    const base = normalizedQ
      ? snap.regions.filter((r) => matchesQuery(`${r.regionCode} ${r.regionName}`, normalizedQ))
      : snap.regions;
    return [...base].sort((a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd));
  }, [normalizedQ, snap.regions]);

  const tableTabs: { key: LiveTradeTab; label: string; count: number }[] = [
    { key: "hs", label: "商品税号", count: filteredHs.length },
    { key: "partners", label: "贸易伙伴", count: filteredPartners.length },
    { key: "regions", label: "国内省市", count: filteredRegions.length },
  ];

  const activeTab: LiveTradeTab =
    !explicitTab && normalizedQ && (tableTabs.find((t) => t.key === selectedTab)?.count ?? 0) === 0
      ? (tableTabs.find((t) => t.count > 0)?.key ?? selectedTab)
      : selectedTab;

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
          id === "importUsd"
            ? r.importUsd
            : id === "exportUsd"
              ? r.exportUsd
              : id === "balanceUsd"
                ? r.balanceUsd
                : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "hs", rows: sorted }, exportOpts);
        break;
      }
      case "partners": {
        const sorted = applyClientSorting(filteredPartners, activeSorting, (r, id) =>
          id === "importUsd"
            ? r.importUsd
            : id === "exportUsd"
              ? r.exportUsd
              : id === "balanceUsd"
                ? r.balanceUsd
                : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "partners", rows: sorted }, exportOpts);
        break;
      }
      case "regions": {
        const sorted = applyClientSorting(filteredRegions, activeSorting, (r, id) =>
          id === "importUsd"
            ? r.importUsd
            : id === "exportUsd"
              ? r.exportUsd
              : id === "balanceUsd"
                ? r.exportUsd - r.importUsd
                : (r as Record<string, unknown>)[id],
        );
        exportFilteredTradeCsv(snap, { tab: "regions", rows: sorted }, exportOpts);
        break;
      }
    }
  }, [
    activeSorting,
    activeTab,
    filteredHs,
    filteredPartners,
    filteredRegions,
    queryText,
    selectedFlow,
    snap,
  ]);

  const totalUsdValue = snap.totals.totalUsd;
  const isSurplus = snap.totals.balanceUsd > 0;
  const isDeficit = snap.totals.balanceUsd < 0;
  const balanceName = isSurplus ? "贸易顺差" : isDeficit ? "贸易逆差" : "贸易差额";
  const periodDisplayLabel = formatTradePeriodLabel(snap.period);

  const bilateralBalanceOption = useCallback(
    (t: ChartTheme): ChartOption => buildBilateralBalanceChartOption(t, snap.totals, periodDisplayLabel),
    [periodDisplayLabel, snap.totals],
  );

  const effectiveTrendMode: TrendGranularity =
    trendMode === "annual" && fullAnnualPoints.length > 0 ? "annual" : "monthly";

  const filteredFullAnnualPoints = useMemo(
    () => filterAnnualTrendByYearRange(fullAnnualPoints, startYear, endYear),
    [fullAnnualPoints, startYear, endYear],
  );

  const monthlyFigureTitle = useMemo(() => resolveMonthlyFigureTitle(snap), [snap]);

  const trendFigureTitle = useMemo(() => {
    if (effectiveTrendMode === "annual" && filteredFullAnnualPoints.length > 0) {
      const firstY = filteredFullAnnualPoints[0]!.year;
      const lastY = filteredFullAnnualPoints[filteredFullAnnualPoints.length - 1]!.year;
      return firstY === lastY
        ? `${firstY} 年医疗器械进出口与增速走势`
        : `${firstY}—${lastY} 年医疗器械进出口与增速走势`;
    }
    return monthlyFigureTitle;
  }, [effectiveTrendMode, filteredFullAnnualPoints, monthlyFigureTitle]);

  const activeTrendRows = useMemo(() => {
    if (effectiveTrendMode === "annual" && filteredFullAnnualPoints.length > 0) {
      return filteredFullAnnualPoints.map((pt) => ({
        period: `${pt.year}年`,
        totalYi: formatUsdToYi(pt.totalUsd, 4),
        exportYi: formatUsdToYi(pt.exportUsd, 4),
        importYi: formatUsdToYi(pt.importUsd, 4),
        balanceYi: formatBalanceYi(pt.balanceUsd, 4),
        exportYoy: formatYoyPct(pt.exportYoyPct),
        importYoy: formatYoyPct(pt.importYoyPct),
        totalYoy: formatYoyPct(pt.totalYoyPct),
      }));
    }
    return buildMonthlyTrendWithGrowth(snap).map((pt) => ({
      period: pt.period,
      totalYi: formatUsdToYi(pt.totalUsd, 4),
      exportYi: formatUsdToYi(pt.exportUsd, 4),
      importYi: formatUsdToYi(pt.importUsd, 4),
      balanceYi: formatBalanceYi(pt.balanceUsd, 4),
      exportYoy: formatYoyPct(pt.exportYoyPct),
      importYoy: formatYoyPct(pt.importYoyPct),
      exportMom: formatYoyPct(pt.exportMomPct),
      importMom: formatYoyPct(pt.importMomPct),
    }));
  }, [effectiveTrendMode, filteredFullAnnualPoints, snap]);

  const trendColumns: readonly StatistaTableColumn[] = useMemo(
    () =>
      effectiveTrendMode === "monthly"
        ? [
            { key: "period", title: "统计月份", align: "left" },
            { key: "totalYi", title: "总额(亿美元)", align: "right" },
            { key: "exportYi", title: "出口额(亿美元)", align: "right" },
            { key: "importYi", title: "进口额(亿美元)", align: "right" },
            { key: "balanceYi", title: "差额(亿美元)", align: "right" },
            { key: "exportYoy", title: "出口同比", align: "right" },
            { key: "importYoy", title: "进口同比", align: "right" },
            { key: "exportMom", title: "出口环比", align: "right" },
            { key: "importMom", title: "进口环比", align: "right" },
          ]
        : [
            { key: "period", title: "统计期间", align: "left" },
            { key: "totalYi", title: "总额(亿美元)", align: "right" },
            { key: "exportYi", title: "出口额(亿美元)", align: "right" },
            { key: "importYi", title: "进口额(亿美元)", align: "right" },
            { key: "balanceYi", title: "差额(亿美元)", align: "right" },
            { key: "exportYoy", title: "出口同比", align: "right" },
            { key: "importYoy", title: "进口同比", align: "right" },
            { key: "totalYoy", title: "总额同比", align: "right" },
          ],
    [effectiveTrendMode],
  );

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
    () =>
      buildCr3RankingItems(snap.categories, selectedFlow).map((item) => ({
        name: item.name,
        cr3Text: item.cr3Text,
        topPartners: item.topPartners,
        amountYi: formatUsdToYi(item.amountUsd, 4),
        hhi: item.hhi,
      })),
    [selectedFlow, snap.categories],
  );

  const cr3Columns: readonly StatistaTableColumn[] = [
    { key: "name", title: "医疗器械大类", align: "left" },
    { key: "cr3Text", title: `前三位${flowLabel}占比`, align: "right" },
    { key: "topPartners", title: `前三位${flowLabel}`, align: "left" },
    { key: "amountYi", title: `本期${flowShort}额(亿美元)`, align: "right" },
    { key: "hhi", title: "HHI 指数", align: "right" },
  ];

  const trendOption = useCallback(
    (t: ChartTheme): ChartOption =>
      buildTrendChartOption(t, snap, {
        trendMode: effectiveTrendMode,
        startYear,
        endYear,
        growthMetric,
        highlightPeriod: snap.period,
      }),
    [effectiveTrendMode, endYear, growthMetric, snap, startYear],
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

  const tradeBriefing = useMemo(() => buildTradeBriefing(snap), [snap]);

  const isCrossYearChartMode = effectiveTrendMode === "annual";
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

  const categoryFigureTitle = `医疗器械大类${flowShort}构成（亿美元）`;
  const rankingTitleMap: Record<StructureRankingDimension, string> = {
    partners: `前十大${flowShort === "进口" ? "进口来源地" : "出口目的地"}（亿美元）`,
    regions: `国内主要${flowShort}省市前十（亿美元）`,
    regimes: `主要贸易方式${flowShort}规模（亿美元）`,
  };
  const rankingFigureTitle = rankingTitleMap[rankingDim];
  const cr3FigureTitle = `各大类${flowLabel}前三位集中度（%）`;

  const hsColumns: DataTableColumn<TradeHsItemStat>[] = useMemo(
    () => [
      { key: "hs8", title: "税号", type: "code", sortable: true },
      {
        key: "itemName",
        title: "商品名称",
        primary: true,
        cell: (r) => <span className="font-semibold text-ink">{r.itemName}</span>,
      },
      {
        key: "category",
        title: "所属大类",
        cell: (r) => <span className="whitespace-nowrap text-ink-muted">{r.category}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.exportUsd)}</span>,
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.importUsd)}</span>,
      },
      {
        key: "balanceUsd",
        title: "顺逆差(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.balanceUsd,
        cell: (r) => (
          <span
            className={cn(
              "tabular-nums font-semibold",
              r.balanceUsd < 0 ? "text-brand-red" : "text-ink",
            )}
          >
            {formatTableBalanceYi(r.balanceUsd)}
          </span>
        ),
      },
    ],
    [],
  );

  const partnerColumns: DataTableColumn<TradePartnerStat>[] = useMemo(
    () => [
      {
        key: "partnerName",
        title: "贸易伙伴",
        primary: true,
        cell: (r) => <span className="font-semibold text-ink">{r.partnerName}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.exportUsd)}</span>,
      },
      {
        key: "exportSharePct",
        title: "占出口",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.exportSharePct)}</span>,
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.importUsd)}</span>,
      },
      {
        key: "importSharePct",
        title: "占进口",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.importSharePct)}</span>,
      },
      {
        key: "balanceUsd",
        title: "顺逆差(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.balanceUsd,
        cell: (r) => (
          <span
            className={cn(
              "tabular-nums font-semibold",
              r.balanceUsd < 0 ? "text-brand-red" : "text-ink",
            )}
          >
            {formatTableBalanceYi(r.balanceUsd)}
          </span>
        ),
      },
    ],
    [],
  );

  const regionColumns: DataTableColumn<TradeRegionStat>[] = useMemo(
    () => [
      {
        key: "regionName",
        title: "国内省市",
        primary: true,
        cell: (r) => <span className="font-semibold text-ink">{r.regionName}</span>,
      },
      {
        key: "exportUsd",
        title: "出口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.exportUsd)}</span>,
      },
      {
        key: "exportSharePct",
        title: "占出口",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.exportSharePct)}</span>,
      },
      {
        key: "importUsd",
        title: "进口额(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.importUsd,
        cell: (r) => <span className="tabular-nums text-ink">{formatTableYi(r.importUsd)}</span>,
      },
      {
        key: "importSharePct",
        title: "占进口",
        align: "right",
        cell: (r) => <span className="tabular-nums text-ink-muted">{formatSharePct(r.importSharePct)}</span>,
      },
      {
        key: "balanceUsd",
        title: "顺逆差(亿美元)",
        type: "number",
        align: "right",
        sortable: true,
        value: (r) => r.exportUsd - r.importUsd,
        cell: (r) => {
          const bal = r.exportUsd - r.importUsd;
          return (
            <span
              className={cn(
                "tabular-nums font-semibold",
                bal < 0 ? "text-brand-red" : "text-ink",
              )}
            >
              {formatTableBalanceYi(bal)}
            </span>
          );
        },
      },
    ],
    [],
  );

  const clientPaginationConfig = useMemo(
    () => ({
      defaultPageSize: 20,
      pageSizeOptions: [10, 20, 50] as const,
      resetDeps: [normalizedQ, activeTab, snap.period] as const,
    }),
    [activeTab, normalizedQ, snap.period],
  );

  const emptyHsMessage =
    snap.hsItems.length === 0
      ? "本期暂无商品税号明细数据"
      : "没有匹配当前检索词的商品税号";

  const emptyPartnersMessage =
    snap.partners.length === 0
      ? "本期暂无贸易伙伴明细数据"
      : "没有匹配当前检索词的贸易伙伴";

  const emptyRegionsMessage =
    snap.regions.length === 0
      ? "本期暂无国内省市明细数据"
      : "没有匹配当前检索词的国内省市";

  return (
    <div>
      {/* 1. 单行一体化页头、核心公报与双条差额图、旗舰联动走势图 */}
      <section className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8 md:py-7">
          <PageHead
            testId="trade-release-meta"
            title="医疗器械进出口贸易"
            className="border-b-0 pb-0"
            lead={
              <span>
                中国海关月度统计，监测进出口规模与贸易伙伴变化
                {snap.coverage.coveredHs8Count < snap.coverage.applicableHs8Count && (
                  <span className="ml-1 tabular-nums">
                    （覆盖 {snap.coverage.coveredHs8Count}/{snap.coverage.applicableHs8Count} 项税号）
                  </span>
                )}
                {isLockedRelease && (
                  <Tag size="sm" tone="warning" data-testid="trade-locked-release-badge" className="ml-2 align-middle">
                    历史锁定版本
                  </Tag>
                )}
              </span>
            }
            action={
              <>
                <TradePeriodPicker
                  currentPeriod={snap.period}
                  availablePeriods={snap.availablePeriods}
                  onSelect={(nextPeriod) => updateParam("period", nextPeriod)}
                />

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
                    className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                  >
                    <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                    <span>导出</span>
                    <IconChevronDown
                      size={14}
                      aria-hidden="true"
                      className={cn(
                        "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                        exportOpen && "rotate-180",
                      )}
                    />
                  </button>

                  {exportOpen && (
                    <div
                      id={exportPanelId}
                      data-slot="trade-export-menu"
                      className="absolute left-0 top-full z-(--z-dropdown) mt-1.5 w-80 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal md:left-auto md:right-0"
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
                                growthMetric,
                                startYear,
                                endYear,
                              });
                            }}
                            className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                          >
                            <IconFileText size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                            <span className="min-w-0 flex-1">
                              <span className="block body-sm font-semibold text-ink">下载专题分析简报</span>
                              <span className="mt-0.5 block caption text-ink-muted">
                                图文版，含 4 幅图表与研判摘要，可直接打印或另存 PDF
                              </span>
                            </span>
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
                            className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                          >
                            <IconFileSpreadsheet size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                            <span className="min-w-0 flex-1">
                              <span className="block body-sm font-semibold text-ink">下载全行业统计汇总表</span>
                              <span className="mt-0.5 block caption text-ink-muted">
                                含 {formatNumber(snap.categories.length)} 大类汇总、历年走势及全部{" "}
                                {formatNumber(snap.coverage.applicableHs8Count)} 项税号（Excel 可打开）
                              </span>
                            </span>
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
                            className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                          >
                            <IconFileSpreadsheet size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                            <span className="min-w-0 flex-1">
                              <span className="block body-sm font-semibold text-ink">下载当前查询结果表</span>
                              <span className="mt-0.5 block caption text-ink-muted">
                                {normalizedQ
                                  ? `当前「${activeTabMeta.label}」筛选命中 ${formatNumber(activeTabMeta.count)} 条记录（Excel 可打开）`
                                  : `当前「${activeTabMeta.label}」全部 ${formatNumber(activeTabMeta.count)} 条记录（Excel 可打开）`}
                              </span>
                            </span>
                          </button>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
              </>
            }
          />

          {/* 方案 2（ECharts 浮动数标版）：公报导读整句 + 进出口双条差额图（无同比、无底边双线） */}
          <div
            aria-label="进出口贸易核心指标"
            className="grid gap-3 border-t-2 border-brand-navy pt-4 pb-1"
          >
            <p data-testid="trade-core-insight" className="body text-ink tabular-nums">
              {periodDisplayLabel}，我国医疗器械进出口总额{" "}
              <strong className="font-semibold text-brand-navy">{formatTableYi(totalUsdValue)}</strong> 亿美元，其中出口{" "}
              <strong className="font-semibold text-brand-navy">{formatTableYi(snap.totals.exportUsd)}</strong> 亿美元、进口{" "}
              <strong className="font-semibold text-brand-navy">{formatTableYi(snap.totals.importUsd)}</strong> 亿美元，
              {isSurplus || isDeficit ? (
                <>
                  实现{balanceName}{" "}
                  <strong className="font-semibold text-brand-navy">
                    {formatTableYi(Math.abs(snap.totals.balanceUsd))}
                  </strong>{" "}
                  亿美元。
                </>
              ) : (
                "进出口基本持平。"
              )}
            </p>

            <LazyChart
              option={bilateralBalanceOption}
              height={96}
              ariaLabel={`${periodDisplayLabel}医疗器械出口额、进口额与${balanceName}对比条形图`}
            />
          </div>
        </div>
      </section>

      {/* 栏目 01：进出口走势监测（浅灰底区段 + 20px 品牌斜切序号章头，去冗余灰字与章头底线） */}
      <section
        id="trade-trend"
        className="scroll-mt-20 border-t border-border bg-surface-sunken"
        aria-labelledby="trade-trend-heading"
      >
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                01
              </span>
              <h2 id="trade-trend-heading" className="shrink-0 title-header text-brand-navy">
                进出口走势监测
              </h2>
            </div>
          </div>

          {/* 旗舰上下联动走势图（规模 + 同比/环比增速，防呆过滤缺月，来源仅留中国海关医疗器械统计） */}
          <StatistaFigure
            id="fig-trade-trend"
            title={trendFigureTitle}
            controls={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="group" aria-label="切换贸易趋势口径" className="flex flex-wrap items-center gap-2">
                  {fullAnnualPoints.length > 0 && (
                    <button
                      type="button"
                      aria-pressed={effectiveTrendMode === "annual"}
                      onClick={() => setTrendMode("annual")}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center rounded-sm border px-3 caption font-semibold transition-colors focus-ring",
                        effectiveTrendMode === "annual"
                          ? "border-brand-navy bg-brand-navy text-on-brand"
                          : "border-border-strong bg-surface text-ink-muted hover:border-brand-navy hover:text-brand-navy",
                      )}
                    >
                      按年度
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={effectiveTrendMode === "monthly"}
                    onClick={() => setTrendMode("monthly")}
                    className={cn(
                      "inline-flex h-7 cursor-pointer items-center rounded-sm border px-3 caption font-semibold transition-colors focus-ring",
                      effectiveTrendMode === "monthly"
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border-strong bg-surface text-ink-muted hover:border-brand-navy hover:text-brand-navy",
                    )}
                  >
                    按月度
                  </button>
                </div>

                {effectiveTrendMode === "annual" && availableFullYears.length >= 2 && (
                  <div className="flex flex-wrap items-center gap-2 caption text-ink-muted">
                    <label className="inline-flex items-center gap-1.5">
                      <span>起始年</span>
                      <select
                        aria-label="选择跨年趋势起始年份"
                        value={startYear}
                        onChange={(e) => {
                          const nextStart = Number(e.target.value);
                          setStartYear(nextStart);
                          if (nextStart > endYear) setEndYear(nextStart);
                        }}
                        className="h-7 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink tabular-nums focus-ring"
                      >
                        {availableFullYears.map((y) => (
                          <option key={y} value={y} disabled={y > endYear}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span>截止年</span>
                      <select
                        aria-label="选择跨年趋势截止年份"
                        value={endYear}
                        onChange={(e) => {
                          const nextEnd = Number(e.target.value);
                          setEndYear(nextEnd);
                          if (nextEnd < startYear) setStartYear(nextEnd);
                        }}
                        className="h-7 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink tabular-nums focus-ring"
                      >
                        {availableFullYears.map((y) => (
                          <option key={y} value={y} disabled={y < startYear}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {effectiveTrendMode === "monthly" && (
                  <div
                    role="group"
                    aria-label="切换月度同比环比观测口径"
                    className="inline-flex items-center gap-1.5 caption text-ink-muted"
                  >
                    <span>增速口径</span>
                    {(
                      [
                        ["export", "出口"],
                        ["import", "进口"],
                        ["total", "总额"],
                      ] as const
                    ).map(([mKey, mLabel]) => (
                      <button
                        key={mKey}
                        type="button"
                        aria-pressed={growthMetric === mKey}
                        onClick={() => setGrowthMetric(mKey)}
                        className={cn(
                          "inline-flex h-7 cursor-pointer items-center rounded-sm border px-2.5 caption font-semibold transition-colors focus-ring",
                          growthMetric === mKey
                            ? "border-brand-navy bg-brand-navy text-on-brand"
                            : "border-border-strong bg-surface text-ink-muted hover:border-brand-navy hover:text-brand-navy",
                        )}
                      >
                        {mLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            }
            option={trendOption}
            ariaLabel={`${snap.period}海关医疗器械进出口规模与增速联动走势图`}
            height={460}
            tableColumns={trendColumns}
            tableRows={activeTrendRows}
            exportName={`mdes-trade-trend-${snap.period}`}
            source={trendSourceFull}
            displaySource="中国海关 医疗器械 统计"
            csvMetaLines={trendCsvMetaLines}
          />
        </div>
      </section>

      {/* 栏目 02：进出口结构剖析（白底区段 + 20px 品牌斜切序号章头 + 3 幅结构图） */}
      <section
        id="trade-figures"
        className="scroll-mt-20 border-t border-border bg-surface"
        aria-labelledby="trade-figures-heading"
      >
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                02
              </span>
              <h2 id="trade-figures-heading" className="shrink-0 title-header text-brand-navy">
                进出口结构剖析（{periodDisplayLabel}）
              </h2>
            </div>
            <div role="group" aria-label="切换集中度流向" className="flex shrink-0 flex-wrap items-center gap-2">
              {(["import", "export"] as const).map((fl) => {
                const active = selectedFlow === fl;
                return (
                  <button
                    key={fl}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateParam("flow", fl === "import" ? null : "export")}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm font-semibold transition-colors focus-ring",
                      active
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                    )}
                  >
                    {fl === "import" ? "进口视角" : "出口视角"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <StatistaFigure
              id="fig-trade-category-share"
              title={categoryFigureTitle}
              option={categoryShareBarOption}
              ariaLabel={`${periodDisplayLabel}医疗器械大类${flowShort}构成横向条形图`}
              height={380}
              tableColumns={categoryShareColumns}
              tableRows={categoryShareRows}
              exportName={`mdes-trade-categories-${selectedFlow}-${snap.period}`}
              source={`中国海关 8 位海关税号统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关 医疗器械 统计"
              csvMetaLines={[
                `# 图表标题=${periodDisplayLabel}${categoryFigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-structure-ranking"
              title={rankingFigureTitle}
              controls={
                <div role="group" aria-label="切换贸易结构排名维度" className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["partners", "贸易伙伴"],
                      ["regions", "国内省市"],
                      ["regimes", "贸易方式"],
                    ] as const
                  ).map(([dimKey, label]) => (
                    <button
                      key={dimKey}
                      type="button"
                      aria-pressed={rankingDim === dimKey}
                      onClick={() => setRankingDim(dimKey)}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center rounded-sm border px-3 caption font-semibold transition-colors focus-ring",
                        rankingDim === dimKey
                          ? "border-brand-navy bg-brand-navy text-on-brand"
                          : "border-border-strong bg-surface text-ink-muted hover:border-brand-navy hover:text-brand-navy",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
              option={structureRankingOption}
              ariaLabel={`${periodDisplayLabel}${rankingTitleMap[rankingDim]}横向条形图`}
              height={380}
              tableColumns={rankingColumns}
              tableRows={rankingRows}
              exportName={`mdes-trade-${rankingDim}-${selectedFlow}-${snap.period}`}
              source={`中国海关分组明细对账快照 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关 医疗器械 统计"
              csvMetaLines={[
                `# 图表标题=${periodDisplayLabel}${rankingFigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              deferChartUntilVisible
            />

            <StatistaFigure
              id="fig-trade-concentration"
              className="lg:col-span-2"
              title={cr3FigureTitle}
              option={cr3Option}
              ariaLabel={`${periodDisplayLabel}各大类${flowLabel}前三位集中度横向条形图`}
              height={400}
              tableColumns={cr3Columns}
              tableRows={cr3RankingItems}
              exportName={`mdes-trade-cr3-${snap.period}`}
              source={`中国海关 8 位海关税号统计 · 统计期间 ${snap.period} · 字典 ${snap.dictVersion} · 发布版本 ${snap.releaseId}`}
              displaySource="中国海关 医疗器械 统计"
              csvMetaLines={[
                `# 图表标题=${periodDisplayLabel}${cr3FigureTitle}`,
                `# 统计期间=${snap.period}`,
                `# 字典版本=${snap.dictVersion}`,
                `# 发布版本=${snap.releaseId}`,
              ]}
              deferChartUntilVisible
            />
          </div>
        </div>
      </section>

      {/* 栏目 03：全量海关明细查询（浅灰底区段 + 20px 品牌斜切序号章头，默认折叠收起） */}
      <section
        id="trade-query"
        className="scroll-mt-20 border-t border-border bg-surface-sunken"
        aria-labelledby="trade-directory-heading"
      >
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                03
              </span>
              <h2 id="trade-directory-heading" className="shrink-0 title-header text-brand-navy">
                全量海关明细查询（{periodDisplayLabel}）
              </h2>
            </div>
            <button
              type="button"
              data-testid="btn-trade-query-toggle"
              aria-expanded={queryOpen}
              aria-controls="trade-query-panel"
              onClick={() => setQueryOpen((prev) => !prev)}
              className={cn(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm border px-3 body-sm font-semibold transition-colors focus-ring",
                queryOpen
                  ? "border-brand-navy bg-brand-navy text-on-brand"
                  : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
              )}
            >
              <span>{queryOpen ? "收起明细" : "展开查询"}</span>
              <IconChevronDown
                size={15}
                aria-hidden="true"
                className={cn(
                  "shrink-0 transition-transform duration-150 ease-out",
                  queryOpen && "rotate-180",
                )}
              />
            </button>
          </div>

          {queryOpen && (
            <div
              id="trade-query-panel"
              className="grid gap-4 border border-border border-t-2 border-t-brand-navy bg-surface px-4 py-4 md:px-5 md:py-5"
            >
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-border">
                <div
                  role="tablist"
                  aria-label="全量海关明细栏目切换"
                  className="flex flex-wrap items-center gap-x-6 gap-y-1"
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
                          "-mb-px cursor-pointer border-b-2 pb-2.5 body transition-colors focus-ring",
                          selected
                            ? "border-brand-navy font-semibold text-brand-navy"
                            : "border-transparent text-ink-muted hover:text-brand-navy",
                        )}
                      >
                        {tab.label}
                        <span className="ml-1 caption tabular-nums">({formatNumber(tab.count)})</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pb-2">
                  <label htmlFor="trade-local-filter" className="sr-only">
                    本表关键词筛选
                  </label>
                  <input
                    id="trade-local-filter"
                    type="search"
                    value={localQuery}
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isComposingRef.current = false;
                      const val = e.currentTarget.value;
                      setLocalQuery(val);
                      commitQuery(val, true);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLocalQuery(val);
                      const nativeComposing = Boolean(
                        (e.nativeEvent as InputEvent & { isComposing?: boolean }).isComposing,
                      );
                      if (!isComposingRef.current && !nativeComposing) {
                        commitQuery(val, false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isComposingRef.current) {
                        commitQuery(e.currentTarget.value, true);
                      }
                    }}
                    placeholder="按税号、品名、伙伴或省市检索…"
                    className="h-8 w-64 max-w-full rounded-sm border border-border-strong bg-surface px-3 body-sm text-ink outline-none focus:border-brand-navy"
                  />
                </div>
              </div>

              {fallbackTab && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 border border-border border-l-2 border-l-brand-navy bg-info-bg px-4 py-2.5"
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
                    切换至{fallbackTab.label}
                    <IconArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              )}

              {activeTab === "hs" && (
                <div id="trade-dir-panel-hs" role="tabpanel" aria-labelledby="trade-dir-tab-hs" className="min-w-0">
                  <DataTable
                    caption="医疗器械 8 位商品税号进出口明细表"
                    columns={hsColumns}
                    data={filteredHs}
                    getRowId={(r) => r.hs8}
                    empty={emptyHsMessage}
                    clientPagination={clientPaginationConfig}
                    onSortingChange={setActiveSorting}
                    dense
                  />
                </div>
              )}

              {activeTab === "partners" && (
                <div id="trade-dir-panel-partners" role="tabpanel" aria-labelledby="trade-dir-tab-partners" className="min-w-0">
                  <DataTable
                    caption="医疗器械贸易伙伴进出口明细表"
                    columns={partnerColumns}
                    data={filteredPartners}
                    getRowId={(r) => r.partnerCode}
                    empty={emptyPartnersMessage}
                    clientPagination={clientPaginationConfig}
                    onSortingChange={setActiveSorting}
                    dense
                  />
                </div>
              )}

              {activeTab === "regions" && (
                <div id="trade-dir-panel-regions" role="tabpanel" aria-labelledby="trade-dir-tab-regions" className="grid min-w-0 gap-2">
                  <DataTable
                    caption="医疗器械国内省市进出口明细表"
                    columns={regionColumns}
                    data={filteredRegions}
                    getRowId={(r) => r.regionCode}
                    empty={emptyRegionsMessage}
                    clientPagination={clientPaginationConfig}
                    onSortingChange={setActiveSorting}
                    dense
                  />
                  <p className="caption text-ink-muted">
                    注：按海关报关企业注册地统计，不等同于医疗器械实际生产地。
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 栏目 04：进出口态势研判（平实语言、重点加粗、支持下载文字与图文简报） */}
      <section
        id="trade-analysis"
        className="scroll-mt-20 border-t border-border bg-surface"
        aria-labelledby="trade-analysis-heading"
      >
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                04
              </span>
              <h2 id="trade-analysis-heading" className="shrink-0 title-header text-brand-navy">
                进出口态势研判（{periodDisplayLabel}）
              </h2>
            </div>

            <div
              ref={briefContainerRef}
              onKeyDown={handleBriefContainerKeyDown}
              onBlur={handleBriefContainerBlur}
              className="relative shrink-0"
            >
              <button
                ref={briefTriggerRef}
                type="button"
                data-testid="btn-trade-briefing-download"
                aria-expanded={briefDownloadOpen}
                aria-controls={briefPanelId}
                onClick={() => setBriefDownloadOpen((prev) => !prev)}
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
              >
                <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                <span>下载简报</span>
                <IconChevronDown
                  size={14}
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                    briefDownloadOpen && "rotate-180",
                  )}
                />
              </button>

              {briefDownloadOpen && (
                <div
                  id={briefPanelId}
                  data-slot="trade-briefing-download-menu"
                  className="absolute right-0 top-full z-(--z-dropdown) mt-1.5 w-72 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal"
                >
                  <ul className="divide-y divide-border py-1">
                    <li>
                      <button
                        type="button"
                        data-testid="btn-download-briefing-text"
                        onClick={() => {
                          setBriefDownloadOpen(false);
                          exportTradeBriefingText(snap);
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                      >
                        <IconFileText size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                        <span className="min-w-0 flex-1">
                          <span className="block body-sm font-semibold text-ink">下载文字版研判摘要</span>
                          <span className="mt-0.5 block caption text-ink-muted">
                            纯文本四条要点，方便直接粘贴进 Word 或公文稿
                          </span>
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        data-testid="btn-download-briefing-report"
                        onClick={() => {
                          setBriefDownloadOpen(false);
                          void exportTradeReportHtml(snap, {
                            flow: selectedFlow,
                            rankingDimension: rankingDim,
                            trendMode: effectiveTrendMode,
                            growthMetric,
                            startYear,
                            endYear,
                          });
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                      >
                        <IconDownload size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                        <span className="min-w-0 flex-1">
                          <span className="block body-sm font-semibold text-ink">下载图文专题简报</span>
                          <span className="mt-0.5 block caption text-ink-muted">
                            含 4 幅图表与摘要，浏览器打开即可打印或存 PDF
                          </span>
                        </span>
                      </button>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          <article
            data-testid="trade-narrative-summary"
            className="grid gap-4 border border-border border-t-2 border-t-brand-navy bg-surface px-5 py-5 md:px-7 md:py-6"
          >
            <ol className="grid gap-3.5">
              {tradeBriefing.items.map((item, idx) => (
                <li
                  key={item.key}
                  className={cn(
                    "grid gap-1 body leading-7 text-ink tabular-nums",
                    idx > 0 && "border-t border-border pt-3.5",
                  )}
                >
                  <p>
                    <strong className="mr-1.5 font-semibold text-brand-navy">
                      {["一", "二", "三", "四"][idx] ?? idx + 1}、{item.heading}：
                    </strong>
                    {item.spans.map((span, sIdx) =>
                      span.strong ? (
                        <strong key={sIdx} className="font-semibold text-ink">
                          {span.text}
                        </strong>
                      ) : (
                        <span key={sIdx}>{span.text}</span>
                      ),
                    )}
                  </p>
                </li>
              ))}
            </ol>

            <p className="border-t border-border pt-3 caption text-ink-muted">
              <span className="font-semibold text-ink">数据来源：</span>
              中国海关 医疗器械 统计
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
