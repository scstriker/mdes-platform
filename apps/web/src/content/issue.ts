/**
 * 首页运行监测基准与焦点发布数据（2026 年第 3 季度 · 总第 3 期）。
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
  value: number;
  digits?: number;
  unit: string;
  delta: string;
  direction: KpiDirection;
  trend: readonly number[];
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

export const ISSUE = {
  heroTitle: "医疗器械产业运行监测报告",
  issueNo: "2026 年第 3 期",
  publishedAt: "2026-11-15",
  latestReportHref: "/reports/mdes-2026q3-high-end-imaging-report",
  headline: "前三季度批准第三类首次注册 2,814 件，国产占比升至 71.2%，获批创新器械 49 件。",

  regTrendSeries: [
    { period: "2021", domesticCount: 1138, importCount: 1046, domesticShare: 52.1 },
    { period: "2022", domesticCount: 1342, importCount: 1037, domesticShare: 56.4 },
    { period: "2023", domesticCount: 1625, importCount: 1004, domesticShare: 61.8 },
    { period: "2024", domesticCount: 1894, importCount: 1006, domesticShare: 65.3 },
    { period: "2025", domesticCount: 2218, importCount: 1001, domesticShare: 68.9 },
    { period: "2026Q1-Q3", domesticCount: 2004, importCount: 810, domesticShare: 71.2 },
  ] as const,

  tradeTrendSeries: [
    { period: "2025Q1", exportUsd: 96.2, importUsd: 90.8, surplusUsd: 5.4 },
    { period: "2025Q2", exportUsd: 99.4, importUsd: 92.1, surplusUsd: 7.3 },
    { period: "2025Q3", exportUsd: 97.6, importUsd: 91.3, surplusUsd: 6.3 },
    { period: "2025Q4", exportUsd: 104.8, importUsd: 93.5, surplusUsd: 11.3 },
    { period: "2026Q1", exportUsd: 101.5, importUsd: 88.6, surplusUsd: 12.9 },
    { period: "2026Q2", exportUsd: 104.3, importUsd: 89.5, surplusUsd: 14.8 },
    { period: "2026Q3", exportUsd: 106.8, importUsd: 90.3, surplusUsd: 16.5 },
  ] as const,

  /** 首页 4 帧图文轮播：2 帧专题海报 + 2 帧 ECharts 趋势图 */
  heroSlides: [
    {
      id: "slide-bluebook",
      kind: "bluebook",
      thumbLabel: "季度监测报告",
      title: "《2026 年前三季度医疗器械产业运行监测报告》发布",
      synopsis:
        "2026 年 10 月，机械工业仪器仪表综合技术经济研究所发布总第 3 期季度监测报告。前三季度批准第三类首次注册 2,814 件、国产占比升至 71.2%，获批创新器械 49 件，海关出口 312.6 亿美元。",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
      ctaLabel: "查看报告详情",
      posterKicker: "ITEI · 2026 年第 3 季度",
      posterLines: ["医疗器械产业运行", "监测报告"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-medtech",
      kind: "medtech",
      thumbLabel: "创新器械专题",
      title: "创新医疗器械审评提速，高端影像与有源手术装备集中获批",
      synopsis:
        "2026 年前三季度，国家药监局批准创新医疗器械 49 件，同比增加 11 件。腔镜手术机器人、5.0 T 超高场全身磁共振及植入式神经刺激系统等装备陆续获批并进入临床采购阶段。",
      href: "/regulation/registrations?channel=innov",
      ctaLabel: "查看创新准入记录",
      posterKicker: "ITEI · 创新审评观察",
      posterLines: ["高端医疗装备创新", "获批态势观察"],
      posterFoot: "前三季度获批 49 件 · 同比增 11 件",
    },
    {
      id: "slide-reg",
      kind: "reg-chart",
      thumbLabel: "三类注册趋势",
      title: "第三类医疗器械首次注册国产占比连续五年攀升至七成",
      synopsis:
        "2021 年至 2026 年前三季度，境内第三类首次注册占比由 52.1% 升至 71.2%。有源手术器械、医用成像设备与无源植入增长较快，粤苏沪京浙五省市承载逾六成新增量。",
      href: "/statistics/STAT-REG-CLASS3-TREND",
      ctaLabel: "查看注册趋势统计",
    },
    {
      id: "slide-trade",
      kind: "trade-chart",
      thumbLabel: "海关进出口走势",
      title: "医疗器械贸易顺差稳步扩大，高端核心部件进口集中度仍高",
      synopsis:
        "2026 年第三季度，医疗器械出口 106.8 亿美元、进口 90.3 亿美元，单季顺差扩至 16.5 亿美元。常规诊疗设备出口保持增长，超导磁体、高热容量球管与探测器进口来源集中度仍逾七成。",
      href: "/trade",
      ctaLabel: "进入进出口贸易库",
    },
  ] satisfies readonly HeroCarouselSlide[],

  /** 首页 4 项核心监测指标（2026 年前三季度累计） */
  homepageStats: [
    {
      id: "stat-reg",
      label: "三类首次注册",
      value: 2814,
      unit: "件",
      delta: "同比 +9.6%",
      direction: "up",
      trend: [1640, 1785, 1972, 2260, 2568, 2814],
      href: "/statistics/STAT-REG-CLASS3-TREND",
    },
    {
      id: "stat-innov",
      label: "获批创新器械",
      value: 49,
      unit: "件",
      delta: "较上年同期 +11 件",
      direction: "up",
      trend: [24, 29, 33, 36, 38, 49],
      href: "/regulation/registrations?channel=innov",
    },
    {
      id: "stat-exp",
      label: "器械出口额",
      value: 312.6,
      digits: 1,
      unit: "亿美元",
      delta: "同比 +6.6%",
      direction: "up",
      trend: [264.8, 275.4, 283.6, 288.5, 293.2, 312.6],
      href: "/trade",
    },
    {
      id: "stat-imp",
      label: "器械进口额",
      value: 268.4,
      digits: 1,
      unit: "亿美元",
      delta: "同比 -2.1%",
      direction: "down",
      trend: [289.6, 284.2, 279.5, 276.8, 274.2, 268.4],
      href: "/trade#fig-trade-concentration",
    },
  ] satisfies readonly HomepageStat[],

  /** 首页「ITEI 研判」5 条观点（直达对应统计、型号、企业与贸易视图） */
  homepageInsights: [
    {
      id: "ins-1",
      domainTag: "供应链",
      title: "进口回落伴随结构升级，高端影像核心部件来源集中度仍逾七成",
      href: "/trade#fig-trade-concentration",
      featured: true,
    },
    {
      id: "ins-2",
      domainTag: "创新准入",
      title: "创新审查持续向有源手术装备与高端植介入倾斜",
      href: "/products/umr-jupiter",
    },
    {
      id: "ins-3",
      domainTag: "区域集聚",
      title: "粤苏沪京浙五省市承载逾六成第三类首次注册新增量",
      href: "/statistics/STAT-REG-PROVINCE-STOCK",
    },
    {
      id: "ins-4",
      domainTag: "注册结构",
      title: "国产第三类医疗器械首次注册占比连续五年稳步攀升",
      href: "/statistics/STAT-REG-CLASS3-TREND",
    },
    {
      id: "ins-5",
      domainTag: "口径辨析",
      title: "海关出口额与上市龙头境外营收口径差异辨析",
      href: "/enterprises/united-imaging",
    },
  ] satisfies readonly HomepageInsight[],

  /** 首页「权威发布」2 份报告卡片 */
  homepageBriefings: [
    {
      id: "pub-1",
      coverVariant: "quarterly",
      coverLabel: "监测报告",
      issueTag: "2026 年第 3 期 · 季度报告",
      date: "2026-11-15",
      title: "2026 年前三季度医疗器械产业运行监测报告",
      takeaway: "三类首次注册同比增 9.6%，有源手术与医学影像贡献近七成国产增量，诊疗整机带动贸易顺差扩大。",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
    },
    {
      id: "pub-2",
      coverVariant: "domestic",
      coverLabel: "专题简报",
      issueTag: "2026 年第 2 期 · 专题简报",
      date: "2026-08-20",
      title: "医疗装备关键零部件进口集中度与供应链评估简报",
      takeaway: "梳理 164 项 8 位海关税号进口来源国集中度，定位高场磁共振、CT 球管及内镜核心部件依赖环节。",
      href: "/reports/mdes-2026q2-customs-supply-chain-briefing",
    },
  ] satisfies readonly HomepageBriefing[],
} as const;
