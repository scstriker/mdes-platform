import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeMriHs8Statistic,
  adaptTradeSnapshotToStatistics,
  buildEnterprisePoolOutput,
  buildMriSpecificationOutput,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
  ENTERPRISE_POOL_ITEMS,
  formatStatNumber,
  formatStatPeriodLabel,
  formatTradeBalanceSummary,
  formatTradeStatisticVersion,
  REG_SEED_SPECIAL_REVIEWS,
  shouldPreferLiveDerivedStatistic,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  V3_CLUSTER_SEQ_MAP,
  type TradeOverviewPublished,
} from "../src";

const MOCK_TRADE_2026_10: TradeOverviewPublished = {
  status: "published",
  period: "2026-10",
  source: "china_customs",
  dictVersion: "202601",
  releaseId: "e1091ec8-3408-4047-8992-fbf7d9c72564",
  units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
  availablePeriods: ["2022", "2023", "2024", "2025", "2026-YTD-10", "2026-10"],
  coverage: {
    months: ["2026-10"],
    expectedMonths: 1,
    coveredMonths: 1,
    applicableHs8Count: 164,
    coveredHs8Count: 164,
    notApplicableHs8Count: 0,
  },
  groupingTotals: {
    product: { importUsd: 4022294538, exportUsd: 6463795272 },
    partner: { importUsd: 4022294538, exportUsd: 6463795272, count: 130 },
    regime: { importUsd: 4022294538, exportUsd: 6463795272, count: 10 },
    region: { importUsd: 4022294538, exportUsd: 6463795272, count: 31 },
  },
  sourceBatches: [],
  totals: {
    importUsd: 4022294538,
    exportUsd: 6463795272,
    totalUsd: 10486089810,
    balanceUsd: 2441500734,
    importYoyPct: -5.9961,
    exportYoyPct: 23.1612,
    totalYoyPct: 10.0659,
  },
  concentration: {
    import: { cr1: 20.7, cr3: 45.2, cr5: 60.1, hhi: 910, partnerCount: 130 },
    export: { cr1: 22.5, cr3: 32.4, cr5: 40.5, hhi: 640, partnerCount: 210 },
  },
  trend: [],
  annualTrend: [
    {
      period: "2022",
      year: 2022,
      coveredMonths: 12,
      importUsd: 52053930331,
      exportUsd: 76227066983,
      totalUsd: 128280997314,
      balanceUsd: 24173136652,
      importYoyPct: null,
      exportYoyPct: null,
      totalYoyPct: null,
      isPartial: false,
    },
    {
      period: "2023",
      year: 2023,
      coveredMonths: 12,
      importUsd: 51517666731,
      exportUsd: 61146292192,
      totalUsd: 112663958923,
      balanceUsd: 9628625461,
      importYoyPct: -1.5412,
      exportYoyPct: -19.79,
      totalYoyPct: -12.385,
      isPartial: false,
    },
    {
      period: "2024",
      year: 2024,
      coveredMonths: 12,
      importUsd: 51544896192,
      exportUsd: 65856988207,
      totalUsd: 117401884399,
      balanceUsd: 14312092015,
      importYoyPct: 0.0529,
      exportYoyPct: 7.704,
      totalYoyPct: 4.2054,
      isPartial: false,
    },
    {
      period: "2025",
      year: 2025,
      coveredMonths: 12,
      importUsd: 50594594096,
      exportUsd: 67373643850,
      totalUsd: 117968237946,
      balanceUsd: 16779049754,
      importYoyPct: -1.8436,
      exportYoyPct: 2.303,
      totalYoyPct: 0.4824,
      isPartial: false,
    },
    {
      period: "2026-YTD-10",
      year: 2026,
      coveredMonths: 10,
      importUsd: 40928652258,
      exportUsd: 62255563151,
      totalUsd: 103184215409,
      balanceUsd: 21326910893,
      importYoyPct: -2.5425,
      exportYoyPct: 13.4739,
      totalYoyPct: 6.5295,
      isPartial: true,
    },
  ],
  narrativeSummary: {
    headline: "2026-10 医疗器械进出口态势研判摘要",
    scaleParagraph:
      "2026-10 我国医疗器械进出口总额 104.8609 亿美元（同比增长 10.07%），其中出口 64.6380 亿美元。",
    multiYearParagraph:
      "跨年序列显示，2022—2025 年完整年度进出口总额由 1282.8100 亿美元演进至 1179.6824 亿美元。最新 2026-YTD-10 进出口总额达 1031.8422 亿美元。",
    structureParagraph: "结构分布上，第一大品类为「IVD」（双边合计 30.2247 亿美元）。",
    concentrationAlert: "全行业进口伙伴 CR3 为 45.2%。",
  },
  categories: [
    {
      categoryId: "ivd",
      category: "IVD",
      order: 6,
      hs8Count: 24,
      hsRange: "",
      importUsd: 21665945521,
      exportUsd: 7895989270,
      balanceUsd: -13769956251,
      importYoyPct: -2.1,
      exportYoyPct: 11.2,
      importConcentration: { cr1: 20, cr3: 49.4457, cr5: 66, hhi: 1000, partnerCount: 80 },
      exportConcentration: { cr1: 18, cr3: 33.1, cr5: 45, hhi: 650, partnerCount: 150 },
      topImportPartners: [],
      topExportPartners: [],
    },
    {
      categoryId: "emergency",
      category: "急救与应急专用装备",
      order: 4,
      hs8Count: 3,
      hsRange: "",
      importUsd: 2027744,
      exportUsd: 244944892,
      balanceUsd: 242917148,
      importYoyPct: 1.2,
      exportYoyPct: 8.5,
      importConcentration: { cr1: 50, cr3: 88.5184, cr5: 95, hhi: 3500, partnerCount: 12 },
      exportConcentration: { cr1: 25, cr3: 41.2, cr5: 55, hhi: 800, partnerCount: 90 },
      topImportPartners: [],
      topExportPartners: [],
    },
    {
      categoryId: "diagnosis",
      category: "医用诊断装备",
      order: 1,
      hs8Count: 22,
      hsRange: "",
      importUsd: 3843739631,
      exportUsd: 7512215912,
      balanceUsd: 3668476281,
      importYoyPct: -4.2,
      exportYoyPct: 12.6,
      importConcentration: { cr1: 26, cr3: 64.7049, cr5: 78, hhi: 1500, partnerCount: 65 },
      exportConcentration: { cr1: 19, cr3: 35.4, cr5: 48, hhi: 720, partnerCount: 170 },
      topImportPartners: [],
      topExportPartners: [],
    },
  ],
  partners: [
    {
      partnerCode: "502",
      partnerName: "美国",
      importUsd: 832000000,
      exportUsd: 1455000000,
      balanceUsd: 623000000,
      importSharePct: 20.7,
      exportSharePct: 22.5,
      topCategory: "IVD",
    },
  ],
  regimes: [],
  regions: [],
  hsItems: [],
};

describe("DIKW 信息层格式化与多形态成果派生（TDD 契约）", () => {
  it("formatStatNumber 严禁输出千分位逗号，formatStatPeriodLabel 彻底汉化工程期间码", () => {
    expect(formatStatNumber(2386, "个")).toBe("2386");
    expect(formatStatNumber(1179.68, "亿美元")).toBe("1179.68");
    expect(formatStatNumber(18.99, "%")).toBe("18.99");
    expect(formatStatNumber(null, "亿美元")).toBe("—");

    expect(formatStatPeriodLabel("2026-YTD-10")).toBe("2026 年 1–10 月");
    expect(formatStatPeriodLabel("2026-10")).toBe("2026 年 10 月");
    expect(formatStatPeriodLabel("2026Q1-Q3")).toBe("2026 年前三季度");
    expect(formatStatPeriodLabel("2026Q3")).toBe("2026 年三季度");
    expect(formatStatPeriodLabel("2025")).toBe("2025 年");
  });

  it("STAT-TRD-OVERALL-ANNUAL 补齐四序列、锁定完整年度主数且清除 4 位小数与工程码", () => {
    const [annual] = adaptTradeSnapshotToStatistics(MOCK_TRADE_2026_10);
    expect(annual).toBeDefined();
    expect(annual!.output_form).toBe("chart");
    expect(annual!.provenance_tier).toBe("live_derived");
    expect(annual!.dataset.series.map((s) => s.key)).toEqual([
      "total_usd_100m",
      "export_usd_100m",
      "import_usd_100m",
      "balance_usd_100m",
    ]);
    // 主数字应锁定 2025 完整年度总额 1179.68，而非单月 104.86
    expect(annual!.summary_kpi.headline_value).toBe("1179.68");
    expect(annual!.summary_kpi.period).toBe("2025 年全年");
    expect(annual!.summary_kpi.sparkline).toHaveLength(4);
    expect(annual!.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(annual!.subtitle).toBe("");
    expect(annual!.insight).not.toContain("变动至");
    expect(annual!.insight).not.toContain("实现");
    expect(annual!.insight).not.toContain("2026-YTD-10");
    expect(annual!.insight).not.toMatch(/\d+\.\d{4}/);
    expect(annual!.visualization.metric_modes?.map((m) => m.label)).toEqual(["贸易金额", "同比增速"]);
    expect(annual!.workbench_drill?.[0]?.label).toBe("查询进出口明细数据");
  });

  it("adaptTradeMonthlyBriefing 生成单一指标簇月度监测简报（STAT-TRD-MONTHLY-BRIEFING）", () => {
    const briefing = adaptTradeMonthlyBriefing(MOCK_TRADE_2026_10);
    expect(briefing.statistic_id).toBe("STAT-TRD-MONTHLY-BRIEFING");
    expect(briefing.version).toBe("2026-10.e1091ec8.r4");
    expect(briefing.title).toBe("2026 年 10 月医疗器械进出口简报");
    expect(briefing.subtitle).toBe("");
    const briefingR3 = adaptTradeMonthlyBriefing(MOCK_TRADE_2026_10, undefined, "r3");
    expect(briefingR3.version).toBe("2026-10.e1091ec8.r3");
    expect(briefingR3.title).toBe("2026 年 10 月中国医疗器械海关进出口运行监测简报");
    expect(briefingR3.subtitle).toBe("164 项 8 位医疗器械海关税号月度统计汇总");
    expect(briefingR3.content_hash).not.toBe(briefing.content_hash);
    expect(briefing.output_form).toBe("briefing");
    expect(briefing.provenance_tier).toBe("live_derived");
    expect(briefing.workbench_drill?.[0]?.label).toBe("查看 2026 年 10 月进出口明细");
    expect(briefing.artifact_payload?.kind).toBe("briefing");
    if (briefing.artifact_payload?.kind === "briefing") {
      expect(briefing.artifact_payload.scope).toBe("single_cluster");
      expect(briefing.artifact_payload.sections.length).toBeGreaterThanOrEqual(2);
      expect(briefing.artifact_payload.summary_metrics.map((m) => m.label)).toEqual([
        "进出口总额",
        "出口额",
        "进口额",
        "贸易顺差",
      ]);
      expect(briefing.artifact_payload.summary_metrics.map((m) => m.note)).toEqual([
        "同比增长 10.07%",
        "同比增长 23.16%",
        "同比下降 6.00%",
        undefined,
      ]);
    }
    expect(briefing.summary_kpi.headline_value).toBe("104.86");
    expect(briefing.insight).toContain("IVD");
    expect(briefing.insight).not.toContain("2026-10");
    expect(briefing.insight).not.toMatch(/\d+\.\d{4}/);
  });

  it("adaptTradeCategoryCr3Statistic / MRI HS8 / Export YoY 全部忠实派生真实海关数据", () => {
    const cr3 = adaptTradeCategoryCr3Statistic({ ...MOCK_TRADE_2026_10, period: "2026-YTD-10" });
    expect(cr3.statistic_id).toBe("STAT-TRD-PARTNER-CR3");
    expect(cr3.version).toBe("2026-YTD-10.e1091ec8.r4");
    expect(cr3.title).toBe("十一大海关品类进口来源集中度排名");
    expect(cr3.subtitle).toBe("");
    const cr3R3 = adaptTradeCategoryCr3Statistic({ ...MOCK_TRADE_2026_10, period: "2026-YTD-10" }, undefined, "r3");
    expect(cr3R3.version).toBe("2026-YTD-10.e1091ec8.r3");
    expect(cr3R3.title).toBe("中国医疗器械 11 大海关品类进口伙伴集中度（CR3）排名");
    expect(cr3R3.subtitle).toBe("2026 年 1–10 月 · 官方 11 大医疗器械海关品类 · 单位：%");
    expect(cr3R3.content_hash).not.toBe(cr3.content_hash);
    expect(cr3.provenance_tier).toBe("live_derived");
    const ivdIdx = cr3.dataset.periods.indexOf("IVD");
    expect(ivdIdx).toBeGreaterThanOrEqual(0);
    expect(cr3.dataset.series[0]!.values[ivdIdx]).toBeCloseTo(49.45, 2);
    expect(cr3.insight).toContain("急救与应急专用装备");
    expect(cr3.summary_kpi.period).not.toContain("2026-YTD-10");

    const mri = adaptTradeMriHs8Statistic([
      { period: "2022", completeUsd: 535311961, partsUsd: 311728274, isPartial: false },
      { period: "2023", completeUsd: 369535619, partsUsd: 341798404, isPartial: false },
      { period: "2024", completeUsd: 263110996, partsUsd: 312475459, isPartial: false },
      { period: "2025", completeUsd: 171458019, partsUsd: 284799833, isPartial: false },
      { period: "2026-YTD-10", completeUsd: 73187727, partsUsd: 230210757, isPartial: true },
    ]);
    expect(mri.statistic_id).toBe("STAT-TRD-MRI-HS8");
    expect(mri.version).toBe("2026.12.3");
    expect(mri.title).toBe("磁共振装置整机与零件年度进口对比");
    expect(mri.subtitle).toBe("");
    expect(mri.dataset.series[0]!.values[0]).toBe(535.31);
    expect(mri.dataset.series[1]!.values[3]).toBe(284.8);
    expect(mri.insight).toContain("2024 年起");
    expect(mri.methodology.prohibited_inferences.join(" ")).not.toContain("2026-YTD-10");

    const mriBatchVersion = formatTradeStatisticVersion("2026-10", MOCK_TRADE_2026_10.releaseId);
    const mriLive = adaptTradeMriHs8Statistic(
      [{ period: "2025", completeUsd: 171458019, partsUsd: 284799833, isPartial: false }],
      "2026-12-10T00:00:00Z",
      mriBatchVersion,
    );
    expect(mriLive.version).toBe("2026-10.e1091ec8.r4");
    expect(mriLive.title).toBe("磁共振装置整机与零件年度进口对比");
    expect(mriLive.subtitle).toBe("");
    const mriLiveR3 = adaptTradeMriHs8Statistic(
      [{ period: "2025", completeUsd: 171458019, partsUsd: 284799833, isPartial: false }],
      "2026-12-10T00:00:00Z",
      formatTradeStatisticVersion("2026-10", MOCK_TRADE_2026_10.releaseId, "r3"),
    );
    expect(mriLiveR3.version).toBe("2026-10.e1091ec8.r3");
    expect(mriLiveR3.title).toBe("中国磁共振成像装置整机与零件年度进口金额对比");
    expect(mriLiveR3.subtitle).toBe("8 位海关税号 90181310（成套装置）与 90181390（专用零件） · 单位：百万美元");
    expect(mriLiveR3.content_hash).not.toBe(mriLive.content_hash);

    const yoy = adaptTradeExportYoyStatistic(MOCK_TRADE_2026_10);
    expect(yoy.statistic_id).toBe("STAT-GROWTH-MEDTECH-YOY");
    expect(yoy.version).toBe("2026-10.e1091ec8.r4");
    expect(yoy.title).toBe("医疗器械海关出口额年度同比增速");
    expect(yoy.subtitle).toBe("");
    const yoyR3 = adaptTradeExportYoyStatistic(MOCK_TRADE_2026_10, undefined, "r3");
    expect(yoyR3.version).toBe("2026-10.e1091ec8.r3");
    expect(yoyR3.title).toBe("中国医疗器械海关出口额年度同比增速走势");
    expect(yoyR3.subtitle).toBe("完整年度同口径医疗器械海关出口额同比增速 · 单位：%");
    expect(yoyR3.content_hash).not.toBe(yoy.content_hash);
    expect(yoy.indicator_refs.v3_seqs).toEqual(["38"]);
    expect(yoy.dataset.series[0]!.values).toEqual([-19.79, 7.7, 2.3]);
    expect(yoy.sources[0]!.document_title).not.toContain("20bd2985");
  });

  it("注册表单、产品图鉴、5.0T MRI 规格卡与 275 家标杆企业池均满足六形态契约与零禁用词", () => {
    const regMatrix = buildRegChannelsMatrixOutput(undefined, REG_SEED_SPECIAL_REVIEWS);
    expect(regMatrix.statistic_id).toBe("STAT-REG-CHANNELS-MATRIX");
    expect(regMatrix.version).toBe("2026.12.3");
    expect(regMatrix.title).toBe("医疗器械三通道注册审评情况对照");
    expect(regMatrix.subtitle).toBe("");
    expect(regMatrix.output_form).toBe("matrix_table");
    expect(regMatrix.summary_kpi.headline_value).toBe("41");
    expect(regMatrix.artifact_payload?.kind).toBe("matrix_table");

    const gallery = buildRegProductGalleryOutput(REG_SEED_SPECIAL_REVIEWS);
    expect(gallery.statistic_id).toBe("STAT-REG-INNOV-GALLERY");
    expect(gallery.version).toBe("2026.12.3");
    expect(gallery.title).toBe("重点医疗器械产品官方实拍图鉴");
    expect(gallery.subtitle).toBe("");
    expect(gallery.output_form).toBe("product_gallery");
    expect(gallery.artifact_payload?.kind).toBe("product_gallery");
    if (gallery.artifact_payload?.kind === "product_gallery") {
      expect(gallery.artifact_payload.items.length).toBeGreaterThanOrEqual(20);
      expect(gallery.artifact_payload.items.every((it) => it.image_url.startsWith("/images/products/"))).toBe(true);
    }

    const spec = buildMriSpecificationOutput();
    expect(spec.statistic_id).toBe("STAT-PRD-5T-MRI-SPEC");
    expect(spec.version).toBe("2026.12.4");
    expect(spec.title).toBe("超导磁共振核心技术规格对照");
    expect(spec.subtitle).toBe("");
    expect(spec.output_form).toBe("specification");
    expect(spec.artifact_payload?.kind).toBe("specification");
    if (spec.artifact_payload?.kind === "specification") {
      expect(spec.artifact_payload.primary_model.approval_date).toBe("2022-08-31");
      expect(spec.artifact_payload.compare_model?.approval_date).toBe("2021-09-05");
    }
    expect(JSON.stringify(spec)).toContain("国械注准20223061141");
    expect(JSON.stringify(spec)).toContain("YY 9706.233-2021");

    const pool = buildEnterprisePoolOutput();
    expect(pool.statistic_id).toBe("STAT-ENT-BENCHMARK-POOL");
    expect(pool.version).toBe("2026.12.3");
    expect(pool.title).toBe("全球百强及中国上市械企名录");
    expect(pool.subtitle).toBe("");
    expect(pool.output_form).toBe("enterprise_pool");
    expect(ENTERPRISE_POOL_ITEMS).toHaveLength(275);
    expect(ENTERPRISE_POOL_ITEMS.filter((x) => x.group === "big100")).toHaveLength(100);
    expect(ENTERPRISE_POOL_ITEMS.filter((x) => x.group === "a_share")).toHaveLength(139);
    expect(ENTERPRISE_POOL_ITEMS.filter((x) => x.group === "hk_share")).toHaveLength(36);
    expect(ENTERPRISE_POOL_ITEMS.every((x) => Boolean(x.logo_url?.startsWith("/images/enterprises/")))).toBe(true);
    expect(JSON.stringify(pool)).not.toContain("赛道");
  });

  it("活跃 V2_SEED_STATISTICS 已彻底清退 7 项旧静态原型，并由只读归档表承接历史兼容", () => {
    const retiredIds = [
      "STAT-REG-CLASS3-TREND",
      "STAT-REG-PROVINCE-STOCK",
      "STAT-REG-DENSITY-PER100",
      "STAT-MKT-MRI-PROCUREMENT",
      "STAT-POL-GUIDELINE-SHARE",
      "STAT-ENT-UIH-SEGMENTS",
      "STAT-ENT-IMAGING-BENCHMARK",
    ];
    const activeIds = new Set(V2_SEED_STATISTICS.map((s) => s.statistic_id));
    for (const id of retiredIds) {
      expect(activeIds.has(id), `活跃目录不应再保留旧原型 ${id}`).toBe(false);
    }
    const retiredArchiveIds = new Set(V2_RETIRED_STATISTIC_SNAPSHOTS.map((s) => s.statistic_id));
    for (const id of retiredIds) {
      expect(retiredArchiveIds.has(id), `只读归档表应保留 ${id} 以兼容旧直链`).toBe(true);
    }
  });

  it("formatTradeBalanceSummary 与贸易文案边界：逆差、零差额、无完整年度与负增长均严格符合公报体", () => {
    expect(formatTradeBalanceSummary(2_441_500_734)).toEqual({
      label: "贸易顺差",
      shortLabel: "顺差",
      absYi: "24.42",
      clause: "贸易顺差 24.42 亿美元",
    });
    expect(formatTradeBalanceSummary(-520_000_000)).toEqual({
      label: "贸易逆差",
      shortLabel: "逆差",
      absYi: "5.20",
      clause: "贸易逆差 5.20 亿美元",
    });
    expect(formatTradeBalanceSummary(0)).toEqual({
      label: "贸易平衡",
      shortLabel: "基本平衡",
      absYi: "0.00",
      clause: "进出口基本平衡",
    });
    expect(formatTradeBalanceSummary(-100_000)).toEqual({
      label: "贸易平衡",
      shortLabel: "基本平衡",
      absYi: "0.00",
      clause: "进出口基本平衡",
    });

    // 1. 仅含非完整期间（fullYears.length === 0）且贸易逆差：严禁标为“YYYY 年全年”，严禁出现“顺差 -”
    const partialOnlyDeficitSnap: TradeOverviewPublished = {
      ...MOCK_TRADE_2026_10,
      period: "2026-03",
      totals: {
        ...MOCK_TRADE_2026_10.totals,
        importUsd: 6_500_000_000,
        exportUsd: 5_200_000_000,
        totalUsd: 11_700_000_000,
        balanceUsd: -1_300_000_000,
      },
      annualTrend: [
        {
          period: "2026-YTD-03",
          year: 2026,
          coveredMonths: 3,
          importUsd: 18_500_000_000,
          exportUsd: 16_000_000_000,
          totalUsd: 34_500_000_000,
          balanceUsd: -2_500_000_000,
          importYoyPct: 3.2,
          exportYoyPct: -4.8,
          totalYoyPct: -0.9,
          isPartial: true,
        },
      ],
    };
    const [annualPartial] = adaptTradeSnapshotToStatistics(partialOnlyDeficitSnap);
    expect(annualPartial).toBeDefined();
    expect(annualPartial!.summary_kpi.period).toBe("2026 年 1–3 月");
    expect(annualPartial!.summary_kpi.period).not.toContain("全年");
    expect(annualPartial!.summary_kpi.delta_label).toBe("贸易逆差 25.00 亿美元");
    expect(annualPartial!.insight).toContain("2026 年 1–3 月");
    expect(annualPartial!.insight).toContain("贸易逆差 25.00 亿美元");
    expect(annualPartial!.insight).not.toContain("顺差 -");

    // 2. 月度简报在逆差与零差额下全部使用 formatTradeBalanceSummary
    const deficitBriefing = adaptTradeMonthlyBriefing(partialOnlyDeficitSnap);
    expect(deficitBriefing.version).toBe("2026-03.e1091ec8.r4");
    expect(deficitBriefing.insight).toContain("贸易逆差 13.00 亿美元");
    expect(deficitBriefing.insight).not.toContain("顺差 -");
    if (deficitBriefing.artifact_payload?.kind === "briefing") {
      expect(deficitBriefing.artifact_payload.summary_metrics[3]).toEqual({
        label: "贸易逆差",
        value: "13.00",
        unit: "亿美元",
      });
      const sec0 = deficitBriefing.artifact_payload.sections[0]!;
      expect(sec0.paragraphs[0]).toContain("贸易逆差 13.00 亿美元");
      expect(sec0.paragraphs[1]).toContain("累计贸易逆差 25.00 亿美元");
      expect(sec0.paragraphs.join("\n")).not.toContain("顺差 -");
    }

    const balancedSnap: TradeOverviewPublished = {
      ...partialOnlyDeficitSnap,
      totals: { ...partialOnlyDeficitSnap.totals, importUsd: 5_000_000_000, exportUsd: 5_000_000_000, totalUsd: 10_000_000_000, balanceUsd: 0 },
      annualTrend: [{ ...partialOnlyDeficitSnap.annualTrend[0]!, balanceUsd: 0 }],
    };
    const balancedBriefing = adaptTradeMonthlyBriefing(balancedSnap);
    expect(balancedBriefing.insight).toContain("进出口基本平衡");
    if (balancedBriefing.artifact_payload?.kind === "briefing") {
      expect(balancedBriefing.artifact_payload.summary_metrics[3]).toEqual({
        label: "贸易平衡",
        value: "0.00",
        unit: "亿美元",
      });
      expect(balancedBriefing.artifact_payload.sections[0]!.paragraphs[1]).toContain("累计进出口基本平衡");
    }

    // 3. 出口同比增速负增长与零增长：绝不硬编码“恢复正增长”/“继续保持稳步增长”或“+-”双符号
    const negativeYoySnap: TradeOverviewPublished = {
      ...MOCK_TRADE_2026_10,
      annualTrend: [
        { ...MOCK_TRADE_2026_10.annualTrend[1]!, year: 2023, period: "2023", exportYoyPct: -19.79 },
        { ...MOCK_TRADE_2026_10.annualTrend[2]!, year: 2024, period: "2024", exportYoyPct: -5.4 },
        { ...MOCK_TRADE_2026_10.annualTrend[3]!, year: 2025, period: "2025", exportYoyPct: -1.25 },
      ],
    };
    const negYoy = adaptTradeExportYoyStatistic(negativeYoySnap);
    expect(negYoy.insight).not.toContain("恢复正增长");
    expect(negYoy.insight).not.toContain("继续保持稳步增长");
    expect(negYoy.insight).not.toContain("+-");
    expect(negYoy.insight).toContain("2023 年同比下降 19.79%");
    expect(negYoy.insight).toContain("2024 年下降 5.40%");
    expect(negYoy.insight).toContain("2025 年下降 1.25%");

    const zeroYoySnap: TradeOverviewPublished = {
      ...MOCK_TRADE_2026_10,
      annualTrend: [
        { ...MOCK_TRADE_2026_10.annualTrend[1]!, year: 2023, period: "2023", exportYoyPct: 4.1 },
        { ...MOCK_TRADE_2026_10.annualTrend[2]!, year: 2024, period: "2024", exportYoyPct: 0 },
        { ...MOCK_TRADE_2026_10.annualTrend[3]!, year: 2025, period: "2025", exportYoyPct: -2.5 },
      ],
    };
    const zeroYoy = adaptTradeExportYoyStatistic(zeroYoySnap);
    expect(zeroYoy.insight).toContain("2023 年同比增长 4.10%");
    expect(zeroYoy.insight).toContain("基本持平（0.00%）");
    expect(zeroYoy.insight).toContain("2025 年下降 2.50%");
    expect(zeroYoy.insight).not.toContain("+-");
  });

  it("V3_CLUSTER_SEQ_MAP 补齐、5.0T MRI 规格表批准日期单一真源与冻结历史快照、shouldPreferLiveDerivedStatistic 仲裁规则", () => {
    expect(V3_CLUSTER_SEQ_MAP["l1-ent"]).toContain("21");
    expect(V3_CLUSTER_SEQ_MAP["l1-ent"]).toContain("22");
    expect(V3_CLUSTER_SEQ_MAP["l1-pol"]).toContain("32");

    // 自定义注册台账输入时，buildMriSpecificationOutput 实时读取 approval_date
    const customSpec = buildMriSpecificationOutput("2026-12-11T00:00:00Z", [
      { reg_no: "国械注准20223061141", approval_date: "2022-09-01" },
      { reg_no: "国械注准20213060700", approval_date: "2021-09-10" },
    ]);
    expect(customSpec.version).toBe("2026.12.4");
    if (customSpec.artifact_payload?.kind === "specification") {
      expect(customSpec.artifact_payload.primary_model.approval_date).toBe("2022-09-01");
      expect(customSpec.artifact_payload.compare_model?.approval_date).toBe("2021-09-10");
    }

    // V2_HISTORICAL_STATISTIC_VERSIONS 冻结保留原 2026.12.2 快照（逐字节一致）
    const hist2026122 = V2_HISTORICAL_STATISTIC_VERSIONS.find(
      (s) => s.statistic_id === "STAT-PRD-5T-MRI-SPEC" && s.version === "2026.12.2",
    );
    expect(hist2026122).toBeDefined();
    expect(hist2026122!.content_hash).toBe("sha256-5d7e5b21df4b5263cec0c4ba");
    expect(createHash("sha256").update(JSON.stringify(hist2026122!)).digest("hex").slice(0, 24)).toBe(
      "78df130ae78a285332099ec5",
    );
    if (hist2026122!.artifact_payload?.kind === "specification") {
      expect(hist2026122!.artifact_payload.primary_model.approval_date).toBe("2022-08-29");
      expect(hist2026122!.artifact_payload.compare_model?.approval_date).toBe("2021-08-19");
    }

    // rep-topic-5t-mri 锁定与摘要同步更新为 2026.12.3
    const mriReport = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-topic-5t-mri")!;
    expect(mriReport.summary_fields.find((f) => f.label === "锁定统计版本")?.value).toContain("2026.12.3");
    const chapters = mriReport.detail.chapters as { pinned_statistics: { statistic_id: string; version: string }[] }[];
    const pinnedSpec = chapters.flatMap((c) => c.pinned_statistics).find((p) => p.statistic_id === "STAT-PRD-5T-MRI-SPEC");
    expect(pinnedSpec?.version).toBe("2026.12.3");

    // shouldPreferLiveDerivedStatistic 仲裁规则
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2099-01-01T00:00:00Z", version: "2099.01.1" },
        { statistic_id: "STAT-TRD-OVERALL-ANNUAL", published_at: "2026-12-10T00:00:00Z", version: "2026-10.e1091ec8.r4" },
      ),
    ).toBe(true);
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2099-01-01T00:00:00Z", version: "2099.01.1" },
        { statistic_id: "STAT-TRD-MONTHLY-BRIEFING", published_at: "2026-12-10T00:00:00Z", version: "2026-10.e1091ec8.r4" },
      ),
    ).toBe(true);
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2026-12-12T00:00:00Z", version: "2026.12.4" },
        { statistic_id: "STAT-PRD-5T-MRI-SPEC", published_at: "2026-12-10T00:00:00Z", version: "2026.12.3" },
      ),
    ).toBe(false);
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2026-12-10T00:00:00Z", version: "2026.12.3" },
        { statistic_id: "STAT-PRD-5T-MRI-SPEC", published_at: "2026-12-10T00:00:00Z", version: "2026.12.3" },
      ),
    ).toBe(true);
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2026-12-09T00:00:00Z", version: "2026.12.2" },
        { statistic_id: "STAT-REG-CHANNELS-MATRIX", published_at: "2026-12-10T00:00:00Z", version: "2026.12.2" },
      ),
    ).toBe(true);
    // 内置兜底静态种子（is_seed_baseline: true）即使发布时间晚于海关发布批次，实时派生仍应胜出；人工新版则保留人工新版
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2026-12-09T08:00:00Z", version: "2026.12.1", is_seed_baseline: true },
        { statistic_id: "STAT-TRD-MRI-HS8", published_at: "2026-12-03T03:00:21Z", version: "2026-10.e1091ec8.r4" },
      ),
    ).toBe(true);
    expect(
      shouldPreferLiveDerivedStatistic(
        { published_at: "2026-12-09T08:00:00Z", version: "2026.12.9", is_seed_baseline: false },
        { statistic_id: "STAT-TRD-MRI-HS8", published_at: "2026-12-03T03:00:21Z", version: "2026-10.e1091ec8.r4" },
      ),
    ).toBe(false);
  });
});
