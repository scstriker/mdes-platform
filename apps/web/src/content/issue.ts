/**
 * 首页运行监测基准与专题发布数据（2026 年第 3 期 · 2026Q3）。
 * 对应《医疗器械产业数据系统指标体系 V3.0》与 V2 单项统计及目录实体契约。
 */

export type HeroSlideKind = "bluebook" | "medtech" | "reg-chart" | "trade-chart";

export type HeroCarouselSlide = {
  id: string;
  kind: HeroSlideKind;
  thumbLabel: string;
  title: string;
  synopsis: string;
  href: string;
  ctaLabel: string;
  posterKicker?: string;
  posterLines?: readonly [string, string];
  posterFoot?: string;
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

export type ResearchQuestionStripItem = {
  id: string;
  domainLabel: string;
  channelHref: string;
  question: string;
  summary: string;
  entityLinks: readonly { label: string; href: string }[];
};

export const ISSUE = {
  eyebrow: "机械工业仪器仪表综合技术经济研究所（ITEI） · 产业数据与决策支撑系统",
  heroTitle: "中国医疗器械产业运行监测报告（2026 年第 3 期）",
  periodCode: "2026Q3",
  issueNo: "2026 年第 3 期",
  publishedAt: "2026-11-15",

  heroStatisticId: "STAT-REG-CLASS3-TREND",
  heroStatisticVersion: "2026.09.1",
  heroEvidenceHref: "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1",
  latestReportHref: "/reports/mdes-2026q3-high-end-imaging-report",

  headline: "境内第三类医疗器械首次注册占比升至 77.6%，超高场影像等创新装备进入临床采购与启用阶段",
  lead: "2025 年境内第三类首次注册获批 2,386 件（同比 +12.87%），占全部三类首次注册比重达 77.6%；2026 年前三季度境内三类首次注册累计获批 1,890 件、创新医疗器械获批 56 件，延续结构性增长。",

  heroBullets: [
    {
      label: "三类注册结构变化",
      text: "境内第三类首次注册由 2021 年 1,185 件增至 2025 年 2,386 件，2026Q1-Q3 获批 1,890 件（非完整期累计）。",
      href: "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1",
    },
    {
      label: "采购与临床启用核验",
      text: "联影 5.0T 磁共振 uMR Jupiter（国械注准20223061141）在西安交通大学第二附属医院以 4,980 万元中标，并在深圳市龙华区中心医院开机启用。",
      href: "/products/umr-jupiter",
    },
    {
      label: "研发与核心部件",
      text: "联影医疗 2025 年研发投入占营业收入 18.99%；海关端核磁共振零件进口额（3.12 亿美元）仍高于成套整机（2.63 亿美元）。",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
    },
  ] as const,

  researchQuestions: [
    {
      id: "rq-markets",
      domainLabel: "市场",
      channelHref: "/markets",
      question: "公立医院高端影像设备公开采购成交单价如何核验？全国市场规模与单笔中标记录如何区分？",
      summary: "分列全国规模核算（2025 年医用 MRI 达 124.6 亿元）与可逐笔核查公告原文的公立三甲医院成交样本。",
      entityLinks: [
        { label: "磁共振市场样本", href: "/markets?category=mri" },
        { label: "陕西 2024 招采核验", href: "/markets?category=mri&region=陕西&period=2024" },
      ],
    },
    {
      id: "rq-technologies",
      domainLabel: "技术",
      channelHref: "/technologies",
      question: "超高场磁共振如何兼顾脑功能微血管分辨与体部均匀全身成像？",
      summary: "对比 5.0 T 全身 8 通道并行射频发射（213 MHz）与 3.0 T 大孔径路线，直连器审报告与强制性行标。",
      entityLinks: [
        { label: "5T 超导磁共振技术", href: "/technologies/ultra-high-field-5t-mri" },
        { label: "YY 9706.233-2021 标准", href: "/standards?q=YY+9706.233-2021" },
      ],
    },
    {
      id: "rq-products",
      domainLabel: "产品",
      channelHref: "/products",
      question: "同一张注册证覆盖哪些规格型号？5.0 T 与 3.0 T 代表机型参数与出处有何差异？",
      summary: "按型号去重建档，将 UDI-DI 包装层级内折至规格区，支持同品类双型号逐项参数与审评出处并排比较。",
      entityLinks: [
        { label: "uMR Jupiter 型号", href: "/products/umr-jupiter" },
        { label: "与 uMR 880 并排比较", href: "/products?compare=umr-jupiter,umr-880" },
      ],
    },
    {
      id: "rq-enterprises",
      domainLabel: "企业",
      channelHref: "/enterprises",
      question: "国内高端医疗装备上市企业的研发投入占比、分产品线营收与境外收入如何对比？",
      summary: "聚焦医疗器械生产与上市主体（研发检测与临床试验机构独立归入机构名录），支持 2–5 家企业横向对比。",
      entityLinks: [
        { label: "联影医疗档案", href: "/enterprises/united-imaging" },
        { label: "上海 A 股器械企业", href: "/enterprises?group=ashare&province=上海" },
      ],
    },
  ] satisfies readonly ResearchQuestionStripItem[],

  regTrendSeries: [
    { period: "2021", domesticCount: 1185, importCount: 763, domesticShare: 60.8 },
    { period: "2022", domesticCount: 1796, importCount: 704, domesticShare: 71.8 },
    { period: "2023", domesticCount: 1982, importCount: 672, domesticShare: 74.7 },
    { period: "2024", domesticCount: 2114, importCount: 698, domesticShare: 75.2 },
    { period: "2025", domesticCount: 2386, importCount: 688, domesticShare: 77.6 },
    { period: "2026Q1-Q3", domesticCount: 1890, importCount: 512, domesticShare: 78.7 },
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

  heroSlides: [
    {
      id: "slide-bluebook",
      kind: "bluebook",
      thumbLabel: "季度监测报告",
      title: "《中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）》发布",
      synopsis:
        "机械工业仪器仪表综合技术经济研究所发布 2026 年第 3 期专题报告，固定引用统计版本，汇总审评准入、公开采购、企业年报与海关整机零件进口数据。",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
      ctaLabel: "阅读本期报告",
      posterKicker: "ITEI · 2026 年第 3 期",
      posterLines: ["医疗器械产业运行", "监测报告"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
  ] satisfies readonly HeroCarouselSlide[],

  homepageBriefings: [
    {
      id: "pub-1",
      coverVariant: "quarterly",
      coverLabel: "季度专报",
      issueTag: "2026 年第 3 期 · 版本锁定",
      date: "2026-11-15",
      title: "中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）",
      takeaway:
        "汇总 uMR Jupiter 审评准入（国械注准20223061141）、西安交通大学第二附属医院 4,980 万元中标成交、联影医疗 18.99% 研发投入占比与海关整机零件进口数据。",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
    },
    {
      id: "pub-2",
      coverVariant: "domestic",
      coverLabel: "供应链专报",
      issueTag: "2026 年第 2 期 · 集中度评估",
      date: "2026-08-20",
      title: "中国医疗装备关键零部件进口集中度与供应链韧性评估（2026 年第 2 期）",
      takeaway: "医用X射线及CT核心部件、内窥镜及微创器械等四大品类进口伙伴国 CR3 超过 70% 参考线。",
      href: "/reports/mdes-2026q2-customs-supply-chain-briefing",
    },
  ] satisfies readonly HomepageBriefing[],
} as const;
