/**
 * 首页运行监测期次与重点专题目录数据（2026 年第 3 期）。
 * 对应《医疗器械产业数据系统指标体系 V3.0》与 V2 单项统计及目录实体契约。
 */

export type OverviewHeroBullet = {
  text: string;
  linkLabel: string;
  href: string;
};

export type OverviewDirectoryRow = {
  id: string;
  topic: string;
  summary: string;
  links: readonly { label: string; href: string }[];
};

export const ISSUE = {
  heroTitle: "医疗器械产业运行监测报告",
  issueNo: "2026 年第 3 期",
  publishedAt: "2026-11-15",

  heroStatisticId: "STAT-REG-CLASS3-TREND",
  heroStatisticVersion: "2026.09.1",
  heroEvidenceHref: "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1",
  latestReportHref: "/reports/mdes-2026q3-high-end-imaging-report",

  headline: "境内第三类医疗器械首次注册占比升至 77.6%，超高场影像等创新装备进入临床采购与启用阶段。",

  heroBullets: [
    {
      text: "2025 年境内第三类首次注册 2,386 件，2026 年前三季度累计获批 1,890 件。",
      linkLabel: "注册趋势",
      href: "/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1",
    },
    {
      text: "联影 5 T 磁共振 uMR Jupiter 在西安以 4,980 万元中标，并在深圳开机启用。",
      linkLabel: "型号档案",
      href: "/products/umr-jupiter",
    },
    {
      text: "联影医疗 2025 年研发投入占营收 18.99%，海关磁共振零件进口额高于整机。",
      linkLabel: "专题报告",
      href: "/reports/mdes-2026q3-high-end-imaging-report",
    },
  ] satisfies readonly OverviewHeroBullet[],

  directory: [
    {
      id: "dir-markets",
      topic: "品类市场",
      summary: "公立医院磁共振等品类公开采购记录与临床启用核验",
      links: [{ label: "进入市场", href: "/markets" }],
    },
    {
      id: "dir-technologies",
      topic: "技术路线",
      summary: "5 T 全身超导磁共振并行射频原理、路线对比与专用安全标准",
      links: [{ label: "查看技术", href: "/technologies" }],
    },
    {
      id: "dir-products",
      topic: "产品型号",
      summary: "获批型号规格参数、审评出处与同品类双型号对照",
      links: [{ label: "浏览产品", href: "/products" }],
    },
    {
      id: "dir-enterprises",
      topic: "重点企业",
      summary: "上市医疗器械企业营收、研发投入占比与主营业务结构",
      links: [{ label: "浏览企业", href: "/enterprises" }],
    },
    {
      id: "dir-trade",
      topic: "进出口贸易",
      summary: "海关 5 年实采规模、贸易伙伴集中度与 8 位海关税号明细",
      links: [{ label: "进入贸易", href: "/trade" }],
    },
    {
      id: "dir-province-report",
      topic: "省域统计与报告",
      summary: "截至 2026 年 9 月末省域三类持证比较及本期高端影像专题报告",
      links: [
        { label: "有效证存量", href: "/statistics/STAT-REG-PROVINCE-STOCK" },
        { label: "持证密度", href: "/statistics/STAT-REG-DENSITY-PER100" },
        { label: "本期报告", href: "/reports/mdes-2026q3-high-end-imaging-report" },
      ],
    },
  ] satisfies readonly OverviewDirectoryRow[],
} as const;
