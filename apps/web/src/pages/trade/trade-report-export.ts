import {
  buildTradeReportHtml,
  buildTradeSummaryDualTableCsv,
  normalizeTradeOverviewSnapshot,
  type TradeCategoryStat,
  type TradeFlow,
  type TradeHsItemStat,
  type TradeOverviewPublished,
  type TradePartnerStat,
  type TradeRegimeStat,
  type TradeRegionStat,
  type TradeReportEmbeddedCharts,
} from "@mdes/shared";
import type { ChartOption } from "@/lib/charts/echarts";
import { PUBLICATION_LIGHT_THEME } from "@/lib/charts/publication-theme";
import type { ChartTheme } from "@/lib/charts/theme";
import { downloadText, toCsv } from "@/lib/download";
import { formatBalanceYi, formatQtyStat, formatSharePct, formatUsdToYi, formatYoyPct } from "@/lib/trade-format";
import {
  buildCategoryShareBarOption,
  buildCr3ChartOption,
  buildStructureRankingOption,
  buildTrendChartOption,
  hasUsableSameWindowTrend,
  type StructureRankingDimension,
  type TrendGranularity,
  type TrendGrowthMetric,
} from "./trade-chart-options";

export type TradeReportExportOptions = {
  flow?: TradeFlow;
  rankingDimension?: StructureRankingDimension;
  trendMode?: TrendGranularity;
  growthMetric?: TrendGrowthMetric;
  startYear?: number;
  endYear?: number;
  theme?: ChartTheme;
};

export type LiveTradeExportTab = "hs" | "categories" | "partners" | "regimes" | "regions";

const TAB_LABEL_MAP: Record<LiveTradeExportTab, string> = {
  hs: "8 位海关税号明细",
  categories: "医疗器械品类结构",
  partners: "贸易伙伴流向",
  regimes: "贸易方式结构",
  regions: "收发货人注册地",
};

export function resolveExportTheme(explicit?: ChartTheme): ChartTheme {
  return explicit ?? PUBLICATION_LIGHT_THEME;
}

/**
 * 直接基于已发布快照离屏渲染四张矢量 SVG 图表（不依赖页面滚动或视口懒加载是否触发，
 * 也不依赖当前是否切换到「数据表」视图）。第 2 张使用 11 大类降序横向条形图。
 */
export async function renderTradeReportChartsFromSnapshot(
  rawSnap: TradeOverviewPublished,
  options: TradeReportExportOptions = {},
): Promise<TradeReportEmbeddedCharts> {
  const snap = normalizeTradeOverviewSnapshot(rawSnap);
  const flow: TradeFlow = options.flow === "export" ? "export" : "import";
  const rankingDimension: StructureRankingDimension = options.rankingDimension ?? "partners";
  const fullYears = (snap.annualTrend ?? []).filter((p) => !p.isPartial).map((p) => p.year);
  const fallbackYear = Number(snap.period.slice(0, 4));
  const defaultStart = fullYears[0] ?? fallbackYear;
  const defaultEnd = fullYears[fullYears.length - 1] ?? defaultStart;
  const startYear = options.startYear ?? defaultStart;
  const endYear = options.endYear ?? defaultEnd;
  const trendMode: TrendGranularity =
    options.trendMode ??
    (fullYears.length >= 2 ? "annual" : hasUsableSameWindowTrend(snap) ? "same-window" : "monthly");
  const theme = resolveExportTheme(options.theme);

  const { echarts } = await import("@/lib/charts/echarts");

  const renderSvg = (opt: ChartOption, width: number, height: number): string => {
    const chart = echarts.init(null, null, {
      renderer: "svg",
      ssr: true,
      width,
      height,
      locale: "ZH",
    });
    try {
      chart.setOption({ ...opt, animation: false });
      return chart.renderToSVGString();
    } finally {
      chart.dispose();
    }
  };

  const flowTotalUsd = flow === "export" ? snap.totals.exportUsd : snap.totals.importUsd;

  return {
    trendSvg: renderSvg(
      buildTrendChartOption(theme, snap, {
        trendMode,
        startYear,
        endYear,
        growthMetric: options.growthMetric,
      }),
      520,
      380,
    ),
    categorySvg: renderSvg(buildCategoryShareBarOption(theme, snap.categories, flow, flowTotalUsd), 520, 340),
    rankingSvg: renderSvg(buildStructureRankingOption(theme, snap, rankingDimension, flow), 520, 340),
    cr3Svg: renderSvg(buildCr3ChartOption(theme, snap.categories, flow), 520, 340),
  };
}

export async function generateTradeReportHtmlFromSnapshot(
  rawSnap: TradeOverviewPublished,
  options: TradeReportExportOptions = {},
): Promise<string> {
  const snap = normalizeTradeOverviewSnapshot(rawSnap);
  const flow: TradeFlow = options.flow === "export" ? "export" : "import";
  const rankingDimension: StructureRankingDimension = options.rankingDimension ?? "partners";
  const charts = await renderTradeReportChartsFromSnapshot(snap, { ...options, flow, rankingDimension });
  return buildTradeReportHtml(snap, charts, { flow, rankingDimension });
}

export async function exportTradeReportHtml(
  snap: TradeOverviewPublished,
  options: TradeReportExportOptions = {},
): Promise<void> {
  const html = await generateTradeReportHtmlFromSnapshot(snap, options);
  downloadText(`mdes-trade-report-${snap.period}.html`, html, "text/html;charset=utf-8");
}

export function exportTradeSummaryDualCsv(snap: TradeOverviewPublished) {
  const csv = buildTradeSummaryDualTableCsv(snap);
  downloadText(`mdes-trade-summary-${snap.period}.csv`, csv, "text/csv;charset=utf-8");
}

export type FilteredTradeCsvInput =
  | {
      tab: "hs";
      rows: readonly TradeHsItemStat[];
    }
  | {
      tab: "categories";
      rows: readonly TradeCategoryStat[];
    }
  | {
      tab: "partners";
      rows: readonly TradePartnerStat[];
    }
  | {
      tab: "regimes";
      rows: readonly TradeRegimeStat[];
    }
  | {
      tab: "regions";
      rows: readonly TradeRegionStat[];
    };

/**
 * 构建分页前的当前筛选排序全量明细 CSV：
 * - 第 0 字节仅含唯一 UTF-8 BOM（剥离 toCsv 内层 BOM）；
 * - 首部 `#` 注释行写入统计期间、页签、筛选词、流向、单位、字典版本与发布版本（仅涉当期，凭 period + releaseId 重放）；
 * - 同时保留 4 位亿美元与完整原始整数美元列，不因顶部 KPI 2 位显示截断精度。
 */
export function buildFilteredTradeCsv(
  rawSnap: TradeOverviewPublished,
  payload: FilteredTradeCsvInput,
  opts: { query: string; flow: TradeFlow },
): string {
  const snap = normalizeTradeOverviewSnapshot(rawSnap);
  const cleanQuery = opts.query.trim();
  const flowText = opts.flow === "export" ? "出口侧" : "进口侧";

  const metaLines = [
    `# 中国海关医疗器械进出口筛选明细导出（分页前全量命中 ${payload.rows.length} 条）`,
    `# 统计期间=${snap.period}`,
    `# 页签=${TAB_LABEL_MAP[payload.tab]}`,
    `# 筛选词=${cleanQuery || "无（全量）"}`,
    `# 流向=${flowText}`,
    `# 金额单位=亿美元（保留4位小数）及原始整数美元`,
    `# 字典版本=${snap.dictVersion}`,
    `# 发布版本=${snap.releaseId}`,
  ];

  let header: string[];
  let dataRows: (string | number | null | undefined)[][];

  switch (payload.tab) {
    case "hs":
      header = [
        "8位海关税号",
        "6位税号",
        "海关商品名称",
        "一级类别",
        "进口额(亿美元)",
        "进口额(美元)",
        "进口同比",
        "出口额(亿美元)",
        "出口额(美元)",
        "出口同比",
        "贸易差额(亿美元)",
        "贸易差额(美元)",
        "进口第一数量",
        "进口第二数量",
        "出口第一数量",
        "出口第二数量",
        "进口CR3",
        "出口CR3",
        "前三位进口伙伴",
        "前三位出口伙伴",
      ];
      dataRows = payload.rows.map((r) => [
        r.hs8,
        r.hs6,
        r.itemName,
        r.category,
        formatUsdToYi(r.importUsd, 4),
        r.importUsd,
        formatYoyPct(r.importYoyPct),
        formatUsdToYi(r.exportUsd, 4),
        r.exportUsd,
        formatYoyPct(r.exportYoyPct),
        formatBalanceYi(r.balanceUsd, 4),
        r.balanceUsd,
        formatQtyStat(r.importQty1),
        formatQtyStat(r.importQty2),
        formatQtyStat(r.exportQty1),
        formatQtyStat(r.exportQty2),
        formatSharePct(r.importConcentration.cr3),
        formatSharePct(r.exportConcentration.cr3),
        r.topImportPartners.join(" / "),
        r.topExportPartners.join(" / "),
      ]);
      break;
    case "categories":
      header = [
        "一级类别",
        "适用税号数",
        "税号范围",
        "出口额(亿美元)",
        "出口额(美元)",
        "出口同比",
        "进口额(亿美元)",
        "进口额(美元)",
        "进口同比",
        "贸易差额(亿美元)",
        "贸易差额(美元)",
        "进口CR3",
        "出口CR3",
        "前三位进口伙伴",
        "前三位出口伙伴",
      ];
      dataRows = payload.rows.map((r) => [
        r.category,
        r.hs8Count,
        r.hsRange,
        formatUsdToYi(r.exportUsd, 4),
        r.exportUsd,
        formatYoyPct(r.exportYoyPct),
        formatUsdToYi(r.importUsd, 4),
        r.importUsd,
        formatYoyPct(r.importYoyPct),
        formatBalanceYi(r.balanceUsd, 4),
        r.balanceUsd,
        formatSharePct(r.importConcentration.cr3),
        formatSharePct(r.exportConcentration.cr3),
        r.topImportPartners.join(" / "),
        r.topExportPartners.join(" / "),
      ]);
      break;
    case "partners":
      header = [
        "伙伴编码",
        "贸易伙伴",
        "进口额(亿美元)",
        "进口额(美元)",
        "占我国进口",
        "出口额(亿美元)",
        "出口额(美元)",
        "占我国出口",
        "贸易差额(亿美元)",
        "贸易差额(美元)",
        "双边主导类别",
      ];
      dataRows = payload.rows.map((r) => [
        r.partnerCode,
        r.partnerName,
        formatUsdToYi(r.importUsd, 4),
        r.importUsd,
        formatSharePct(r.importSharePct),
        formatUsdToYi(r.exportUsd, 4),
        r.exportUsd,
        formatSharePct(r.exportSharePct),
        formatBalanceYi(r.balanceUsd, 4),
        r.balanceUsd,
        r.topCategory,
      ]);
      break;
    case "regimes":
      header = [
        "方式代码",
        "贸易方式",
        "进口额(亿美元)",
        "进口额(美元)",
        "占进口比重",
        "出口额(亿美元)",
        "出口额(美元)",
        "占出口比重",
      ];
      dataRows = payload.rows.map((r) => [
        r.regimeCode,
        r.regimeName,
        formatUsdToYi(r.importUsd, 4),
        r.importUsd,
        formatSharePct(r.importSharePct),
        formatUsdToYi(r.exportUsd, 4),
        r.exportUsd,
        formatSharePct(r.exportSharePct),
      ]);
      break;
    case "regions":
      header = [
        "注册地代码",
        "收发货人注册地",
        "进口额(亿美元)",
        "进口额(美元)",
        "占进口比重",
        "出口额(亿美元)",
        "出口额(美元)",
        "占出口比重",
      ];
      dataRows = payload.rows.map((r) => [
        r.regionCode,
        r.regionName,
        formatUsdToYi(r.importUsd, 4),
        r.importUsd,
        formatSharePct(r.importSharePct),
        formatUsdToYi(r.exportUsd, 4),
        r.exportUsd,
        formatSharePct(r.exportSharePct),
      ]);
      break;
  }

  const bodyWithoutBom = toCsv(header, dataRows).replace(/^\uFEFF/, "");
  return `\uFEFF${metaLines.join("\r\n")}\r\n${bodyWithoutBom}`;
}

export function exportFilteredTradeCsv(
  snap: TradeOverviewPublished,
  payload: FilteredTradeCsvInput,
  opts: { query: string; flow: TradeFlow },
) {
  const csv = buildFilteredTradeCsv(snap, payload, opts);
  downloadText(`mdes-trade-${payload.tab}-filtered-${snap.period}.csv`, csv, "text/csv;charset=utf-8");
}
