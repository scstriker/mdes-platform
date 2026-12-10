import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { IconArrowRight } from "@tabler/icons-react";
import {
  extractProductImageFromDocs,
  REG_SEED_SOURCE_DOCS,
  type RegSourceDocument,
  type RegSpecialReviewListItem,
  type RegSummaryResponse,
  type TradeOverviewPublished,
  type TradeTrendPoint,
} from "@mdes/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { formatYi2 } from "@/content/issue";
import type { ChartOption } from "@/lib/charts/echarts";
import { LazyChart } from "@/lib/charts/lazy-chart";
import {
  baseOption,
  categoryAxis,
  SERIES_SYMBOLS,
  valueAxis,
  type ChartTheme,
} from "@/lib/charts/theme";
import { formatTradePeriodLabel, usdToYiNumber } from "@/lib/trade-format";
import { formatCompactProductTitle } from "@/pages/registrations/reg-briefing";
import { cn } from "@/lib/utils";

type ClusterKey =
  | "registration"
  | "product"
  | "enterprise"
  | "policy"
  | "ip-standard"
  | "trade";

type ClusterMeta = {
  key: ClusterKey;
  label: string;
  statusLabel: string;
  live: boolean;
  v3Range: string;
  plannedDesc: string;
  directoryHref: string;
  directoryLabel: string;
};

const CLUSTER_TABS: readonly ClusterMeta[] = [
  {
    key: "registration",
    label: "一、注册准入",
    statusLabel: "已上线",
    live: true,
    v3Range: "V3.0 指标 01–04",
    plannedDesc: "覆盖常规第三类医疗器械注册、创新特别审查与优先审批全阶段进展及审评报告解析。",
    directoryHref: "/regulation/registrations",
    directoryLabel: "进入注册准入工作台",
  },
  {
    key: "product",
    label: "二、产品",
    statusLabel: "正在建设",
    live: false,
    v3Range: "V3.0 指标 05–08",
    plannedDesc: "规划覆盖医疗器械唯一标识（UDI）规格型号明细、产品技术档案、政府招采成交与大型设备配置装机监测。",
    directoryHref: "/products",
    directoryLabel: "查看产品基础目录",
  },
  {
    key: "enterprise",
    label: "三、企业机构",
    statusLabel: "正在建设",
    live: false,
    v3Range: "V3.0 指标 09–22",
    plannedDesc: "规划覆盖生产经营企业名录、单项冠军与上市企业年报分析，以及检验检测、临床试验与创新平台机构监测。",
    directoryHref: "/enterprises",
    directoryLabel: "查看企业基础目录",
  },
  {
    key: "policy",
    label: "四、政策监管",
    statusLabel: "正在建设",
    live: false,
    v3Range: "V3.0 指标 23–32",
    plannedDesc: "规划覆盖国家与地方产业政策条款、注册审查指导原则、科技专项及监管统计年报的系统化监测。",
    directoryHref: "/policies",
    directoryLabel: "查看产业政策目录",
  },
  {
    key: "ip-standard",
    label: "五、知识产权",
    statusLabel: "正在建设",
    live: false,
    v3Range: "V3.0 指标 35–37",
    plannedDesc: "规划覆盖医疗器械发明专利、临床科研文献与国家标准、行业标准条款及替代关系监测。",
    directoryHref: "/standards",
    directoryLabel: "查看技术标准目录",
  },
  {
    key: "trade",
    label: "六、进出口贸易",
    statusLabel: "已上线",
    live: true,
    v3Range: "V3.0 指标 38",
    plannedDesc: "覆盖中国海关 164 项 8 位医疗器械税号月度与年度进出口规模、品类结构、贸易伙伴及来源集中度。",
    directoryHref: "/trade",
    directoryLabel: "进入进出口贸易工作台",
  },
];

type RegChannelKey = "regular" | "innovation" | "priority";

const REG_CHANNEL_ROWS: readonly { key: RegChannelKey; label: string }[] = [
  { key: "regular", label: "常规注册" },
  { key: "innovation", label: "创新审批" },
  { key: "priority", label: "优先审批" },
];

const CHANNEL_FEATURED_IDS: Record<RegChannelKey, readonly string[]> = {
  regular: [
    "regular:国械注准20213060700",
    "regular:国械注准20223061798",
    "regular:国械注准20253220056",
  ],
  innovation: [
    "innov:2022-CQZ2200057",
    "innov:2026-CQZ2600324",
    "innov:2022-toumai-mt1000",
  ],
  priority: [
    "priority:CQZ2502370",
    "priority:CQZ2400150",
    "priority:CQZ2301813",
  ],
};

const SEED_DOC_MAP = new Map<string, RegSourceDocument>(
  REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]),
);

const MUNICIPALITY_SET = new Set(["北京", "天津", "上海", "重庆"]);
const AUTONOMOUS_REGION_MAP: Record<string, string> = {
  内蒙古: "内蒙古自治区",
  广西: "广西壮族自治区",
  西藏: "西藏自治区",
  宁夏: "宁夏回族自治区",
  新疆: "新疆维吾尔自治区",
};

function formatOfficialRegionName(region: string): string {
  const trimmed = region.trim();
  if (!trimmed || trimmed.startsWith("进口")) return trimmed;
  if (trimmed.endsWith("省") || trimmed.endsWith("市") || trimmed.endsWith("区")) return trimmed;
  if (MUNICIPALITY_SET.has(trimmed)) return `${trimmed}市`;
  if (AUTONOMOUS_REGION_MAP[trimmed]) return AUTONOMOUS_REGION_MAP[trimmed]!;
  return `${trimmed}省`;
}

function formatMonthAxisLabel(period: string): string {
  const m = /^\d{4}-(\d{2})$/.exec(period.trim());
  if (!m) return period;
  return `${Number(m[1])}月`;
}

function buildCurrentYearMonthlyPoints(snap: TradeOverviewPublished | null): TradeTrendPoint[] {
  if (!snap) return [];
  const completeTrend = snap.trend
    .filter((p) => !p.isPartial)
    .slice()
    .sort((a, b) => a.period.localeCompare(b.period));
  if (completeTrend.length > 0) return completeTrend;
  if (
    snap.coverage.coveredMonths >= snap.coverage.expectedMonths &&
    /^\d{4}-\d{2}$/.test(snap.period)
  ) {
    return [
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
  }
  return [];
}

function buildCurrentYearLineOption(
  t: ChartTheme,
  points: readonly TradeTrendPoint[],
): ChartOption {
  const labels = points.map((p) => formatMonthAxisLabel(p.period));
  const exportsYi = points.map((p) => usdToYiNumber(p.exportUsd, 2));
  const importsYi = points.map((p) => usdToYiNumber(p.importUsd, 2));

  return {
    ...baseOption(t, 2),
    grid: { top: 36, right: 20, bottom: 26, left: 44 },
    tooltip: {
      ...baseOption(t, 2).tooltip,
      trigger: "axis",
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const first = list[0] as { dataIndex?: number } | undefined;
        const pt = typeof first?.dataIndex === "number" ? points[first.dataIndex] : undefined;
        if (!pt) return "";
        const totalUsd = pt.exportUsd + pt.importUsd;
        const balText =
          pt.balanceUsd >= 0
            ? `顺差 ${formatYi2(pt.balanceUsd)} 亿美元`
            : `逆差 ${formatYi2(Math.abs(pt.balanceUsd))} 亿美元`;
        return [
          `<div style="font-weight:700;margin-bottom:4px;">${formatTradePeriodLabel(pt.period)}</div>`,
          `<div>出口额：<b>${formatYi2(pt.exportUsd)} 亿美元</b></div>`,
          `<div>进口额：<b>${formatYi2(pt.importUsd)} 亿美元</b></div>`,
          `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${t.border};">进出口总额：<b>${formatYi2(totalUsd)} 亿美元</b>（${balText}）</div>`,
        ].join("");
      },
    },
    xAxis: categoryAxis(t, labels, { showAllLabels: true }),
    yAxis: valueAxis(t, { scale: true }),
    series: [
      {
        type: "line",
        name: "出口额",
        data: exportsYi,
        symbol: SERIES_SYMBOLS[0],
        symbolSize: 7,
        lineStyle: { width: 2, color: t.series[0] },
        itemStyle: { color: t.series[0] },
        label: {
          show: true,
          position: "top",
          color: t.ink,
          fontSize: 12,
          formatter: (p) => Number(p.value).toFixed(1),
        },
      },
      {
        type: "line",
        name: "进口额",
        data: importsYi,
        symbol: SERIES_SYMBOLS[1],
        symbolSize: 7,
        lineStyle: { width: 2, color: t.series[1] },
        itemStyle: { color: t.series[1] },
        label: {
          show: true,
          position: "bottom",
          color: t.muted,
          fontSize: 12,
          formatter: (p) => Number(p.value).toFixed(1),
        },
      },
    ],
  };
}

export type ClusterShowcaseProps = {
  tradeSnap: TradeOverviewPublished | null;
  tradeLoading: boolean;
  regSummary: RegSummaryResponse;
  regItems: readonly RegSpecialReviewListItem[];
};

/**
 * 首页第 2 段：V3.0 六大一级指标簇联动实景橱窗（零大字 KPI 卡片，严格 7:5 纵轴对齐）。
 * - 顶部单行六大指标簇切换条（默认选中「六、进出口贸易」）；
 * - 进出口贸易（左 7 列本年度月度真实折线图 ｜ 右 5 列一段平实政务公报话）；
 * - 注册准入（左 7 列三通道对照三线表 + 3 款核验获批装备实拍图 ｜ 右 5 列一段平实政务公报话）；
 * - 其余 4 个指标簇诚实呈现「正在建设」状态，绝不编造占位数据。
 */
export function ClusterShowcase({
  tradeSnap,
  tradeLoading,
  regSummary,
  regItems,
}: ClusterShowcaseProps) {
  const [activeCluster, setActiveCluster] = useState<ClusterKey>("trade");
  const [activeRegChannel, setActiveRegChannel] = useState<RegChannelKey>("innovation");

  const activeMeta =
    CLUSTER_TABS.find((t) => t.key === activeCluster) ?? CLUSTER_TABS[CLUSTER_TABS.length - 1]!;

  const monthlyPoints = useMemo(() => buildCurrentYearMonthlyPoints(tradeSnap), [tradeSnap]);

  const monthlyChartOption = useCallback(
    (t: ChartTheme) => buildCurrentYearLineOption(t, monthlyPoints),
    [monthlyPoints],
  );

  const tradeDerived = useMemo(() => {
    if (!tradeSnap) return null;
    const parsedMonths = monthlyPoints
      .map((p) => {
        const m = /^(\d{4})-(\d{2})$/.exec(p.period.trim());
        return m ? { year: m[1]!, month: Number(m[2]!), period: p.period } : null;
      })
      .filter((x): x is { year: string; month: number; period: string } => x !== null);

    let monthRangeTitle: string;
    let ytdSummaryPrefix: string;

    if (parsedMonths.length <= 1) {
      const singleLabel = formatTradePeriodLabel(parsedMonths[0]?.period ?? tradeSnap.period);
      monthRangeTitle = `${singleLabel}医疗器械进出口规模`;
      ytdSummaryPrefix = singleLabel;
    } else {
      const yearStr = parsedMonths[0]!.year;
      const allSameYear = parsedMonths.every((m) => m.year === yearStr);
      if (allSameYear) {
        const months = parsedMonths.map((m) => m.month);
        const startMonth = months[0]!;
        const endMonth = months[months.length - 1]!;
        const isContinuous = months.every((m, idx) => idx === 0 || m === months[idx - 1]! + 1);
        const isContinuousFromJan = isContinuous && startMonth === 1;

        if (isContinuousFromJan) {
          monthRangeTitle = `${yearStr} 年 1—${endMonth} 月医疗器械月度进出口走势`;
          ytdSummaryPrefix = `${yearStr} 年 1—${endMonth} 月累计`;
        } else if (isContinuous) {
          monthRangeTitle = `${yearStr} 年 ${startMonth}—${endMonth} 月医疗器械月度进出口走势`;
          ytdSummaryPrefix = `${yearStr} 年 ${startMonth}—${endMonth} 月合计`;
        } else {
          const monthListText = months.join("、");
          monthRangeTitle = `${yearStr} 年 ${monthListText} 月医疗器械进出口走势`;
          ytdSummaryPrefix = `${yearStr} 年 ${monthListText} 月合计`;
        }
      } else {
        const periodListText = parsedMonths.map((p) => formatTradePeriodLabel(p.period)).join("、");
        monthRangeTitle = `${periodListText}医疗器械进出口走势`;
        ytdSummaryPrefix = `${periodListText}合计`;
      }
    }

    const ytdExportUsd = monthlyPoints.reduce((acc, p) => acc + p.exportUsd, 0);
    const ytdImportUsd = monthlyPoints.reduce((acc, p) => acc + p.importUsd, 0);
    const ytdTotalUsd = ytdExportUsd + ytdImportUsd;
    const ytdBalanceUsd = ytdExportUsd - ytdImportUsd;

    const fullYears = (tradeSnap.annualTrend ?? []).filter((p) => !p.isPartial);
    const latestFullYear = fullYears[fullYears.length - 1] ?? null;

    const sortedCats = [...tradeSnap.categories].sort(
      (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
    );
    const topCat = sortedCats[0] ?? null;
    const sortedPartners = [...tradeSnap.partners].sort(
      (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
    );
    const topPartner = sortedPartners[0] ?? null;

    return {
      monthRangeTitle,
      ytdSummaryPrefix,
      ytdExportUsd,
      ytdImportUsd,
      ytdTotalUsd,
      ytdBalanceUsd,
      latestFullYear,
      topCat,
      topPartner,
      periodLabel: formatTradePeriodLabel(tradeSnap.period),
    };
  }, [monthlyPoints, tradeSnap]);

  const regDerived = useMemo(() => {
    const regAll = regSummary.all;
    const regTotal = regAll.total;
    const regApproved = regAll.by_stage.approved;
    const regUnderReview = regAll.by_stage.under_review;
    const regPublicized = regAll.by_stage.publicized;
    const regInTransit = regUnderReview + regPublicized;
    const reportTotal = regAll.with_review_report;
    const firmCount = regAll.unique_applicants;
    const domesticCount = regAll.domestic_count;
    const importCount = regAll.import_count;

    const topCats = [...regAll.by_category]
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, "zh-CN"))
      .slice(0, 2);
    const domesticRegions = [...regAll.by_region]
      .filter((r) => !r.region.startsWith("进口"))
      .sort((a, b) => b.total - a.total || a.region.localeCompare(b.region, "zh-CN"))
      .slice(0, 3);

    const featuredByChannel: Record<
      RegChannelKey,
      Array<{
        id: string;
        title: string;
        channelType: RegSpecialReviewListItem["channel_type"];
        imageUrl: string;
        imageAlt: string;
        href: string;
      }>
    > = {
      regular: [],
      innovation: [],
      priority: [],
    };

    for (const chKey of ["regular", "innovation", "priority"] as const) {
      featuredByChannel[chKey] = CHANNEL_FEATURED_IDS[chKey]
        .map((targetId) => {
          const item = regItems.find((r) => r.id === targetId);
          if (!item) return null;
          const primaryDoc = SEED_DOC_MAP.get(item.primary_doc_id);
          const reportDoc = item.review_report_doc_id
            ? SEED_DOC_MAP.get(item.review_report_doc_id)
            : null;
          const img = extractProductImageFromDocs(item.id, primaryDoc, reportDoc);
          if (!img) return null;
          return {
            id: item.id,
            title: formatCompactProductTitle(item),
            channelType: item.channel_type,
            imageUrl: img.url,
            imageAlt: img.caption || item.product_name,
            href: `/regulation/registrations?tab=${item.channel_type}&id=${encodeURIComponent(item.id)}`,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    }

    return {
      regTotal,
      regApproved,
      regUnderReview,
      regPublicized,
      regInTransit,
      reportTotal,
      firmCount,
      topCats,
      domesticRegions,
      domesticCount,
      importCount,
      featuredByChannel,
    };
  }, [regItems, regSummary]);

  return (
    <section aria-label="核心指标簇监测" className="bg-surface">
      <div className="mx-auto w-full max-w-content px-4 md:px-8">
        <div className="border-t-2 border-t-brand-navy border-b border-border">
          {/* 顶部单行 V3.0 六大一级指标簇切换条 */}
          <div
            role="tablist"
            aria-label="指标簇切换"
            className="grid grid-cols-2 border-b border-border bg-surface-sunken sm:grid-cols-3 lg:grid-cols-6"
          >
            {CLUSTER_TABS.map((tab, idx) => {
              const selected = tab.key === activeCluster;
              return (
                <button
                  key={tab.key}
                  id={`home-cluster-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`home-cluster-panel-${tab.key}`}
                  onClick={() => setActiveCluster(tab.key)}
                  className={cn(
                    "flex min-w-0 cursor-pointer flex-col items-start gap-0.5 border-b-2 px-3.5 py-2.5 text-left transition-colors duration-150 focus-ring-inset",
                    idx < CLUSTER_TABS.length - 1 && "lg:border-r lg:border-r-border",
                    idx % 2 === 0 && "max-sm:border-r max-sm:border-r-border",
                    idx % 3 !== 2 && "sm:max-lg:border-r sm:max-lg:border-r-border",
                    idx < 4 && "max-sm:border-b-border",
                    idx < 3 && "sm:max-lg:border-b-border",
                    selected
                      ? "border-b-brand-navy bg-surface text-brand-navy"
                      : "border-b-transparent bg-transparent text-ink hover:bg-surface",
                  )}
                >
                  <span className="flex w-full items-center gap-1.5 body-sm font-semibold">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0",
                        tab.live ? "bg-brand-navy" : "bg-border-strong",
                      )}
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  <span className="truncate caption text-ink-muted">{tab.statusLabel}</span>
                </button>
              );
            })}
          </div>

          {/* 视窗面板：进出口贸易（默认） */}
          {activeCluster === "trade" && (
            <div
              id="home-cluster-panel-trade"
              role="tabpanel"
              aria-labelledby="home-cluster-tab-trade"
              className="grid gap-7 py-5 lg:grid-cols-12 lg:gap-11"
            >
              {/* 左 7 列：本年度月度进出口真实折线图 */}
              <div className="flex min-w-0 flex-col justify-between border border-border bg-surface-sunken px-4 pt-3.5 pb-2.5 lg:col-span-7">
                {tradeLoading ? (
                  <div className="grid gap-3 py-2" aria-busy="true" aria-label="正在加载进出口月度走势图">
                    <Skeleton className="h-5 w-64" />
                    <Skeleton className="h-56 w-full" />
                  </div>
                ) : tradeDerived && monthlyPoints.length > 0 ? (
                  <>
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="min-w-0 truncate body-sm font-semibold text-brand-navy">
                        {tradeDerived.monthRangeTitle}
                      </h2>
                      <span className="shrink-0 whitespace-nowrap caption text-ink-muted">
                        单位：亿美元
                      </span>
                    </div>
                    <LazyChart
                      key={`home-trade-monthly-${tradeSnap?.period ?? "none"}`}
                      option={monthlyChartOption}
                      ariaLabel={`${tradeDerived.monthRangeTitle}出口额与进口额折线图`}
                      height={224}
                    />
                    <p className="caption text-ink-muted">
                      数据来源：中国海关医疗器械税号统计
                    </p>
                  </>
                ) : (
                  <div className="flex min-h-56 flex-col items-center justify-center gap-2 px-4 text-center">
                    <p className="body-sm font-semibold text-brand-navy">
                      尚未导入中国海关月度实采快照
                    </p>
                    <p className="caption text-ink-muted">
                      导入并发布海关月度原件后，此处将自动呈现本年度月度进出口走势折线图。
                    </p>
                  </div>
                )}
              </div>

              {/* 右 5 列：一段平实客观的政务统计公报话 + 直达入口 */}
              <div className="flex min-w-0 flex-col justify-between gap-5 py-1 lg:col-span-5">
                <div className="grid gap-3">
                  <h2 className="title-nav text-brand-navy">医疗器械进出口贸易监测</h2>
                  {tradeLoading ? (
                    <div className="grid gap-2" aria-busy="true">
                      <Skeleton className="h-5 w-full" />
                      <Skeleton className="h-5 w-full" />
                      <Skeleton className="h-5 w-4/5" />
                    </div>
                  ) : tradeDerived && tradeSnap ? (
                    <p className="body leading-7 text-ink tabular-nums">
                      依据中国海关医疗器械税号统计，{tradeDerived.ytdSummaryPrefix}进出口总额{" "}
                      <strong className="font-semibold text-ink">
                        {formatYi2(tradeDerived.ytdTotalUsd)}
                      </strong>{" "}
                      亿美元，其中出口{" "}
                      <strong className="font-semibold text-ink">
                        {formatYi2(tradeDerived.ytdExportUsd)}
                      </strong>{" "}
                      亿美元、进口{" "}
                      <strong className="font-semibold text-ink">
                        {formatYi2(tradeDerived.ytdImportUsd)}
                      </strong>{" "}
                      亿美元，
                      {tradeDerived.ytdBalanceUsd >= 0
                        ? `实现贸易顺差 ${formatYi2(tradeDerived.ytdBalanceUsd)} 亿美元。`
                        : `出现贸易逆差 ${formatYi2(Math.abs(tradeDerived.ytdBalanceUsd))} 亿美元。`}
                      其中，{tradeDerived.periodLabel}单月进出口{" "}
                      <strong className="font-semibold text-ink">
                        {formatYi2(tradeSnap.totals.totalUsd)}
                      </strong>{" "}
                      亿美元（出口 {formatYi2(tradeSnap.totals.exportUsd)} 亿美元、进口{" "}
                      {formatYi2(tradeSnap.totals.importUsd)} 亿美元）
                      {tradeDerived.topCat
                        ? `，${tradeDerived.topCat.category}${/[A-Za-z0-9]$/.test(tradeDerived.topCat.category) ? " " : ""}规模居各大类首位`
                        : ""}
                      {tradeDerived.topPartner
                        ? `，${tradeDerived.topPartner.partnerName}为主要双边贸易伙伴`
                        : ""}
                      。
                      {tradeDerived.latestFullYear
                        ? `从最近完整年度看，${tradeDerived.latestFullYear.year} 年全年进出口总额为 ${formatYi2(tradeDerived.latestFullYear.totalUsd)} 亿美元。`
                        : ""}
                    </p>
                  ) : (
                    <p className="body leading-7 text-ink-muted">
                      本栏目直连中国海关 164 项 8 位医疗器械税号月度实采发布库，支持按年度、季度与月度核查进出口规模、大类结构、贸易伙伴、国内省市及来源集中度。
                    </p>
                  )}
                </div>

                <div>
                  <Link
                    to="/trade"
                    className="inline-flex items-center gap-1 body text-link transition-colors duration-150 hover:underline focus-ring"
                  >
                    进入进出口贸易工作台
                    <IconArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* 视窗面板：注册准入 */}
          {activeCluster === "registration" && (
            <div
              id="home-cluster-panel-registration"
              role="tabpanel"
              aria-labelledby="home-cluster-tab-registration"
              className="grid gap-7 py-5 lg:grid-cols-12 lg:gap-11"
            >
              {/* 左 7 列：顶部单行 3 通道分段切换条 + 下方纯白底无外框大幅实拍图（纵向 80%+ 空间给图片） */}
              <div className="flex min-w-0 flex-col justify-between gap-4 lg:col-span-7">
                <div
                  role="group"
                  aria-label="审批通道已批准上市品种切换"
                  className="grid grid-cols-3 border border-border bg-surface"
                >
                  {REG_CHANNEL_ROWS.map((row, idx) => {
                    const isSelected = activeRegChannel === row.key;
                    const approvedCount = regSummary[row.key].by_stage.approved;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setActiveRegChannel(row.key)}
                        className={cn(
                          "flex h-9 cursor-pointer items-center justify-center gap-1.5 px-2 body-sm transition-colors duration-150 focus-ring-inset",
                          idx < REG_CHANNEL_ROWS.length - 1 && "border-r border-border",
                          isSelected
                            ? "bg-brand-navy font-semibold text-on-banner"
                            : "bg-surface text-ink hover:bg-surface-sunken hover:text-brand-navy",
                        )}
                      >
                        <span className="truncate">{row.label}</span>
                        <span
                          className={cn(
                            "shrink-0 tabular-nums",
                            isSelected ? "text-on-banner" : "font-semibold text-brand-navy",
                          )}
                        >
                          {approvedCount}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 caption",
                            isSelected ? "text-on-banner-muted" : "text-ink-muted",
                          )}
                        >
                          个
                        </span>
                      </button>
                    );
                  })}
                </div>

                {regDerived.featuredByChannel[activeRegChannel].length > 0 && (
                  <div
                    key={activeRegChannel}
                    aria-label="代表获批装备实拍图"
                    className="grid grid-cols-1 gap-4 pt-1 animate-panel-reveal sm:grid-cols-3"
                  >
                    {regDerived.featuredByChannel[activeRegChannel].map((dev) => (
                      <Link
                        key={dev.id}
                        to={dev.href}
                        title={dev.title}
                        className="group flex min-w-0 flex-col items-center gap-2 text-center transition-colors duration-150 focus-ring"
                      >
                        <div className="flex h-44 w-full items-center justify-center overflow-hidden bg-surface px-1">
                          <img
                            src={dev.imageUrl}
                            alt={dev.imageAlt}
                            className="max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-105"
                          />
                        </div>
                        <span className="w-full truncate body-sm text-ink transition-colors duration-150 group-hover:text-brand-navy">
                          {dev.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* 右 5 列：一段平实客观的政务统计公报话 + 直达入口 */}
              <div className="flex min-w-0 flex-col justify-between gap-5 py-1 lg:col-span-5">
                <div className="grid gap-3">
                  <h2 className="title-nav text-brand-navy">医疗器械注册准入监测</h2>
                  <p className="body leading-7 text-ink tabular-nums">
                    监测名录共统计国家药监局常规注册、创新特别审查与优先审批三通道核验样本{" "}
                    <strong className="font-semibold text-ink">{regDerived.regTotal}</strong> 项，其中已批准上市{" "}
                    <strong className="font-semibold text-ink">{regDerived.regApproved}</strong> 个、特殊通道在途{" "}
                    <strong className="font-semibold text-ink">{regDerived.regInTransit}</strong> 项（审评中{" "}
                    {regDerived.regUnderReview} 项、公示中 {regDerived.regPublicized} 项），公开《产品技术审评报告》{" "}
                    {regDerived.reportTotal} 份，进入审评程序与正式批准上市严格分列统计。样本涉及境内外{" "}
                    {regDerived.firmCount} 家企业（境内 {regDerived.domesticCount} 项、进口{" "}
                    {regDerived.importCount} 项）
                    {regDerived.topCats.length >= 2
                      ? `，按技术领域以${regDerived.topCats[0]!.category}与${regDerived.topCats[1]!.category}数量居前`
                      : ""}
                    {regDerived.domesticRegions.length > 0
                      ? `，境内主要分布于${regDerived.domesticRegions.map((r) => formatOfficialRegionName(r.region)).join("、")}等地`
                      : ""}
                    。
                  </p>
                </div>

                <div>
                  <Link
                    to="/regulation/registrations"
                    className="inline-flex items-center gap-1 body text-link transition-colors duration-150 hover:underline focus-ring"
                  >
                    进入注册准入工作台
                    <IconArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* 视窗面板：其余 4 个指标簇（诚实展示「正在建设」） */}
          {!activeMeta.live && (
            <div
              id={`home-cluster-panel-${activeMeta.key}`}
              role="tabpanel"
              aria-labelledby={`home-cluster-tab-${activeMeta.key}`}
              className="grid gap-7 py-5 lg:grid-cols-12 lg:gap-11"
            >
              <div className="flex min-h-44 flex-col justify-center gap-2 border border-border bg-surface-sunken px-6 py-5 lg:col-span-7">
                <p className="body-sm font-semibold text-brand-navy">
                  {activeMeta.label} · 正在建设
                </p>
                <p className="body text-ink">
                  该指标簇全量监测数据正在建设中，待真实数据核验入库后同步接入首页动态图景。
                </p>
                <p className="caption text-ink-muted">{activeMeta.v3Range}</p>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-4 py-1 lg:col-span-5">
                <div className="grid gap-2.5">
                  <h2 className="title-nav text-brand-navy">监测范围说明</h2>
                  <p className="body leading-7 text-ink-muted">{activeMeta.plannedDesc}</p>
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  <Link
                    to={activeMeta.directoryHref}
                    className="inline-flex items-center gap-1 body text-link transition-colors duration-150 hover:underline focus-ring"
                  >
                    {activeMeta.directoryLabel}
                    <IconArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/system"
                    className="body-sm text-ink-muted transition-colors duration-150 hover:text-link focus-ring"
                  >
                    查看指标口径说明 &raquo;
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
