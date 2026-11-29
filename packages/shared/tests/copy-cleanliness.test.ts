import { describe, expect, it } from "vitest";
import {
  adaptTradeSnapshotToStatistics,
  buildCopyForAiMarkdown,
  buildTradeReportHtml,
  buildTradeSummaryDualTableCsv,
  detectCatalogAliasCorrection,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_ENTITY_RELATIONS,
  V2_SEED_STATISTICS,
  type Statistic,
  type TradeOverviewPublished,
} from "../src";

const FORBIDDEN_PROSE_TERMS = [
  "原前端静态示例误写为",
  "金标准",
  "核验样本",
  "独立列示",
  "手术机器人关联检索",
  "一等公民",
  "闭环",
  "穿透",
  "链路",
  "跃迁",
  "兑现期",
  "全景",
  "Top 8",
  "Top 10",
  "release 20bd2985",
  "/markets 招采明细表",
  "Copy for AI",
  "4-Sheet Excel",
  "R&D",
] as const;

const SAMPLE_RELEASE_ID = "20bd2985-1111-2222-3333-444455556666";

const SAMPLE_TRADE_SNAPSHOT: TradeOverviewPublished = {
  status: "published",
  period: "2024",
  source: "china_customs",
  dictVersion: "202601",
  releaseId: SAMPLE_RELEASE_ID,
  units: {
    amount: "USD",
    displayAmount: "100M_USD",
    share: "PCT",
    cr: "PCT",
    hhi: "0_10000",
  },
  availablePeriods: ["2023", "2024"],
  coverage: {
    months: ["2024-01", "2024-12"],
    expectedMonths: 12,
    coveredMonths: 12,
    applicableHs8Count: 164,
    coveredHs8Count: 164,
    notApplicableHs8Count: 0,
  },
  sourceBatches: [
    {
      batchId: "batch-01",
      month: "2024-12",
      flow: "import",
      grouping: "product",
      filename: "2024-12_import_product.csv",
      sourceSha256: "abc123def456",
      evidenceSha256s: [],
      rowCount: 164,
    },
  ],
  totals: {
    importUsd: 263_110_996,
    exportUsd: 658_570_000,
    totalUsd: 921_680_996,
    balanceUsd: 395_459_004,
    importYoyPct: -5.2,
    exportYoyPct: 7.7,
    totalYoyPct: 3.6,
  },
  groupingTotals: {
    product: { importUsd: 263_110_996, exportUsd: 658_570_000 },
    partner: { importUsd: 263_110_996, exportUsd: 658_570_000, count: 1 },
    regime: { importUsd: 263_110_996, exportUsd: 658_570_000, count: 1 },
    region: { importUsd: 263_110_996, exportUsd: 658_570_000, count: 1 },
  },
  concentration: {
    import: { cr1: 50, cr3: 72.6, cr5: 85, hhi: 2600, partnerCount: 5 },
    export: { cr1: 30, cr3: 55.2, cr5: 70, hhi: 1400, partnerCount: 5 },
  },
  trend: [],
  annualTrend: [
    {
      period: "2023",
      year: 2023,
      coveredMonths: 12,
      importUsd: 277_500_000,
      exportUsd: 611_460_000,
      totalUsd: 888_960_000,
      balanceUsd: 333_960_000,
      importYoyPct: null,
      exportYoyPct: null,
      totalYoyPct: null,
      isPartial: false,
    },
    {
      period: "2024",
      year: 2024,
      coveredMonths: 12,
      importUsd: 263_110_996,
      exportUsd: 658_570_000,
      totalUsd: 921_680_996,
      balanceUsd: 395_459_004,
      importYoyPct: -5.2,
      exportYoyPct: 7.7,
      totalYoyPct: 3.6,
      isPartial: false,
    },
  ],
  narrativeSummary: {
    headline: "2024 医疗器械进出口态势研判摘要",
    scaleParagraph: "2024 我国医疗器械进出口总额 9.2168 亿美元。",
    multiYearParagraph: "2023—2024 年完整年度进出口总额同比增长 3.60%。",
    structureParagraph: "第一大品类为「医用诊断装备」。",
    concentrationAlert: "进口伙伴 CR3 为 72.6%。",
  },
  categories: [
    {
      categoryId: "cat-01",
      category: "医用诊断装备",
      order: 1,
      hs8Count: 27,
      hsRange: "9018 / 9022",
      importUsd: 263_110_996,
      exportUsd: 658_570_000,
      balanceUsd: 395_459_004,
      importYoyPct: -5.2,
      exportYoyPct: 7.7,
      importConcentration: { cr1: 50, cr3: 72.6, cr5: 85, hhi: 2600, partnerCount: 5 },
      exportConcentration: { cr1: 30, cr3: 55.2, cr5: 70, hhi: 1400, partnerCount: 5 },
      topImportPartners: ["美国", "德国"],
      topExportPartners: ["美国", "德国"],
    },
  ],
  partners: [
    {
      partnerCode: "502",
      partnerName: "美国",
      importUsd: 131_555_498,
      exportUsd: 197_571_000,
      balanceUsd: 66_015_502,
      importSharePct: 50,
      exportSharePct: 30,
      topCategory: "医用诊断装备",
    },
  ],
  regimes: [
    {
      regimeCode: "0110",
      regimeName: "一般贸易",
      importUsd: 263_110_996,
      exportUsd: 658_570_000,
      importSharePct: 100,
      exportSharePct: 100,
    },
  ],
  regions: [
    {
      regionCode: "3100",
      regionName: "上海市",
      importUsd: 263_110_996,
      exportUsd: 658_570_000,
      importSharePct: 100,
      exportSharePct: 100,
    },
  ],
  hsItems: [
    {
      hs8: "90181310",
      hs6: "901813",
      itemName: "成套的核磁共振成像装置",
      category: "医用诊断装备",
      importUsd: 263_110_996,
      exportUsd: 12_000_000,
      balanceUsd: -251_110_996,
      importYoyPct: -14.89,
      exportYoyPct: 10.5,
      importQty1: { value: 420, unit: "台" },
      importQty2: { value: null, unit: null },
      importQty1YoyPct: -12.0,
      exportQty1: { value: 30, unit: "台" },
      exportQty2: { value: null, unit: null },
      exportQty1YoyPct: 5.0,
      importConcentration: { cr1: 50, cr3: 72.6, cr5: 85, hhi: 2600, partnerCount: 5 },
      exportConcentration: { cr1: 30, cr3: 55.2, cr5: 70, hhi: 1400, partnerCount: 5 },
      topImportPartners: ["美国", "德国"],
      topExportPartners: ["美国"],
    },
  ],
};

function collectStatisticDisplayText(stat: Statistic): string {
  const parts: string[] = [
    stat.title,
    stat.subtitle,
    stat.insight,
    stat.summary_kpi.unit,
    stat.summary_kpi.period,
    stat.summary_kpi.delta_label ?? "",
    stat.dataset.period_label ?? "",
    stat.dataset.denominators?.label ?? "",
    ...stat.dimensions.flatMap((d) => [d.label, ...d.values]),
    ...stat.dataset.series.flatMap((s) => [s.label, s.unit]),
    ...(stat.visualization.metric_modes ?? []).flatMap((m) => [m.label, m.title_override, m.subtitle_override, m.unit]),
    ...(stat.visualization.reference_lines ?? []).map((r) => r.label),
    stat.methodology.definition,
    stat.methodology.formula ?? "",
    stat.methodology.denominator_note ?? "",
    stat.methodology.base_period_note ?? "",
    ...stat.methodology.methodology_breaks.flatMap((b) => [b.short_label, b.explanation]),
    ...stat.methodology.prohibited_inferences,
    ...stat.sources.flatMap((s) => [s.organization, s.document_title, s.page_or_section ?? ""]),
    stat.coverage.time_span,
    stat.coverage.geographic_scope,
    stat.coverage.sample_scope,
    stat.coverage.limitations ?? "",
  ];
  return parts.join("\n");
}

function collectRecordDisplayText(record: (typeof V2_SEED_CATALOG_RECORDS)[number]): string {
  const detailWithoutPinnedIds = { ...record.detail };
  if (Array.isArray(detailWithoutPinnedIds.chapters)) {
    detailWithoutPinnedIds.chapters = detailWithoutPinnedIds.chapters.map((ch) => {
      if (ch && typeof ch === "object") {
        const { pinned_statistics: _omit, ...rest } = ch as Record<string, unknown>;
        return rest;
      }
      return ch;
    });
  }
  const parts = [
    record.title,
    record.subtitle,
    record.category ?? "",
    record.subkind ?? "",
    ...record.tags,
    ...record.summary_fields.flatMap((f) => [f.label, f.value]),
    JSON.stringify(detailWithoutPinnedIds),
    record.source_title,
    record.source_page ?? "",
  ];
  return parts.join("\n");
}

describe("S1 共享数据契约与导出文案洁净度（copy-cleanliness）", () => {
  it("V2 种子统计对象与历史归档快照的用户可见文案不含黑话、开发泄漏与英文缩写", () => {
    const allStats = [
      ...V2_SEED_STATISTICS,
      ...V2_HISTORICAL_STATISTIC_VERSIONS,
      ...adaptTradeSnapshotToStatistics(SAMPLE_TRADE_SNAPSHOT),
    ];

    for (const stat of allStats) {
      const displayText = collectStatisticDisplayText(stat);
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(displayText, `${stat.statistic_id} 不应包含禁用词 "${term}"`).not.toContain(term);
      }
      expect(displayText, `${stat.statistic_id} 显示文案不应包含 "HS8"`).not.toContain("HS8");
      expect(displayText, `${stat.statistic_id} 显示文案不应包含 "USD"`).not.toContain("USD");
    }
  });

  it("V2 种子目录实体与关系备注不含开发泄漏、黑话与英文缩写", () => {
    for (const record of V2_SEED_CATALOG_RECORDS) {
      const displayText = collectRecordDisplayText(record);
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(displayText, `${record.id} 不应包含禁用词 "${term}"`).not.toContain(term);
      }
      expect(displayText, `${record.id} 显示文案不应包含 "HS8"`).not.toContain("HS8");
      expect(displayText, `${record.id} 显示文案不应包含 "USD"`).not.toContain("USD");
    }

    for (const rel of V2_SEED_ENTITY_RELATIONS) {
      const note = rel.note ?? "";
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(note, `relation ${rel.from_id}->${rel.to_id} 不应包含禁用词 "${term}"`).not.toContain(term);
      }
    }
  });

  it("标准纠偏提示去除开发期泄漏文案并保留 GB 9706.233-2020 -> YY 9706.233-2021 纠偏能力", () => {
    const corr = detectCatalogAliasCorrection("GB 9706.233-2020", V2_SEED_CATALOG_RECORDS);
    expect(corr).not.toBeNull();
    expect(corr?.canonical_code).toBe("YY 9706.233-2021");
    expect(corr?.explanation).toContain("GB 9706.233-2020");
    expect(corr?.explanation).toContain("YY 9706.233-2021");
    expect(corr?.explanation).not.toContain("原前端静态示例误写为");
  });

  it("buildCopyForAiMarkdown 将可比性枚举翻译为中文，且输出不含黑话与英文缩写", () => {
    const statWithAllBreaks: Statistic = {
      ...V2_SEED_STATISTICS[0]!,
      methodology: {
        ...V2_SEED_STATISTICS[0]!.methodology,
        methodology_breaks: [
          {
            effective_period: "2023",
            short_label: "口径不可比断点",
            explanation: "统计边界变更。",
            comparability: "non_comparable",
          },
          {
            effective_period: "2024",
            short_label: "目录动态调整",
            explanation: "分类目录调整。",
            comparability: "adjusted",
          },
          {
            effective_period: "2025",
            short_label: "统计范围扩大",
            explanation: "纳入新增品类。",
            comparability: "expanded_scope",
          },
        ],
      },
    };

    const allMarkdowns = [
      ...V2_SEED_STATISTICS.map((s) => ({ id: s.statistic_id, md: buildCopyForAiMarkdown(s) })),
      { id: "SYNTHETIC-BREAKS", md: buildCopyForAiMarkdown(statWithAllBreaks) },
    ];

    for (const { id, md } of allMarkdowns) {
      // 剥离合法统计编号与引用 URL 后检查展示文案
      const proseWithoutCanonicalId = md
        .replaceAll("STAT-TRD-MRI-HS8", "")
        .replace(/https?:\/\/\S+/g, "");

      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(proseWithoutCanonicalId, `${id} Markdown 不应包含禁用词 "${term}"`).not.toContain(term);
      }
      expect(proseWithoutCanonicalId, `${id} Markdown 不应泄漏英文可比性枚举 non_comparable`).not.toContain(
        "non_comparable",
      );
      expect(proseWithoutCanonicalId, `${id} Markdown 不应泄漏英文可比性枚举 adjusted`).not.toContain("adjusted");
      expect(proseWithoutCanonicalId, `${id} Markdown 不应泄漏英文可比性枚举 expanded_scope`).not.toContain(
        "expanded_scope",
      );
      expect(proseWithoutCanonicalId, `${id} Markdown 不应包含 "HS8"`).not.toContain("HS8");
      expect(proseWithoutCanonicalId, `${id} Markdown 不应包含 "USD"`).not.toContain("USD");
    }

    const syntheticMd = buildCopyForAiMarkdown(statWithAllBreaks);
    expect(syntheticMd).toContain("不可比");
    expect(syntheticMd).toContain("口径调整后可比");
    expect(syntheticMd).toContain("统计范围扩大");
  });

  it("buildTradeReportHtml 与双表 CSV 页眉中文化标签并完整保留 releaseId UUID", () => {
    const htmlPartners = buildTradeReportHtml(SAMPLE_TRADE_SNAPSHOT, {}, { flow: "import", rankingDimension: "partners" });
    const htmlRegions = buildTradeReportHtml(SAMPLE_TRADE_SNAPSHOT, {}, { flow: "export", rankingDimension: "regions" });

    for (const html of [htmlPartners, htmlRegions]) {
      expect(html).toContain(SAMPLE_RELEASE_ID);
      expect(html).toContain("美元");
      expect(html).toContain("发布版本");
      expect(html).toContain("8 位海关税号");
      expect(html).not.toContain("(USD)");
      expect(html).not.toContain("releaseId");
      expect(html).not.toContain("dictVersion=");
      expect(html).not.toContain("Top 10");
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(html, `A4 报告不应包含禁用词 "${term}"`).not.toContain(term);
      }
    }

    const dualCsv = buildTradeSummaryDualTableCsv(SAMPLE_TRADE_SNAPSHOT);
    expect(dualCsv).toContain(SAMPLE_RELEASE_ID);
    expect(dualCsv).toContain(`发布版本=${SAMPLE_RELEASE_ID}`);
    expect(dualCsv).not.toContain("releaseId=");
  });

  it("全部核心核验事实完整保留，未因文案清洗丢失或篡改", () => {
    const fullSeedJson = JSON.stringify({
      statistics: V2_SEED_STATISTICS,
      historical: V2_HISTORICAL_STATISTIC_VERSIONS,
      catalog: V2_SEED_CATALOG_RECORDS,
    });

    const verifiedFacts = [
      "18.99%",
      "21.95%",
      "国械注准20223061141",
      "WXZB(2024)-016",
      "4,980",
      "YY 9706.233-2021",
      "90181310",
      "90181390",
      "uMR Jupiter",
      "CQZ2200057",
      "263,110,996",
      "312,475,459",
      "深圳市龙华区中心医院",
      "2024-08-10",
      "湖北省医疗器械质量监督检验研究院",
    ] as const;

    for (const fact of verifiedFacts) {
      expect(fullSeedJson, `核心核验事实 "${fact}" 必须保留`).toContain(fact);
    }
  });
});
