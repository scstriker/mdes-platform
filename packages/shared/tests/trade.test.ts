import { describe, expect, it } from "vitest";
import { computeConcentration, computeYoyPct, parseCustomsCsvBytes, USD_SCALE } from "../src/trade";
import {
  buildTradeReportHtml,
  buildTradeSummaryDualTableCsv,
  normalizeTradeOverviewSnapshot,
} from "../src/trade-report";
import type { TradeOverviewPublished, TradeSameWindowTrend } from "../src/types";

describe("parseCustomsCsvBytes（海关原件字节解析与定点数美元）", () => {
  it("识别 UTF-8 BOM、千位分隔符美元、双数量双单位，并排除合计行与世界行", () => {
    const csv =
      "\uFEFF商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,第一数量,第一计量单位,第二数量,第二计量单位,美元\r\n" +
      '90181100,心电图记录仪,502,美国,120,台,450,千克,"1,234,567"\r\n' +
      '90181100,心电图记录仪,304,德国,80,台,,,"765,433"\r\n' +
      '90181100,心电图记录仪,000,世界,200,台,450,千克,"2,000,000"\r\n' +
      '合计,,,,200,台,450,千克,"2,000,000"\r\n';
    const bytes = new TextEncoder().encode(csv);
    const res = parseCustomsCsvBytes(bytes, {
      dictVersion: "202601",
      month: "2024-01",
      flow: "import",
      currency: "USD",
      grouping: "partner",
      hs8: ["90181100"],
      emptyHs8: [],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rows).toHaveLength(2);
    expect(res.summaryRowsSkipped).toBe(2);
    expect(res.rows[0]).toMatchObject({
      hs8: "90181100",
      groupCode: "502",
      groupName: "美国",
      usdScaled: 12_345_670_000n,
      qty1: 120,
      unit1: "台",
      qty2: 450,
      unit2: "千克",
    });
    expect(res.rows[1]).toMatchObject({
      hs8: "90181100",
      groupCode: "304",
      groupName: "德国",
      usdScaled: 7_654_330_000n,
      qty1: 80,
      unit1: "台",
      qty2: null,
      unit2: null,
    });
  });

  it("同一文件内重复 (hs8, groupCode) 业务键时返回行号错误而非重复计额", () => {
    const csv =
      "商品代码,商品名称,贸易伙伴编码,贸易伙伴名称,美元\n" +
      "90181100,心电图记录仪,502,美国,100\n" +
      "90181100,心电图记录仪,502,美国,200\n";
    const res = parseCustomsCsvBytes(new TextEncoder().encode(csv), {
      dictVersion: "202601",
      month: "2024-01",
      flow: "import",
      currency: "USD",
      grouping: "partner",
      hs8: ["90181100"],
      emptyHs8: [],
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.params.line).toBe(3);
  });
});

describe("computeConcentration 与 computeYoyPct（AC-015 六伙伴与跨期统计）", () => {
  it("验证单月六伙伴 CR1=40, CR3=80, CR5=96, HHI=2602 与双月合并后 CR1=32.5, HHI=2489.5", () => {
    const m1 = [40n, 25n, 15n, 10n, 6n, 4n].map((v, idx) => ({
      partnerCode: `P${idx}`,
      usdScaled: v * USD_SCALE,
    }));
    expect(computeConcentration(m1, 100n * USD_SCALE)).toEqual({
      cr1: 40,
      cr3: 80,
      cr5: 96,
      hhi: 2602,
      partnerCount: 6,
    });

    const m12 = [65n, 65n, 30n, 20n, 12n, 8n].map((v, idx) => ({
      partnerCode: `P${idx}`,
      usdScaled: v * USD_SCALE,
    }));
    expect(computeConcentration(m12, 200n * USD_SCALE)).toEqual({
      cr1: 32.5,
      cr3: 80,
      cr5: 96,
      hhi: 2489.5,
      partnerCount: 6,
    });

    // 伙伴数少于 k 时取已有伙伴；分母为 0 返回 null
    expect(computeConcentration([{ partnerCode: "P0", usdScaled: 60n * USD_SCALE }, { partnerCode: "P1", usdScaled: 40n * USD_SCALE }], 100n * USD_SCALE)).toEqual({
      cr1: 60,
      cr3: 100,
      cr5: 100,
      hhi: 5200,
      partnerCount: 2,
    });
    expect(computeConcentration([], 0n)).toEqual({
      cr1: null,
      cr3: null,
      cr5: null,
      hhi: null,
      partnerCount: 0,
    });
  });

  it("验证同比计算：(100 - 80) / 80 = 25%，缺基期或基期为 0 返回 null", () => {
    expect(computeYoyPct(100n * USD_SCALE, 80n * USD_SCALE)).toBe(25);
    expect(computeYoyPct(100n * USD_SCALE, null)).toBeNull();
    expect(computeYoyPct(100n * USD_SCALE, 0n)).toBeNull();
  });
});

function makeBaseSnapshot(overrides: Partial<TradeOverviewPublished> = {}): TradeOverviewPublished {
  return {
    status: "published",
    period: "2025",
    source: "china_customs",
    dictVersion: "202601",
    releaseId: "11111111-1111-4111-8111-111111111111",
    units: {
      amount: "USD",
      displayAmount: "100M_USD",
      share: "PCT",
      cr: "PCT",
      hhi: "0_10000",
    },
    availablePeriods: ["2024", "2025"],
    coverage: {
      months: [
        "2025-01",
        "2025-02",
        "2025-03",
        "2025-04",
        "2025-05",
        "2025-06",
        "2025-07",
        "2025-08",
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
      ],
      expectedMonths: 12,
      coveredMonths: 12,
      applicableHs8Count: 1,
      coveredHs8Count: 1,
      notApplicableHs8Count: 0,
    },
    sourceBatches: [
      {
        batchId: "batch-2025-12",
        month: "2025-12",
        flow: "import",
        grouping: "product",
        filename: "2025-12_import_product.csv",
        sourceSha256: "a".repeat(64),
        evidenceSha256s: [],
        rowCount: 1,
      },
    ],
    totals: {
      importUsd: 120_000_000,
      exportUsd: 240_000_000,
      totalUsd: 360_000_000,
      balanceUsd: 120_000_000,
      importYoyPct: 10,
      exportYoyPct: 20,
      totalYoyPct: 16.13,
    },
    groupingTotals: {
      product: { importUsd: 120_000_000, exportUsd: 240_000_000 },
      partner: { importUsd: 120_000_000, exportUsd: 240_000_000, count: 1 },
      regime: { importUsd: 120_000_000, exportUsd: 240_000_000, count: 1 },
      region: { importUsd: 120_000_000, exportUsd: 240_000_000, count: 1 },
    },
    concentration: {
      import: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
      export: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
    },
    trend: [],
    annualTrend: [
      {
        period: "2024",
        year: 2024,
        coveredMonths: 12,
        importUsd: 109_090_909,
        exportUsd: 200_000_000,
        totalUsd: 309_090_909,
        balanceUsd: 90_909_091,
        importYoyPct: null,
        exportYoyPct: null,
        totalYoyPct: null,
        isPartial: false,
      },
      {
        period: "2025",
        year: 2025,
        coveredMonths: 12,
        importUsd: 120_000_000,
        exportUsd: 240_000_000,
        totalUsd: 360_000_000,
        balanceUsd: 120_000_000,
        importYoyPct: 10,
        exportYoyPct: 20,
        totalYoyPct: 16.47,
        isPartial: false,
      },
    ],
    narrativeSummary: {
      headline: "2025 医疗器械进出口态势研判摘要",
      scaleParagraph: "2025 我国医疗器械进出口总额 3.6000 亿美元。",
      multiYearParagraph: "2024—2025 年完整年度进出口总额同比增长 16.47%。",
      structureParagraph: "第一大品类为「医用诊断装备」。",
      concentrationAlert: "全行业进口伙伴 CR3 为 100.0%。",
    },
    categories: [
      {
        categoryId: "cat-01",
        category: "医用诊断装备",
        order: 1,
        hs8Count: 1,
        hsRange: "90181100",
        importUsd: 120_000_000,
        exportUsd: 240_000_000,
        balanceUsd: 120_000_000,
        importYoyPct: 10,
        exportYoyPct: 20,
        importConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        exportConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        topImportPartners: ["美国"],
        topExportPartners: ["美国"],
      },
    ],
    partners: [
      {
        partnerCode: "502",
        partnerName: "美国",
        importUsd: 120_000_000,
        exportUsd: 240_000_000,
        balanceUsd: 120_000_000,
        importSharePct: 100,
        exportSharePct: 100,
        topCategory: "医用诊断装备",
      },
    ],
    regimes: [],
    regions: [],
    hsItems: [
      {
        hs8: "90181100",
        hs6: "901811",
        itemName: "心电图记录仪",
        category: "医用诊断装备",
        importUsd: 120_000_000,
        exportUsd: 240_000_000,
        balanceUsd: 120_000_000,
        importYoyPct: 10,
        exportYoyPct: 20,
        importQty1: { value: 1000, unit: "台" },
        importQty2: { value: null, unit: null },
        importQty1YoyPct: 5,
        exportQty1: { value: 2000, unit: "台" },
        exportQty2: { value: null, unit: null },
        exportQty1YoyPct: 8,
        importConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        exportConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        topImportPartners: ["美国"],
        topExportPartners: ["美国"],
      },
    ],
    ...overrides,
  };
}

describe("normalizeTradeOverviewSnapshot 与双版本中文溯源导出（ADR-008 §4.4）", () => {
  it("旧快照缺省 sameWindowTrend / trendReleaseId / trendAnchorPeriod 时自动向后兼容补缺", () => {
    const legacy = makeBaseSnapshot();
    const normalized = normalizeTradeOverviewSnapshot(legacy);
    expect(normalized.sameWindowTrend).toBeNull();
    expect(normalized.trendReleaseId).toBe(legacy.releaseId);
    expect(normalized.trendAnchorPeriod).toBe(legacy.period);
  });

  it("已含 sameWindowTrend / trendReleaseId / trendAnchorPeriod 的快照保持原值不变", () => {
    const sw: TradeSameWindowTrend = {
      months: ["01", "02", "03"],
      windowLabel: "1–3月",
      anchorYear: 2026,
      points: [
        {
          period: "2025-YTD-03",
          year: 2025,
          coveredMonths: 3,
          coveredWindowMonths: ["01", "02", "03"],
          missingMonths: [],
          importUsd: 30_000_000,
          exportUsd: 60_000_000,
          totalUsd: 90_000_000,
          balanceUsd: 30_000_000,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
          isPartial: false,
        },
        {
          period: "2026-YTD-03",
          year: 2026,
          coveredMonths: 3,
          coveredWindowMonths: ["01", "02", "03"],
          missingMonths: [],
          importUsd: 36_000_000,
          exportUsd: 72_000_000,
          totalUsd: 108_000_000,
          balanceUsd: 36_000_000,
          importYoyPct: 20,
          exportYoyPct: 20,
          totalYoyPct: 20,
          isPartial: false,
        },
      ],
    };
    const r2 = "22222222-2222-4222-8222-222222222222";
    const normalized = normalizeTradeOverviewSnapshot(
      makeBaseSnapshot({
        sameWindowTrend: sw,
        trendReleaseId: r2,
        trendAnchorPeriod: "2026-03",
      }),
    );
    expect(normalized.sameWindowTrend).toEqual(sw);
    expect(normalized.trendReleaseId).toBe(r2);
    expect(normalized.trendAnchorPeriod).toBe("2026-03");
  });

  it("A4 HTML 与双表汇总 CSV 在 trendReleaseId !== releaseId 时追加纯中文跨年溯源标签与同期汇总段，且零英文禁词泄漏", () => {
    const r1 = "11111111-1111-4111-8111-111111111111";
    const r2 = "22222222-2222-4222-8222-222222222222";
    const sameWindowTrend: TradeSameWindowTrend = {
      months: ["01", "02", "03"],
      windowLabel: "1–3月",
      anchorYear: 2026,
      points: [
        {
          period: "2025-YTD-03",
          year: 2025,
          coveredMonths: 3,
          coveredWindowMonths: ["01", "02", "03"],
          missingMonths: [],
          importUsd: 30_000_000,
          exportUsd: 60_000_000,
          totalUsd: 90_000_000,
          balanceUsd: 30_000_000,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
          isPartial: false,
        },
        {
          period: "2026-YTD-03",
          year: 2026,
          coveredMonths: 3,
          coveredWindowMonths: ["01", "02", "03"],
          missingMonths: [],
          importUsd: 36_000_000,
          exportUsd: 72_000_000,
          totalUsd: 108_000_000,
          balanceUsd: 36_000_000,
          importYoyPct: 20,
          exportYoyPct: 20,
          totalYoyPct: 20,
          isPartial: false,
        },
      ],
    };

    const dualSnap = makeBaseSnapshot({
      releaseId: r1,
      trendReleaseId: r2,
      trendAnchorPeriod: "2026-03",
      sameWindowTrend,
    });

    // 1) A4 HTML：头部 .meta 与页脚均写入双版本中文标签，且无英文工程词
    const html = buildTradeReportHtml(dualSnap, {}, { flow: "import", rankingDimension: "partners" });
    const metaMatch = html.match(/<div class="meta">([\s\S]*?)<\/div>/);
    const footerMatch = html.match(/<footer>([\s\S]*?)<\/footer>/);
    expect(metaMatch?.[1]).toContain(`发布版本：${r1}`);
    expect(metaMatch?.[1]).toContain(`跨年趋势版本：${r2}`);
    expect(metaMatch?.[1]).toContain("趋势锚点期间：2026-03");
    expect(footerMatch?.[1]).toContain(`发布版本 ${r1}`);
    expect(footerMatch?.[1]).toContain(`跨年趋势版本 ${r2}`);
    expect(footerMatch?.[1]).toContain("趋势锚点期间 2026-03");
    for (const forbidden of ["releaseId", "trendReleaseId", "trendAnchorPeriod", "dictVersion=", "(USD)", "HS8", "Top 10"]) {
      expect(html).not.toContain(forbidden);
    }

    // 同版快照不重复输出跨年趋势版本
    const sameVerHtml = buildTradeReportHtml(makeBaseSnapshot({ releaseId: r1, trendReleaseId: r1, trendAnchorPeriod: "2025-12" }));
    expect(sameVerHtml).toContain(`发布版本：${r1}`);
    expect(sameVerHtml).not.toContain("跨年趋势版本");
    expect(sameVerHtml).not.toContain("趋势锚点期间");

    // 2) 双表汇总 CSV：首行写入双版本中文标签，表 1 含跨年与同期汇总段，表 2 保持原 16 列位置
    const dualCsv = buildTradeSummaryDualTableCsv(dualSnap);
    const csvLines = dualCsv.replace(/^\uFEFF/, "").split(/\r?\n/);
    expect(csvLines[0]).toContain(`发布版本=${r1}`);
    expect(csvLines[0]).toContain(`跨年趋势版本=${r2}`);
    expect(csvLines[0]).toContain("趋势锚点期间=2026-03");
    expect(dualCsv).toContain("跨年趋势汇总");
    expect(dualCsv).toContain("1–3月同期汇总");
    expect(dualCsv).toContain("2026年1–3月");
    for (const forbidden of ["releaseId=", "trendReleaseId", "trendAnchorPeriod", "dictVersion=", "(USD)", "Top 10"]) {
      expect(dualCsv).not.toContain(forbidden);
    }
    const sheet1TitleIdx = csvLines.findIndex((l) => l.startsWith("# 表二："));
    expect(sheet1TitleIdx).toBeGreaterThan(0);
    const headerCols = csvLines[sheet1TitleIdx + 1].split(",");
    expect(headerCols[1]).toBe("HS8商品编码");
    expect(headerCols[7]).toBe("进口额(美元)");
    expect(headerCols[13]).toBe("出口额(美元)");

    // 同版快照首行不重复输出跨年趋势版本
    const sameVerCsv = buildTradeSummaryDualTableCsv(makeBaseSnapshot({ releaseId: r1, trendReleaseId: r1, trendAnchorPeriod: "2025" }));
    const sameVerFirstLine = sameVerCsv.replace(/^\uFEFF/, "").split(/\r?\n/)[0];
    expect(sameVerFirstLine).toContain(`发布版本=${r1}`);
    expect(sameVerFirstLine).not.toContain("跨年趋势版本=");
  });
});
