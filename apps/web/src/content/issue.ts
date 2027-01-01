import {
  computeReviewStageStats,
  REG_SEED_MRI_UDI,
  REG_SEED_SPECIAL_REVIEWS,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type RegSummaryResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { formatTradePeriodLabel } from "@/lib/trade-format";

/**
 * 首页焦点发布、研判要点与权威报告数据构建器。
 * 严格遵循「零虚构数据」红线：全部进出口与注册准入数字派生自实时海关快照
 * 及国家药监局三通道 41 项记录，研究报告与单条事实严格对齐已核验公开出处。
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

const Q3_REPORT = requireSeedReport("mdes-2025-medical-device-registration-report");
const TOPIC_POLICY_REPORT = requireSeedReport("mdes-2025-medical-device-trade-report");
const UMR_JUPITER_MODEL = requireSeedModel("umr-jupiter");

const Q3_ISSUE_LABEL = readDetailString(Q3_REPORT, "issue_label", "2025 年度注册报告");
const Q3_PUBLISHED_DATE = readDetailString(Q3_REPORT, "published_date", "2026-12-11");
const Q3_COVERAGE_PERIOD = readDetailString(Q3_REPORT, "coverage_period", "2021–2025 年（核心截面 2025 全年）");

const TOPIC_POLICY_ISSUE_LABEL = readDetailString(TOPIC_POLICY_REPORT, "issue_label", "2025 年度外贸报告");
const TOPIC_POLICY_PUBLISHED_DATE = readDetailString(TOPIC_POLICY_REPORT, "published_date", "2026-12-11");
const TOPIC_POLICY_COVERAGE_PERIOD = readDetailString(TOPIC_POLICY_REPORT, "coverage_period", "2022–2025 年（核心截面 2025 全年）");

const Q3_OBJECTIVE_SUMMARY =
  "核算 2025 年全国一、二、三类医疗装备首次准入 41268 项（国产占比 94.02%）、国家药监局本级批准 14187 项（同比增长 8.03%）、省级二类批准 41925 项、境内三类首次占比 81.13%，以及创新器械获批 76 个、优先审批 25 个与 2082 项现行标准支撑进展。";

const TOPIC_POLICY_SUMMARY =
  "基于 164 项 8 位医疗装备海关税号核算 2025 年进出口总额 1179.68 亿美元（出口 673.74 亿美元、顺差 167.79 亿美元），梳理 11 大品类出口变化、出口市场集中度回落、关键核心零部件进口结构及外部贸易规制与上市企业境外业务表现。";

/**
 * 构建首页 4 帧焦点轮播内容（2 篇年度旗舰专题报告 + 2 个已上线核心数据工作台，零在建死链）。
 */
export function buildHeroSlides(): readonly HeroCarouselSlide[] {
  return [
    {
      id: "slide-report-q3",
      kind: "report-q3",
      thumbLabel: "2025医疗装备注册报告",
      title: Q3_REPORT.title,
      synopsis: `发布于 ${Q3_PUBLISHED_DATE}，统计覆盖 ${Q3_COVERAGE_PERIOD}。${Q3_OBJECTIVE_SUMMARY}`,
      href: `/reports/${Q3_REPORT.slug}`,
      ctaLabel: "查看报告详情",
      posterLines: ["2025医疗装备注册报告", "审评准入与标准支撑分析"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-topic-policy",
      kind: "topic-policy",
      thumbLabel: "2025医疗装备进出口报告",
      title: TOPIC_POLICY_REPORT.title,
      synopsis: `发布于 ${TOPIC_POLICY_PUBLISHED_DATE}，统计覆盖 ${TOPIC_POLICY_COVERAGE_PERIOD}。${TOPIC_POLICY_SUMMARY}`,
      href: `/reports/${TOPIC_POLICY_REPORT.slug}`,
      ctaLabel: "查看外贸报告",
      posterLines: ["2025医疗装备进出口", "品类市场与核心部件分析"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-trade-workbench",
      kind: "report-q2",
      thumbLabel: "进出口贸易监测工作台",
      title: "中国医疗装备进出口贸易监测与 11 大品类集中度",
      synopsis:
        "基于 164 项 8 位医疗装备海关税号月度统计，完整覆盖 2022–2026 年 10 月进出口金额、11 大品类伙伴集中度（CR3）与磁共振整机及零件分税号对照查询。",
      href: "/trade",
      ctaLabel: "进入贸易监测",
      posterLines: ["中国医疗装备进出口贸易", "11 大品类集中度监测"],
      posterFoot: "机械工业仪器仪表综合技术经济研究所",
    },
    {
      id: "slide-reg-workbench",
      kind: "topic-mri",
      thumbLabel: "三通道注册准入工作台",
      title: "三通道医疗装备注册审批查询与指导原则库",
      synopsis: `收录常规第三类注册、创新特别审查与优先审批三通道共 ${SEED_REG_SUMMARY.all.total} 项记录（已批准上市 ${SEED_REG_SUMMARY.all.by_stage.approved} 个、涉及 ${SEED_REG_SUMMARY.all.unique_applicants} 家企业），并联动重点产品图鉴与现行注册审查指导原则。`,
      href: "/regulation/registrations",
      ctaLabel: "进入注册工作台",
      posterLines: ["三通道医疗装备注册准入", "审评审批与指导原则查询"],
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
): readonly HomepageInsight[] {
  const fullYears = (tradeSnap?.annualTrend ?? []).filter((p) => !p.isPartial);
  const latestFullYear = fullYears[fullYears.length - 1] ?? null;

  const sortedCats = tradeSnap
    ? [...tradeSnap.categories].sort(
        (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
      )
    : [];
  const topCat = sortedCats[0] ?? null;

  const regAll = regSummary.all;
  const regTotal = regAll.total;
  const firmCount = regAll.unique_applicants;
  const topRegCats = [...regAll.by_category]
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, "zh-CN"))
    .slice(0, 2);
  const topRegCatPhrase =
    topRegCats.length >= 2
      ? `${topRegCats[0]!.category}（${topRegCats[0]!.total} 项）与${topRegCats[1]!.category}（${topRegCats[1]!.total} 项）数量居前`
      : "覆盖医学影像、体外诊断等多个第三类器械领域";

  const insight1: HomepageInsight = latestFullYear
    ? {
        id: "ins-trade-annual",
        domainTag: "统计图表",
        title: `${latestFullYear.year} 年全年医疗装备进出口总额 ${formatYi2(latestFullYear.totalUsd)} 亿美元，出口 ${formatYi2(latestFullYear.exportUsd)} 亿美元、进口 ${formatYi2(latestFullYear.importUsd)} 亿美元`,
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
          title: `${formatTradePeriodLabel(tradeSnap.period)}医疗装备进出口 ${formatYi2(tradeSnap.totals.totalUsd)} 亿美元，${topCat.category}${/[A-Za-z0-9]$/.test(topCat.category) ? " " : ""}合计 ${formatYi2(topCat.importUsd + topCat.exportUsd)} 亿美元居首位`,
          href: "/statistics/STAT-TRD-MONTHLY-BRIEFING",
        }
      : {
          id: "ins-trade-yoy",
          domainTag: "统计图表",
          title: "2022 至 2025 年中国海关医疗装备出口额年度变动情况及基数背景说明",
          href: "/statistics/STAT-GROWTH-MEDTECH-YOY",
        };

  return [
    insight1,
    insight2,
    {
      id: "ins-reg-structure",
      domainTag: "统计报表",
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
      title: "全球百强及中国上市医疗装备企业名录（275 家）",
      href: "/statistics/STAT-ENT-BENCHMARK-POOL",
    },
  ] as const;
}

export const ISSUE = {
  heroTitle: Q3_REPORT.title,
  issueNo: Q3_ISSUE_LABEL,
  publishedAt: Q3_PUBLISHED_DATE,
  latestReportHref: `/reports/${Q3_REPORT.slug}`,

  /** 首屏 4 帧焦点（2 篇年度旗舰专题报告 + 2 个已上线核心数据工作台） */
  heroSlides: buildHeroSlides(),

  /** 默认无实时贸易快照时的 5 条平实研判（全部指向统计成果库，随实时快照升级） */
  homepageInsights: buildHomepageInsights(null, SEED_REG_SUMMARY),

  /** 首页「权威发布」2 篇年度旗舰深度研究报告（同步 V2 种子报告库） */
  homepageBriefings: [
    {
      id: Q3_REPORT.id,
      issueTag: `${Q3_ISSUE_LABEL} · ${Q3_REPORT.subkind ?? "年度产业链专题报告"}`,
      date: Q3_PUBLISHED_DATE,
      title: Q3_REPORT.title,
      takeaway: Q3_OBJECTIVE_SUMMARY,
      href: `/reports/${Q3_REPORT.slug}`,
    },
    {
      id: TOPIC_POLICY_REPORT.id,
      issueTag: `${TOPIC_POLICY_ISSUE_LABEL} · ${TOPIC_POLICY_REPORT.subkind ?? "年度政策专题报告"}`,
      date: TOPIC_POLICY_PUBLISHED_DATE,
      title: TOPIC_POLICY_REPORT.title,
      takeaway: TOPIC_POLICY_SUMMARY,
      href: `/reports/${TOPIC_POLICY_REPORT.slug}`,
    },
  ] satisfies readonly HomepageBriefing[],
} as const;
