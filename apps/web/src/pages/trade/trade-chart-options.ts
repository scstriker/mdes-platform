import {
  getTopStructureRankingByFlow,
  type TradeAnnualTrendPoint,
  type TradeCategoryStat,
  type TradeFlow,
  type TradeOverviewPublished,
  type TradeRankingDimension,
  type TradeSameWindowTrend,
} from "@mdes/shared";
import type { LineSeriesOption } from "echarts/charts";
import type { ChartOption } from "@/lib/charts/echarts";
import {
  axisText,
  baseOption,
  categoryAxis,
  SERIES_SYMBOLS,
  statistaHorizontalBarOption,
  valueAxis,
  type ChartTheme,
} from "@/lib/charts/theme";
import {
  formatBalanceYi,
  formatSharePct,
  formatTradePeriodLabel,
  formatUsdToYi,
  usdToYiNumber,
} from "@/lib/trade-format";

export type TrendGranularity = "annual" | "same-window" | "monthly";
export type TrendGrowthMetric = "export" | "import" | "total";
export type StructureRankingDimension = TradeRankingDimension;

export type MonthlyTrendWithGrowthPoint = {
  period: string;
  importUsd: number;
  exportUsd: number;
  totalUsd: number;
  balanceUsd: number;
  importYoyPct: number | null;
  exportYoyPct: number | null;
  totalYoyPct: number | null;
  importMomPct: number | null;
  exportMomPct: number | null;
  totalMomPct: number | null;
};

function parseYearMonthIndex(period: string): number | null {
  const m = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return year * 12 + (month - 1);
}

function calcPctChange(curr: number, prev: number): number | null {
  if (!Number.isFinite(curr) || !Number.isFinite(prev) || prev <= 0) return null;
  return Number((((curr - prev) / prev) * 100).toFixed(2));
}

function deriveTotalYoyPct(
  exportUsd: number,
  importUsd: number,
  exportYoyPct: number | null,
  importYoyPct: number | null,
): number | null {
  if (exportYoyPct === null || importYoyPct === null) return null;
  const expFactor = 1 + exportYoyPct / 100;
  const impFactor = 1 + importYoyPct / 100;
  if (expFactor <= 0 || impFactor <= 0) return null;
  const prevTotal = exportUsd / expFactor + importUsd / impFactor;
  if (prevTotal <= 0) return null;
  return Number((((exportUsd + importUsd - prevTotal) / prevTotal) * 100).toFixed(2));
}

function formatSignedPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(1)}%`;
}

function formatAxisPct(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (v === 0) return "0%";
  const rounded = Number(v.toFixed(1));
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

function formatCompactYi(v: number): string {
  if (!Number.isFinite(v)) return "";
  return v.toFixed(1);
}

/**
 * 过滤掉标记为缺月/非完整的点，并按相邻自然月严格计算月度环比（仅当 currIdx - prevIdx === 1 时计算，杜绝跨缺月伪造环比）。
 */
export function buildMonthlyTrendWithGrowth(
  snap: TradeOverviewPublished,
): MonthlyTrendWithGrowthPoint[] {
  const completeTrend = snap.trend.filter((p) => !p.isPartial);
  const rawPts =
    completeTrend.length > 0
      ? completeTrend
      : snap.coverage.coveredMonths >= snap.coverage.expectedMonths && /^\d{4}-\d{2}$/.test(snap.period)
        ? [
            {
              period: snap.period,
              importUsd: snap.totals.importUsd,
              exportUsd: snap.totals.exportUsd,
              balanceUsd: snap.totals.balanceUsd,
              importYoyPct: snap.totals.importYoyPct,
              exportYoyPct: snap.totals.exportYoyPct,
              totalYoyPct: snap.totals.totalYoyPct,
              isPartial: false,
            },
          ]
        : [];

  return rawPts.map((pt, idx) => {
    const totalUsd = pt.exportUsd + pt.importUsd;
    const prev = idx > 0 ? rawPts[idx - 1] : undefined;
    const currYm = parseYearMonthIndex(pt.period);
    const prevYm = prev ? parseYearMonthIndex(prev.period) : null;
    const isConsecutive = currYm !== null && prevYm !== null && currYm - prevYm === 1;

    const totalYoyPct =
      pt.totalYoyPct !== undefined
        ? typeof pt.totalYoyPct === "number" && Number.isFinite(pt.totalYoyPct)
          ? pt.totalYoyPct
          : null
        : pt.period === snap.period && snap.totals.totalYoyPct !== null
          ? snap.totals.totalYoyPct
          : deriveTotalYoyPct(pt.exportUsd, pt.importUsd, pt.exportYoyPct, pt.importYoyPct);

    return {
      period: pt.period,
      importUsd: pt.importUsd,
      exportUsd: pt.exportUsd,
      totalUsd,
      balanceUsd: pt.balanceUsd,
      importYoyPct: pt.importYoyPct,
      exportYoyPct: pt.exportYoyPct,
      totalYoyPct,
      importMomPct: isConsecutive && prev ? calcPctChange(pt.importUsd, prev.importUsd) : null,
      exportMomPct: isConsecutive && prev ? calcPctChange(pt.exportUsd, prev.exportUsd) : null,
      totalMomPct: isConsecutive && prev ? calcPctChange(totalUsd, prev.exportUsd + prev.importUsd) : null,
    };
  });
}

export function filterAnnualTrendByYearRange(
  points: readonly TradeAnnualTrendPoint[],
  startYear: number,
  endYear: number,
): TradeAnnualTrendPoint[] {
  const lo = Math.min(startYear, endYear);
  const hi = Math.max(startYear, endYear);
  return points.filter((p) => p.year >= lo && p.year <= hi);
}

/** 防呆：历年同期至少须有 2 个完整无缺月的年份才开放展示 */
export function hasUsableSameWindowTrend(
  snap: Pick<TradeOverviewPublished, "sameWindowTrend">,
): boolean {
  if (!snap.sameWindowTrend) return false;
  return snap.sameWindowTrend.points.filter((p) => !p.isPartial).length >= 2;
}

type LinkedGrowthSeriesSpec = {
  name: string;
  values: (number | null)[];
  color: string;
  symbol: (typeof SERIES_SYMBOLS)[number];
  lineType: "solid" | "dashed";
  showLabels?: boolean;
};

type LinkedTrendTooltipRow = {
  title: string;
  totalUsd: number;
  exportUsd: number;
  importUsd: number;
  balanceUsd: number;
  exportYoyPct: number | null;
  importYoyPct: number | null;
  totalYoyPct: number | null;
  exportMomPct?: number | null;
  importMomPct?: number | null;
  totalMomPct?: number | null;
  showMom?: boolean;
};

function buildLinkedScaleAndGrowthOption(
  t: ChartTheme,
  opts: {
    xLabels: string[];
    scaleExportYi: number[];
    scaleImportYi: number[];
    scaleBalanceYi: number[];
    growthSeries: readonly LinkedGrowthSeriesSpec[];
    tooltipRows: readonly LinkedTrendTooltipRow[];
    highlightIndex?: number;
    emptyGrowthNotice?: string;
  },
): ChartOption {
  const {
    xLabels,
    scaleExportYi,
    scaleImportYi,
    scaleBalanceYi,
    growthSeries,
    tooltipRows,
    highlightIndex,
    emptyGrowthNotice,
  } = opts;

  const base = baseOption(t, 3);
  const showScaleLabels = xLabels.length <= 8;
  const showGrowthLabels = xLabels.length <= 8;
  const hasHighlight =
    typeof highlightIndex === "number" && highlightIndex >= 0 && highlightIndex < xLabels.length;
  const highlightLabel = hasHighlight ? xLabels[highlightIndex] : undefined;

  const hasAnyGrowthValue = growthSeries.some((s) =>
    s.values.some((v) => typeof v === "number" && Number.isFinite(v)),
  );

  const scaleNames = ["出口额(亿美元)", "进口额(亿美元)", "差额(亿美元)"];
  const growthNames = growthSeries.map((s) => s.name);

  const highlightMarkLine =
    hasHighlight && highlightLabel !== undefined
      ? {
          symbol: ["none", "none"] as [string, string],
          silent: true,
          animation: false,
          lineStyle: { color: t.brandNavy, type: "dashed" as const, width: 1, opacity: 0.4 },
          label: { show: false },
          data: [{ xAxis: highlightLabel }],
        }
      : undefined;

  const scaleSeries: LineSeriesOption[] = [
    {
      name: scaleNames[0],
      type: "line",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbol: SERIES_SYMBOLS[0],
      symbolSize: 7,
      data: scaleExportYi,
      itemStyle: { color: t.series[0] },
      lineStyle: { width: 2.5, color: t.series[0], type: "solid" },
      label: showScaleLabels
        ? {
            show: true,
            position: "top",
            distance: 6,
            color: t.ink,
            fontSize: 12,
            fontWeight: 600,
            fontFamily: t.fontFamily,
            formatter: (param) =>
              typeof param.value === "number" ? formatCompactYi(param.value) : "",
          }
        : undefined,
      labelLayout: { hideOverlap: true },
      markLine: highlightMarkLine,
    },
    {
      name: scaleNames[1],
      type: "line",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbol: SERIES_SYMBOLS[1],
      symbolSize: 7,
      data: scaleImportYi,
      itemStyle: { color: t.series[1] },
      lineStyle: { width: 2.2, color: t.series[1], type: "solid" },
    },
    {
      name: scaleNames[2],
      type: "line",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbol: SERIES_SYMBOLS[2],
      symbolSize: 7,
      data: scaleBalanceYi,
      itemStyle: { color: t.series[2] },
      lineStyle: { width: 2.2, color: t.series[2], type: "solid" },
    },
  ];

  const zeroBaselineData: Array<{ yAxis: number } | { xAxis: string }> = [{ yAxis: 0 }];
  if (hasHighlight && highlightLabel !== undefined) {
    zeroBaselineData.push({ xAxis: highlightLabel });
  }

  const builtGrowthSeries: LineSeriesOption[] = growthSeries.map((spec, idx) => ({
    name: spec.name,
    type: "line",
    xAxisIndex: 1,
    yAxisIndex: 1,
    connectNulls: false,
    symbol: spec.symbol,
    symbolSize: 6,
    data: spec.values,
    itemStyle: { color: spec.color },
    lineStyle: {
      width: spec.lineType === "solid" ? 2.2 : 2,
      color: spec.color,
      type: spec.lineType,
    },
    label:
      showGrowthLabels && spec.showLabels
        ? {
            show: true,
            position: "top",
            distance: 5,
            color: spec.color,
            fontSize: 11,
            fontWeight: 600,
            fontFamily: t.fontFamily,
            formatter: (param) =>
              typeof param.value === "number" ? formatSignedPct(param.value) : "",
          }
        : undefined,
    labelLayout: { hideOverlap: true },
    markLine:
      idx === 0
        ? {
            symbol: ["none", "none"],
            silent: true,
            animation: false,
            label: { show: false },
            lineStyle: { color: t.borderStrong, width: 1.2, type: "solid" },
            data: zeroBaselineData.map((d) =>
              "xAxis" in d
                ? {
                    xAxis: d.xAxis,
                    lineStyle: { color: t.brandNavy, type: "dashed" as const, width: 1, opacity: 0.45 },
                  }
                : {
                    yAxis: d.yAxis,
                    lineStyle: { color: t.borderStrong, width: 1.2, type: "solid" as const },
                  },
            ),
          }
        : undefined,
  }));

  return {
    ...base,
    title:
      !hasAnyGrowthValue
        ? {
            text: emptyGrowthNotice ?? "当前跨度暂无可比基期增速数据",
            left: "center",
            top: "74%",
            textStyle: {
              color: t.muted,
              fontSize: 12,
              fontWeight: 400,
              fontFamily: t.fontFamily,
            },
          }
        : undefined,
    axisPointer: {
      link: [{ xAxisIndex: "all" }],
      lineStyle: { color: t.borderStrong, type: "dashed" },
    },
    grid: [
      { left: 60, right: 24, top: "9%", height: "42%", containLabel: false },
      { left: 60, right: 24, top: "63%", bottom: "7%", containLabel: false },
    ],
    legend: [
      {
        show: true,
        top: 0,
        left: 0,
        itemGap: 18,
        itemWidth: 18,
        itemHeight: 10,
        textStyle: axisText(t),
        data: scaleNames,
      },
      {
        show: true,
        top: "55%",
        left: 0,
        itemGap: 18,
        itemWidth: 18,
        itemHeight: 10,
        textStyle: axisText(t),
        data: growthNames,
      },
    ],
    tooltip: {
      ...base.tooltip,
      trigger: "axis",
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        if (list.length === 0) return "";
        const first = list[0] as { dataIndex?: number; axisValueLabel?: string };
        const dataIndex = typeof first.dataIndex === "number" ? first.dataIndex : -1;
        const row = dataIndex >= 0 ? tooltipRows[dataIndex] : undefined;
        if (!row) return String(first.axisValueLabel ?? "");

        const lines: string[] = [
          `<div style="font-weight:700;margin-bottom:4px;">${row.title}</div>`,
          `<div>总额：<b>${formatBarYi(row.totalUsd)}</b> 亿美元（同比 ${formatSignedPct(row.totalYoyPct)}${row.showMom ? ` · 环比 ${formatSignedPct(row.totalMomPct ?? null)}` : ""}）</div>`,
          `<div>出口：<b>${formatBarYi(row.exportUsd)}</b> 亿美元（同比 ${formatSignedPct(row.exportYoyPct)}${row.showMom ? ` · 环比 ${formatSignedPct(row.exportMomPct ?? null)}` : ""}）</div>`,
          `<div>进口：<b>${formatBarYi(row.importUsd)}</b> 亿美元（同比 ${formatSignedPct(row.importYoyPct)}${row.showMom ? ` · 环比 ${formatSignedPct(row.importMomPct ?? null)}` : ""}）</div>`,
          `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">贸易差额：<b>${formatBalanceYi(row.balanceUsd, 2)}</b> 亿美元</div>`,
        ];
        return lines.join("");
      },
    },
    xAxis: [
      {
        ...categoryAxis(t, xLabels, { showAllLabels: xLabels.length <= 12 }),
        gridIndex: 0,
        axisLabel: { show: false },
      },
      {
        ...categoryAxis(t, xLabels, { showAllLabels: xLabels.length <= 12 }),
        gridIndex: 1,
        axisLabel: {
          ...axisText(t),
          ...(xLabels.length <= 12 ? { interval: 0 } : {}),
          formatter: (val: string, idx: number) => (hasHighlight && idx === highlightIndex ? `{active|${val}}` : val),
          rich: {
            active: {
              color: t.brandNavy,
              fontWeight: 700,
              fontSize: 12,
              fontFamily: t.fontFamily,
            },
          },
        },
      },
    ],
    yAxis: [
      {
        ...valueAxis(t, { scale: false }),
        gridIndex: 0,
        splitNumber: 4,
      },
      {
        ...valueAxis(t, { scale: true }),
        gridIndex: 1,
        splitNumber: 3,
        axisLabel: {
          ...axisText(t),
          formatter: (val: number) => formatAxisPct(val),
        },
      },
    ],
    series: [...scaleSeries, ...builtGrowthSeries],
  };
}

/**
 * 完整自然年上下联动图：
 * - 防呆：彻底过滤非完整自然年（isPartial === true），绝不在图表中展示缺月当年；
 * - 上图展示出口额/进口额/差额（亿美元），下图同步展示出口/进口/总额同比增速（%）。
 */
export function buildAnnualTrendOption(
  t: ChartTheme,
  annualTrend: readonly TradeAnnualTrendPoint[],
  opts?: { startYear?: number; endYear?: number; highlightPeriod?: string },
): ChartOption {
  const ranged =
    opts?.startYear !== undefined && opts?.endYear !== undefined
      ? filterAnnualTrendByYearRange(annualTrend, opts.startYear, opts.endYear)
      : [...annualTrend];
  const fullYears = ranged.filter((p) => !p.isPartial);

  if (fullYears.length === 0) {
    return {
      ...baseOption(t, 0),
      xAxis: categoryAxis(t, ["暂无完整自然年"], { showAllLabels: true }),
      yAxis: valueAxis(t),
      series: [],
    };
  }

  const highlightYear = opts?.highlightPeriod && /^\d{4}$/.test(opts.highlightPeriod)
    ? Number(opts.highlightPeriod)
    : undefined;
  const highlightIndex =
    highlightYear !== undefined ? fullYears.findIndex((p) => p.year === highlightYear) : -1;

  return buildLinkedScaleAndGrowthOption(t, {
    xLabels: fullYears.map((p) => `${p.year}年`),
    scaleExportYi: fullYears.map((p) => usdToYiNumber(p.exportUsd, 4)),
    scaleImportYi: fullYears.map((p) => usdToYiNumber(p.importUsd, 4)),
    scaleBalanceYi: fullYears.map((p) => usdToYiNumber(p.balanceUsd, 4)),
    growthSeries: [
      {
        name: "出口同比(%)",
        values: fullYears.map((p) => p.exportYoyPct),
        color: t.series[0],
        symbol: SERIES_SYMBOLS[0],
        lineType: "solid",
        showLabels: true,
      },
      {
        name: "进口同比(%)",
        values: fullYears.map((p) => p.importYoyPct),
        color: t.series[1],
        symbol: SERIES_SYMBOLS[1],
        lineType: "solid",
      },
      {
        name: "总额同比(%)",
        values: fullYears.map((p) => p.totalYoyPct),
        color: t.series[3],
        symbol: SERIES_SYMBOLS[3],
        lineType: "dashed",
      },
    ],
    tooltipRows: fullYears.map((p) => ({
      title: `${p.year}年全年`,
      totalUsd: p.totalUsd,
      exportUsd: p.exportUsd,
      importUsd: p.importUsd,
      balanceUsd: p.balanceUsd,
      exportYoyPct: p.exportYoyPct,
      importYoyPct: p.importYoyPct,
      totalYoyPct: p.totalYoyPct,
    })),
    highlightIndex,
    emptyGrowthNotice: "所选年份暂无上年同期基数，暂不展示年度同比",
  });
}

/**
 * 历年同期上下联动图：
 * - 防呆：自动过滤任何缺月年份（isPartial === true），只呈现完整可比窗口年份；
 * - 上图规模、下图同期同比增速，上下十字准星同步。
 */
export function buildSameWindowTrendOption(
  t: ChartTheme,
  sameWindow: TradeSameWindowTrend,
  opts?: { highlightPeriod?: string },
): ChartOption {
  const pts = sameWindow.points.filter((p) => !p.isPartial);
  if (pts.length === 0) {
    return {
      ...baseOption(t, 0),
      xAxis: categoryAxis(t, ["暂无完整同期数据"], { showAllLabels: true }),
      yAxis: valueAxis(t),
      series: [],
    };
  }

  const xLabels = pts.map((p) =>
    sameWindow.windowLabel.length <= 6 ? `${p.year}年${sameWindow.windowLabel}` : `${p.year}年`,
  );

  const highlightYearMatch = opts?.highlightPeriod ? /^(\d{4})/.exec(opts.highlightPeriod) : null;
  const highlightYear = highlightYearMatch ? Number(highlightYearMatch[1]) : undefined;
  const highlightIndex =
    highlightYear !== undefined ? pts.findIndex((p) => p.year === highlightYear) : -1;

  return buildLinkedScaleAndGrowthOption(t, {
    xLabels,
    scaleExportYi: pts.map((p) => usdToYiNumber(p.exportUsd, 4)),
    scaleImportYi: pts.map((p) => usdToYiNumber(p.importUsd, 4)),
    scaleBalanceYi: pts.map((p) => usdToYiNumber(p.balanceUsd, 4)),
    growthSeries: [
      {
        name: "出口同比(%)",
        values: pts.map((p) => p.exportYoyPct),
        color: t.series[0],
        symbol: SERIES_SYMBOLS[0],
        lineType: "solid",
        showLabels: true,
      },
      {
        name: "进口同比(%)",
        values: pts.map((p) => p.importYoyPct),
        color: t.series[1],
        symbol: SERIES_SYMBOLS[1],
        lineType: "solid",
      },
      {
        name: "总额同比(%)",
        values: pts.map((p) => p.totalYoyPct),
        color: t.series[3],
        symbol: SERIES_SYMBOLS[3],
        lineType: "dashed",
      },
    ],
    tooltipRows: pts.map((p) => ({
      title: `${p.year}年${sameWindow.windowLabel}`,
      totalUsd: p.totalUsd,
      exportUsd: p.exportUsd,
      importUsd: p.importUsd,
      balanceUsd: p.balanceUsd,
      exportYoyPct: p.exportYoyPct,
      importYoyPct: p.importYoyPct,
      totalYoyPct: p.totalYoyPct,
    })),
    highlightIndex,
    emptyGrowthNotice: "当前窗口暂无上年同期基数，暂不展示同期同比",
  });
}

/**
 * 期内月度上下联动图：
 * - 防呆：仅绘制完整已发布月份；
 * - 上图展示出口额/进口额/差额（亿美元），下图按所选增速口径（出口/进口/总额）同步展示同比（实线）与环比（虚线）。
 */
export function buildMonthlyTrendOption(
  t: ChartTheme,
  snap: TradeOverviewPublished,
  opts?: { growthMetric?: TrendGrowthMetric; highlightPeriod?: string },
): ChartOption {
  const pts = buildMonthlyTrendWithGrowth(snap);
  if (pts.length === 0) {
    return {
      ...baseOption(t, 0),
      xAxis: categoryAxis(t, ["暂无完整月度数据"], { showAllLabels: true }),
      yAxis: valueAxis(t),
      series: [],
    };
  }

  const metric: TrendGrowthMetric = opts?.growthMetric ?? "export";
  const metricLabel = metric === "export" ? "出口" : metric === "import" ? "进口" : "总额";
  const years = new Set(pts.map((p) => p.period.slice(0, 4)));
  const singleYear = years.size === 1;

  const xLabels = pts.map((p) => {
    const m = /^\d{4}-(\d{2})$/.exec(p.period);
    if (singleYear && m) return `${Number(m[1])}月`;
    return p.period;
  });

  const highlightIndex = opts?.highlightPeriod
    ? pts.findIndex((p) => p.period === opts.highlightPeriod)
    : -1;

  const yoyValues = pts.map((p) =>
    metric === "export" ? p.exportYoyPct : metric === "import" ? p.importYoyPct : p.totalYoyPct,
  );
  const momValues = pts.map((p) =>
    metric === "export" ? p.exportMomPct : metric === "import" ? p.importMomPct : p.totalMomPct,
  );

  return buildLinkedScaleAndGrowthOption(t, {
    xLabels,
    scaleExportYi: pts.map((p) => usdToYiNumber(p.exportUsd, 4)),
    scaleImportYi: pts.map((p) => usdToYiNumber(p.importUsd, 4)),
    scaleBalanceYi: pts.map((p) => usdToYiNumber(p.balanceUsd, 4)),
    growthSeries: [
      {
        name: `${metricLabel}同比(%)`,
        values: yoyValues,
        color: t.series[0],
        symbol: SERIES_SYMBOLS[0],
        lineType: "solid",
        showLabels: true,
      },
      {
        name: `${metricLabel}环比(%)`,
        values: momValues,
        color: t.series[2],
        symbol: SERIES_SYMBOLS[3],
        lineType: "dashed",
        showLabels: pts.length <= 6,
      },
    ],
    tooltipRows: pts.map((p) => ({
      title: formatTradePeriodLabel(p.period),
      totalUsd: p.totalUsd,
      exportUsd: p.exportUsd,
      importUsd: p.importUsd,
      balanceUsd: p.balanceUsd,
      exportYoyPct: p.exportYoyPct,
      importYoyPct: p.importYoyPct,
      totalYoyPct: p.totalYoyPct,
      exportMomPct: p.exportMomPct,
      importMomPct: p.importMomPct,
      totalMomPct: p.totalMomPct,
      showMom: true,
    })),
    highlightIndex,
    emptyGrowthNotice: "单月样本或缺少上年/上月基期，暂不展示同比与环比",
  });
}

export function buildTrendChartOption(
  t: ChartTheme,
  snap: TradeOverviewPublished,
  opts: {
    trendMode: TrendGranularity;
    startYear?: number;
    endYear?: number;
    growthMetric?: TrendGrowthMetric;
    highlightPeriod?: string;
  },
): ChartOption {
  if (opts.trendMode === "same-window" && hasUsableSameWindowTrend(snap)) {
    return buildSameWindowTrendOption(t, snap.sameWindowTrend!, {
      highlightPeriod: opts.highlightPeriod,
    });
  }

  if (opts.trendMode === "annual") {
    const ranged =
      opts.startYear !== undefined && opts.endYear !== undefined
        ? filterAnnualTrendByYearRange(snap.annualTrend ?? [], opts.startYear, opts.endYear)
        : (snap.annualTrend ?? []);
    if (ranged.some((p) => !p.isPartial)) {
      return buildAnnualTrendOption(t, ranged, {
        highlightPeriod: opts.highlightPeriod,
      });
    }
  }

  return buildMonthlyTrendOption(t, snap, {
    growthMetric: opts.growthMetric,
    highlightPeriod: opts.highlightPeriod,
  });
}

function formatBarYi(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "0.00";
  const yi = usd / 100_000_000;
  if (yi < 0.01) return "<0.01";
  return yi.toFixed(2);
}

function formatTooltipYi(usd: number): string {
  if (!Number.isFinite(usd) || usd === 0) return "0.00 亿美元";
  const absUsd = Math.abs(usd);
  if (absUsd < 1_000_000) {
    return `${formatUsdToYi(usd, 4)} 亿美元（约 ${(usd / 10_000).toFixed(1)} 万美元）`;
  }
  return `${formatBarYi(usd)} 亿美元`;
}

/**
 * 11 大类降序横向条形图（面向智库与部委领导：2 位小数简洁数标 + 完整研判悬停提示）。
 */
export function buildCategoryShareBarOption(
  t: ChartTheme,
  categories: readonly TradeCategoryStat[],
  flow: TradeFlow,
  totalUsd?: number,
): ChartOption {
  const flowShort = flow === "export" ? "出口" : "进口";
  const flowLabel = flow === "export" ? "出口目的地" : "进口来源";
  const positive = [...categories]
    .map((c) => ({
      name: c.category,
      order: c.order,
      hs8Count: c.hs8Count,
      usd: flow === "export" ? c.exportUsd : c.importUsd,
      yoyPct: flow === "export" ? c.exportYoyPct : c.importYoyPct,
      topPartners: flow === "export" ? c.topExportPartners : c.topImportPartners,
    }))
    .filter((c) => c.usd > 0)
    .sort((a, b) => (b.usd !== a.usd ? b.usd - a.usd : a.order - b.order));

  if (positive.length === 0) {
    return {
      ...baseOption(t, 1),
      ...statistaHorizontalBarOption(t, {
        categories: ["本期暂无有效数据"],
        values: [0],
        labels: ["0.00 亿"],
        rightPadding: 96,
      }),
    };
  }

  const denom =
    typeof totalUsd === "number" && totalUsd > 0
      ? totalUsd
      : positive.reduce((sum, item) => sum + item.usd, 0);

  const option = statistaHorizontalBarOption(t, {
    categories: positive.map((item) => item.name),
    values: positive.map((item) => usdToYiNumber(item.usd, 4)),
    labels: positive.map((item) => {
      const share = denom > 0 ? (item.usd / denom) * 100 : null;
      return `${formatBarYi(item.usd)} 亿（${formatSharePct(share)}）`;
    }),
    highlightTopN: 3,
    rightPadding: 132,
  });

  return {
    ...option,
    tooltip: {
      ...baseOption(t, 1).tooltip,
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const first = list[0] as { dataIndex?: number } | undefined;
        const item = typeof first?.dataIndex === "number" ? positive[first.dataIndex] : undefined;
        if (!item) return "";
        const share = denom > 0 ? (item.usd / denom) * 100 : null;
        const lines = [
          `<div style="font-weight:700;margin-bottom:4px;">${item.name}</div>`,
          `<div>${flowShort}额：<b>${formatTooltipYi(item.usd)}</b>（占全行业 ${formatSharePct(share)}）</div>`,
        ];
        if (item.yoyPct !== null) {
          lines.push(`<div>同比变化：<b>${formatSignedPct(item.yoyPct)}</b></div>`);
        }
        lines.push(`<div>涵盖税号：${item.hs8Count} 项</div>`);
        if (item.topPartners.length > 0) {
          lines.push(
            `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">主要${flowLabel}：${item.topPartners.join("、")}</div>`,
          );
        }
        return lines.join("");
      },
    },
  };
}

export function buildStructureRankingOption(
  t: ChartTheme,
  snap: TradeOverviewPublished,
  dimension: StructureRankingDimension,
  flow: TradeFlow,
): ChartOption {
  const top = getTopStructureRankingByFlow(snap, dimension, flow, 10);

  if (top.length === 0) {
    return {
      ...baseOption(t, 1),
      ...statistaHorizontalBarOption(t, {
        categories: ["本期暂无有效数据"],
        values: [0],
        labels: ["0.00 亿"],
        rightPadding: 96,
      }),
    };
  }

  const option = statistaHorizontalBarOption(t, {
    categories: top.map((i) => i.name),
    values: top.map((i) => usdToYiNumber(i.selectedUsd, 4)),
    labels: top.map((i) => `${formatBarYi(i.selectedUsd)} 亿（${formatSharePct(i.selectedSharePct)}）`),
    highlightTopN: 3,
    rightPadding: 132,
  });

  return {
    ...option,
    tooltip: {
      ...baseOption(t, 1).tooltip,
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const first = list[0] as { dataIndex?: number } | undefined;
        const item = typeof first?.dataIndex === "number" ? top[first.dataIndex] : undefined;
        if (!item) return "";
        const lines = [
          `<div style="font-weight:700;margin-bottom:4px;">${item.name}</div>`,
          `<div>进口额：<b>${formatTooltipYi(item.importUsd)}</b>（占全国进口 ${formatSharePct(item.importSharePct)}）</div>`,
          `<div>出口额：<b>${formatTooltipYi(item.exportUsd)}</b>（占全国出口 ${formatSharePct(item.exportSharePct)}）</div>`,
        ];
        if (dimension === "partners") {
          const bal = item.exportUsd - item.importUsd;
          const balLabel = bal > 0 ? "双边顺差" : bal < 0 ? "双边逆差" : "双边持平";
          lines.push(
            `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">${balLabel}：<b>${formatTooltipYi(Math.abs(bal))}</b></div>`,
          );
          if (item.topCategory) {
            lines.push(`<div>主要品类：${item.topCategory}</div>`);
          }
        }
        return lines.join("");
      },
    },
  };
}

export function buildCr3RankingItems(categories: readonly TradeCategoryStat[], flow: TradeFlow) {
  return categories
    .map((c) => {
      const conc = flow === "export" ? c.exportConcentration : c.importConcentration;
      const tops = flow === "export" ? c.topExportPartners : c.topImportPartners;
      const amountUsd = flow === "export" ? c.exportUsd : c.importUsd;
      return {
        name: c.category,
        tier: "医疗器械大类",
        cr3Raw: conc.cr3,
        cr3: conc.cr3 ?? 0,
        cr1: conc.cr1,
        cr5: conc.cr5,
        cr3Text: formatSharePct(conc.cr3),
        hhi: conc.hhi ?? "—",
        amountUsd,
        topPartnersList: tops,
        topPartners: tops.join("、") || "暂无数据",
      };
    })
    .filter((item) => item.cr3Raw !== null && item.amountUsd > 0)
    .sort((a, b) => b.cr3 - a.cr3)
    .slice(0, 11);
}

export function buildCr3ChartOption(
  t: ChartTheme,
  categories: readonly TradeCategoryStat[],
  flow: TradeFlow,
): ChartOption {
  const flowShort = flow === "export" ? "出口" : "进口";
  const flowLabel = flow === "export" ? "出口目的地" : "进口来源";
  const ranked = buildCr3RankingItems(categories, flow);
  if (ranked.length === 0) {
    return {
      ...baseOption(t, 1),
      ...statistaHorizontalBarOption(t, {
        categories: ["本期暂无有效数据"],
        values: [0],
        labels: ["0.0%"],
        max: 100,
        rightPadding: 64,
      }),
    };
  }

  const option = statistaHorizontalBarOption(t, {
    categories: ranked.map((i) => i.name),
    values: ranked.map((i) => Number(i.cr3.toFixed(1))),
    labels: ranked.map((i) => i.cr3Text),
    emphasizeIndex: ranked[0] && ranked[0].cr3 >= 70 ? 0 : undefined,
    highlightTopN: 3,
    max: 100,
    rightPadding: 64,
    referenceLine: { value: 70, label: "70% 高集中度预警线" },
  });

  return {
    ...option,
    xAxis: {
      ...valueAxis(t, { max: 100 }),
      axisLabel: {
        ...axisText(t),
        formatter: (val: number) => `${val}%`,
      },
    },
    tooltip: {
      ...baseOption(t, 1).tooltip,
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const first = list[0] as { dataIndex?: number } | undefined;
        const item = typeof first?.dataIndex === "number" ? ranked[first.dataIndex] : undefined;
        if (!item) return "";
        return [
          `<div style="font-weight:700;margin-bottom:4px;">${item.name}</div>`,
          `<div>前三位${flowLabel}占比：<b>${item.cr3Text}</b></div>`,
          `<div>前三位伙伴：<b>${item.topPartners}</b></div>`,
          `<div>首要伙伴占比：${formatSharePct(item.cr1)} · 前五占比：${formatSharePct(item.cr5)}</div>`,
          `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">本期该类${flowShort}额：<b>${formatTooltipYi(item.amountUsd)}</b></div>`,
        ].join("");
      },
    },
  };
}

/**
 * 首屏双条差额几何图（ECharts）：
 * - 出口额（深蓝）与进口额（天蓝）左对齐横向条，数标直接浮动在条内右端（极短条自动切条外右端），不显示同比；
 * - 较短条右侧堆叠虚线差额段补齐至较长条右端，直接标注贸易顺差/逆差，悬停浮动提示完整金额与构成。
 */
export function buildBilateralBalanceChartOption(
  t: ChartTheme,
  totals: TradeOverviewPublished["totals"],
  periodLabel: string,
): ChartOption {
  const expYi = usdToYiNumber(totals.exportUsd, 4);
  const impYi = usdToYiNumber(totals.importUsd, 4);
  const totYi = usdToYiNumber(totals.totalUsd, 4);
  const absBalYi = usdToYiNumber(Math.abs(totals.balanceUsd), 4);
  const maxLegYi = Math.max(expYi, impYi, 0.0001);
  const isSurplus = totals.balanceUsd > 0;
  const isDeficit = totals.balanceUsd < 0;

  const expText = `${formatBarYi(totals.exportUsd)} 亿美元`;
  const impText = `${formatBarYi(totals.importUsd)} 亿美元`;
  const balText = isSurplus
    ? `顺差 ${formatBarYi(Math.abs(totals.balanceUsd))} 亿美元（出口 − 进口）`
    : isDeficit
      ? `逆差 ${formatBarYi(Math.abs(totals.balanceUsd))} 亿美元（进口 − 出口）`
      : "进出口持平";

  const expShare = totYi > 0 ? ((expYi / totYi) * 100).toFixed(1) : "0.0";
  const impShare = totYi > 0 ? (100 - Number(expShare)).toFixed(1) : "0.0";

  const expInside = expYi / maxLegYi >= 0.28;
  const impInside = impYi / maxLegYi >= 0.28;
  const base = baseOption(t, 0);

  return {
    ...base,
    grid: {
      left: 60,
      right: 236,
      top: 8,
      bottom: 8,
      containLabel: false,
    },
    legend: { show: false },
    tooltip: {
      ...base.tooltip,
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: () => {
        const balRow = isSurplus
          ? `贸易顺差（出口 − 进口）：<b>${formatBarYi(Math.abs(totals.balanceUsd))} 亿美元</b>`
          : isDeficit
            ? `贸易逆差（进口 − 出口）：<b>${formatBarYi(Math.abs(totals.balanceUsd))} 亿美元</b>`
            : "贸易差额：<b>0.00 亿美元</b>";
        return [
          `<div style="font-weight:700;margin-bottom:4px;">${periodLabel}</div>`,
          `<div>出口额：<b>${expText}</b>（占总额 ${expShare}%）</div>`,
          `<div>进口额：<b>${impText}</b>（占总额 ${impShare}%）</div>`,
          `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">进出口总额（出口 + 进口）：<b>${formatBarYi(totals.totalUsd)} 亿美元</b></div>`,
          `<div>${balRow}</div>`,
        ].join("");
      },
    },
    xAxis: {
      type: "value",
      show: false,
      max: maxLegYi,
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: ["出口额", "进口额"],
      axisLine: { show: true, lineStyle: { color: t.borderStrong, width: 1 } },
      axisTick: { show: false },
      axisLabel: {
        color: t.ink,
        fontSize: 13,
        fontWeight: 600,
        fontFamily: t.fontFamily,
        margin: 12,
      },
    },
    series: [
      {
        name: "贸易额",
        type: "bar",
        stack: "trade-leg",
        barWidth: 26,
        data: [
          {
            value: expYi,
            itemStyle: { color: t.brandNavy, borderRadius: 0 },
            label: {
              show: true,
              position: expInside ? "insideRight" : "right",
              distance: 10,
              color: expInside ? t.surface : t.brandNavy,
              fontSize: 13,
              fontWeight: 700,
              fontFamily: t.fontFamily,
              formatter: () => expText,
            },
          },
          {
            value: impYi,
            itemStyle: { color: t.brandSky, borderRadius: 0 },
            label: {
              show: true,
              position: impInside ? "insideRight" : "right",
              distance: 10,
              color: impInside ? t.surface : t.brandSky,
              fontSize: 13,
              fontWeight: 700,
              fontFamily: t.fontFamily,
              formatter: () => impText,
            },
          },
        ],
      },
      {
        name: "贸易差额",
        type: "bar",
        stack: "trade-leg",
        barWidth: 26,
        data: [
          isDeficit
            ? {
                value: absBalYi,
                itemStyle: {
                  color: t.infoBg,
                  borderColor: t.brandNavy,
                  borderWidth: 1.5,
                  borderType: "dashed",
                  borderRadius: 0,
                },
                label: {
                  show: true,
                  position: "right",
                  distance: 10,
                  color: t.brandNavy,
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: t.fontFamily,
                  formatter: () => balText,
                },
              }
            : { value: 0, itemStyle: { opacity: 0 }, label: { show: false } },
          isSurplus
            ? {
                value: absBalYi,
                itemStyle: {
                  color: t.infoBg,
                  borderColor: t.brandNavy,
                  borderWidth: 1.5,
                  borderType: "dashed",
                  borderRadius: 0,
                },
                label: {
                  show: true,
                  position: "right",
                  distance: 10,
                  color: t.brandNavy,
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: t.fontFamily,
                  formatter: () => balText,
                },
              }
            : { value: 0, itemStyle: { opacity: 0 }, label: { show: false } },
        ],
      },
    ],
  };
}
