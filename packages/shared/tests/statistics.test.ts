import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  adaptTradeSnapshotToStatistics,
  buildCopyForAiMarkdown,
  computeStatisticContentHash,
  detectCatalogAliasCorrection,
  formatStatisticCitation,
  formatTradeStatisticVersion,
  LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
  parseTradeStatisticVersion,
  projectStatisticView,
  resolveTradePublishedAt,
  resolveTradeR2PublishedAt,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type Statistic,
  type TradeOverviewPublished,
} from "../src";

const ALL_FIXTURE_STATISTICS: readonly Statistic[] = [
  ...V2_SEED_STATISTICS,
  ...V2_RETIRED_STATISTIC_SNAPSHOTS,
];

describe("projectStatisticView 单一事实源投影", () => {
  it("支持列式年度同比计算（yoy_growth），并在 non_comparable 口径断点处跳过强算同比", () => {
    const regStat = ALL_FIXTURE_STATISTICS.find((s) => s.statistic_id === "STAT-REG-CLASS3-TREND")!;
    // 构造含 non_comparable 2024 断点的统计对象
    const withHardBreak: Statistic = {
      ...regStat,
      methodology: {
        ...regStat.methodology,
        methodology_breaks: [
          {
            effective_period: "2024",
            short_label: "2024统计边界重构",
            explanation: "统计口径发生不可比调整",
            comparability: "non_comparable",
          },
        ],
      },
    };

    const proj = projectStatisticView(withHardBreak, { metricMode: "yoy_growth" });
    expect(proj.metricMode).toBe("yoy_growth");
    expect(proj.unit).toBe("%");
    expect(proj.zeroBaseline).toBe(true);

    const domSeries = proj.allSeries.find((s) => s.key === "domestic_class3")!;
    // 2021 首期无同比 -> null
    expect(domSeries.points[0]?.period).toBe("2021");
    expect(domSeries.points[0]?.value).toBeNull();
    // 2022: (1796 - 1185) / 1185 = +51.56%
    expect(domSeries.points[1]?.period).toBe("2022");
    expect(domSeries.points[1]?.value).toBeCloseTo(51.56, 2);
    // 2024 命中 non_comparable 断点 -> 严禁强算同比，返回 null
    const pt2024 = domSeries.points.find((p) => p.period === "2024")!;
    expect(pt2024.value).toBeNull();
    expect(pt2024.raw_value).toBe(2114);
    // 2025 恢复相邻可比计算: (2386 - 2114) / 2114 = +12.87%
    const pt2025 = domSeries.points.find((p) => p.period === "2025")!;
    expect(pt2025.value).toBeCloseTo(12.87, 2);
  });

  it("支持构成占比模式（share_pct），整机与零件同统计期份额之和精确对齐", () => {
    const mriTrade = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-TRD-MRI-HS8")!;
    const proj = projectStatisticView(mriTrade, { metricMode: "share_pct" });
    expect(proj.metricMode).toBe("share_pct");
    expect(proj.unit).toBe("%");

    const sys2024 = proj.allSeries[0]!.points.find((p) => p.period === "2024")!;
    const parts2024 = proj.allSeries[1]!.points.find((p) => p.period === "2024")!;
    // 263.11 / (263.11 + 312.48) = 45.71%, 312.48 / 575.59 = 54.29%
    expect(sys2024.value).toBeCloseTo(45.71, 2);
    expect(parts2024.value).toBeCloseTo(54.29, 2);
  });

  it("超过 5 条序列时强制执行 Top 5 绘制上限，未绘制序列完整保留于 tableRows 并标注「未画出」", () => {
    const base = ALL_FIXTURE_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-SEGMENTS")!;
    const sevenSeriesStat: Statistic = {
      ...base,
      dataset: {
        periods: ["2024", "2025"],
        series: [
          { key: "s1", label: "序列1", unit: "亿元", values: [10, 70] },
          { key: "s2", label: "序列2", unit: "亿元", values: [10, 60] },
          { key: "s3", label: "序列3", unit: "亿元", values: [10, 50] },
          { key: "s4", label: "序列4", unit: "亿元", values: [10, 40] },
          { key: "s5", label: "序列5", unit: "亿元", values: [10, 30] },
          { key: "s6", label: "序列6", unit: "亿元", values: [10, 20] },
          { key: "s7", label: "序列7", unit: "亿元", values: [10, 10] },
        ],
      },
    };

    const proj = projectStatisticView(sevenSeriesStat);
    expect(proj.plottedSeries).toHaveLength(5);
    expect(proj.unplottedSeries).toHaveLength(2);
    expect(proj.plottedSeries.map((s) => s.key)).toEqual(["s1", "s2", "s3", "s4", "s5"]);
    expect(proj.unplottedSeries.map((s) => s.key)).toEqual(["s6", "s7"]);

    // 2 个期间 × 7 条序列 = 14 行数据表全量保留
    expect(proj.tableRows).toHaveLength(14);
    const unplottedRows = proj.tableRows.filter((r) => !r.plotted);
    expect(unplottedRows).toHaveLength(4);
    for (const row of unplottedRows) {
      expect(row.note).toContain("未画出");
    }
  });

  it("准确格式化预测值 F 与估算值 E 的冻结预测时点（forecast_as_of）及分母列", () => {
    const mriMkt = ALL_FIXTURE_STATISTICS.find((s) => s.statistic_id === "STAT-MKT-MRI-PROCUREMENT")!;
    const proj = projectStatisticView(mriMkt);
    const row2024 = proj.tableRows.find((r) => r.period === "2024")!;
    const row2025 = proj.tableRows.find((r) => r.period === "2025")!;
    const row2026 = proj.tableRows.find((r) => r.period === "2026")!;

    expect(row2024.status).toBe("E");
    expect(row2024.status_label).toBe("估算值（截至 2025-02 估算）");
    expect(row2025.status).toBe("A");
    expect(row2025.status_label).toBe("实际值");
    expect(row2026.status).toBe("F");
    expect(row2026.status_label).toBe("预测值（截至 2025-12 预测）");

    const density = ALL_FIXTURE_STATISTICS.find((s) => s.statistic_id === "STAT-REG-DENSITY-PER100")!;
    const densityProj = projectStatisticView(density);
    const bjRow = densityProj.tableRows.find((r) => r.period === "北京")!;
    expect(bjRow.denominator_text).toBe("980 家");
  });
});

describe("formatStatisticCitation & buildCopyForAiMarkdown & 旧别名纠偏", () => {
  const uihStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;

  it("生成 gbt7714、apa7、brief 三种带 ?v= 版本锁定的标准引文", () => {
    const gbt = formatStatisticCitation(uihStat, "gbt7714", "https://mdes.example.org", "2026-11-27");
    expect(gbt).toContain("[DB/OL]");
    expect(gbt).toContain("版本 2026.12.3");
    expect(gbt).toContain("[2026-11-27]");
    expect(gbt).toContain("https://mdes.example.org/statistics/STAT-ENT-UIH-RD-RATIO?v=2026.12.3");

    const apa = formatStatisticCitation(uihStat, "apa7", "https://mdes.example.org");
    expect(apa).toContain("ITEI. (2026).");
    expect(apa).toContain("[Statistic, Version 2026.12.3]");
    expect(apa).toContain("https://mdes.example.org/statistics/STAT-ENT-UIH-RD-RATIO?v=2026.12.3");

    const brief = formatStatisticCitation(uihStat, "brief", "https://mdes.example.org");
    expect(brief).toContain("上海联影医疗科技股份有限公司《2022—2025 年年度报告及招股说明书》");
    expect(brief).toContain("版本 2026.12.3");
    expect(brief).toContain("https://mdes.example.org/statistics/STAT-ENT-UIH-RD-RATIO?v=2026.12.3");
  });

  it("生成完整结构化 Copy for AI Markdown（含口径变更章节、来源定位与全部禁止推断红线）", () => {
    const mriMkt = ALL_FIXTURE_STATISTICS.find((s) => s.statistic_id === "STAT-MKT-MRI-PROCUREMENT")!;
    const md = buildCopyForAiMarkdown(mriMkt, {}, "https://mdes.example.org");

    expect(md).toContain("# 中国医用磁共振成像设备市场规模与预测（含历史预测对照）");
    expect(md).toContain("## 1. 统计范围与当前筛选");
    expect(md).toContain("https://mdes.example.org/statistics/STAT-MKT-MRI-PROCUREMENT?v=2026.10.2");
    expect(md).toContain("## 2. 规范化统计数据表");
    expect(md).toContain("| 2026 | 国内医用 MRI 市场规模 | 136.00 | 亿元 | 预测值（截至 2025-12 预测） |");
    expect(md).toContain("## 3. 统计口径与计算规则");
    expect(md).toContain("## 4. 口径变更说明");
    expect(md).toContain("2023新版大型医用设备配置目录实施");
    expect(md).toContain("## 5. 权威数据来源与原文定位");
    expect(md).toContain("## 6. 使用限制与禁止推断红线（AI 写作必须严格遵守）");
    for (const rule of mriMkt.methodology.prohibited_inferences) {
      expect(md).toContain(`- **禁止推断**：${rule}`);
    }

    // 历史快照 2026.10.1 依然可生成带原版本锁定的规范引文
    const mriMktHist = V2_HISTORICAL_STATISTIC_VERSIONS.find(
      (s) => s.statistic_id === "STAT-MKT-MRI-PROCUREMENT" && s.version === "2026.10.1",
    )!;
    expect(mriMktHist).toBeDefined();
    expect(formatStatisticCitation(mriMktHist, "gbt7714", "https://mdes.example.org")).toContain(
      "https://mdes.example.org/statistics/STAT-MKT-MRI-PROCUREMENT?v=2026.10.1",
    );
  });

  it("P1-2 动态海关贸易统计修订版本隔离与内容派生的真实 SHA-256 哈希", () => {
    const sampleSnap: TradeOverviewPublished = {
      status: "published",
      period: "2026-10",
      source: "china_customs",
      dictVersion: "202601",
      releaseId: "20bd2985-105c-4927-982a-cbd68a71562b",
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2024", "2025", "2026-YTD-10", "2026-10"],
      coverage: {
        months: ["2026-10"],
        expectedMonths: 1,
        coveredMonths: 1,
        applicableHs8Count: 164,
        coveredHs8Count: 164,
        notApplicableHs8Count: 0,
      },
      sourceBatches: [],
      totals: {
        importUsd: 41_229_739_608,
        exportUsd: 48_029_554_383,
        totalUsd: 89_259_293_991,
        balanceUsd: 6_799_814_775,
        importYoyPct: -1.12,
        exportYoyPct: 5.48,
        totalYoyPct: 2.34,
      },
      groupingTotals: {
        product: { importUsd: 41_229_739_608, exportUsd: 48_029_554_383 },
        partner: { importUsd: 41_229_739_608, exportUsd: 48_029_554_383, count: 180 },
        regime: { importUsd: 41_229_739_608, exportUsd: 48_029_554_383, count: 16 },
        region: { importUsd: 41_229_739_608, exportUsd: 48_029_554_383, count: 31 },
      },
      concentration: {
        import: { cr1: 28.4, cr3: 63.2, cr5: 76.5, hhi: 1780, partnerCount: 142 },
        export: { cr1: 24.1, cr3: 42.8, cr5: 53.6, hhi: 980, partnerCount: 196 },
      },
      trend: [],
      annualTrend: [
        {
          period: "2025",
          year: 2025,
          coveredMonths: 12,
          importUsd: 48_950_000_000,
          exportUsd: 73_420_000_000,
          totalUsd: 122_370_000_000,
          balanceUsd: 24_470_000_000,
          importYoyPct: -1.75,
          exportYoyPct: 3.63,
          totalYoyPct: 1.41,
          isPartial: false,
        },
      ],
      narrativeSummary: {
        headline: "测试摘要",
        scaleParagraph: "测试规模",
        multiYearParagraph: "测试多年度走势",
        structureParagraph: "测试结构",
        concentrationAlert: "测试集中度",
      },
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    };

    expect(LEGACY_TRADE_STATISTIC_ADAPTER_REVISION).toBe("r1");
    expect(LATEST_TRADE_STATISTIC_ADAPTER_REVISION).toBe("r4");

    // 默认最新版（r4）分配新版本号、四序列公报体短标题与内容派生的真实 SHA-256 哈希
    const latestStat = adaptTradeSnapshotToStatistics(sampleSnap)[0]!;
    expect(latestStat.version).toBe("2026-10.20bd2985.r4");
    expect(latestStat.output_form).toBe("chart");
    expect(latestStat.provenance_tier).toBe("live_derived");
    expect(latestStat.workbench_drill?.[0]?.href).toBe("/trade");
    expect(latestStat.dataset.series.map((s) => s.key)).toEqual([
      "total_usd_100m",
      "export_usd_100m",
      "import_usd_100m",
      "balance_usd_100m",
    ]);
    expect(latestStat.related_statistic_ids).toEqual([
      "STAT-TRD-MONTHLY-BRIEFING",
      "STAT-TRD-PARTNER-CR3",
      "STAT-TRD-MRI-HS8",
      "STAT-GROWTH-MEDTECH-YOY",
    ]);
    expect(latestStat.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(latestStat.subtitle).toBe("");
    expect(latestStat.sources[0]?.document_title).toBe("中国海关统计数据在线查询平台（164 项 8 位医疗器械海关税号）");
    expect(latestStat.coverage.sample_scope).toBe("覆盖 164 项 8 位医疗器械海关税号");
    expect(latestStat.content_hash).toMatch(/^sha256-[0-9a-f]{24}$/);
    expect(latestStat.content_hash).not.toBe(`trd-annual-${sampleSnap.releaseId}`);

    // 验证纯 TS SHA-256 实现与 node:crypto 结果逐位一致
    const { content_hash: _omit, ...canonicalRest } = latestStat;
    void _omit;
    const expectedNodeHash = `sha256-${createHash("sha256").update(JSON.stringify(canonicalRest)).digest("hex").slice(0, 24)}`;
    expect(computeStatisticContentHash(latestStat)).toBe(expectedNodeHash);
    expect(latestStat.content_hash).toBe(expectedNodeHash);

    // 任意底层实采数据变更必须自动产生不同 content_hash（防止强 ETag 陈旧复用）
    const mutatedSnap: TradeOverviewPublished = {
      ...sampleSnap,
      annualTrend: sampleSnap.annualTrend.map((row, idx) =>
        idx === 0 ? { ...row, totalUsd: row.totalUsd + 1_000_000_000 } : row,
      ),
    };
    const mutatedStat = adaptTradeSnapshotToStatistics(mutatedSnap)[0]!;
    expect(mutatedStat.content_hash).not.toBe(latestStat.content_hash);

    // 历史修订 r1 逐字节还原 4010198a（2 序列、无 output_form/provenance_tier/workbench_drill、原强 ETag）
    const legacyR1 = adaptTradeSnapshotToStatistics(sampleSnap, "r1")[0]!;
    expect(legacyR1.version).toBe("2026-10.20bd2985");
    expect(legacyR1.content_hash).toBe(`trd-annual-${sampleSnap.releaseId}`);
    expect(legacyR1.title).toBe("中国医疗器械海关进出口年度总额与顺逆差走势");
    expect(legacyR1.subtitle).toBe("中国海关 202601 字典 164 项 HS8 汇总 · 单位：亿美元");
    expect(legacyR1.insight).toBe("测试多年度走势");
    expect(legacyR1.dataset.series.map((s) => s.key)).toEqual(["export_usd_100m", "import_usd_100m"]);
    expect(legacyR1.related_statistic_ids).toEqual(["STAT-TRD-MRI-HS8", "STAT-TRD-PARTNER-CR3"]);
    expect(legacyR1.visualization.metric_modes?.[0]?.title_override).toBe("中国医疗器械海关进出口年度总额走势");
    expect(legacyR1.sources[0]?.document_title).toBe("海关统计数据在线查询平台（MDES 发布批次 20bd2985）");
    expect(legacyR1.coverage.sample_scope).toBe("164/164 项适用 8 位 HS 税号");
    expect("output_form" in legacyR1).toBe(false);
    expect("provenance_tier" in legacyR1).toBe(false);
    expect("workbench_drill" in legacyR1).toBe(false);

    // 历史修订 r2 逐字节还原 4010198a（2 序列、原标题/副标题/来源/样本范围、无 output_form/provenance_tier/workbench_drill、独立 SHA-256）
    const legacyR2 = adaptTradeSnapshotToStatistics(sampleSnap, "r2")[0]!;
    expect(legacyR2.version).toBe("2026-10.20bd2985.r2");
    expect(legacyR2.title).toBe("中国医疗器械海关进出口年度总额与顺逆差走势");
    expect(legacyR2.subtitle).toBe("中国海关 202601 字典 164 项 8 位海关税号汇总 · 单位：亿美元");
    expect(legacyR2.insight).toBe("测试多年度走势");
    expect(legacyR2.summary_kpi.period).toBe("2026-10");
    expect(legacyR2.summary_kpi.headline_value).toBe("892.59");
    expect(legacyR2.dataset.series.map((s) => s.key)).toEqual(["export_usd_100m", "import_usd_100m"]);
    expect(legacyR2.related_statistic_ids).toEqual(["STAT-TRD-MRI-HS8", "STAT-TRD-PARTNER-CR3"]);
    expect(legacyR2.visualization.metric_modes?.[0]?.title_override).toBe("中国医疗器械海关进出口年度总额走势");
    expect(legacyR2.sources[0]?.document_title).toBe("海关统计数据在线查询平台（发布版本 20bd2985）");
    expect(legacyR2.sources[0]?.page_or_section).toBe("覆盖期间 2026-10");
    expect(legacyR2.coverage.sample_scope).toBe("164/164 项适用 8 位海关税号");
    expect("output_form" in legacyR2).toBe(false);
    expect("provenance_tier" in legacyR2).toBe(false);
    expect("workbench_drill" in legacyR2).toBe(false);
    expect(legacyR2.content_hash).toBe(computeStatisticContentHash(legacyR2));
    expect(legacyR2.content_hash).not.toBe(latestStat.content_hash);
    expect(legacyR2.content_hash).not.toBe(legacyR1.content_hash);

    // 历史修订 r3 逐字节还原 main@62cb3a1（四序列长标题+副标题、独立 SHA-256）
    const legacyR3 = adaptTradeSnapshotToStatistics(sampleSnap, "r3")[0]!;
    expect(legacyR3.version).toBe("2026-10.20bd2985.r3");
    expect(legacyR3.title).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(legacyR3.subtitle).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");
    expect(legacyR3.dataset.series).toHaveLength(4);
    expect(legacyR3.visualization.metric_modes?.[0]?.title_override).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(legacyR3.visualization.metric_modes?.[0]?.subtitle_override).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");
    expect(legacyR3.visualization.metric_modes?.[1]?.title_override).toBe("中国医疗器械年度进出口同比增速");
    expect(legacyR3.visualization.metric_modes?.[1]?.subtitle_override).toBe("以相邻完整年度为比较基期 · 单位：%");
    expect(legacyR3.content_hash).toBe(computeStatisticContentHash(legacyR3));
    expect(legacyR3.content_hash).not.toBe(latestStat.content_hash);
    expect(legacyR3.content_hash).not.toBe(legacyR2.content_hash);
    expect(legacyR3.content_hash).not.toBe(legacyR1.content_hash);

    // resolveTradePublishedAt 与 resolveTradeR2PublishedAt 导出兼容
    expect(resolveTradePublishedAt(sampleSnap)).toBe("2026-10-01T00:00:00Z");
    expect(resolveTradeR2PublishedAt(sampleSnap)).toBe(resolveTradePublishedAt(sampleSnap));

    // 版本格式化与解析契约（r1 无后缀 / r2 / r3 / r4）
    expect(formatTradeStatisticVersion("2026-10", sampleSnap.releaseId, "r1")).toBe("2026-10.20bd2985");
    expect(formatTradeStatisticVersion("2026-10", sampleSnap.releaseId, "r2")).toBe("2026-10.20bd2985.r2");
    expect(formatTradeStatisticVersion("2026-10", sampleSnap.releaseId, "r3")).toBe("2026-10.20bd2985.r3");
    expect(formatTradeStatisticVersion("2026-10", sampleSnap.releaseId, "r4")).toBe("2026-10.20bd2985.r4");
    expect(formatTradeStatisticVersion("2026-10", sampleSnap.releaseId)).toBe("2026-10.20bd2985.r4");
    expect(parseTradeStatisticVersion("2026-10.20bd2985")).toEqual({
      period: "2026-10",
      releaseToken: "20bd2985",
      revision: "r1",
    });
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r2")).toEqual({
      period: "2026-10",
      releaseToken: "20bd2985",
      revision: "r2",
    });
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r3")).toEqual({
      period: "2026-10",
      releaseToken: "20bd2985",
      revision: "r3",
    });
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r4")).toEqual({
      period: "2026-10",
      releaseToken: "20bd2985",
      revision: "r4",
    });
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r1")).toBeNull();
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r5")).toBeNull();
    expect(parseTradeStatisticVersion("2026-10.20bd2985.r99")).toBeNull();
  });

  it("P2-5 海关 r2 修订版使用真实发布时间戳（含跨年补录），且 r1 历史快照与强 ETag 保持 41c327e 逐字节不变", () => {
    const backfill2024Snap: TradeOverviewPublished = {
      status: "published",
      period: "2024",
      source: "china_customs",
      dictVersion: "202601",
      releaseId: "33333333-4444-5555-6666-777777777777",
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2024", "2024-12"],
      coverage: {
        months: ["2024-12"],
        expectedMonths: 1,
        coveredMonths: 1,
        applicableHs8Count: 164,
        coveredHs8Count: 164,
        notApplicableHs8Count: 0,
      },
      sourceBatches: [],
      totals: {
        importUsd: 49_820_000_000,
        exportUsd: 70_850_000_000,
        totalUsd: 120_670_000_000,
        balanceUsd: 21_030_000_000,
        importYoyPct: -5.03,
        exportYoyPct: 2.77,
        totalYoyPct: -0.6,
      },
      groupingTotals: {
        product: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000 },
        partner: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 180 },
        regime: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 16 },
        region: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 31 },
      },
      concentration: {
        import: { cr1: 28.4, cr3: 63.2, cr5: 76.5, hhi: 1780, partnerCount: 142 },
        export: { cr1: 24.1, cr3: 42.8, cr5: 53.6, hhi: 980, partnerCount: 196 },
      },
      trend: [],
      annualTrend: [
        {
          period: "2024",
          year: 2024,
          coveredMonths: 12,
          importUsd: 49_820_000_000,
          exportUsd: 70_850_000_000,
          totalUsd: 120_670_000_000,
          balanceUsd: 21_030_000_000,
          importYoyPct: -5.03,
          exportYoyPct: 2.77,
          totalYoyPct: -0.6,
          isPartial: false,
        },
      ],
      narrativeSummary: {
        headline: "2024 补录测试摘要",
        scaleParagraph: "2024 补录测试规模",
        multiYearParagraph: "2024 补录测试多年度走势",
        structureParagraph: "2024 补录测试结构",
        concentrationAlert: "2024 补录测试集中度",
      },
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    };

    const realReleaseTimestamp = "2026-12-05T08:00:00Z";
    const adaptedR2A = adaptTradeSnapshotToStatistics(backfill2024Snap, "r2", {
      publishedAt: realReleaseTimestamp,
    })[0]!;
    const adaptedR2B = adaptTradeSnapshotToStatistics(backfill2024Snap, "r2", {
      publishedAt: realReleaseTimestamp,
    })[0]!;

    // 1. r2 必须输出真实发布时间，绝不伪造 2024-11-29 或 2026-11-29
    expect(adaptedR2A.published_at).toBe(realReleaseTimestamp);
    expect(adaptedR2A.published_at).not.toContain("11-29");
    expect(adaptedR2A.content_hash).toBe(adaptedR2B.content_hash);
    expect(adaptedR2A.content_hash).toBe(computeStatisticContentHash(adaptedR2A));

    // GB/T 7714 引文同样采用真实发布日期 2026-12-05
    const gbt = formatStatisticCitation(adaptedR2A, "gbt7714", "https://mdes.example.org", "2026-12-06");
    expect(gbt).toContain("2026-12-05 [2026-12-06]");
    expect(gbt).not.toContain("2024-11-29");
    expect(gbt).not.toContain("2026-11-29");

    // 不同发布时间戳产生不同确定性 content_hash
    const adaptedR2OtherTs = adaptTradeSnapshotToStatistics(backfill2024Snap, "r2", {
      publishedAt: "2026-12-06T08:00:00Z",
    })[0]!;
    expect(adaptedR2OtherTs.content_hash).not.toBe(adaptedR2A.content_hash);

    // 2. r1 历史快照即使传入 publishedAt 也必须与 41c327e 逐字节一致
    const legacyR1WithoutOpt = adaptTradeSnapshotToStatistics(backfill2024Snap, "r1")[0]!;
    const legacyR1WithOpt = adaptTradeSnapshotToStatistics(backfill2024Snap, "r1", {
      publishedAt: realReleaseTimestamp,
    })[0]!;
    expect(legacyR1WithOpt.published_at).toBe("2024-11-27T00:00:00Z");
    expect(legacyR1WithOpt.content_hash).toBe(`trd-annual-${backfill2024Snap.releaseId}`);
    expect(JSON.stringify(legacyR1WithOpt)).toBe(JSON.stringify(legacyR1WithoutOpt));
  });

  it("大小写与空格无关识别旧版标准别名（GB 9706.233-2020 -> YY 9706.233-2021）", () => {
    const corr1 = detectCatalogAliasCorrection("GB 9706.233-2020", V2_SEED_CATALOG_RECORDS);
    expect(corr1).not.toBeNull();
    expect(corr1?.canonical_code).toBe("YY 9706.233-2021");
    expect(corr1?.canonical_slug).toBe("yy-9706-233-2021");

    const corr2 = detectCatalogAliasCorrection("gb9706.233-2020", V2_SEED_CATALOG_RECORDS);
    expect(corr2?.canonical_code).toBe("YY 9706.233-2021");

    expect(detectCatalogAliasCorrection("YY 9706.233-2021", V2_SEED_CATALOG_RECORDS)).toBeNull();
  });
});
