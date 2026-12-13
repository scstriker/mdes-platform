/**
 * 演示版（npm run build:demo）的浏览器内 API：不连后端，在内存里实现与真实 API 相同的接口与错误体，
 * 让页面可以完整交互。预置数据：99 个指标（data/indicators_seed.json）+ README 样例 + 虚构演示数据 + V2 标准统计与实体目录。
 * 导入用 @mdes/shared 的同一套解析器；数据只在内存里，刷新页面即重置。
 */
import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeSnapshotToStatistics,
  buildCatalogRecordHref,
  canonicalizeDimsJson,
  computeReviewStageStats,
  computeStatisticContentHash,
  detectCatalogAliasCorrection,
  errorBody,
  extractProductImageFromDocs,
  formatTradeStatisticVersion,
  LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
  matchesQuery,
  normalizeAliasKey,
  normalizeRegNo,
  normalizeTradeOverviewSnapshot,
  observationMatchesQuery,
  parseObservationCsv,
  parseTradePeriod,
  parseTradeStatisticVersion,
  REG_CHANNEL_TYPES,
  REG_REVIEW_STAGES,
  REG_SCOPE_NOTICE,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  statMatchesCluster,
  tokenizeQuery,
  toStatisticListItem,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_RETIRED_STATISTIC_IDS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_ENTITY_RELATIONS,
  V2_SEED_STATISTICS,
  validateSourceDocPayload,
  validateSpecialReviewPayload,
  validateUdiPayload,
  type CatalogDetailResponse,
  type CatalogPage,
  type CatalogRecord,
  type ClusterStats,
  type ErrorCode,
  type ErrorParams,
  type GlobalSearchResult,
  type ImportBatch,
  type ImportResult,
  type ImportStatus,
  type Indicator,
  type Observation,
  type Phase,
  type RegChannelType,
  type RegImportErrorItem,
  type RegImportResponse,
  type RegReviewStage,
  type RegSearchHit,
  type RegSourceDocSummary,
  type RegSourceDocument,
  type RegSourceOrg,
  type RegSpecialReview,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
  type RegSpecialReviewListResponse,
  type RegUdiItem,
  type RegUdiListResponse,
  type Statistic,
  type StatisticDetailResponse,
  type StatisticListItem,
  type StatisticListPage,
  type StatisticVersionEntry,
  type StatisticVersionsResponse,
  type Stats,
  type TradeOverviewEmpty,
  type TradeOverviewPublished,
  type TradeStatisticAdapterRevision,
  type UnifiedSearchHit,
} from "@mdes/shared";
import seed from "../../../../data/indicators_seed.json";
import sampleCsv from "../../../../data/samples/trd_sample.csv?raw";
import { makeDemoCsv } from "../../../../scripts/make-demo-csv.mjs";
import { inferSourceKind } from "../../../api/src/inferSourceKind";

type SeedIndicator = (typeof seed.indicators)[number];

const LATENCY_MS = 180;
const OBSERVATION_LIMIT_MAX = 500;

const clusters = seed.clusters
  .map((c) => ({ code: c.code, name: c.name, subsystem_id: "med" }))
  .sort((a, b) => a.code.localeCompare(b.code));

const indicators: Indicator[] = seed.indicators
  .map((i: SeedIndicator) => ({
    id: i.id,
    cluster_code: i.cluster_code,
    name: i.name,
    phase: i.phase as Phase,
    update_freq: i.update_freq,
    source_kind: inferSourceKind(i.source, i.collect_method),
    phase_scope: i.phase_scope,
    obs_count: 0,
    latest_period: null,
    automation: i.automation || null,
    spec_json: {
      business_value: i.business_value,
      definition: i.definition,
      source: i.source,
      collect_method: i.collect_method,
      usage: i.usage,
      automation: i.automation,
      note: i.note,
    },
  }))
  .sort((a, b) => a.id.localeCompare(b.id));

const knownIds = new Set(indicators.map((i) => i.id));
const indicatorById = new Map(indicators.map((i) => [i.id, i]));
const observations: Observation[] = [];
const batches: ImportBatch[] = [];
let nextObservationId = 1;
let clock = Date.parse("2026-11-05T02:00:00Z");

// ==================== V2 内存版双平面存储 ====================

const latestStatById = new Map<string, Statistic>();
const statIdBySlug = new Map<string, string>();
const statVersionsById = new Map<string, Map<string, Statistic>>();
const retiredStatIdSet = new Set<string>(V2_RETIRED_STATISTIC_IDS);

for (const stat of [...V2_SEED_STATISTICS, ...V2_RETIRED_STATISTIC_SNAPSHOTS]) {
  latestStatById.set(stat.statistic_id, stat);
  statIdBySlug.set(stat.slug, stat.statistic_id);
  const vMap = new Map<string, Statistic>();
  vMap.set(stat.version, stat);
  statVersionsById.set(stat.statistic_id, vMap);
}

for (const hist of V2_HISTORICAL_STATISTIC_VERSIONS) {
  let vMap = statVersionsById.get(hist.statistic_id);
  if (!vMap) {
    vMap = new Map<string, Statistic>();
    statVersionsById.set(hist.statistic_id, vMap);
  }
  if (!vMap.has(hist.version)) {
    vMap.set(hist.version, hist);
  }
}

const catalogRecords: CatalogRecord[] = [...V2_SEED_CATALOG_RECORDS];

// ==================== 0011 注册准入与磁共振 UDI 内存存储 ====================

const regSourceDocs = new Map<string, RegSourceDocument>(
  REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, { ...d, parsed_json: { ...d.parsed_json } }]),
);
const regSpecialReviews = new Map<string, RegSpecialReview>(
  REG_SEED_SPECIAL_REVIEWS.map((r) => [r.id, { ...r }]),
);
const regUdiItems = new Map<string, RegUdiItem>(REG_SEED_MRI_UDI.map((u) => [u.udi_di, { ...u }]));

const REG_IMPORT_MAX_ROWS = 200;

const REG_STAGE_LABEL: Record<RegReviewStage, string> = {
  publicized: "公示中",
  under_review: "审评中",
  approved: "已获批",
  withdrawn: "已撤回",
};

const REG_SOURCE_ORG_LABEL: Record<RegSourceOrg, string> = {
  CMDE: "国家药监局器审中心（CMDE）",
  NMPA: "国家药监局（NMPA）",
  "NMPA-UDID": "国家药监局 UDID",
};

function toRegSourceDocSummary(doc: RegSourceDocument): RegSourceDocSummary {
  const base: RegSourceDocSummary = {
    doc_id: doc.doc_id,
    doc_type: doc.doc_type,
    title: doc.title,
    source_org: doc.source_org,
    source_url: doc.source_url,
    published_date: doc.published_date,
  };
  if (doc.doc_type === "cmde_review_report_pdf" || doc.page_count !== null || doc.excerpt_page !== null) {
    base.page_count = doc.page_count;
    base.excerpt_page = doc.excerpt_page;
  }
  return base;
}

function scoreRegReviewQuery(review: RegSpecialReview, rawQ: string): number {
  const trimmed = rawQ.trim();
  const tokens = tokenizeQuery(trimmed);
  if (tokens.length === 0) return 1;

  const normQ = normalizeAliasKey(trimmed);
  const normRegRes = normalizeRegNo(trimmed);
  const exactReg = normRegRes.ok ? normRegRes.normalized : null;

  if (
    (exactReg && review.reg_no === exactReg) ||
    (review.reg_no && normalizeAliasKey(review.reg_no) === normQ) ||
    normalizeAliasKey(review.acceptance_or_batch_no) === normQ ||
    review.id.toLowerCase() === trimmed.toLowerCase()
  ) {
    return 100;
  }

  const primaryDoc = regSourceDocs.get(review.primary_doc_id);
  const reportDoc = review.review_report_doc_id ? regSourceDocs.get(review.review_report_doc_id) : undefined;
  const haystack = [
    review.id,
    review.acceptance_or_batch_no,
    review.product_name,
    review.product_category,
    review.applicant_name,
    review.enterprise_slug ?? "",
    review.region,
    review.reg_no ?? "",
    review.reason_or_highlight,
    REG_STAGE_LABEL[review.review_stage],
    primaryDoc?.title ?? "",
    primaryDoc?.excerpt_text ?? "",
    reportDoc?.title ?? "",
    reportDoc?.excerpt_text ?? "",
  ].join(" ");

  if (matchesQuery(haystack, tokens)) {
    return review.product_name.toLowerCase().includes(trimmed.toLowerCase()) ? 70 : 50;
  }
  return 0;
}

function scoreRegUdiQuery(item: RegUdiItem, rawQ: string): number {
  const trimmed = rawQ.trim();
  const tokens = tokenizeQuery(trimmed);
  if (tokens.length === 0) return 1;

  const normQ = normalizeAliasKey(trimmed);
  const normRegRes = normalizeRegNo(trimmed);
  const exactReg = normRegRes.ok ? normRegRes.normalized : null;

  if (
    item.udi_di === trimmed ||
    normalizeAliasKey(item.udi_di) === normQ ||
    (exactReg && item.reg_no === exactReg) ||
    normalizeAliasKey(item.reg_no) === normQ
  ) {
    return 100;
  }

  const haystack = [
    item.udi_di,
    item.issuing_agency,
    item.reg_no,
    item.product_name,
    item.model_spec,
    item.package_level,
    item.enterprise_name,
    item.enterprise_slug ?? "",
    item.model_slug ?? "",
    item.category_code,
    item.category_label,
  ].join(" ");

  if (matchesQuery(haystack, tokens)) {
    return item.model_spec.toLowerCase().includes(trimmed.toLowerCase()) ? 70 : 50;
  }
  return 0;
}

function searchDemoRegHits(rawQ: string, limit: number): RegSearchHit[] {
  const trimmed = rawQ.trim();
  if (!trimmed) return [];

  const scored: Array<{ priority: number; hit: RegSearchHit }> = [];

  for (const r of regSpecialReviews.values()) {
    const score = scoreRegReviewQuery(r, trimmed);
    if (score <= 0) continue;
    const primaryDoc = regSourceDocs.get(r.primary_doc_id);
    scored.push({
      priority: score,
      hit: {
        id: r.id,
        kind: r.channel_type,
        title: r.product_name,
        subtitle: `${r.applicant_name} · ${REG_STAGE_LABEL[r.review_stage]}`,
        code: r.reg_no ?? r.acceptance_or_batch_no,
        ...(r.region ? { region: r.region } : {}),
        stage: r.review_stage,
        href: `/regulation/registrations?tab=${r.channel_type}&id=${encodeURIComponent(r.id)}`,
        source_label: REG_SOURCE_ORG_LABEL[primaryDoc?.source_org ?? "CMDE"],
      },
    });
  }

  for (const u of regUdiItems.values()) {
    const score = scoreRegUdiQuery(u, trimmed);
    if (score <= 0) continue;
    scored.push({
      priority: score,
      hit: {
        id: u.udi_di,
        kind: "udi",
        title: `${u.product_name}（${u.model_spec}）`,
        subtitle: `${u.enterprise_name} · ${u.reg_no}`,
        code: u.udi_di,
        href: u.model_slug
          ? `/products/${encodeURIComponent(u.model_slug)}`
          : `/products?channel=udi&q=${encodeURIComponent(u.udi_di)}`,
        source_label: REG_SOURCE_ORG_LABEL["NMPA-UDID"],
      },
    });
  }

  scored.sort((a, b) => b.priority - a.priority || a.hit.id.localeCompare(b.hit.id));
  const seen = new Set<string>();
  const out: RegSearchHit[] = [];
  for (const entry of scored) {
    if (seen.has(entry.hit.id)) continue;
    seen.add(entry.hit.id);
    out.push(entry.hit);
    if (out.length >= limit) break;
  }
  return out;
}

const DEMO_DICT_VERSION = "202601";

type DemoTradeReleaseEntry = {
  releaseId: string;
  dictVersion: string;
  publishedMonths: string[];
  availablePeriods: string[];
  createdAt: string;
};

function makeDemoTradeSnapshot(opts: {
  period: string;
  releaseId: string;
  trendReleaseId?: string;
  trendAnchorPeriod?: string;
  availablePeriods: string[];
  months: string[];
  totals: TradeOverviewPublished["totals"];
  concentration?: TradeOverviewPublished["concentration"];
  annualTrend: TradeOverviewPublished["annualTrend"];
  sameWindowTrend?: TradeOverviewPublished["sameWindowTrend"];
  headline: string;
  multiYearParagraph: string;
  categories?: TradeOverviewPublished["categories"];
  partners?: TradeOverviewPublished["partners"];
}): TradeOverviewPublished {
  return {
    status: "published",
    period: opts.period,
    source: "china_customs",
    dictVersion: DEMO_DICT_VERSION,
    releaseId: opts.releaseId,
    trendReleaseId: opts.trendReleaseId ?? opts.releaseId,
    trendAnchorPeriod: opts.trendAnchorPeriod ?? opts.period,
    units: {
      amount: "USD",
      displayAmount: "100M_USD",
      share: "PCT",
      cr: "PCT",
      hhi: "0_10000",
    },
    availablePeriods: opts.availablePeriods,
    coverage: {
      months: opts.months,
      expectedMonths: opts.months.length,
      coveredMonths: opts.months.length,
      applicableHs8Count: 164,
      coveredHs8Count: 164,
      notApplicableHs8Count: 0,
    },
    sourceBatches: [],
    totals: opts.totals,
    groupingTotals: {
      product: { importUsd: opts.totals.importUsd, exportUsd: opts.totals.exportUsd },
      partner: { importUsd: opts.totals.importUsd, exportUsd: opts.totals.exportUsd, count: 130 },
      regime: { importUsd: opts.totals.importUsd, exportUsd: opts.totals.exportUsd, count: 10 },
      region: { importUsd: opts.totals.importUsd, exportUsd: opts.totals.exportUsd, count: 31 },
    },
    concentration: opts.concentration ?? {
      import: { cr1: 20.7, cr3: 45.2, cr5: 60.1, hhi: 910, partnerCount: 130 },
      export: { cr1: 22.5, cr3: 32.4, cr5: 40.5, hhi: 640, partnerCount: 210 },
    },
    trend: [],
    annualTrend: opts.annualTrend,
    sameWindowTrend: opts.sameWindowTrend ?? null,
    narrativeSummary: {
      headline: opts.headline,
      scaleParagraph: opts.headline,
      multiYearParagraph: opts.multiYearParagraph,
      structureParagraph: "医用诊断装备与高值耗材构成双边进出口主力品类。",
      concentrationAlert: "高端影像关键部件进口来源维持较高集中度。",
    },
    categories: opts.categories ?? [],
    partners: opts.partners ?? [],
    regimes: [],
    regions: [],
    hsItems: [],
  };
}

const DEMO_ANNUAL_2022_2025: TradeOverviewPublished["annualTrend"] = [
  {
    period: "2022",
    year: 2022,
    coveredMonths: 12,
    importUsd: 52_053_930_331,
    exportUsd: 76_227_066_983,
    totalUsd: 128_280_997_314,
    balanceUsd: 24_173_136_652,
    importYoyPct: null,
    exportYoyPct: null,
    totalYoyPct: null,
    isPartial: false,
  },
  {
    period: "2023",
    year: 2023,
    coveredMonths: 12,
    importUsd: 51_517_666_731,
    exportUsd: 61_146_292_192,
    totalUsd: 112_663_958_923,
    balanceUsd: 9_628_625_461,
    importYoyPct: -1.5412,
    exportYoyPct: -19.79,
    totalYoyPct: -12.385,
    isPartial: false,
  },
  {
    period: "2024",
    year: 2024,
    coveredMonths: 12,
    importUsd: 51_544_896_192,
    exportUsd: 65_856_988_207,
    totalUsd: 117_401_884_399,
    balanceUsd: 14_312_092_015,
    importYoyPct: 0.0529,
    exportYoyPct: 7.704,
    totalYoyPct: 4.2054,
    isPartial: false,
  },
  {
    period: "2025",
    year: 2025,
    coveredMonths: 12,
    importUsd: 50_594_594_096,
    exportUsd: 67_373_643_850,
    totalUsd: 117_968_237_946,
    balanceUsd: 16_779_049_754,
    importYoyPct: -1.8436,
    exportYoyPct: 2.303,
    totalYoyPct: 0.4824,
    isPartial: false,
  },
];

const DEMO_TRADE_RELEASE_HIST_ID = "11111111-2222-3333-4444-555555555555";
const DEMO_TRADE_RELEASE_LATEST_ID = "20bd2985-105c-4927-982a-cbd68a71562b";

const demoTradeReleases: DemoTradeReleaseEntry[] = [
  {
    releaseId: DEMO_TRADE_RELEASE_LATEST_ID,
    dictVersion: DEMO_DICT_VERSION,
    publishedMonths: ["2025-12", "2026-10"],
    availablePeriods: ["2022", "2023", "2024", "2025", "2026-YTD-10", "2026-10"],
    createdAt: "2026-11-26T12:00:00Z",
  },
  {
    releaseId: DEMO_TRADE_RELEASE_HIST_ID,
    dictVersion: DEMO_DICT_VERSION,
    publishedMonths: ["2025-12"],
    availablePeriods: ["2022", "2023", "2024", "2025", "2025-12"],
    createdAt: "2026-02-15T08:00:00Z",
  },
];

const demoTradeSnapshotHist2025 = makeDemoTradeSnapshot({
  period: "2025-12",
  releaseId: DEMO_TRADE_RELEASE_HIST_ID,
  availablePeriods: ["2022", "2023", "2024", "2025", "2025-12"],
  months: ["2025-12"],
  totals: {
    importUsd: 50_594_594_096,
    exportUsd: 67_373_643_850,
    totalUsd: 117_968_237_946,
    balanceUsd: 16_779_049_754,
    importYoyPct: -1.8436,
    exportYoyPct: 2.303,
    totalYoyPct: 0.4824,
  },
  annualTrend: DEMO_ANNUAL_2022_2025,
  headline: "2025 年中国医疗器械海关进出口总额 1179.68 亿美元，同比增长 0.48%，贸易顺差 167.79 亿美元。",
  multiYearParagraph:
    "2022–2025 年中国医疗器械进出口总额由 1282.81 亿美元演进至 1179.68 亿美元，2025 年出口 673.74 亿美元、进口 505.95 亿美元，贸易顺差 167.79 亿美元。",
});

const demoTradeSnapshotLatest = makeDemoTradeSnapshot({
  period: "2026-10",
  releaseId: DEMO_TRADE_RELEASE_LATEST_ID,
  availablePeriods: ["2022", "2023", "2024", "2025", "2026-YTD-10", "2026-10"],
  months: ["2026-10"],
  totals: {
    importUsd: 4_022_294_538,
    exportUsd: 6_463_795_272,
    totalUsd: 10_486_089_810,
    balanceUsd: 2_441_500_734,
    importYoyPct: -5.9961,
    exportYoyPct: 23.1612,
    totalYoyPct: 10.0659,
  },
  concentration: {
    import: { cr1: 20.7, cr3: 45.2, cr5: 60.1, hhi: 910, partnerCount: 130 },
    export: { cr1: 22.5, cr3: 32.4, cr5: 40.5, hhi: 640, partnerCount: 210 },
  },
  annualTrend: [
    ...DEMO_ANNUAL_2022_2025,
    {
      period: "2026-YTD-10",
      year: 2026,
      coveredMonths: 10,
      importUsd: 40_928_652_258,
      exportUsd: 62_255_563_151,
      totalUsd: 103_184_215_409,
      balanceUsd: 21_326_910_893,
      importYoyPct: -2.5425,
      exportYoyPct: 13.4739,
      totalYoyPct: 6.5295,
      isPartial: true,
    },
  ],
  headline:
    "2026 年 10 月中国医疗器械海关进出口总额 104.86 亿美元（同比增长 10.07%），出口 64.64 亿美元、进口 40.22 亿美元，贸易顺差 24.42 亿美元。",
  multiYearParagraph:
    "2022–2025 完整年度中国医疗器械进出口总额由 1282.81 亿美元演进至 1179.68 亿美元；2026 年 1–10 月累计进出口 1031.84 亿美元（同比增长 6.53%），出口同比增长 13.47% 带动贸易顺差扩大至 213.27 亿美元。",
  categories: [
    {
      categoryId: "ivd",
      category: "IVD",
      order: 6,
      hs8Count: 24,
      hsRange: "3002 / 3822 / 9027",
      importUsd: 2_179_000_000,
      exportUsd: 843_000_000,
      balanceUsd: -1_336_000_000,
      importYoyPct: -2.1,
      exportYoyPct: 11.2,
      importConcentration: { cr1: 20.4, cr3: 49.45, cr5: 66.2, hhi: 1020, partnerCount: 82 },
      exportConcentration: { cr1: 18.2, cr3: 34.5, cr5: 46.8, hhi: 670, partnerCount: 158 },
      topImportPartners: ["美国", "德国", "日本"],
      topExportPartners: ["美国", "德国", "荷兰"],
    },
    {
      categoryId: "infection",
      category: "感染防护与医院配套",
      order: 11,
      hs8Count: 74,
      hsRange: "3005 / 4015 / 9402",
      importUsd: 112_000_000,
      exportUsd: 1_686_000_000,
      balanceUsd: 1_574_000_000,
      importYoyPct: -1.8,
      exportYoyPct: 18.4,
      importConcentration: { cr1: 14.2, cr3: 31.37, cr5: 44.8, hhi: 580, partnerCount: 112 },
      exportConcentration: { cr1: 21.6, cr3: 38.4, cr5: 49.2, hhi: 720, partnerCount: 192 },
      topImportPartners: ["美国", "德国", "马来西亚"],
      topExportPartners: ["美国", "日本", "德国"],
    },
    {
      categoryId: "rehab",
      category: "康复医疗装备",
      order: 7,
      hs8Count: 15,
      hsRange: "8713 / 9019 / 9021",
      importUsd: 196_000_000,
      exportUsd: 1_388_000_000,
      balanceUsd: 1_192_000_000,
      importYoyPct: -3.4,
      exportYoyPct: 21.8,
      importConcentration: { cr1: 19.2, cr3: 42.38, cr5: 58.6, hhi: 840, partnerCount: 76 },
      exportConcentration: { cr1: 23.4, cr3: 39.1, cr5: 50.4, hhi: 760, partnerCount: 184 },
      topImportPartners: ["美国", "德国", "日本"],
      topExportPartners: ["美国", "德国", "英国"],
    },
    {
      categoryId: "diagnosis",
      category: "医用诊断装备",
      order: 1,
      hs8Count: 22,
      hsRange: "9018 / 9022",
      importUsd: 382_000_000,
      exportUsd: 865_000_000,
      balanceUsd: 483_000_000,
      importYoyPct: -4.2,
      exportYoyPct: 12.6,
      importConcentration: { cr1: 28.6, cr3: 64.7, cr5: 78.9, hhi: 1580, partnerCount: 65 },
      exportConcentration: { cr1: 19.4, cr3: 35.8, cr5: 48.1, hhi: 730, partnerCount: 174 },
      topImportPartners: ["德国", "美国", "日本"],
      topExportPartners: ["美国", "荷兰", "印度"],
    },
    {
      categoryId: "therapy",
      category: "治疗装备",
      order: 2,
      hs8Count: 25,
      hsRange: "9018 / 9022",
      importUsd: 412_000_000,
      exportUsd: 718_000_000,
      balanceUsd: 306_000_000,
      importYoyPct: -1.4,
      exportYoyPct: 14.2,
      importConcentration: { cr1: 27.2, cr3: 60.69, cr5: 76.4, hhi: 1460, partnerCount: 68 },
      exportConcentration: { cr1: 20.1, cr3: 36.2, cr5: 47.6, hhi: 740, partnerCount: 168 },
      topImportPartners: ["美国", "德国", "瑞士"],
      topExportPartners: ["美国", "德国", "英国"],
    },
    {
      categoryId: "implant",
      category: "植介入器械",
      order: 5,
      hs8Count: 19,
      hsRange: "9021",
      importUsd: 318_000_000,
      exportUsd: 534_000_000,
      balanceUsd: 216_000_000,
      importYoyPct: 0.6,
      exportYoyPct: 15.8,
      importConcentration: { cr1: 18.5, cr3: 42.18, cr5: 58.3, hhi: 860, partnerCount: 74 },
      exportConcentration: { cr1: 17.8, cr3: 33.6, cr5: 45.4, hhi: 660, partnerCount: 142 },
      topImportPartners: ["美国", "瑞士", "德国"],
      topExportPartners: ["美国", "德国", "日本"],
    },
  ],
  partners: [
    {
      partnerCode: "502",
      partnerName: "美国",
      importUsd: 832_000_000,
      exportUsd: 1_455_000_000,
      balanceUsd: 623_000_000,
      importSharePct: 20.7,
      exportSharePct: 22.5,
      topCategory: "IVD",
    },
    {
      partnerCode: "304",
      partnerName: "德国",
      importUsd: 595_000_000,
      exportUsd: 349_000_000,
      balanceUsd: -246_000_000,
      importSharePct: 14.8,
      exportSharePct: 5.4,
      topCategory: "医用诊断装备",
    },
    {
      partnerCode: "116",
      partnerName: "日本",
      importUsd: 390_000_000,
      exportUsd: 291_000_000,
      balanceUsd: -99_000_000,
      importSharePct: 9.7,
      exportSharePct: 4.5,
      topCategory: "医用诊断装备",
    },
  ],
});

const demoTradePeriodSnapshots = new Map<string, TradeOverviewPublished>([
  [`${DEMO_DICT_VERSION}|2025-12|${DEMO_TRADE_RELEASE_HIST_ID}`, demoTradeSnapshotHist2025],
  [`${DEMO_DICT_VERSION}|2025|${DEMO_TRADE_RELEASE_HIST_ID}`, { ...demoTradeSnapshotHist2025, period: "2025" }],
  [`${DEMO_DICT_VERSION}|2026-10|${DEMO_TRADE_RELEASE_LATEST_ID}`, demoTradeSnapshotLatest],
  [`${DEMO_DICT_VERSION}|2024|${DEMO_TRADE_RELEASE_LATEST_ID}`, { ...demoTradeSnapshotLatest, period: "2024" }],
]);

function adaptDemoTradeSnapshotForRevision(
  normalized: TradeOverviewPublished,
  revision: TradeStatisticAdapterRevision,
  publishedAt?: string | null,
): Statistic[] {
  const annual = adaptTradeSnapshotToStatistics(normalized, revision, { publishedAt });
  if (revision === "r1" || revision === "r2") {
    // r1 / r2 仅对应年度总览历史不可变快照，绝不回放月报/CR3/YoY
    return annual;
  }
  const results: Statistic[] = [
    ...annual,
    adaptTradeMonthlyBriefing(normalized, { publishedAt }, revision),
  ];
  if (normalized.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null).length >= 2) {
    results.push(adaptTradeExportYoyStatistic(normalized, { publishedAt }, revision));
  }
  if (normalized.categories.length > 0) {
    results.push(adaptTradeCategoryCr3Statistic(normalized, { publishedAt }, revision));
  }
  return results;
}

function loadDemoAdaptedTradeStatistics(dictVersion = DEMO_DICT_VERSION): Statistic[] {
  if (dictVersion !== DEMO_DICT_VERSION) return [];
  const latestRel = demoTradeReleases.find(
    (r) => r.dictVersion === dictVersion && r.releaseId === demoTradeSnapshotLatest.releaseId,
  );
  const normalized = normalizeTradeOverviewSnapshot({ ...demoTradeSnapshotLatest });
  return adaptDemoTradeSnapshotForRevision(
    normalized,
    LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
    latestRel?.createdAt,
  );
}

function findDemoCitedByReports(statisticId: string) {
  const cited: { slug: string; title: string; issue_label?: string; pinned_version?: string }[] = [];
  for (const rec of catalogRecords) {
    if (rec.kind !== "report") continue;
    if (
      rec.slug !== "mdes-2025-medical-device-registration-report" &&
      rec.slug !== "mdes-2025-medical-device-trade-report"
    ) {
      continue;
    }
    const detail = rec.detail as {
      featured_in_catalog?: boolean;
      issue_label?: string;
      chapters?: Array<{ pinned_statistics?: Array<{ statistic_id: string; version?: string }> }>;
    };
    if (detail.featured_in_catalog === false) continue;
    let pinnedVersion: string | undefined;
    let matched = false;
    for (const ch of detail.chapters ?? []) {
      for (const pin of ch.pinned_statistics ?? []) {
        if (pin.statistic_id === statisticId) {
          matched = true;
          pinnedVersion = pin.version;
          break;
        }
      }
      if (matched) break;
    }
    if (matched) {
      cited.push({
        slug: rec.slug,
        title: rec.title,
        ...(detail.issue_label ? { issue_label: detail.issue_label } : {}),
        ...(pinnedVersion ? { pinned_version: pinnedVersion } : {}),
      });
    }
  }
  return cited;
}

function loadDemoHistoricalAdaptedTradeStatistics(
  requestedVersion: string,
  dictVersion = DEMO_DICT_VERSION,
): Statistic[] {
  if (dictVersion !== DEMO_DICT_VERSION) return [];
  const parsed = parseTradeStatisticVersion(requestedVersion);
  if (!parsed) return [];

  const rel = demoTradeReleases.find(
    (r) =>
      r.dictVersion === dictVersion &&
      (r.releaseId === parsed.releaseToken || r.releaseId.startsWith(parsed.releaseToken)),
  );
  if (!rel) return [];

  const targetPeriod = parsed.period ?? [...rel.publishedMonths].sort().at(-1) ?? null;
  if (!targetPeriod) return [];

  const snap = demoTradePeriodSnapshots.get(`${dictVersion}|${targetPeriod}|${rel.releaseId}`);
  if (!snap) return [];
  const normalized = normalizeTradeOverviewSnapshot({ ...snap, availablePeriods: rel.availablePeriods });
  return adaptDemoTradeSnapshotForRevision(normalized, parsed.revision, rel.createdAt);
}

function listDemoAdaptedTradeStatisticVersions(
  latestAdapted: Statistic,
  dictVersion = DEMO_DICT_VERSION,
): StatisticVersionEntry[] {
  const seen = new Set<string>();
  const entries: StatisticVersionEntry[] = [];
  // 严格按成果类型生成适用修订版本：年报支持 r4/r3/r2/r1，月报/CR3/YoY 仅支持 r4/r3（不列 r1/r2）
  const revisions: readonly TradeStatisticAdapterRevision[] =
    latestAdapted.statistic_id === "STAT-TRD-OVERALL-ANNUAL"
      ? [LATEST_TRADE_STATISTIC_ADAPTER_REVISION, "r3", "r2", LEGACY_TRADE_STATISTIC_ADAPTER_REVISION]
      : [LATEST_TRADE_STATISTIC_ADAPTER_REVISION, "r3"];

  for (const rel of demoTradeReleases) {
    if (rel.dictVersion !== dictVersion) continue;
    const latestMonth = [...rel.publishedMonths].sort().at(-1);
    if (!latestMonth) continue;
    const rawSnap = demoTradePeriodSnapshots.get(`${dictVersion}|${latestMonth}|${rel.releaseId}`);
    const normalizedSnap = rawSnap
      ? normalizeTradeOverviewSnapshot({ ...rawSnap, availablePeriods: rel.availablePeriods })
      : null;

    for (const rev of revisions) {
      const versionStr = formatTradeStatisticVersion(latestMonth, rel.releaseId, rev);
      if (seen.has(versionStr)) continue;
      if (versionStr === latestAdapted.version) {
        seen.add(versionStr);
        entries.push({
          version: versionStr,
          content_hash: latestAdapted.content_hash,
          published_at: latestAdapted.published_at,
        });
      } else if (normalizedSnap) {
        const adapted = adaptDemoTradeSnapshotForRevision(normalizedSnap, rev, rel.createdAt).find(
          (s) => s.statistic_id === latestAdapted.statistic_id,
        );
        if (adapted) {
          seen.add(versionStr);
          entries.push({
            version: adapted.version,
            content_hash: adapted.content_hash,
            published_at: adapted.published_at,
          });
        }
      }
    }
  }
  if (!seen.has(latestAdapted.version)) {
    entries.unshift({
      version: latestAdapted.version,
      content_hash: latestAdapted.content_hash,
      published_at: latestAdapted.published_at,
    });
  }
  return entries;
}

function matchesIfNoneMatch(headerVal: string | null, etag: string): boolean {
  if (!headerVal) return false;
  return headerVal
    .split(",")
    .map((s) => s.trim())
    .some((candidate) => candidate === "*" || candidate === etag || candidate === `W/${etag}`);
}

function resolveDemoStatId(idOrSlug: string): string | null {
  if (latestStatById.has(idOrSlug)) return idOrSlug;
  return statIdBySlug.get(idOrSlug) ?? null;
}

function parseOptionalBool(raw: string | null): boolean | null {
  if (!raw || raw.trim() === "") return null;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes") return true;
  if (v === "0" || v === "false" || v === "no") return false;
  return null;
}

function catalogMatchesQuery(rec: CatalogRecord, rawQ: string): boolean {
  const tokens = tokenizeQuery(rawQ);
  const normQ = normalizeAliasKey(rawQ);
  const haystack = [
    rec.id,
    rec.slug,
    rec.title,
    rec.subtitle,
    rec.code ?? "",
    rec.region ?? "",
    rec.period ?? "",
    rec.category ?? "",
    rec.subkind ?? "",
    rec.tags.join(" "),
    (rec.legacy_aliases ?? []).join(" "),
    rec.summary_fields.map((f) => `${f.label} ${f.value}`).join(" "),
    rec.source_title,
  ].join(" ");

  if (tokens.length > 0 && matchesQuery(haystack, tokens)) return true;
  if (rec.code && normalizeAliasKey(rec.code) === normQ) return true;
  for (const alias of rec.legacy_aliases ?? []) {
    const normAlias = normalizeAliasKey(alias);
    if (normAlias === normQ || (normAlias.length >= 6 && normQ.includes(normAlias))) {
      return true;
    }
  }
  return false;
}

function searchDemoV2Hits(rawQ: string, limit: number): UnifiedSearchHit[] {
  const trimmed = rawQ.trim();
  const normQ = normalizeAliasKey(trimmed);
  const tokens = tokenizeQuery(trimmed);
  if (!normQ) return [];

  const scored: Array<{ priority: number; hit: UnifiedSearchHit }> = [];

  for (const rec of catalogRecords) {
    let priority = 0;
    let aliasNote: string | undefined;
    const codeNorm = rec.code ? normalizeAliasKey(rec.code) : "";

    if (codeNorm && codeNorm === normQ) {
      priority = 100;
    } else if (rec.id.toLowerCase() === trimmed.toLowerCase() || rec.slug.toLowerCase() === trimmed.toLowerCase()) {
      priority = 95;
    } else if (rec.title.toLowerCase() === trimmed.toLowerCase()) {
      priority = 95;
    }

    for (const alias of rec.legacy_aliases ?? []) {
      const normAlias = normalizeAliasKey(alias);
      if (normAlias && (normAlias === normQ || (normAlias.length >= 6 && normQ.includes(normAlias))) && codeNorm !== normQ) {
        priority = Math.max(priority, 98);
        aliasNote =
          typeof rec.detail?.correction_notice === "string" && rec.detail.correction_notice.trim()
            ? rec.detail.correction_notice.trim()
            : `现行规范条目为 ${rec.code ?? rec.title}（匹配旧别名：${alias}）`;
      }
    }

    if (priority === 0 && catalogMatchesQuery(rec, trimmed)) {
      priority = rec.title.toLowerCase().includes(trimmed.toLowerCase()) ? 70 : 50;
    }

    if (priority > 0) {
      scored.push({
        priority,
        hit: {
          id: rec.id,
          group: rec.kind,
          ...(rec.subkind ? { subkind: rec.subkind } : {}),
          title: rec.title,
          subtitle: rec.subtitle,
          ...(rec.code ? { code: rec.code } : {}),
          ...(rec.region ? { region: rec.region } : {}),
          ...(rec.period ? { period: rec.period } : {}),
          href: buildCatalogRecordHref(rec),
          source_label: rec.source_title,
          ...(aliasNote ? { alias_note: aliasNote } : {}),
        },
      });
    }
  }

  const demoStatsForSearch = [
    ...[...latestStatById.values()].filter((s) => !retiredStatIdSet.has(s.statistic_id)),
    ...loadDemoAdaptedTradeStatistics().filter(
      (s) => !latestStatById.has(s.statistic_id) && !statIdBySlug.has(s.slug),
    ),
  ];

  for (const stat of demoStatsForSearch) {
    const item = toStatisticListItem(stat, stat.version);
    let priority = 0;
    if (
      stat.statistic_id.toLowerCase() === trimmed.toLowerCase() ||
      stat.slug.toLowerCase() === trimmed.toLowerCase() ||
      stat.title.toLowerCase() === trimmed.toLowerCase()
    ) {
      priority = 96;
    } else {
      const haystack = [
        stat.statistic_id,
        stat.slug,
        stat.title,
        stat.subtitle,
        stat.insight,
        item.source_org,
        stat.topic_tags.join(" "),
        JSON.stringify(stat.entity_refs),
      ].join(" ");
      if (tokens.length > 0 && matchesQuery(haystack, tokens)) {
        priority = stat.title.toLowerCase().includes(trimmed.toLowerCase()) ? 65 : 45;
      }
    }
    if (priority > 0) {
      scored.push({
        priority,
        hit: {
          id: stat.statistic_id,
          group: "statistics",
          title: stat.title,
          subtitle: stat.subtitle,
          code: stat.statistic_id,
          ...(stat.entity_refs.regions?.[0] ? { region: stat.entity_refs.regions[0] } : {}),
          ...(stat.summary_kpi.period ? { period: stat.summary_kpi.period } : {}),
          href: `/statistics/${encodeURIComponent(stat.statistic_id)}`,
          source_label: item.source_org,
        },
      });
    }
  }

  scored.sort((a, b) => b.priority - a.priority || a.hit.id.localeCompare(b.hit.id));
  return scored.slice(0, limit).map((s) => s.hit);
}

function importText(
  filename: string,
  textData: string,
  mode: "upsert" | "append" = "append",
): ImportResult | { fileError: { code: ErrorCode; params: ErrorParams } } {
  const parsed = parseObservationCsv(textData, { maxRows: 5000, knownIndicatorIds: knownIds });
  if (!parsed.ok) return { fileError: { code: parsed.fileError.code, params: parsed.fileError.params as ErrorParams } };
  const { errors } = parsed;
  const rows =
    mode === "upsert"
      ? [
          ...new Map(
            parsed.rows.map((r) => [
              `${r.indicator_id}\u0000${r.period}\u0000${r.geo}\u0000${canonicalizeDimsJson(r.dims)}`,
              r,
            ]),
          ).values(),
        ]
      : parsed.rows;
  const status: ImportStatus = rows.length === 0 ? "failed" : errors.length ? "completed_with_errors" : "completed";
  clock = Math.max(clock + 60_000, Date.now());
  const created_at = new Date(clock).toISOString();
  const id = crypto.randomUUID();
  batches.push({ id, filename, status, row_ok: rows.length, row_err: errors.length, errors_json: errors, created_at });

  if (mode === "upsert") {
    const incomingKeys = new Set(
      rows.map((r) => `${r.indicator_id}\u0000${r.period}\u0000${r.geo}\u0000${canonicalizeDimsJson(r.dims)}`),
    );
    for (let idx = observations.length - 1; idx >= 0; idx--) {
      const o = observations[idx];
      const k = `${o.indicator_id}\u0000${o.period}\u0000${o.geo}\u0000${canonicalizeDimsJson(o.dims)}`;
      if (incomingKeys.has(k)) {
        observations.splice(idx, 1);
      }
    }
  }

  for (const r of rows) {
    observations.push({
      id: String(nextObservationId++),
      indicator_id: r.indicator_id,
      period: r.period,
      geo: r.geo,
      dims: r.dims,
      value_num: r.value_num,
      value_text: r.value_text,
      unit: r.unit,
      batch_id: id,
      created_at,
    });
  }
  return { batch_id: id, status, row_ok: rows.length, row_err: errors.length, errors };
}

importText("trd_sample.csv", sampleCsv);
importText("trd_demo.csv", makeDemoCsv());

function withStats(i: Indicator): Indicator {
  const own = observations.filter((o) => o.indicator_id === i.id);
  return {
    ...i,
    obs_count: own.length,
    latest_period: own.reduce<string | null>((m, o) => (m === null || o.period > m ? o.period : m), null),
  };
}

const json = (body: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extraHeaders },
  });
const fail = (status: number, code: ErrorCode, params: ErrorParams = {}) => json(errorBody(code, params), status);

const text = (q: URLSearchParams, k: string) => q.get(k)?.trim() || null;
function int(raw: string | null, fallback: number, min: number, max = Number.MAX_SAFE_INTEGER) {
  if (raw === null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min ? Math.min(n, max) : fallback;
}

async function handle(
  method: string,
  url: URL,
  body: BodyInit | null | undefined,
  reqHeaders: Headers,
): Promise<Response> {
  const path = url.pathname;
  const q = url.searchParams;

  if (method === "GET" && path === "/api/health") return json({ ok: true, db: "ok" });
  if (method === "GET" && path === "/api/clusters") return json({ items: clusters });

  if (method === "GET" && path === "/api/indicators") {
    const phase = text(q, "phase");
    const cluster = text(q, "cluster");
    const items = indicators
      .filter((i) => (!phase || i.phase === phase) && (!cluster || i.cluster_code === cluster))
      .map((i) => {
        const { spec_json: _spec, ...rest } = withStats(i);
        void _spec;
        return rest;
      });
    return json({ items });
  }

  const detail = path.match(/^\/api\/indicators\/([^/]+)$/);
  if (method === "GET" && detail) {
    const id = decodeURIComponent(detail[1]);
    const found = indicators.find((i) => i.id === id);
    return found ? json(withStats(found)) : fail(404, "NOT_FOUND", { resource: "indicator", id });
  }

  if (method === "GET" && path === "/api/observations") {
    const f = Object.fromEntries(
      ["indicator_id", "period", "period_from", "period_to", "geo", "batch_id", "q"].map((k) => [k, text(q, k)]),
    );
    const limit = int(q.get("limit"), 100, 1, OBSERVATION_LIMIT_MAX);
    const offset = int(q.get("offset"), 0, 0);
    const matched = observations
      .filter(
        (o) =>
          (!f.indicator_id || o.indicator_id === f.indicator_id) &&
          (!f.period || o.period === f.period) &&
          (!f.period_from || o.period >= f.period_from) &&
          (!f.period_to || o.period.slice(0, f.period_to.length) <= f.period_to) &&
          (!f.geo || o.geo === f.geo) &&
          (!f.batch_id || o.batch_id === f.batch_id) &&
          observationMatchesQuery(o, indicatorById.get(o.indicator_id)?.name ?? "", f.q),
      )
      .sort((a, b) => b.period.localeCompare(a.period) || Number(b.id) - Number(a.id));
    return json({ items: matched.slice(offset, offset + limit), total: matched.length, limit, offset });
  }

  // ==================== V2 Statistics API ====================

  if (method === "POST" && path === "/api/statistics/publish") {
    if (typeof body !== "string") return fail(400, "REQUIRED_FIELD_MISSING", { field: "body" });
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(body) as Record<string, unknown>;
    } catch {
      return fail(400, "REQUIRED_FIELD_MISSING", { field: "body" });
    }
    const stat = (parsed.statistic && typeof parsed.statistic === "object" ? parsed.statistic : parsed) as Statistic;
    if (!stat.statistic_id || !stat.slug || !stat.version || !stat.title || !stat.dataset) {
      return fail(400, "REQUIRED_FIELD_MISSING", { field: "statistic_id" });
    }
    const publishedAt = stat.published_at || new Date().toISOString();
    const normalized: Statistic = {
      ...stat,
      published_at: publishedAt,
      content_hash: stat.content_hash?.trim() || computeStatisticContentHash({ ...stat, published_at: publishedAt }),
    };
    let vMap = statVersionsById.get(normalized.statistic_id);
    if (!vMap) {
      vMap = new Map<string, Statistic>();
      statVersionsById.set(normalized.statistic_id, vMap);
    }
    const replayed = vMap.has(normalized.version);
    if (!replayed) {
      vMap.set(normalized.version, normalized);
      latestStatById.set(normalized.statistic_id, normalized);
      statIdBySlug.set(normalized.slug, normalized.statistic_id);
    }
    const latestVer = latestStatById.get(normalized.statistic_id)?.version ?? normalized.version;
    return json({
      ok: true,
      statistic_id: normalized.statistic_id,
      version: normalized.version,
      latest_version: latestVer,
      content_hash: (vMap.get(normalized.version) ?? normalized).content_hash,
      replayed,
    });
  }

  if (method === "GET" && path === "/api/statistics") {
    const rawQ = text(q, "q");
    const tokens = tokenizeQuery(rawQ);
    const topic = text(q, "topic");
    const v3Seq = text(q, "v3_seq");
    const form = text(q, "form");
    const cluster = text(q, "cluster");
    const entity = text(q, "entity");
    const hasForecast = parseOptionalBool(q.get("has_forecast"));
    const hasBreak = parseOptionalBool(q.get("has_break"));
    const limit = int(q.get("limit"), 50, 1, 200);
    const offset = int(q.get("offset"), 0, 0);

    const paddedV3 = v3Seq && /^\d+$/.test(v3Seq) ? v3Seq.padStart(2, "0") : v3Seq;
    const mergedStats: Statistic[] = [
      ...[...latestStatById.values()].filter((s) => !retiredStatIdSet.has(s.statistic_id)),
      ...loadDemoAdaptedTradeStatistics().filter(
        (s) => !latestStatById.has(s.statistic_id) && !statIdBySlug.has(s.slug),
      ),
    ];
    const allItems = mergedStats
      .map((s) => {
        const base = toStatisticListItem(s, s.version);
        const vMap = statVersionsById.get(s.statistic_id);
        const versions: StatisticVersionEntry[] = vMap
          ? [...vMap.values()]
              .map((v) => ({
                version: v.version,
                content_hash: v.content_hash,
                published_at: v.published_at,
              }))
              .sort((a, b) => b.published_at.localeCompare(a.published_at) || b.version.localeCompare(a.version))
          : listDemoAdaptedTradeStatisticVersions(s);
        return {
          ...base,
          versions:
            versions.length > 0
              ? versions
              : [{ version: s.version, content_hash: s.content_hash, published_at: s.published_at }],
        };
      })
      .filter((item) => {
        if (form && (item.output_form ?? "chart") !== form) return false;
        if (cluster && !statMatchesCluster(item.v3_seqs, cluster)) return false;
        if (topic && !item.topic_tags.some((t) => t.toLowerCase() === topic.toLowerCase())) return false;
        if (
          v3Seq &&
          !item.v3_seqs.some(
            (s) => s.toLowerCase() === v3Seq.toLowerCase() || (paddedV3 && s.toLowerCase() === paddedV3.toLowerCase()),
          )
        ) {
          return false;
        }
        if (entity) {
          const refs = Object.values(item.entity_refs).flatMap((arr) => arr ?? []);
          if (!refs.some((r) => r.toLowerCase() === entity.toLowerCase())) return false;
        }
        if (hasForecast !== null && item.has_forecast !== hasForecast) return false;
        if (hasBreak !== null && item.has_methodology_break !== hasBreak) return false;
        if (tokens.length > 0) {
          const hay = [
            item.statistic_id,
            item.slug,
            item.title,
            item.subtitle,
            item.insight,
            item.source_org,
            item.topic_tags.join(" "),
            item.v3_seqs.join(" "),
            JSON.stringify(item.entity_refs),
          ].join(" ");
          if (!matchesQuery(hay, tokens)) return false;
        }
        return true;
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.statistic_id.localeCompare(b.statistic_id));

    const page: StatisticListPage = {
      items: allItems.slice(offset, offset + limit),
      total: allItems.length,
      limit,
      offset,
    };
    return json(page);
  }

  const statVersionsMatch = path.match(/^\/api\/statistics\/([^/]+)\/versions$/);
  if (method === "GET" && statVersionsMatch) {
    const rawId = decodeURIComponent(statVersionsMatch[1]!);
    const statId = resolveDemoStatId(rawId);
    if (!statId) {
      const adapted = loadDemoAdaptedTradeStatistics().find((s) => s.statistic_id === rawId || s.slug === rawId);
      if (adapted) {
        const resp: StatisticVersionsResponse = {
          statistic_id: adapted.statistic_id,
          latest_version: adapted.version,
          items: listDemoAdaptedTradeStatisticVersions(adapted),
        };
        return json(resp);
      }
      return fail(404, "NOT_FOUND", { resource: "statistic", id: rawId });
    }
    const latest = latestStatById.get(statId)!;
    const vMap = statVersionsById.get(statId) ?? new Map<string, Statistic>();
    const items = [...vMap.values()]
      .map((v) => ({ version: v.version, content_hash: v.content_hash, published_at: v.published_at }))
      .sort((a, b) => b.published_at.localeCompare(a.published_at) || b.version.localeCompare(a.version));
    const resp: StatisticVersionsResponse = {
      statistic_id: statId,
      latest_version: latest.version,
      items,
    };
    return json(resp);
  }

  const statDetailMatch = path.match(/^\/api\/statistics\/([^/]+)$/);
  if (method === "GET" && statDetailMatch) {
    const rawId = decodeURIComponent(statDetailMatch[1]!);
    const requestedVersion = text(q, "v") ?? text(q, "version");
    const statId = resolveDemoStatId(rawId);

    if (!statId) {
      const latestAdapted = loadDemoAdaptedTradeStatistics().find((s) => s.statistic_id === rawId || s.slug === rawId);
      let targetAdapted: Statistic | undefined =
        !requestedVersion || (latestAdapted && requestedVersion === latestAdapted.version)
          ? latestAdapted
          : undefined;

      if (requestedVersion && !targetAdapted) {
        const histList = loadDemoHistoricalAdaptedTradeStatistics(requestedVersion);
        targetAdapted = histList.find((s) => s.statistic_id === rawId || s.slug === rawId);
        if (!targetAdapted) {
          if (!latestAdapted) return fail(404, "NOT_FOUND", { resource: "statistic", id: rawId });
          return fail(404, "NOT_FOUND", { resource: "statistic_version", id: rawId, version: requestedVersion });
        }
      }

      if (!targetAdapted) return fail(404, "NOT_FOUND", { resource: "statistic", id: rawId });

      const latestVer = latestAdapted?.version ?? targetAdapted.version;
      const etag = `"${targetAdapted.content_hash}"`;
      const cacheControl = requestedVersion ? "public, max-age=31536000, immutable" : "public, max-age=60";
      if (matchesIfNoneMatch(reqHeaders.get("if-none-match"), etag)) {
        return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
      }
      if (q.get("raw") === "1" || q.get("raw") === "true") {
        return json(targetAdapted, 200, { ETag: etag, "Cache-Control": cacheControl });
      }
      const related: StatisticListItem[] = targetAdapted.related_statistic_ids
        .map((rid) => latestStatById.get(rid))
        .filter((s): s is Statistic => s !== undefined && !retiredStatIdSet.has(s.statistic_id))
        .map((s) => toStatisticListItem(s, s.version));

      const detailBody: StatisticDetailResponse = {
        statistic: targetAdapted,
        latest_version: latestVer,
        is_historical_version: targetAdapted.version !== latestVer,
        related,
        cited_by_reports: findDemoCitedByReports(targetAdapted.statistic_id),
      };
      return json(detailBody, 200, { ETag: etag, "Cache-Control": cacheControl });
    }

    const latest = latestStatById.get(statId)!;
    const targetVersion = requestedVersion ?? latest.version;
    const found =
      statVersionsById.get(statId)?.get(targetVersion) ??
      (requestedVersion
        ? loadDemoHistoricalAdaptedTradeStatistics(requestedVersion).find((s) => s.statistic_id === statId)
        : undefined);
    if (!found) {
      return fail(404, "NOT_FOUND", { resource: "statistic_version", id: rawId, version: targetVersion });
    }

    const etag = `"${found.content_hash}"`;
    const cacheControl = requestedVersion ? "public, max-age=31536000, immutable" : "public, max-age=60";
    if (matchesIfNoneMatch(reqHeaders.get("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
    }

    if (q.get("raw") === "1" || q.get("raw") === "true") {
      return json(found, 200, { ETag: etag, "Cache-Control": cacheControl });
    }

    const related: StatisticListItem[] = found.related_statistic_ids
      .map((rid) => latestStatById.get(rid))
      .filter((s): s is Statistic => s !== undefined && !retiredStatIdSet.has(s.statistic_id))
      .map((s) => toStatisticListItem(s, s.version));

    const detailBody: StatisticDetailResponse = {
      statistic: found,
      latest_version: latest.version,
      is_historical_version: found.version !== latest.version,
      is_retired_archive: retiredStatIdSet.has(statId),
      related,
      cited_by_reports: findDemoCitedByReports(statId),
    };
    return json(detailBody, 200, { ETag: etag, "Cache-Control": cacheControl });
  }

  // ==================== V2 Catalog API ====================

  if (method === "GET" && path === "/api/catalog") {
    const kind = text(q, "kind");
    const rawQ = text(q, "q");
    const region = text(q, "region");
    const period = text(q, "period");
    const category = text(q, "category");
    const subkind = text(q, "subkind");
    const tag = text(q, "tag");
    const limit = int(q.get("limit"), 50, 1, 200);
    const offset = int(q.get("offset"), 0, 0);

    const matched = catalogRecords
      .filter((r) => {
        if (kind && r.kind !== kind) return false;
        if (region && r.region !== region) return false;
        if (period && !(r.period === period || (r.period ?? "").startsWith(period))) return false;
        if (category && r.category !== category) return false;
        if (subkind && r.subkind !== subkind) return false;
        if (tag && !r.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return false;
        if (rawQ && !catalogMatchesQuery(r, rawQ)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (b.period ?? "").localeCompare(a.period ?? "") ||
          b.updated_at.localeCompare(a.updated_at) ||
          a.id.localeCompare(b.id),
      );

    const aliasCandidates = rawQ
      ? catalogRecords.filter((r) => !kind || r.kind === kind)
      : [];
    const aliasCorrection = rawQ ? detectCatalogAliasCorrection(rawQ, matched.length > 0 ? matched : aliasCandidates) : null;

    const page: CatalogPage = {
      items: matched.slice(offset, offset + limit),
      total: matched.length,
      limit,
      offset,
      alias_correction: aliasCorrection,
    };
    return json(page);
  }

  const catalogDetailMatch = path.match(/^\/api\/catalog\/([^/]+)\/([^/]+)$/);
  if (method === "GET" && catalogDetailMatch) {
    const kind = decodeURIComponent(catalogDetailMatch[1]!);
    const key = decodeURIComponent(catalogDetailMatch[2]!);
    const normKey = normalizeAliasKey(key);

    const record = catalogRecords.find(
      (r) =>
        r.kind === kind &&
        (r.slug === key || r.id === key || r.code === key || (r.code ? normalizeAliasKey(r.code) === normKey : false)),
    );
    if (!record) {
      return fail(404, "NOT_FOUND", { resource: "catalog_record", id: `${kind}/${key}` });
    }

    const peerIds = new Set<string>();
    for (const rel of V2_SEED_ENTITY_RELATIONS) {
      if (rel.from_id === record.id) peerIds.add(rel.to_id);
      if (rel.to_id === record.id) peerIds.add(rel.from_id);
    }
    const relatedRecords = catalogRecords
      .filter((c) => peerIds.has(c.id))
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));

    const citedIds = new Set<string>();
    const rawCited = record.detail?.cited_statistics;
    if (Array.isArray(rawCited)) {
      for (const sid of rawCited) {
        if (typeof sid === "string") citedIds.add(sid);
      }
    }
    const rawChapters = record.detail?.chapters;
    if (Array.isArray(rawChapters)) {
      for (const ch of rawChapters) {
        const pinned = (ch as { pinned_statistics?: Array<{ statistic_id?: string }> })?.pinned_statistics;
        if (Array.isArray(pinned)) {
          for (const p of pinned) {
            if (p?.statistic_id) citedIds.add(p.statistic_id);
          }
        }
      }
    }

    const matchKeys = new Set([record.slug, record.id, record.code ?? "", record.category ?? ""].filter(Boolean));
    const relatedStats = [...latestStatById.values()]
      .filter((s) => {
        if (citedIds.has(s.statistic_id)) return true;
        const refs = Object.values(s.entity_refs).flatMap((arr) => arr ?? []);
        return refs.some((ref) => matchKeys.has(ref));
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.statistic_id.localeCompare(b.statistic_id))
      .map((s) => toStatisticListItem(s, s.version));

    const resp: CatalogDetailResponse = {
      record,
      related_records: relatedRecords,
      related_statistics: relatedStats,
    };
    return json(resp);
  }

  // ==================== 注册与准入解析及磁共振 UDI API ====================

  if (method === "GET" && path === "/api/registrations/special-reviews") {
    const channelRaw = text(q, "channel");
    if (channelRaw && !(REG_CHANNEL_TYPES as readonly string[]).includes(channelRaw)) {
      return fail(400, "REG_QUERY_INVALID", { param: "channel", value: channelRaw });
    }
    const channel = channelRaw as RegChannelType | null;

    const stageRaw = text(q, "stage");
    if (stageRaw && !(REG_REVIEW_STAGES as readonly string[]).includes(stageRaw)) {
      return fail(400, "REG_QUERY_INVALID", { param: "stage", value: stageRaw });
    }
    const stage = stageRaw as RegReviewStage | null;

    const applyYearRaw = text(q, "apply_year");
    let applyYear: number | null = null;
    if (applyYearRaw) {
      if (!/^\d{4}$/.test(applyYearRaw)) {
        return fail(400, "REG_QUERY_INVALID", { param: "apply_year", value: applyYearRaw });
      }
      applyYear = Number(applyYearRaw);
    }

    const approvalYearRaw = text(q, "approval_year");
    let approvalYear: number | null = null;
    if (approvalYearRaw) {
      if (!/^\d{4}$/.test(approvalYearRaw)) {
        return fail(400, "REG_QUERY_INVALID", { param: "approval_year", value: approvalYearRaw });
      }
      approvalYear = Number(approvalYearRaw);
    }

    const hasReportRaw = text(q, "has_review_report");
    let hasReviewReport: boolean | null = null;
    if (hasReportRaw !== null) {
      if (hasReportRaw === "1" || hasReportRaw === "true") hasReviewReport = true;
      else if (hasReportRaw === "0" || hasReportRaw === "false") hasReviewReport = false;
      else return fail(400, "REG_QUERY_INVALID", { param: "has_review_report", value: hasReportRaw });
    }

    const category = text(q, "category");
    const region = text(q, "region");
    const enterpriseSlug = text(q, "enterprise_slug");
    const rawQ = text(q, "q");
    const limit = int(q.get("limit"), 50, 1, 200);
    const offset = int(q.get("offset"), 0, 0);

    const scored: Array<{ score: number; review: RegSpecialReview }> = [];
    for (const review of regSpecialReviews.values()) {
      if (channel && review.channel_type !== channel) continue;
      if (stage && review.review_stage !== stage) continue;
      if (category && review.product_category !== category) continue;
      if (region && review.region !== region) continue;
      if (applyYear !== null && review.apply_year !== applyYear) continue;
      if (approvalYear !== null && (review.review_stage !== "approved" || review.approval_year !== approvalYear)) {
        continue;
      }
      if (enterpriseSlug && review.enterprise_slug !== enterpriseSlug) continue;
      if (hasReviewReport === true && !review.review_report_doc_id) continue;
      if (hasReviewReport === false && Boolean(review.review_report_doc_id)) continue;

      const score = rawQ ? scoreRegReviewQuery(review, rawQ) : 0;
      if (rawQ && score <= 0) continue;
      scored.push({ score, review });
    }

    scored.sort((a, b) => {
      if (rawQ && b.score !== a.score) return b.score - a.score;
      return (
        b.review.apply_or_publicity_date.localeCompare(a.review.apply_or_publicity_date) ||
        a.review.id.localeCompare(b.review.id)
      );
    });

    const items: RegSpecialReviewListItem[] = scored.slice(offset, offset + limit).map(({ review }) => {
      const primary = regSourceDocs.get(review.primary_doc_id);
      const report = review.review_report_doc_id ? regSourceDocs.get(review.review_report_doc_id) : undefined;
      return {
        ...review,
        primary_doc_summary: primary
          ? toRegSourceDocSummary(primary)
          : {
              doc_id: review.primary_doc_id,
              doc_type: "cmde_publicity",
              title: review.product_name,
              source_org: "CMDE",
              source_url: "https://www.cmde.org.cn/",
              published_date: review.apply_or_publicity_date,
            },
        review_report_summary: report ? toRegSourceDocSummary(report) : null,
      };
    });

    const bodyResp: RegSpecialReviewListResponse = {
      items,
      total: scored.length,
      limit,
      offset,
      scope_notice: REG_SCOPE_NOTICE,
    };
    return json(bodyResp);
  }

  const regReviewDetailMatch = path.match(/^\/api\/registrations\/special-reviews\/([^/]+)$/);
  if (method === "GET" && regReviewDetailMatch) {
    const id = decodeURIComponent(regReviewDetailMatch[1]!);
    const review = regSpecialReviews.get(id);
    if (!review) {
      return fail(404, "NOT_FOUND", { resource: "special_review", id });
    }
    const primaryDoc = regSourceDocs.get(review.primary_doc_id);
    if (!primaryDoc) {
      return fail(404, "NOT_FOUND", { resource: "special_review", id });
    }
    const reportDoc = review.review_report_doc_id ? (regSourceDocs.get(review.review_report_doc_id) ?? null) : null;
    const linkedUdi = review.reg_no
      ? [...regUdiItems.values()]
          .filter((u) => u.reg_no === review.reg_no)
          .sort((a, b) => (b.publish_date ?? "").localeCompare(a.publish_date ?? "") || a.udi_di.localeCompare(b.udi_di))
      : [];

    const detailResp: RegSpecialReviewDetail = {
      item: review,
      primary_doc: primaryDoc,
      review_report_doc: reportDoc,
      linked_udi: linkedUdi,
      product_image: extractProductImageFromDocs(review.id, primaryDoc, reportDoc),
    };
    return json(detailResp);
  }

  if (method === "GET" && path === "/api/registrations/summary") {
    const channelRaw = text(q, "channel");
    if (channelRaw && !(REG_CHANNEL_TYPES as readonly string[]).includes(channelRaw)) {
      return fail(400, "REG_QUERY_INVALID", { param: "channel", value: channelRaw });
    }
    return json(computeReviewStageStats([...regSpecialReviews.values()], [...regUdiItems.values()]));
  }

  if (method === "GET" && path === "/api/registrations/udi") {
    const regNoRaw = text(q, "reg_no");
    const enterpriseSlug = text(q, "enterprise_slug");
    const modelSlug = text(q, "model_slug");
    const categoryCode = text(q, "category_code");
    const rawQ = text(q, "q");
    const limit = int(q.get("limit"), 50, 1, 200);
    const offset = int(q.get("offset"), 0, 0);

    const normalizedReg = regNoRaw
      ? (() => {
          const parsed = normalizeRegNo(regNoRaw);
          return parsed.ok ? parsed.normalized : normalizeAliasKey(regNoRaw);
        })()
      : null;

    const scored: Array<{ score: number; item: RegUdiItem }> = [];
    for (const item of regUdiItems.values()) {
      if (normalizedReg && item.reg_no !== normalizedReg && normalizeAliasKey(item.reg_no) !== normalizedReg) {
        continue;
      }
      if (enterpriseSlug && item.enterprise_slug !== enterpriseSlug) continue;
      if (modelSlug && item.model_slug !== modelSlug) continue;
      if (categoryCode && item.category_code !== categoryCode) continue;

      const score = rawQ ? scoreRegUdiQuery(item, rawQ) : 0;
      if (rawQ && score <= 0) continue;
      scored.push({ score, item });
    }

    scored.sort((a, b) => {
      if (rawQ && b.score !== a.score) return b.score - a.score;
      return (
        (b.item.publish_date ?? "").localeCompare(a.item.publish_date ?? "") ||
        a.item.udi_di.localeCompare(b.item.udi_di)
      );
    });

    const resp: RegUdiListResponse = {
      items: scored.slice(offset, offset + limit).map((s) => s.item),
      total: scored.length,
      limit,
      offset,
    };
    return json(resp);
  }

  if (method === "POST" && path === "/api/registrations/import") {
    if (typeof body !== "string") {
      return fail(400, "REG_PAYLOAD_INVALID", { field: "body", reason: "JSON body is required" });
    }
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(body) as unknown;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return fail(400, "REG_PAYLOAD_INVALID", { field: "body", reason: "payload must be a JSON object" });
      }
      parsed = raw as Record<string, unknown>;
    } catch {
      return fail(400, "REG_PAYLOAD_INVALID", { field: "body", reason: "invalid JSON syntax" });
    }

    const target = parsed.target;
    if (target !== "special_reviews" && target !== "udi" && target !== "bundle") {
      return fail(400, "REG_PAYLOAD_INVALID", {
        field: "target",
        reason: "target must be special_reviews, udi, or bundle",
      });
    }

    if (parsed.dry_run !== undefined && typeof parsed.dry_run !== "boolean") {
      return fail(400, "REG_PAYLOAD_INVALID", { field: "dry_run", reason: "dry_run must be a boolean" });
    }
    const dryRun = parsed.dry_run === true;
    const filename =
      typeof parsed.filename === "string" && parsed.filename.trim()
        ? parsed.filename.trim()
        : "registrations_import.json";

    const rawDocs = parsed.source_docs ?? [];
    const rawReviews = parsed.special_reviews ?? [];
    const rawUdi = parsed.udi_items ?? [];
    if (!Array.isArray(rawDocs) || !Array.isArray(rawReviews) || !Array.isArray(rawUdi)) {
      return fail(400, "REG_PAYLOAD_INVALID", {
        field: "payload",
        reason: "source_docs, special_reviews, and udi_items must be arrays",
      });
    }

    const totalItems = rawDocs.length + rawReviews.length + rawUdi.length;
    if (totalItems > REG_IMPORT_MAX_ROWS) {
      return fail(400, "ROW_LIMIT_EXCEEDED", { max: REG_IMPORT_MAX_ROWS, actual: totalItems });
    }

    if (
      (target === "special_reviews" && rawReviews.length === 0) ||
      (target === "udi" && rawUdi.length === 0) ||
      (target === "bundle" && totalItems === 0)
    ) {
      return fail(400, "REG_PAYLOAD_INVALID", {
        field: target,
        reason: `no records provided for target '${target}'`,
      });
    }

    const errors: RegImportErrorItem[] = [];
    const validDocs: RegSourceDocument[] = [];
    const validReviews: RegSpecialReview[] = [];
    const validUdi: RegUdiItem[] = [];
    const incomingDocMap = new Map<string, RegSourceDocument>();
    const incomingReviewIds = new Set<string>();
    const incomingUdiIds = new Set<string>();

    rawDocs.forEach((doc, index) => {
      const res = validateSourceDocPayload(doc);
      if (!res.ok) {
        const docId =
          doc && typeof doc === "object" && typeof (doc as { doc_id?: unknown }).doc_id === "string"
            ? (doc as { doc_id: string }).doc_id
            : null;
        for (const err of res.errors) {
          errors.push({ section: "source_docs", index, id: docId, field: err.field, reason: err.reason });
        }
      } else if (incomingDocMap.has(res.value.doc_id)) {
        errors.push({
          section: "source_docs",
          index,
          id: res.value.doc_id,
          field: "doc_id",
          reason: `duplicate doc_id in payload: ${res.value.doc_id}`,
        });
      } else {
        incomingDocMap.set(res.value.doc_id, res.value);
        validDocs.push(res.value);
      }
    });

    rawReviews.forEach((rev, index) => {
      const res = validateSpecialReviewPayload(rev);
      if (!res.ok) {
        const revId =
          rev && typeof rev === "object" && typeof (rev as { id?: unknown }).id === "string"
            ? (rev as { id: string }).id
            : null;
        for (const err of res.errors) {
          errors.push({ section: "special_reviews", index, id: revId, field: err.field, reason: err.reason });
        }
      } else if (incomingReviewIds.has(res.value.id)) {
        errors.push({
          section: "special_reviews",
          index,
          id: res.value.id,
          field: "id",
          reason: `duplicate special review id in payload: ${res.value.id}`,
        });
      } else {
        const val = res.value;
        incomingReviewIds.add(val.id);
        let fkOk = true;
        if (!incomingDocMap.has(val.primary_doc_id) && !regSourceDocs.has(val.primary_doc_id)) {
          errors.push({
            section: "special_reviews",
            index,
            id: val.id,
            field: "primary_doc_id",
            reason: `referenced primary_doc_id '${val.primary_doc_id}' not found`,
          });
          fkOk = false;
        }
        if (val.review_report_doc_id) {
          const reportDoc = incomingDocMap.get(val.review_report_doc_id) ?? regSourceDocs.get(val.review_report_doc_id);
          if (!reportDoc) {
            errors.push({
              section: "special_reviews",
              index,
              id: val.id,
              field: "review_report_doc_id",
              reason: `referenced review_report_doc_id '${val.review_report_doc_id}' not found`,
            });
            fkOk = false;
          } else if (reportDoc.doc_type !== "cmde_review_report_pdf") {
            errors.push({
              section: "special_reviews",
              index,
              id: val.id,
              field: "review_report_doc_id",
              reason: `referenced review report document '${val.review_report_doc_id}' must have doc_type 'cmde_review_report_pdf' (got '${reportDoc.doc_type}')`,
            });
            fkOk = false;
          }
        }
        if (fkOk) validReviews.push(val);
      }
    });

    rawUdi.forEach((item, index) => {
      const res = validateUdiPayload(item);
      if (!res.ok) {
        const udiId =
          item && typeof item === "object" && typeof (item as { udi_di?: unknown }).udi_di === "string"
            ? (item as { udi_di: string }).udi_di
            : null;
        for (const err of res.errors) {
          errors.push({ section: "udi_items", index, id: udiId, field: err.field, reason: err.reason });
        }
      } else if (incomingUdiIds.has(res.value.udi_di)) {
        errors.push({
          section: "udi_items",
          index,
          id: res.value.udi_di,
          field: "udi_di",
          reason: `duplicate udi_di in payload: ${res.value.udi_di}`,
        });
      } else {
        incomingUdiIds.add(res.value.udi_di);
        validUdi.push(res.value);
      }
    });

    const counts = {
      source_docs: rawDocs.length,
      special_reviews: rawReviews.length,
      udi_items: rawUdi.length,
    };

    if (dryRun) {
      const resp: RegImportResponse = {
        dry_run: true,
        batch_id: null,
        status: errors.length === 0 ? "valid" : "invalid",
        counts,
        errors,
      };
      return json(resp, 200);
    }

    if (errors.length > 0) {
      const first = errors[0]!;
      return json(
        {
          ...errorBody("REG_PAYLOAD_INVALID", {
            field: `${first.section}[${first.index}].${first.field}`,
            reason: first.reason,
            error_count: errors.length,
          }),
          errors,
        },
        400,
      );
    }

    clock = Math.max(clock + 60_000, Date.now());
    const created_at = new Date(clock).toISOString();
    const batchId = crypto.randomUUID();
    batches.push({
      id: batchId,
      filename,
      status: "completed",
      row_ok: totalItems,
      row_err: 0,
      errors_json: [],
      created_at,
    });

    for (const d of validDocs) {
      regSourceDocs.set(d.doc_id, { ...d, parsed_json: { ...d.parsed_json } });
    }
    for (const r of validReviews) {
      regSpecialReviews.set(r.id, { ...r, batch_id: batchId, updated_at: created_at });
    }
    for (const u of validUdi) {
      regUdiItems.set(u.udi_di, { ...u, batch_id: batchId, updated_at: created_at });
    }

    const resp: RegImportResponse = {
      dry_run: false,
      batch_id: batchId,
      status: "completed",
      counts,
      errors: [],
    };
    return json(resp, 200);
  }

  if (method === "GET" && path === "/api/search") {
    const rawQ = text(q, "q") ?? "";
    const tokens = tokenizeQuery(rawQ);
    const limit = int(q.get("limit"), 12, 1, 50);
    if (tokens.length === 0) {
      const empty: GlobalSearchResult = {
        query: "",
        observations: { items: [], total: 0 },
        indicators: { items: [], total: 0 },
        v2_hits: [],
        reg_hits: [],
      };
      return json(empty);
    }
    const matchedObs = observations
      .filter((o) => observationMatchesQuery(o, indicatorById.get(o.indicator_id)?.name ?? "", rawQ))
      .sort((a, b) => b.period.localeCompare(a.period) || Number(b.id) - Number(a.id))
      .map((o) => {
        const ind = indicatorById.get(o.indicator_id);
        return {
          ...o,
          indicator_name: ind?.name ?? o.indicator_id,
          cluster_code: ind?.cluster_code ?? "",
        };
      });
    const matchedInds = indicators
      .filter((i) => {
        const def = String(i.spec_json.definition ?? "");
        const src = String(i.spec_json.source ?? "");
        return matchesQuery(`${i.id} ${i.name} ${i.cluster_code} ${def} ${src}`, tokens);
      })
      .map((i) => {
        const { spec_json: _spec, ...rest } = withStats(i);
        void _spec;
        return rest;
      })
      .sort((a, b) => b.obs_count - a.obs_count || a.id.localeCompare(b.id));

    const searchBody: GlobalSearchResult = {
      query: rawQ,
      observations: { items: matchedObs.slice(0, limit), total: matchedObs.length },
      indicators: { items: matchedInds.slice(0, limit), total: matchedInds.length },
      v2_hits: searchDemoV2Hits(rawQ, limit),
      reg_hits: searchDemoRegHits(rawQ, limit),
    };
    return json(searchBody);
  }

  if (method === "POST" && path === "/api/import/csv") {
    if (body instanceof FormData) {
      const file = body.get("file");
      const rawMode = body.get("mode");
      const mode = rawMode === "upsert" ? "upsert" : "append";
      if (!file || typeof file === "string") return fail(400, "FILE_REQUIRED");
      const result = importText(file.name || "upload.csv", await file.text(), mode);
      return "fileError" in result ? fail(400, result.fileError.code, result.fileError.params) : json(result);
    }
    if (typeof body === "string") {
      try {
        const parsedBody = JSON.parse(body) as { filename?: string; csvText?: string; mode?: string };
        if (typeof parsedBody.csvText !== "string") return fail(400, "FILE_REQUIRED");
        const mode = parsedBody.mode === "upsert" ? "upsert" : "append";
        const result = importText(parsedBody.filename || "upload.csv", parsedBody.csvText, mode);
        return "fileError" in result ? fail(400, result.fileError.code, result.fileError.params) : json(result);
      } catch {
        return fail(400, "FILE_REQUIRED");
      }
    }
    return fail(400, "FILE_REQUIRED");
  }

  if (method === "GET" && path === "/api/import/batches") {
    return json({ items: [...batches].reverse().slice(0, 50) });
  }

  if (method === "GET" && path === "/api/trade/overview") {
    const reqPeriod = text(q, "period");
    const dictVersion = text(q, "dictVersion") ?? "202601";
    const releaseId = text(q, "releaseId");
    if (reqPeriod && !parseTradePeriod(reqPeriod)) {
      return fail(400, "TRADE_PERIOD_INVALID", { period: reqPeriod });
    }
    if (releaseId) {
      const rel = demoTradeReleases.find((r) => r.dictVersion === dictVersion && r.releaseId === releaseId);
      const pid = reqPeriod ?? (rel ? ([...rel.publishedMonths].sort().at(-1) ?? "") : "");
      const pinnedSnap = pid ? demoTradePeriodSnapshots.get(`${dictVersion}|${pid}|${releaseId}`) : undefined;
      if (pinnedSnap) {
        return json(normalizeTradeOverviewSnapshot({ ...pinnedSnap }));
      }
      return fail(404, "NOT_FOUND", {
        resource: "trade_snapshot",
        id: pid ? `${pid}@${releaseId}` : releaseId,
        period: pid,
        releaseId,
      });
    }
    if (reqPeriod) {
      return fail(404, "NOT_FOUND", { resource: "trade_period", id: reqPeriod });
    }
    const empty: TradeOverviewEmpty = {
      status: "empty",
      period: null,
      source: "china_customs",
      dictVersion,
      releaseId: null,
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: [],
      coverage: null,
      sourceBatches: [],
      totals: null,
      groupingTotals: null,
      concentration: null,
      trend: [],
      annualTrend: [],
      sameWindowTrend: null,
      narrativeSummary: null,
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    };
    return json(empty);
  }

  if (method === "GET" && path === "/api/trade/periods") {
    return json({
      dictVersion: text(q, "dictVersion") ?? "202601",
      releaseId: null,
      publishedMonths: [],
      availablePeriods: [],
    });
  }

  if (method === "GET" && path === "/api/trade/batches") {
    return json({ items: [] });
  }

  if (method === "GET" && path === "/api/trade/coverage") {
    const year = url.searchParams.get("year") ?? "2024";
    return json({
      dictVersion: url.searchParams.get("dictVersion") ?? "202601",
      dictSha256: "ab8e97496fbc9500877f02adc61ab214788f79234b9cb1f565a98f77a683a59b",
      hs8Count: 164,
      hs6Count: 117,
      categoryCount: 11,
      fromMonth: `${year}-01`,
      toMonth: `${year}-12`,
      monthCount: 12,
      summary: {
        totalCells: 15_744,
        received: 0,
        confirmedEmpty: 0,
        missing: 15_744,
        notApplicable: 0,
        publishableMonths: 0,
        publishedMonths: 0,
      },
      months: [],
    });
  }

  if (method === "GET" && path === "/api/stats") {
    const withData = new Set(observations.map((o) => o.indicator_id));
    const phase1 = indicators.filter((i) => i.phase === "phase1");
    const latest = batches.at(-1);
    const clusterStats: ClusterStats[] = clusters.map((c) => {
      const own = indicators.filter((i) => i.cluster_code === c.code);
      return {
        code: c.code,
        name: c.name,
        phase1: own.filter((i) => i.phase === "phase1").length,
        phase1_with_data: own.filter((i) => i.phase === "phase1" && withData.has(i.id)).length,
        later: own.filter((i) => i.phase !== "phase1").length,
        observations: observations.filter((o) => own.some((i) => i.id === o.indicator_id)).length,
      };
    });
    const stats: Stats = {
      indicators: {
        total: indicators.length,
        phase1: phase1.length,
        phase1_with_data: phase1.filter((i) => withData.has(i.id)).length,
      },
      observations: {
        total: observations.length,
        latest_period: observations.reduce<string | null>((m, o) => (m === null || o.period > m ? o.period : m), null),
      },
      clusters: clusterStats,
      latest_batch: latest
        ? { id: latest.id, filename: latest.filename, status: latest.status, row_ok: latest.row_ok, row_err: latest.row_err, created_at: latest.created_at }
        : null,
    };
    return json(stats);
  }

  return fail(404, "NOT_FOUND", { resource: "route", id: `${method} ${path}` });
}

/** 与 fetch 同签名；请求在内存里处理，带一点延迟以便看到加载状态 */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://demo.local");
  const reqHeaders = new Headers(init?.headers);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, LATENCY_MS);
    init?.signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("aborted", "AbortError"));
    });
  });
  return handle((init?.method ?? "GET").toUpperCase(), url, init?.body, reqHeaders);
}
