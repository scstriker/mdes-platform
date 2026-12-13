import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeMriHs8Statistic,
  adaptTradeSnapshotToStatistics,
  buildCopyForAiMarkdown,
  buildTradeReportHtml,
  buildTradeSummaryDualTableCsv,
  detectCatalogAliasCorrection,
  STATISTIC_OUTPUT_FORM_LABEL,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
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
  "结构化表单",
  "核验表单",
  "当期运行核心核算",
  "reg_special_review",
  "202601 字典",
  "官网无损 Logo",
  "官网无损标识",
  "标杆企业池",
  "核心规格与准入对照卡",
  "第一层进出口贸易指标簇",
  "第一层注册准入台账",
  "NMPA-UDID",
  "CMDE 公开审评概要",
  "严禁将正负增长渲染为证券涨跌红绿色",
  "月度实采归档台账",
  "实采对账",
  "实采快照",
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
    ...(stat.workbench_drill ?? []).flatMap((d) => [d.label, d.cluster_label ?? ""]),
    stat.coverage.time_span,
    stat.coverage.geographic_scope,
    stat.coverage.sample_scope,
    stat.coverage.limitations ?? "",
  ];

  const payload = stat.artifact_payload;
  if (payload) {
    if (payload.kind === "briefing") {
      parts.push(
        payload.period_label,
        ...payload.summary_metrics.flatMap((m) => [m.label, m.unit ?? "", m.note ?? ""]),
        ...payload.sections.flatMap((sec) => [
          sec.heading,
          ...sec.paragraphs,
          ...(sec.metrics ?? []).flatMap((m) => [m.label, m.unit ?? "", m.note ?? ""]),
        ]),
      );
    } else if (payload.kind === "matrix_table") {
      parts.push(
        ...payload.summary_metrics.flatMap((m) => [m.label, m.unit ?? "", m.note ?? ""]),
        ...payload.tables.flatMap((tbl) => [
          tbl.title,
          tbl.caption ?? "",
          ...tbl.columns.map((c) => c.label),
          ...tbl.rows.flatMap((row) =>
            Object.entries(row)
              .filter(([k, v]) => k !== "_drill_href" && typeof v === "string")
              .map(([, v]) => String(v)),
          ),
        ]),
      );
    } else if (payload.kind === "specification") {
      parts.push(
        payload.primary_model.name,
        payload.primary_model.enterprise_name,
        payload.primary_model.channel_label,
        payload.compare_model?.name ?? "",
        payload.compare_model?.enterprise_name ?? "",
        payload.compare_model?.channel_label ?? "",
        ...payload.spec_groups.flatMap((g) => [
          g.group_title,
          ...g.rows.flatMap((r) => [r.param, r.primary_value, r.compare_value ?? "", r.standard_ref ?? "", r.note ?? ""]),
        ]),
        ...payload.standards.map((s) => s.title),
      );
    } else if (payload.kind === "enterprise_pool") {
      parts.push(...payload.groups.flatMap((g) => [g.title, g.subtitle]));
    } else if (payload.kind === "product_gallery") {
      parts.push(
        ...payload.items.flatMap((it) => [
          it.product_name,
          it.channel_label,
          it.stage_label,
          it.image_caption,
          it.source_label,
        ]),
      );
    }
  }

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
  it("当前最新 V2 种子统计对象与最新海关适配统计的用户可见文案不含黑话、开发泄漏与英文缩写", () => {
    // 仅对当前最新已发布版本执行文案洁净度断言；历史归档版本须逐字保留原已发布快照内容
    const currentLatestStats = [
      ...V2_SEED_STATISTICS,
      ...adaptTradeSnapshotToStatistics(SAMPLE_TRADE_SNAPSHOT),
      adaptTradeMonthlyBriefing(SAMPLE_TRADE_SNAPSHOT),
      adaptTradeCategoryCr3Statistic(SAMPLE_TRADE_SNAPSHOT),
      adaptTradeExportYoyStatistic(SAMPLE_TRADE_SNAPSHOT),
      adaptTradeMriHs8Statistic([
        { period: "2024", completeUsd: 263_110_996, partsUsd: 312_475_459, isPartial: false },
      ]),
    ];

    for (const stat of currentLatestStats) {
      const displayText = `${collectStatisticDisplayText(stat)}\n${stat.methodology.prohibited_inferences.join("\n")}`;
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(displayText, `${stat.statistic_id}@${stat.version} 不应包含禁用词 "${term}"`).not.toContain(term);
      }
      expect(displayText, `${stat.statistic_id}@${stat.version} 显示文案不应包含 "赛道"`).not.toContain("赛道");
      expect(displayText, `${stat.statistic_id}@${stat.version} 显示文案不应包含 "HS8"`).not.toContain("HS8");
      expect(displayText, `${stat.statistic_id}@${stat.version} 显示文案不应包含 "USD"`).not.toContain("USD");
    }
  });

  it("P1-1 已发布快照不可变性：所有修订统计完整保留 main@41c327e 原始版本与哈希，并以新版本和真实 SHA-256 哈希发布修订版", () => {
    const sha256Prefix24 = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 24);
    const canonicalStatHash = (stat: Statistic) => {
      const { content_hash: _omit, ...rest } = stat;
      void _omit;
      return `sha256-${sha256Prefix24(JSON.stringify(rest))}`;
    };

    // main@41c327e 中因文案清洗而发布修订版的全部 5 条统计（逐字冻结历史版本与 JSON SHA-256）
    const revisedSpecs = [
      {
        statistic_id: "STAT-TRD-MRI-HS8",
        oldVersion: "2026.10.1",
        newVersion: "2026.10.2",
        oldContentHash: "sha256-trd-mri-hs8-2026101",
        oldJsonSha24: "6f1863b493ae2a3300f89f2e",
        oldFieldCheck: (s: Statistic) => {
          expect(s.subtitle).toContain("HS 90181310");
          expect(s.sources[0]?.document_title).toBe("中国海关统计数据在线查询平台 & MDES 2024 金标准对账表");
        },
        newFieldCheck: (s: Statistic) => {
          expect(s.subtitle).toContain("8 位海关税号 90181310");
          expect(s.sources[0]?.document_title).toBe("中国海关统计数据在线查询平台（2024 年度对账参照）");
        },
      },
      {
        statistic_id: "STAT-REG-PROVINCE-STOCK",
        oldVersion: "2026.09.1",
        newVersion: "2026.09.2",
        oldContentHash: "sha256-prov-stock-2026091",
        oldJsonSha24: "9857fbe31caa17871bf869ac",
        oldFieldCheck: (s: Statistic) => {
          expect(s.subtitle).toContain("Top 8 省市");
        },
        newFieldCheck: (s: Statistic) => {
          expect(s.subtitle).toContain("前 8 省市");
        },
      },
      {
        statistic_id: "STAT-MKT-MRI-PROCUREMENT",
        oldVersion: "2026.10.1",
        newVersion: "2026.10.2",
        oldContentHash: "sha256-mkt-mri-proc-2026101",
        oldJsonSha24: "5e739eb74a3493a2c8b2ced6",
        oldFieldCheck: (s: Statistic) => {
          expect(s.coverage.limitations).toContain("/markets 招采明细表");
        },
        newFieldCheck: (s: Statistic) => {
          expect(s.coverage.limitations).toContain("品类市场页的公开采购记录");
        },
      },
      {
        statistic_id: "STAT-TRD-PARTNER-CR3",
        oldVersion: "2026.10.1",
        newVersion: "2026.10.2",
        oldContentHash: "sha256-trd-cr3-2026101",
        oldJsonSha24: "63091edb9348155bce3bbc96",
        oldFieldCheck: (s: Statistic) => {
          expect(s.sources[0]?.page_or_section).toBe("2026-YTD-10 集中度矩阵");
          expect(s.coverage.sample_scope).toBe("164 项 8 位 HS 医疗器械税号");
        },
        newFieldCheck: (s: Statistic) => {
          expect(s.sources[0]?.page_or_section).toBe("2026 年 1–10 月集中度统计表");
          expect(s.coverage.sample_scope).toBe("164 项 8 位海关医疗器械税号");
        },
      },
      {
        statistic_id: "STAT-GROWTH-MEDTECH-YOY",
        oldVersion: "2026.09.1",
        newVersion: "2026.09.2",
        oldContentHash: "sha256-growth-medtech-2026091",
        oldJsonSha24: "4df43f20546aff180783c793",
        oldFieldCheck: (s: Statistic) => {
          expect(s.sources[0]?.document_title).toBe("MDES 2022–2026 五年实采全量台账（release 20bd2985）");
          expect(s.coverage.sample_scope).toBe("164 项 8 位 HS 税号实采汇总");
        },
        newFieldCheck: (s: Statistic) => {
          expect(s.sources[0]?.document_title).toBe("中国海关 2022–2026 年医疗器械月度实采归档台账（发布版本 20bd2985）");
          expect(s.coverage.sample_scope).toBe("164 项 8 位海关税号实采汇总");
        },
      },
    ] as const;

    const allStoredSnapshots = [
      ...V2_SEED_STATISTICS,
      ...V2_HISTORICAL_STATISTIC_VERSIONS,
      ...V2_RETIRED_STATISTIC_SNAPSHOTS,
    ];

    for (const spec of revisedSpecs) {
      const revisedVer = allStoredSnapshots.find(
        (s) => s.statistic_id === spec.statistic_id && s.version === spec.newVersion,
      );
      const historical = V2_HISTORICAL_STATISTIC_VERSIONS.find(
        (s) => s.statistic_id === spec.statistic_id && s.version === spec.oldVersion,
      );

      expect(revisedVer, `历史与归档集合应保留修订版 ${spec.statistic_id}@${spec.newVersion}`).toBeDefined();
      expect(historical, `历史归档应保留 ${spec.statistic_id}@${spec.oldVersion}`).toBeDefined();

      // 历史快照必须与 main@41c327e 逐字节一致
      expect(historical!.version).toBe(spec.oldVersion);
      expect(historical!.content_hash).toBe(spec.oldContentHash);
      expect(sha256Prefix24(JSON.stringify(historical!))).toBe(spec.oldJsonSha24);
      spec.oldFieldCheck(historical!);

      // 修订版必须具备新版本、更晚发布时间、真实 SHA-256 哈希且不复用旧哈希
      expect(revisedVer!.version).toBe(spec.newVersion);
      expect(revisedVer!.version).not.toBe(historical!.version);
      expect(revisedVer!.published_at > historical!.published_at).toBe(true);
      expect(revisedVer!.content_hash).not.toBe(historical!.content_hash);
      expect(revisedVer!.content_hash).toMatch(/^sha256-[0-9a-f]{24}$/);
      expect(revisedVer!.content_hash).toBe(canonicalStatHash(revisedVer!));
      spec.newFieldCheck(revisedVer!);
    }

    // 历史基线中未修改的 6 条快照在只读历史/归档集合中继续逐字节保持 main@41c327e 原快照
    const unchangedSpecs = [
      { statistic_id: "STAT-ENT-UIH-RD-RATIO", version: "2026.06.1", jsonSha24: "bba4696e3e3cd0705f2f7129" },
      { statistic_id: "STAT-REG-CLASS3-TREND", version: "2026.09.1", jsonSha24: "177ed86cb30b8d2a2afeee32" },
      { statistic_id: "STAT-REG-DENSITY-PER100", version: "2026.09.1", jsonSha24: "5469fe08862ae91deb5f497c" },
      { statistic_id: "STAT-ENT-IMAGING-BENCHMARK", version: "2026.06.1", jsonSha24: "a603d69db27dc9afb355733d" },
      { statistic_id: "STAT-ENT-UIH-SEGMENTS", version: "2026.06.1", jsonSha24: "80d008f54039e452a7973c87" },
      { statistic_id: "STAT-POL-GUIDELINE-SHARE", version: "2026.09.1", jsonSha24: "30085c2fbb5cda44a24c96ef" },
    ] as const;

    for (const spec of unchangedSpecs) {
      const stat = allStoredSnapshots.find(
        (s) => s.statistic_id === spec.statistic_id && s.version === spec.version,
      );
      expect(stat).toBeDefined();
      expect(stat!.version).toBe(spec.version);
      expect(sha256Prefix24(JSON.stringify(stat!))).toBe(spec.jsonSha24);
    }

    // 全部种子、历史与退库只读快照组合 (statistic_id, version) 必须唯一，杜绝主键覆盖冲突
    const seenKeys = new Set<string>();
    for (const stat of allStoredSnapshots) {
      const key = `${stat.statistic_id}@${stat.version}`;
      expect(seenKeys.has(key), `重复的统计版本主键 ${key}`).toBe(false);
      seenKeys.add(key);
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

  it("成果类型标签、月度简报公报体同比副注、全库短标题零副标题及 4 项派生统计 2026.12.3/12.4 版本契约", () => {
    expect(STATISTIC_OUTPUT_FORM_LABEL.matrix_table).toBe("统计报表");
    for (const label of Object.values(STATISTIC_OUTPUT_FORM_LABEL)) {
      expect(label.length, `成果类型标签 "${label}" 应为四字正式称谓`).toBe(4);
      for (const term of FORBIDDEN_PROSE_TERMS) {
        expect(label, `成果类型标签 "${label}" 不应包含禁用词 "${term}"`).not.toContain(term);
      }
    }

    const briefing = adaptTradeMonthlyBriefing(SAMPLE_TRADE_SNAPSHOT);
    expect(briefing.artifact_payload?.kind).toBe("briefing");
    if (briefing.artifact_payload?.kind === "briefing") {
      const metrics = briefing.artifact_payload.summary_metrics;
      expect(metrics.map((m) => m.label)).toEqual(["进出口总额", "出口额", "进口额", "贸易顺差"]);
      const totalNote = metrics[0]?.note ?? "";
      const exportNote = metrics[1]?.note ?? "";
      const importNote = metrics[2]?.note ?? "";
      expect(totalNote).toBe("同比增长 3.60%");
      expect(exportNote).toBe("同比增长 7.70%");
      expect(importNote).toBe("同比下降 5.20%");
      for (const note of [totalNote, exportNote, importNote]) {
        expect(note).toMatch(/^同比(增长|下降) \d+\.\d{2}%$/);
        expect(note).not.toMatch(/同比\s*[+-]/);
      }
    }

    const expectedDerivedVersions: Record<string, string> = {
      "STAT-REG-CHANNELS-MATRIX": "2026.12.3",
      "STAT-REG-INNOV-GALLERY": "2026.12.3",
      "STAT-PRD-5T-MRI-SPEC": "2026.12.4",
      "STAT-ENT-BENCHMARK-POOL": "2026.12.3",
    };
    for (const [id, expectedVersion] of Object.entries(expectedDerivedVersions)) {
      const stat = V2_SEED_STATISTICS.find((s) => s.statistic_id === id);
      expect(stat, `应存在派生统计 ${id}`).toBeDefined();
      expect(stat!.version, `${id} 版本号应为 ${expectedVersion}`).toBe(expectedVersion);
    }

    for (const stat of V2_SEED_STATISTICS) {
      expect(stat.title.length, `${stat.statistic_id} 标题应精简至 13–16 字`).toBeGreaterThanOrEqual(13);
      expect(stat.title.length, `${stat.statistic_id} 标题应精简至 13–16 字`).toBeLessThanOrEqual(16);
      expect(stat.subtitle, `${stat.statistic_id} 活跃快照应清空冗余副标题`).toBe("");
      if (stat.artifact_payload?.kind === "matrix_table") {
        for (const tbl of stat.artifact_payload.tables) {
          expect(tbl.caption ?? "", `${stat.statistic_id}/${tbl.id} 应清空表底附注`).toBe("");
        }
      }
    }
  });
});
