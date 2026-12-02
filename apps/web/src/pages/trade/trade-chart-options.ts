import {
  getTopStructureRankingByFlow,
  type TradeAnnualTrendPoint,
  type TradeCategoryStat,
  type TradeFlow,
  type TradeOverviewPublished,
  type TradeRankingDimension,
  type TradeSameWindowTrend,
} from "@mdes/shared";
import type { LineSeriesOption, ScatterSeriesOption } from "echarts/charts";
import type { ChartOption } from "@/lib/charts/echarts";
import {
  baseOption,
  categoryAxis,
  SERIES_SYMBOLS,
  statistaHorizontalBarOption,
  statistaTrendWithPartialOption,
  valueAxis,
  type ChartTheme,
} from "@/lib/charts/theme";
import { formatSharePct, formatUsdToYi, usdToYiNumber } from "@/lib/trade-format";

export type TrendGranularity = "annual" | "same-window" | "monthly";
export type StructureRankingDimension = TradeRankingDimension;

export function filterAnnualTrendByYearRange(
  points: readonly TradeAnnualTrendPoint[],
  startYear: number,
  endYear: number,
): TradeAnnualTrendPoint[] {
  const lo = Math.min(startYear, endYear);
  const hi = Math.max(startYear, endYear);
  return points.filter((p) => p.year >= lo && p.year <= hi);
}

export function hasUsableSameWindowTrend(
  snap: Pick<TradeOverviewPublished, "sameWindowTrend">,
): boolean {
  return Boolean(snap.sameWindowTrend && snap.sameWindowTrend.points.length >= 2);
}

/**
 * 完整自然年折线图：仅连接 isPartial === false 的完整自然年点，
 * 非完整当年彻底脱离折线（改在图表上方独立信息条展示），杜绝 12 月全年与年内累计直连造成的视觉断崖。
 */
export function buildAnnualTrendOption(
  t: ChartTheme,
  annualTrend: readonly TradeAnnualTrendPoint[],
  opts?: { startYear?: number; endYear?: number },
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

  return statistaTrendWithPartialOption(t, {
    periods: fullYears.map((p) => p.period),
    lastIsPartial: false,
    series: [
      {
        name: "出口额(亿美元)",
        values: fullYears.map((p) => usdToYiNumber(p.exportUsd, 4)),
        colorIndex: 0,
        showLabels: true,
      },
      {
        name: "进口额(亿美元)",
        values: fullYears.map((p) => usdToYiNumber(p.importUsd, 4)),
        colorIndex: 1,
        showLabels: false,
      },
      {
        name: "差额(亿美元)",
        values: fullYears.map((p) => usdToYiNumber(p.balanceUsd, 4)),
        colorIndex: 2,
        showLabels: false,
      },
    ],
  });
}

/**
 * 历年同期窗口趋势图：
 * - 完整覆盖目标窗口的年份用实线连接；
 * - 中间缺月年份（isPartial === true）在折线中置 null 断连，并以空心圆点单独标示，
 *   悬停提示显式列出「缺 YYYY-MM」，绝不伪造完整窗口值。
 */
export function buildSameWindowTrendOption(
  t: ChartTheme,
  sameWindow: TradeSameWindowTrend,
): ChartOption {
  const pts = sameWindow.points;
  if (pts.length === 0) {
    return {
      ...baseOption(t, 0),
      xAxis: categoryAxis(t, ["暂无同期数据"], { showAllLabels: true }),
      yAxis: valueAxis(t),
      series: [],
    };
  }

  const xLabels = pts.map((p) =>
    sameWindow.windowLabel.length <= 6 ? `${p.year}年${sameWindow.windowLabel}` : `${p.year}年`,
  );
  const hasAnyPartial = pts.some((p) => p.isPartial);

  const metrics: readonly {
    name: string;
    colorIndex: number;
    showLabels: boolean;
    getVal: (p: TradeSameWindowTrend["points"][number]) => number;
  }[] = [
    {
      name: "出口额(亿美元)",
      colorIndex: 0,
      showLabels: true,
      getVal: (p) => usdToYiNumber(p.exportUsd, 4),
    },
    {
      name: "进口额(亿美元)",
      colorIndex: 1,
      showLabels: false,
      getVal: (p) => usdToYiNumber(p.importUsd, 4),
    },
    {
      name: "差额(亿美元)",
      colorIndex: 2,
      showLabels: false,
      getVal: (p) => usdToYiNumber(p.balanceUsd, 4),
    },
  ];

  const builtSeries: Array<LineSeriesOption | ScatterSeriesOption> = [];

  metrics.forEach((m, idx) => {
    const color = t.series[m.colorIndex % t.series.length];
    const symbol = SERIES_SYMBOLS[idx % SERIES_SYMBOLS.length];

    builtSeries.push({
      name: m.name,
      type: "line",
      connectNulls: false,
      symbol,
      symbolSize: 7,
      data: pts.map((p) => (p.isPartial ? null : m.getVal(p))),
      itemStyle: { color },
      lineStyle: { width: 2.5, color, type: "solid" },
      label: m.showLabels
        ? {
            show: true,
            position: "top",
            distance: 6,
            color: t.ink,
            fontSize: 12,
            fontWeight: 600,
            fontFamily: t.fontFamily,
            formatter: (param) => {
              if (typeof param.value !== "number") return "";
              return param.value.toLocaleString("zh-CN");
            },
          }
        : undefined,
      labelLayout: { hideOverlap: true },
    });

    if (hasAnyPartial) {
      builtSeries.push({
        name: m.name,
        type: "scatter",
        symbol: "emptyCircle",
        symbolSize: 9,
        data: pts.map((p) => (p.isPartial ? m.getVal(p) : null)),
        itemStyle: {
          color: t.surface,
          borderColor: color,
          borderWidth: 2,
        },
        label: m.showLabels
          ? {
              show: true,
              position: "top",
              distance: 6,
              color: t.muted,
              fontSize: 12,
              fontWeight: 600,
              fontFamily: t.fontFamily,
              formatter: (param) => {
                if (typeof param.value !== "number") return "";
                return `${param.value.toLocaleString("zh-CN")}(缺月)`;
              },
            }
          : undefined,
        labelLayout: { hideOverlap: true },
      });
    }
  });

  const base = baseOption(t, metrics.length);
  return {
    ...base,
    grid: { left: 8, right: 28, top: 52, bottom: 8, containLabel: true },
    legend: {
      ...base.legend,
      show: true,
      data: metrics.map((m) => m.name),
    },
    tooltip: {
      ...base.tooltip,
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        if (list.length === 0) return "";
        const first = list[0] as { dataIndex?: number; axisValueLabel?: string };
        const dataIndex = typeof first.dataIndex === "number" ? first.dataIndex : -1;
        const pt = dataIndex >= 0 ? pts[dataIndex] : undefined;
        const title = pt
          ? `${pt.year}年${sameWindow.windowLabel}${pt.isPartial ? "（缺月非完整窗口）" : ""}`
          : String(first.axisValueLabel ?? "");
        const lines = [title];
        const seen = new Set<string>();
        for (const item of list as { seriesName?: string; value?: unknown; marker?: string }[]) {
          const name = item.seriesName ?? "";
          if (item.value === null || item.value === undefined || seen.has(name)) continue;
          seen.add(name);
          const formatted =
            typeof item.value === "number" ? item.value.toLocaleString("zh-CN") : String(item.value);
          lines.push(`${item.marker ?? ""} ${name}：<b>${formatted}</b>`);
        }
        if (pt?.isPartial && pt.missingMonths.length > 0) {
          const missingText = pt.missingMonths.map((mm) => `${pt.year}-${mm}`).join("、");
          lines.push(`缺月提示：缺 ${missingText}（同比留空）`);
        } else if (pt && !pt.isPartial && pt.totalYoyPct !== null) {
          const yoySign = pt.totalYoyPct >= 0 ? "+" : "";
          lines.push(`总额同期同比：${yoySign}${pt.totalYoyPct.toFixed(1)}%`);
        }
        return lines.join("<br/>");
      },
    },
    xAxis: categoryAxis(t, xLabels, { showAllLabels: true }),
    yAxis: valueAxis(t, { scale: false }),
    series: builtSeries,
  };
}

/**
 * 期内月度走势图（选中单月 YYYY-MM 时，snap.trend 返回当年 1 月至所选月已发布月份）。
 */
export function buildMonthlyTrendOption(
  t: ChartTheme,
  snap: TradeOverviewPublished,
): ChartOption {
  const pts =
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
  return statistaTrendWithPartialOption(t, {
    periods: pts.map((p) => p.period),
    lastIsPartial: false,
    series: [
      {
        name: "出口额(亿美元)",
        values: pts.map((p) => usdToYiNumber(p.exportUsd, 4)),
        colorIndex: 0,
        showLabels: pts.length <= 6,
      },
      {
        name: "进口额(亿美元)",
        values: pts.map((p) => usdToYiNumber(p.importUsd, 4)),
        colorIndex: 1,
        showLabels: false,
      },
      {
        name: "差额(亿美元)",
        values: pts.map((p) => usdToYiNumber(p.balanceUsd, 4)),
        colorIndex: 2,
        showLabels: pts.length <= 6,
      },
    ],
  });
}

export function buildTrendChartOption(
  t: ChartTheme,
  snap: TradeOverviewPublished,
  opts: {
    trendMode: TrendGranularity;
    startYear?: number;
    endYear?: number;
  },
): ChartOption {
  if (opts.trendMode === "same-window" && hasUsableSameWindowTrend(snap)) {
    return buildSameWindowTrendOption(t, snap.sameWindowTrend!);
  }

  if (opts.trendMode === "annual") {
    const ranged =
      opts.startYear !== undefined && opts.endYear !== undefined
        ? filterAnnualTrendByYearRange(snap.annualTrend ?? [], opts.startYear, opts.endYear)
        : (snap.annualTrend ?? []);
    if (ranged.some((p) => !p.isPartial)) {
      return buildAnnualTrendOption(t, ranged);
    }
  }

  return buildMonthlyTrendOption(t, snap);
}

/**
 * 11 大类降序横向条形图（取代环形饼图，彻底消除中文长类目标签重叠）。
 */
export function buildCategoryShareBarOption(
  t: ChartTheme,
  categories: readonly TradeCategoryStat[],
  flow: TradeFlow,
  totalUsd?: number,
): ChartOption {
  const positive = [...categories]
    .map((c) => ({
      name: c.category,
      order: c.order,
      usd: flow === "export" ? c.exportUsd : c.importUsd,
    }))
    .filter((c) => c.usd > 0)
    .sort((a, b) => (b.usd !== a.usd ? b.usd - a.usd : a.order - b.order));

  if (positive.length === 0) {
    return {
      ...baseOption(t, 1),
      ...statistaHorizontalBarOption(t, {
        categories: ["暂无数据"],
        values: [0],
        labels: ["0.0000 亿 (0.0%)"],
        rightPadding: 136,
      }),
    };
  }

  const denom =
    typeof totalUsd === "number" && totalUsd > 0
      ? totalUsd
      : positive.reduce((sum, item) => sum + item.usd, 0);

  return statistaHorizontalBarOption(t, {
    categories: positive.map((item) => item.name),
    values: positive.map((item) => usdToYiNumber(item.usd, 4)),
    labels: positive.map((item) => {
      const share = denom > 0 ? (item.usd / denom) * 100 : null;
      return `${formatUsdToYi(item.usd, 4)} 亿 (${formatSharePct(share)})`;
    }),
    highlightTopN: 3,
    rightPadding: 136,
  });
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
        categories: ["暂无记录"],
        values: [0],
        labels: ["0.0000 亿"],
        rightPadding: 96,
      }),
    };
  }

  return statistaHorizontalBarOption(t, {
    categories: top.map((i) => i.name),
    values: top.map((i) => usdToYiNumber(i.selectedUsd, 4)),
    labels: top.map((i) => `${formatUsdToYi(i.selectedUsd, 4)} 亿 (${formatSharePct(i.selectedSharePct)})`),
    highlightTopN: 3,
    rightPadding: 132,
  });
}

export function buildCr3RankingItems(categories: readonly TradeCategoryStat[], flow: TradeFlow) {
  return categories
    .map((c) => {
      const conc = flow === "export" ? c.exportConcentration : c.importConcentration;
      const tops = flow === "export" ? c.topExportPartners : c.topImportPartners;
      return {
        name: c.category,
        tier: "一级类别",
        cr3: conc.cr3 ?? 0,
        cr3Text: formatSharePct(conc.cr3),
        hhi: conc.hhi ?? "暂无数据",
        topPartners: tops.join(" / ") || "暂无数据",
      };
    })
    .sort((a, b) => b.cr3 - a.cr3)
    .slice(0, 11);
}

export function buildCr3ChartOption(
  t: ChartTheme,
  categories: readonly TradeCategoryStat[],
  flow: TradeFlow,
): ChartOption {
  const ranked = buildCr3RankingItems(categories, flow);
  const items = ranked.length > 0 ? ranked : [{ name: "暂无分类", cr3: 0, cr3Text: "0.0%" }];
  return statistaHorizontalBarOption(t, {
    categories: items.map((i) => i.name),
    values: items.map((i) => Number(i.cr3.toFixed(1))),
    labels: items.map((i) => i.cr3Text),
    emphasizeIndex: 0,
    highlightTopN: 3,
    max: 100,
    rightPadding: 76,
    referenceLine: { value: 70, label: "70% 高集中度线" },
  });
}
