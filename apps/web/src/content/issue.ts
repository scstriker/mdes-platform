import {
  computeReviewStageStats,
  REG_SEED_MRI_UDI,
  REG_SEED_SPECIAL_REVIEWS,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type RegSpecialReviewListItem,
  type RegSummaryResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { formatTradePeriodLabel } from "@/lib/trade-format";

/**
 * 首页焦点发布、研判要点与权威报告数据构建器。
 * 严格遵循「零虚构数据」红线：全部进出口与注册准入数字派生自实时海关快照（state-v3-local）
 * 及国家药监局三通道 41 项核验样本，研究报告与单条事实严格对齐已核验公开出处。
 */

export type HeroSlideKind = "report-q3" | "report-q2" | "topic-mri" | "topic-policy";

export type HeroCarouselSlide = {
  id: string;
  kind: HeroSlideKind;
  thumbLabel: string;
  title: string;
  synopsis: string;
  href: string;
  ctaLabel: string;
  /** 仅深蓝几何封面底图使用（方案 A：无外框、无顶行期号、无装饰线，仅保留白字主标题与机构落款两层） */
  posterLines?: readonly [string, string];
  posterFoot?: string;
};

export type HomepageInsight = {
  id: string;
  domainTag: string;
  title: string;
  href: string;
};

export type HomepageBriefing = {
  id: string;
  issueTag: string;
  date: string;
  title: string;
  takeaway: string;
  href: string;
};

const V2_SEED_REPORTS: readonly CatalogRecord[] = V2_SEED_CATALOG_RECORDS.filter(
  (record) => record.kind === "report",
);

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

function readDetailString(record: CatalogRecord, key: string, fallback = ""): string {
  const val = record.detail?.[key];
  return typeof val === "string" && val.trim() ? val.trim() : fallback;
}

export function formatYi2(usd: number): string {
  if (!Number.isFinite(usd)) return "—";
  return (usd / 100_000_000).toFixed(2);
}

/** 本地真实核验三通道注册样本汇总（与后端 D1 种子完全同源） */
export const SEED_REG_SUMMARY: RegSummaryResponse = computeReviewStageStats(
  REG_SEED_SPECIAL_REVIEWS,
  REG_SEED_MRI_UDI,
);

const Q3_REPORT = requireSeedReport("mdes-2026q3-high-end-imaging-report");
const Q2_REPORT = requireSeedReport("mdes-2026q2-customs-supply-chain-briefing");
const TOPIC_MRI_REPORT = requireSeedReport("mdes-topic-5t-mri-clinical-chain");
const TOPIC_POLICY_REPORT = requireSeedReport("mdes-topic-equipment-renewal-policy");
const UMR_JUPITER_MODEL = requireSeedModel("umr-jupiter");

const Q3_ISSUE_LABEL = readDetailString(Q3_REPORT, "issue_label", "2026 年第 3 期");
const Q3_PUBLISHED_DATE = readDetailString(Q3_REPORT, "published_date", "2026-11-15");
const Q3_COVERAGE_PERIOD = readDetailString(Q3_REPORT, "coverage_period", "2022—2026 年 10 月");

const Q2_ISSUE_LABEL = readDetailString(Q2_REPORT, "issue_label", "2026 年第 2 期");
const Q2_PUBLISHED_DATE = readDetailString(Q2_REPORT, "published_date", "2026-08-20");

const TOPIC_MRI_ISSUE_LABEL = readDetailString(TOPIC_MRI_REPORT, "issue_label", "2026 深度专题第 1 期");
const TOPIC_MRI_PUBLISHED_DATE = readDetailString(TOPIC_MRI_REPORT, "published_date", "2026-11-20");

const TOPIC_POLICY_ISSUE_LABEL = readDetailString(TOPIC_POLICY_REPORT, "issue_label", "2026 深度专题第 2 期");
const TOPIC_POLICY_PUBLISHED_DATE = readDetailString(TOPIC_POLICY_REPORT, "published_date", "2026-10-28");

const Q3_OBJECTIVE_SUMMARY =
  "结合联影医疗 2025 年年度报告（研发投入占营业收入 18.99%）与海关 2024 年磁共振整机（2.63 亿美元）及零件（3.12 亿美元）税号对账数据，梳理超高场磁共振获批、公开采购与临床启用进展。";

const Q2_OBJECTIVE_SUMMARY =
  "基于 164 项 8 位医疗器械海关税号，按贸易伙伴分组监测主要医疗器械大类进口来源集中度变化与供应结构情况。";

const TOPIC_MRI_SUMMARY =
  "解析 5.0T 超导磁体与多源并行射频激发技术原理，串联国械注准20223061141、YY 9706.233-2021 标准、海关整机与零件对账及公立医院公开招标与启用记录。";

const TOPIC_POLICY_SUMMARY =
  "梳理国发〔2024〕7号医疗卫生装备大规模设备更新条款与工信厅联科函〔2023〕218号揭榜挂帅重点攻关布局，并结合审评指导原则与外贸实采走势开展监测。";

/**
 * 构建首页 4 帧焦点轮播内容（2 篇权威发布 + 2 个深度专题，与下方 Band 2 监测数据零重复，平实政务公报语气）。
 */
export function buildHeroSlides(): readonly HeroCarouselSlide[] {
  return [
    {
      id: "slide-report-q3",
      kind: "report-q3",
      thumbLabel: "第 3 期磁共振产业链报告",
      title: Q3_REPORT.title,
      synopsis: `发布于 ${Q3_PUBLISHED_DATE}，统计覆盖 ${Q3_COVERAGE_PERIOD}。${Q3_OBJECTIVE_SUMMARY}`,
      href: `/reports/${Q3_REPORT.slug}`,
      ctaLabel: "查看报告详情",
      posterLines: ["高端医学影像与磁共振", "产业链运行监测报告"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-report-q2",
      kind: "report-q2",
      thumbLabel: "第 2 期零部件供应链报告",
      title: Q2_REPORT.title,
      synopsis: `发布于 ${Q2_PUBLISHED_DATE}，${Q2_OBJECTIVE_SUMMARY}`,
      href: `/reports/${Q2_REPORT.slug}`,
      ctaLabel: "查看报告详情",
      posterLines: ["医疗装备关键零部件", "供应链韧性评估报告"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-topic-mri",
      kind: "topic-mri",
      thumbLabel: "5.0T 超导磁共振专题",
      title: TOPIC_MRI_REPORT.title,
      synopsis: `发布于 ${TOPIC_MRI_PUBLISHED_DATE}，${TOPIC_MRI_SUMMARY}`,
      href: `/reports/${TOPIC_MRI_REPORT.slug}`,
      ctaLabel: "查看深度专题",
      posterLines: ["5.0T 超导磁共振", "全流程临床监测专题"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-topic-policy",
      kind: "topic-policy",
      thumbLabel: "医疗设备更新政策专题",
      title: TOPIC_POLICY_REPORT.title,
      synopsis: `发布于 ${TOPIC_POLICY_PUBLISHED_DATE}，${TOPIC_POLICY_SUMMARY}`,
      href: `/reports/${TOPIC_POLICY_REPORT.slug}`,
      ctaLabel: "查看政策专题",
      posterLines: ["医疗装备大规模更新", "与重点攻关政策专题"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
  ] as const;
}

/**
 * 动态生成首页「ITEI 研判」5 条平实客观公报要点（零虚构数、不斩钉截铁）。
 */
export function buildHomepageInsights(
  tradeSnap: TradeOverviewPublished | null,
  regSummary: RegSummaryResponse = SEED_REG_SUMMARY,
  regItems: readonly Pick<RegSpecialReviewListItem, "applicant_name" | "product_category" | "region">[] = REG_SEED_SPECIAL_REVIEWS,
): readonly HomepageInsight[] {
  const fullYears = (tradeSnap?.annualTrend ?? []).filter((p) => !p.isPartial);
  const latestFullYear = fullYears[fullYears.length - 1] ?? null;

  const sortedCats = tradeSnap
    ? [...tradeSnap.categories].sort(
        (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
      )
    : [];
  const topCat = sortedCats[0] ?? null;

  const regTotal =
    regSummary.regular.total + regSummary.innovation.total + regSummary.priority.total;
  const firmCount = new Set(regItems.map((it) => it.applicant_name.trim()).filter(Boolean)).size;
  const catCountMap = new Map<string, number>();
  for (const it of regItems) {
    catCountMap.set(it.product_category, (catCountMap.get(it.product_category) ?? 0) + 1);
  }
  const topRegCats = [...catCountMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .slice(0, 2);
  const topRegCatPhrase =
    topRegCats.length >= 2
      ? `${topRegCats[0]![0]}（${topRegCats[0]![1]} 项）与${topRegCats[1]![0]}（${topRegCats[1]![1]} 项）数量居前`
      : "覆盖医学影像、体外诊断等多个第三类器械领域";

  // DIKW 第二层（ITEI 研判 · 成果库）5 条严格一一对齐五类真实多形态成果页
  const insight1: HomepageInsight = latestFullYear
    ? {
        id: "ins-trade-annual",
        domainTag: "统计图表",
        title: `${latestFullYear.year} 年全年医疗器械进出口总额 ${formatYi2(latestFullYear.totalUsd)} 亿美元，出口 ${formatYi2(latestFullYear.exportUsd)} 亿美元、进口 ${formatYi2(latestFullYear.importUsd)} 亿美元`,
        href: "/statistics/STAT-TRD-OVERALL-ANNUAL",
      }
    : {
        id: "ins-trade-mri",
        domainTag: "统计图表",
        title: "2024 年起海关磁共振专用零件进口额（3.12 亿美元）反超成套整机（2.63 亿美元）",
        href: "/statistics/STAT-TRD-MRI-HS8",
      };

  const insight2: HomepageInsight =
    tradeSnap && topCat
      ? {
          id: "ins-trade-latest",
          domainTag: "监测简报",
          title: `${formatTradePeriodLabel(tradeSnap.period)}医疗器械进出口 ${formatYi2(tradeSnap.totals.totalUsd)} 亿美元，${topCat.category}${/[A-Za-z0-9]$/.test(topCat.category) ? " " : ""}合计 ${formatYi2(topCat.importUsd + topCat.exportUsd)} 亿美元居首位`,
          href: "/statistics/STAT-TRD-MONTHLY-BRIEFING",
        }
      : {
          id: "ins-trade-yoy",
          domainTag: "统计图表",
          title: "2022 至 2025 年中国海关医疗器械出口额年度变动情况及基数背景说明",
          href: "/statistics/STAT-GROWTH-MEDTECH-YOY",
        };

  return [
    insight1,
    insight2,
    {
      id: "ins-reg-structure",
      domainTag: "结构化表单",
      title: `三通道注册审批实采记录 ${regTotal} 项涉及 ${firmCount} 家企业，${topRegCatPhrase}`,
      href: "/statistics/STAT-REG-CHANNELS-MATRIX",
    },
    {
      id: "ins-innov-model",
      domainTag: "技术规格",
      title: `5.0 T 超导磁共振 ${UMR_JUPITER_MODEL.code ?? "uMR Jupiter"} 与 3.0 T uMR 880 核心规格、UDI 与注册准入对照`,
      href: "/statistics/STAT-PRD-5T-MRI-SPEC",
    },
    {
      id: "ins-ent-pool",
      domainTag: "企业名录",
      title: "医疗器械标杆企业池（全球 Medtech Big 100 与 A股/港股 175 家上市企业）官网无损 Logo 画廊",
      href: "/statistics/STAT-ENT-BENCHMARK-POOL",
    },
  ] as const;
}

export const ISSUE = {
  heroTitle: Q3_REPORT.title,
  issueNo: Q3_ISSUE_LABEL,
  publishedAt: Q3_PUBLISHED_DATE,
  latestReportHref: `/reports/${Q3_REPORT.slug}`,

  /** 首屏 4 帧焦点（全部归属第三层权威发布：2 篇研究报告 + 2 篇深度专题） */
  heroSlides: buildHeroSlides(),

  /** 默认无实时贸易快照时的 5 条平实研判（全部指向第二层统计成果库，随实时快照升级） */
  homepageInsights: buildHomepageInsights(null, SEED_REG_SUMMARY, REG_SEED_SPECIAL_REVIEWS),

  /** 首页「权威发布」4 篇深度研究报告与专题（按发布日期倒序，同步 V2 种子报告库） */
  homepageBriefings: [
    {
      id: TOPIC_MRI_REPORT.id,
      issueTag: `${TOPIC_MRI_ISSUE_LABEL} · ${TOPIC_MRI_REPORT.subkind ?? "深度技术专题"}`,
      date: TOPIC_MRI_PUBLISHED_DATE,
      title: TOPIC_MRI_REPORT.title,
      takeaway: TOPIC_MRI_SUMMARY,
      href: `/reports/${TOPIC_MRI_REPORT.slug}`,
    },
    {
      id: Q3_REPORT.id,
      issueTag: `${Q3_ISSUE_LABEL} · ${Q3_REPORT.subkind ?? "季度专题报告"}`,
      date: Q3_PUBLISHED_DATE,
      title: Q3_REPORT.title,
      takeaway: Q3_OBJECTIVE_SUMMARY,
      href: `/reports/${Q3_REPORT.slug}`,
    },
    {
      id: TOPIC_POLICY_REPORT.id,
      issueTag: `${TOPIC_POLICY_ISSUE_LABEL} · ${TOPIC_POLICY_REPORT.subkind ?? "产业政策专题"}`,
      date: TOPIC_POLICY_PUBLISHED_DATE,
      title: TOPIC_POLICY_REPORT.title,
      takeaway: TOPIC_POLICY_SUMMARY,
      href: `/reports/${TOPIC_POLICY_REPORT.slug}`,
    },
    {
      id: Q2_REPORT.id,
      issueTag: `${Q2_ISSUE_LABEL} · ${Q2_REPORT.subkind ?? "季度专题报告"}`,
      date: Q2_PUBLISHED_DATE,
      title: Q2_REPORT.title,
      takeaway: Q2_OBJECTIVE_SUMMARY,
      href: `/reports/${Q2_REPORT.slug}`,
    },
  ] satisfies readonly HomepageBriefing[],
} as const;
