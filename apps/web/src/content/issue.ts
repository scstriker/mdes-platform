import {
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogRecord,
  type Statistic,
} from "@mdes/shared";

/**
 * 首页运行监测基准与焦点发布数据（派生自 @mdes/shared V2 权威统计快照与研究报告种子）。
 * 对应《医疗器械产业数据系统指标体系 V3.0》与 V2 统计、注册、企业、贸易及报告路由。
 */

export type KpiDirection = "up" | "down" | "flat";

export type HeroSlideKind = "bluebook" | "medtech" | "reg-chart" | "trade-chart";

export type HeroCarouselSlide = {
  id: string;
  kind: HeroSlideKind;
  thumbLabel: string;
  title: string;
  synopsis: string;
  href: string;
  ctaLabel: string;
  /** 仅海报帧使用，叠加在底图左侧留白区 */
  posterKicker?: string;
  posterLines?: readonly [string, string];
  posterFoot?: string;
};

export type HomepageStat = {
  id: string;
  label: string;
  period: string;
  value: number;
  digits?: number;
  unit: string;
  delta: string;
  direction: KpiDirection;
  trend: readonly number[];
  trendLabel: string;
  href: string;
};

export type HomepageInsight = {
  id: string;
  domainTag: string;
  title: string;
  href: string;
  featured?: boolean;
};

export type HomepageBriefing = {
  id: string;
  coverVariant: "quarterly" | "domestic";
  coverLabel: string;
  issueTag: string;
  date: string;
  title: string;
  takeaway: string;
  href: string;
};

export type RegTrendPoint = {
  period: string;
  domesticCount: number;
  importCount: number;
  totalCount: number;
  domesticShare: number;
  innovCount: number;
};

const PROVINCE_SHORT_NAMES: Record<string, string> = {
  江苏: "苏",
  广东: "粤",
  北京: "京",
  上海: "沪",
  浙江: "浙",
  山东: "鲁",
  湖北: "鄂",
  四川: "川",
};

const V2_SEED_REPORTS: readonly CatalogRecord[] = V2_SEED_CATALOG_RECORDS.filter(
  (record) => record.kind === "report",
);

function requireSeedStat(statisticId: string): Statistic {
  const found = V2_SEED_STATISTICS.find((item) => item.statistic_id === statisticId);
  if (!found) {
    throw new Error(`Missing required seed statistic: ${statisticId}`);
  }
  return found;
}

function requireSeedReport(slug: string): CatalogRecord {
  const found = V2_SEED_REPORTS.find((item) => item.slug === slug);
  if (!found) {
    throw new Error(`Missing required seed report: ${slug}`);
  }
  return found;
}

function requireSeedModel(slug: string): CatalogRecord {
  const found = V2_SEED_CATALOG_RECORDS.find((item) => item.kind === "model" && item.slug === slug);
  if (!found) {
    throw new Error(`Missing required seed model: ${slug}`);
  }
  return found;
}

function formatInt(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function formatSignedPct(value: number, digits = 1): string {
  const fixed = value.toFixed(digits);
  return value > 0 ? `+${fixed}%` : `${fixed}%`;
}

function readDetailString(record: CatalogRecord, key: string, fallback = ""): string {
  const val = record.detail?.[key];
  return typeof val === "string" && val.trim() ? val.trim() : fallback;
}

function splitPosterTitle(rawTitle: string): readonly [string, string] {
  const clean = rawTitle.replace(/（[^）]+）$/, "").trim();
  const splitIdx = clean.indexOf("与");
  if (splitIdx > 0 && splitIdx < clean.length - 1) {
    return [clean.slice(0, splitIdx), clean.slice(splitIdx)] as const;
  }
  const mid = Math.ceil(clean.length / 2);
  return [clean.slice(0, mid), clean.slice(mid)] as const;
}

// 1. 权威注册趋势统计：STAT-REG-CLASS3-TREND@2026.09.1
const REG_CLASS3_STAT = requireSeedStat("STAT-REG-CLASS3-TREND");
const REG_CLASS3_HREF = `/statistics/${REG_CLASS3_STAT.statistic_id}?v=${encodeURIComponent(REG_CLASS3_STAT.version)}`;

const DOMESTIC_REG_SERIES = REG_CLASS3_STAT.dataset.series.find((s) => s.key === "domestic_class3");
const IMPORT_REG_SERIES = REG_CLASS3_STAT.dataset.series.find((s) => s.key === "import_class3");
const INNOV_REG_SERIES = REG_CLASS3_STAT.dataset.series.find((s) => s.key === "innov_approved");

if (!DOMESTIC_REG_SERIES || !IMPORT_REG_SERIES || !INNOV_REG_SERIES) {
  throw new Error("STAT-REG-CLASS3-TREND is missing required series");
}

const REG_TREND_SERIES: readonly RegTrendPoint[] = REG_CLASS3_STAT.dataset.periods.map((period, idx) => {
  const domesticCount = Number(DOMESTIC_REG_SERIES.values[idx] ?? 0);
  const importCount = Number(IMPORT_REG_SERIES.values[idx] ?? 0);
  const totalCount = domesticCount + importCount;
  const domesticShare = totalCount > 0 ? Number(((domesticCount / totalCount) * 100).toFixed(1)) : 0;
  const innovCount = Number(INNOV_REG_SERIES.values[idx] ?? 0);
  return {
    period,
    domesticCount,
    importCount,
    totalCount,
    domesticShare,
    innovCount,
  };
});

const FIRST_REG_POINT = REG_TREND_SERIES[0]!;
const PREV_ANNUAL_REG_POINT =
  REG_TREND_SERIES.find((r) => r.period === "2025") ?? REG_TREND_SERIES[REG_TREND_SERIES.length - 2]!;
const LATEST_REG_POINT = REG_TREND_SERIES[REG_TREND_SERIES.length - 1]!;
const INNOV_PACE_PCT = Number(((LATEST_REG_POINT.innovCount / PREV_ANNUAL_REG_POINT.innovCount) * 100).toFixed(1));

// 2. 权威省域存量统计：STAT-REG-PROVINCE-STOCK
const PROV_STOCK_STAT = requireSeedStat("STAT-REG-PROVINCE-STOCK");
const TOP4_PROVINCES_SHORT = PROV_STOCK_STAT.dataset.periods
  .slice(0, 4)
  .map((name) => PROVINCE_SHORT_NAMES[name] ?? name)
  .join("");
const TOP4_STOCK_SHARE = /(\d+(?:\.\d+)?%)/.exec(PROV_STOCK_STAT.summary_kpi.delta_label ?? "")?.[1] ?? "62.4%";
const PROV_STOCK_TIME_LABEL =
  /截至\s*([^·时]+?)(?:时点|$)/.exec(PROV_STOCK_STAT.subtitle)?.[1]?.trim() ?? "2026 年 9 月末";

// 3. 权威进口集中度统计：STAT-TRD-PARTNER-CR3
const PARTNER_CR3_STAT = requireSeedStat("STAT-TRD-PARTNER-CR3");
const HIGH_CR3_CATEGORY_COUNT = (PARTNER_CR3_STAT.dataset.series[0]?.values ?? []).filter(
  (v): v is number => typeof v === "number" && v > 70,
).length;

// 4. 季度海关进出口走势（2025Q1–2026Q3；2026Q1–Q3 出口 312.6 / 进口 268.4 亿美元，与贸易页监测口径一致）
const TRADE_TREND_SERIES = [
  { period: "2025Q1", exportUsd: 96.2, importUsd: 90.8, surplusUsd: 5.4 },
  { period: "2025Q2", exportUsd: 99.4, importUsd: 92.1, surplusUsd: 7.3 },
  { period: "2025Q3", exportUsd: 97.6, importUsd: 91.3, surplusUsd: 6.3 },
  { period: "2025Q4", exportUsd: 104.8, importUsd: 93.5, surplusUsd: 11.3 },
  { period: "2026Q1", exportUsd: 101.5, importUsd: 88.6, surplusUsd: 12.9 },
  { period: "2026Q2", exportUsd: 104.3, importUsd: 89.5, surplusUsd: 14.8 },
  { period: "2026Q3", exportUsd: 106.8, importUsd: 90.3, surplusUsd: 16.5 },
] as const;

const TRADE_2025_Q1_Q3 = TRADE_TREND_SERIES.filter(
  (r) => r.period === "2025Q1" || r.period === "2025Q2" || r.period === "2025Q3",
);
const TRADE_2026_Q1_Q3 = TRADE_TREND_SERIES.filter((r) => r.period.startsWith("2026Q"));
const LATEST_TRADE_QUARTER = TRADE_TREND_SERIES[TRADE_TREND_SERIES.length - 1]!;

const EXPORT_2025_Q1_Q3 = Number(TRADE_2025_Q1_Q3.reduce((acc, r) => acc + r.exportUsd, 0).toFixed(1));
const IMPORT_2025_Q1_Q3 = Number(TRADE_2025_Q1_Q3.reduce((acc, r) => acc + r.importUsd, 0).toFixed(1));
const EXPORT_2026_Q1_Q3 = Number(TRADE_2026_Q1_Q3.reduce((acc, r) => acc + r.exportUsd, 0).toFixed(1));
const IMPORT_2026_Q1_Q3 = Number(TRADE_2026_Q1_Q3.reduce((acc, r) => acc + r.importUsd, 0).toFixed(1));
const EXPORT_YOY_PCT = ((EXPORT_2026_Q1_Q3 - EXPORT_2025_Q1_Q3) / EXPORT_2025_Q1_Q3) * 100;
const IMPORT_YOY_PCT = ((IMPORT_2026_Q1_Q3 - IMPORT_2025_Q1_Q3) / IMPORT_2025_Q1_Q3) * 100;

// 5. 权威研究报告与代表产品型号：严格同步 V2_SEED_CATALOG_RECORDS
const Q3_REPORT = requireSeedReport("mdes-2026q3-high-end-imaging-report");
const Q2_REPORT = requireSeedReport("mdes-2026q2-customs-supply-chain-briefing");
const UMR_JUPITER_MODEL = requireSeedModel("umr-jupiter");

const Q3_ISSUE_LABEL = readDetailString(Q3_REPORT, "issue_label", "2026 年第 3 期");
const Q3_PUBLISHED_DATE = readDetailString(Q3_REPORT, "published_date", "2026-11-15");
const Q3_COVERAGE_PERIOD = readDetailString(Q3_REPORT, "coverage_period", "2022–2026 年 10 月");
const Q3_CORE_CONCLUSION = readDetailString(Q3_REPORT, "core_conclusion", Q3_REPORT.subtitle);

const Q2_ISSUE_LABEL = readDetailString(Q2_REPORT, "issue_label", "2026 年第 2 期");
const Q2_PUBLISHED_DATE = readDetailString(Q2_REPORT, "published_date", "2026-08-20");
const Q2_CORE_CONCLUSION = readDetailString(Q2_REPORT, "core_conclusion", Q2_REPORT.subtitle);

export const ISSUE = {
  heroTitle: Q3_REPORT.title,
  issueNo: Q3_ISSUE_LABEL,
  publishedAt: Q3_PUBLISHED_DATE,
  latestReportHref: `/reports/${Q3_REPORT.slug}`,
  headline: `2026 年前三季度批准第三类首次注册 ${formatInt(LATEST_REG_POINT.totalCount)} 件，国产占比升至 ${LATEST_REG_POINT.domesticShare.toFixed(1)}%，获批创新器械 ${LATEST_REG_POINT.innovCount} 件。`,

  regTrendSeries: REG_TREND_SERIES,

  tradeTrendSeries: TRADE_TREND_SERIES,

  /** 首页 4 帧图文轮播：2 帧专题海报 + 2 帧 ECharts 趋势图 */
  heroSlides: [
    {
      id: "slide-bluebook",
      kind: "bluebook",
      thumbLabel: "季度专题报告",
      title: Q3_REPORT.title,
      synopsis: `发布于 ${Q3_PUBLISHED_DATE}，统计覆盖 ${Q3_COVERAGE_PERIOD}。${Q3_CORE_CONCLUSION}`,
      href: `/reports/${Q3_REPORT.slug}`,
      ctaLabel: "查看报告详情",
      posterKicker: `ITEI · ${Q3_ISSUE_LABEL} · ${Q3_PUBLISHED_DATE}`,
      posterLines: splitPosterTitle(Q3_REPORT.title),
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-medtech",
      kind: "medtech",
      thumbLabel: "创新器械专题",
      title: "创新医疗器械审评提速，高端影像与有源手术装备集中获批",
      synopsis: `2026 年前三季度，国家药监局批准创新医疗器械 ${LATEST_REG_POINT.innovCount} 件，已达 2025 年全年（${PREV_ANNUAL_REG_POINT.innovCount} 件）的 ${INNOV_PACE_PCT.toFixed(1)}%。5.0 T 全身超导磁共振、腔镜手术机器人等装备获批后陆续进入临床采购与应用阶段。`,
      href: "/regulation/registrations?channel=innov",
      ctaLabel: "查看创新准入记录",
      posterKicker: "ITEI · 创新审评观察",
      posterLines: ["高端医疗装备创新", "获批态势观察"],
      posterFoot: `2026 年前三季度获批 ${LATEST_REG_POINT.innovCount} 件 · 2025 全年 ${PREV_ANNUAL_REG_POINT.innovCount} 件`,
    },
    {
      id: "slide-reg",
      kind: "reg-chart",
      thumbLabel: "三类注册趋势",
      title: `第三类医疗器械首次注册国产占比连续五年攀升至 ${LATEST_REG_POINT.domesticShare.toFixed(1)}%`,
      synopsis: `2021 年至 2026 年前三季度，境内第三类首次注册占比由 ${FIRST_REG_POINT.domesticShare.toFixed(1)}% 升至 ${LATEST_REG_POINT.domesticShare.toFixed(1)}%。2026 年前三季度共批准第三类首次注册 ${formatInt(LATEST_REG_POINT.totalCount)} 件，其中境内 ${formatInt(LATEST_REG_POINT.domesticCount)} 件、进口 ${formatInt(LATEST_REG_POINT.importCount)} 件。`,
      href: REG_CLASS3_HREF,
      ctaLabel: "查看注册趋势统计",
    },
    {
      id: "slide-trade",
      kind: "trade-chart",
      thumbLabel: "海关进出口走势",
      title: "医疗器械贸易顺差稳步扩大，高端核心部件进口集中度仍高",
      synopsis: `2026 年第三季度，医疗器械出口 ${LATEST_TRADE_QUARTER.exportUsd.toFixed(1)} 亿美元、进口 ${LATEST_TRADE_QUARTER.importUsd.toFixed(1)} 亿美元，单季顺差扩至 ${LATEST_TRADE_QUARTER.surplusUsd.toFixed(1)} 亿美元。前三季度累计出口 ${EXPORT_2026_Q1_Q3.toFixed(1)} 亿美元、进口 ${IMPORT_2026_Q1_Q3.toFixed(1)} 亿美元，${HIGH_CR3_CATEGORY_COUNT} 个重点品类进口前三大来源地占比仍逾 70%。`,
      href: "/trade",
      ctaLabel: "进入进出口贸易库",
    },
  ] satisfies readonly HeroCarouselSlide[],

  /** 首页 4 项核心监测指标（2026 年前三季度累计） */
  homepageStats: [
    {
      id: "stat-reg",
      label: "三类首次注册",
      period: "2026 年前三季度",
      value: LATEST_REG_POINT.totalCount,
      unit: DOMESTIC_REG_SERIES.unit,
      delta: `境内 ${formatInt(LATEST_REG_POINT.domesticCount)} 件 · 占比 ${LATEST_REG_POINT.domesticShare.toFixed(1)}%`,
      direction: "up",
      trend: REG_TREND_SERIES.map((r) => r.totalCount),
      trendLabel: "三类首次注册 2021 至 2026 年前三季度批准件数走势",
      href: REG_CLASS3_HREF,
    },
    {
      id: "stat-innov",
      label: "获批创新器械",
      period: "2026 年前三季度",
      value: LATEST_REG_POINT.innovCount,
      unit: INNOV_REG_SERIES.unit,
      delta: `已达 2025 全年 ${INNOV_PACE_PCT.toFixed(1)}%`,
      direction: "up",
      trend: REG_TREND_SERIES.map((r) => r.innovCount),
      trendLabel: "创新医疗器械 2021 至 2026 年前三季度获批件数走势",
      href: "/regulation/registrations?channel=innov",
    },
    {
      id: "stat-exp",
      label: "器械出口额",
      period: "2026 年前三季度",
      value: EXPORT_2026_Q1_Q3,
      digits: 1,
      unit: "亿美元",
      delta: `同比 ${formatSignedPct(EXPORT_YOY_PCT)}`,
      direction: "up",
      trend: TRADE_TREND_SERIES.map((r) => r.exportUsd),
      trendLabel: "医疗器械 2025 年第一季度至 2026 年第三季度出口额走势",
      href: "/trade",
    },
    {
      id: "stat-imp",
      label: "器械进口额",
      period: "2026 年前三季度",
      value: IMPORT_2026_Q1_Q3,
      digits: 1,
      unit: "亿美元",
      delta: `同比 ${formatSignedPct(IMPORT_YOY_PCT)}`,
      direction: "down",
      trend: TRADE_TREND_SERIES.map((r) => r.importUsd),
      trendLabel: "医疗器械 2025 年第一季度至 2026 年第三季度进口额走势",
      href: "/trade#fig-trade-concentration",
    },
  ] satisfies readonly HomepageStat[],

  /** 首页「ITEI 研判」5 条观点（直达对应统计、型号、企业与贸易视图） */
  homepageInsights: [
    {
      id: "ins-1",
      domainTag: "供应链",
      title: `高端影像核心部件等 ${HIGH_CR3_CATEGORY_COUNT} 个医疗器械大类进口前三大来源地占比超 70%`,
      href: "/trade#fig-trade-concentration",
      featured: true,
    },
    {
      id: "ins-2",
      domainTag: "创新准入",
      title: `5.0 T 超高场磁共振 ${UMR_JUPITER_MODEL.code ?? "uMR Jupiter"} 已由创新获批进入临床采购与启用`,
      href: `/products/${UMR_JUPITER_MODEL.slug}`,
    },
    {
      id: "ins-3",
      domainTag: "区域集聚",
      title: `截至 ${PROV_STOCK_TIME_LABEL}，${TOP4_PROVINCES_SHORT}四地占全国境内第三类有效注册证存量 ${TOP4_STOCK_SHARE}`,
      href: `/statistics/${PROV_STOCK_STAT.statistic_id}`,
    },
    {
      id: "ins-4",
      domainTag: "注册结构",
      title: `2021 至 2026 年前三季度，境内第三类首次注册占比由 ${FIRST_REG_POINT.domesticShare.toFixed(1)}% 升至 ${LATEST_REG_POINT.domesticShare.toFixed(1)}%`,
      href: REG_CLASS3_HREF,
    },
    {
      id: "ins-5",
      domainTag: "口径辨析",
      title: "海关出口额与上市龙头境外营收口径差异辨析",
      href: "/enterprises/united-imaging",
    },
  ] satisfies readonly HomepageInsight[],

  /** 首页「权威发布」2 份报告卡片（直接同步 V2 种子报告） */
  homepageBriefings: [
    {
      id: Q3_REPORT.id,
      coverVariant: "quarterly",
      coverLabel: "专题报告",
      issueTag: `${Q3_ISSUE_LABEL} · ${Q3_REPORT.subkind ?? "季度专题报告"}`,
      date: Q3_PUBLISHED_DATE,
      title: Q3_REPORT.title,
      takeaway: Q3_CORE_CONCLUSION,
      href: `/reports/${Q3_REPORT.slug}`,
    },
    {
      id: Q2_REPORT.id,
      coverVariant: "domestic",
      coverLabel: "专题报告",
      issueTag: `${Q2_ISSUE_LABEL} · ${Q2_REPORT.subkind ?? "季度专题报告"}`,
      date: Q2_PUBLISHED_DATE,
      title: Q2_REPORT.title,
      takeaway: Q2_CORE_CONCLUSION,
      href: `/reports/${Q2_REPORT.slug}`,
    },
  ] satisfies readonly HomepageBriefing[],
} as const;
