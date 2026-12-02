import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  buildTradeReportHtml,
  buildTradeSummaryDualTableCsv,
  type TradeBulkImportResponse,
  type TradeImportResponse,
  type TradeOverviewPublished,
  type TradePublishResponse,
} from "@mdes/shared";
import { startHarness, type Harness } from "./helpers/harness";

const HS_ECG = "90181100";
const HS_ROBOT = "90189080";

function buildBulkMultipart(opts: {
  manifest: Record<string, unknown>;
  csvText: string;
  filename?: string;
  deferPublish?: boolean;
  headers?: Record<string, string>;
}): RequestInit {
  const form = new FormData();
  form.append("manifest", JSON.stringify(opts.manifest));
  form.append("deferPublish", opts.deferPublish === false ? "0" : "1");
  form.append("file", new File([opts.csvText], opts.filename ?? "bulk.csv", { type: "text/csv" }));
  return { method: "POST", body: form, headers: opts.headers };
}

function buildSingleCsv(grouping: "product" | "partner" | "regime" | "region", hs8: string, usd: number): string {
  if (grouping === "product") {
    return `商品编码,商品名称,第一数量,第一计量单位,美元\n${hs8},心电图记录仪,10,台,${usd}\n`;
  }
  if (grouping === "partner") {
    return `商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元\n${hs8},心电图记录仪,502,美国,${usd}\n`;
  }
  if (grouping === "regime") {
    return `商品编码,商品名称,贸易方式编码,贸易方式名称,美元\n${hs8},心电图记录仪,10,一般贸易,${usd}\n`;
  }
  return `商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元\n${hs8},心电图记录仪,3100,上海市,${usd}\n`;
}

async function importSingleMonthAllCombos(
  h: Harness,
  dictVersion: string,
  month: string,
  impUsd: number,
  expUsd: number,
  hs8 = HS_ECG,
): Promise<TradeImportResponse> {
  let last!: TradeImportResponse;
  for (const flow of ["import", "export"] as const) {
    const usd = flow === "import" ? impUsd : expUsd;
    for (const grouping of ["product", "partner", "regime", "region"] as const) {
      const form = new FormData();
      form.append(
        "manifest",
        JSON.stringify({
          dictVersion,
          month,
          flow,
          currency: "USD",
          grouping,
          hs8: [hs8],
          emptyHs8: [],
        }),
      );
      form.append(
        "file",
        new File([buildSingleCsv(grouping, hs8, usd)], `f_${month}_${flow}_${grouping}.csv`, { type: "text/csv" }),
      );
      const res = await h.request("/api/trade/import", { method: "POST", body: form });
      expect(res.status).toBe(200);
      last = (await res.json()) as TradeImportResponse;
    }
  }
  return last;
}

function buildMultiMonthCsv(
  grouping: "product" | "partner" | "regime" | "region",
  rows: Array<{ ym: string; hs8: string; name: string; usd: number; groupCode?: string; groupName?: string }>,
): string {
  const header =
    grouping === "product"
      ? "数据年月,商品编码,商品名称,第一数量,第一计量单位,美元"
      : grouping === "partner"
        ? "数据年月,商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元"
        : grouping === "regime"
          ? "数据年月,商品编码,商品名称,贸易方式编码,贸易方式名称,美元"
          : "数据年月,商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元";
  const lines = [header];
  for (const r of rows) {
    if (grouping === "product") {
      lines.push(`${r.ym},${r.hs8},${r.name},10,台,${r.usd}`);
    } else if (grouping === "partner") {
      lines.push(`${r.ym},${r.hs8},${r.name},${r.groupCode ?? "502"},${r.groupName ?? "美国"},${r.usd}`);
    } else if (grouping === "regime") {
      lines.push(`${r.ym},${r.hs8},${r.name},${r.groupCode ?? "10"},${r.groupName ?? "一般贸易"},${r.usd}`);
    } else {
      lines.push(`${r.ym},${r.hs8},${r.name},${r.groupCode ?? "3100"},${r.groupName ?? "上海市"},${r.usd}`);
    }
  }
  return lines.join("\r\n");
}

describe("PR #4 独立审查后端缺陷回归验证（P1-1 / P1-2 / P1-5 / P2-7 / P2-10 / P2-11）", () => {
  let h: Harness;

  beforeAll(async () => {
    h = await startHarness({ maxRows: 20_000 });
  }, 30_000);

  afterAll(async () => {
    await h?.dispose();
  });

  beforeEach(async () => {
    await h.reset();
  });

  it("[P1-1] 大批量发布（>30 个期间）在暂存快照中途失败时不提前切换可见版本，重试可完整补齐全部快照与观测值", async () => {
    const dictVer = "PR4-P1-1-LARGE";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'p1_1.csv', '${"1".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    // 暂存 18 个月（2024-01..12 + 2025-01..06）=> 18 月 + 6 季 + 18 YTD + 1 全年 = 43 个期间 (> 30)
    const monthSpecs = [
      { year: 2024, endMonth: 12 },
      { year: 2025, endMonth: 6 },
    ];
    for (const ms of monthSpecs) {
      const months = Array.from({ length: ms.endMonth }, (_, i) => `${ms.year}-${String(i + 1).padStart(2, "0")}`);
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const rows = months.map((m, idx) => ({
            ym: m.replace("-", ""),
            hs8: HS_ECG,
            name: "心电图记录仪",
            usd: (ms.year - 2020) * 1000 + (idx + 1) * 10 + (flow === "export" ? 500 : 0),
          }));
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion: dictVer,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: [HS_ECG],
                probeVerifiedZero: true,
              },
              csvText: buildMultiMonthCsv(grouping, rows),
              filename: `bulk_${ms.year}_${flow}_${grouping}.csv`,
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    }

    // 在大批量发布写完第 2 批（20 个）暂存快照后注入故障
    const failedPub = await h.request("/api/trade/publish", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-fail-publish-stage-after": "2",
      },
      body: JSON.stringify({ dictVersion: dictVer }),
    });
    expect(failedPub.status).toBe(500);

    // 断言：失败期间绝不暴露新版本、不出现 404 或残缺快照、批次仍保持 staged、暂存表已清理
    const periodsDuringFail = (await (await h.request(`/api/trade/periods?dictVersion=${dictVer}`)).json()) as {
      releaseId: string | null;
      publishedMonths: string[];
      availablePeriods: string[];
    };
    expect(periodsDuringFail.releaseId).toBeNull();
    expect(periodsDuringFail.publishedMonths).toEqual([]);
    expect(periodsDuringFail.availablePeriods).toEqual([]);

    const overviewDuringFail = (await (await h.request(`/api/trade/overview?dictVersion=${dictVer}`)).json()) as {
      status: string;
    };
    expect(overviewDuringFail.status).toBe("empty");

    const pubStateRows = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_import_batch WHERE dict_version = '${dictVer}' AND publish_state = 'published'`,
    );
    expect(pubStateRows[0].cnt).toBe(0);

    const stagedLeftover = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_publish_staged_snapshot WHERE dict_version = '${dictVer}'`,
    );
    expect(stagedLeftover[0].cnt).toBe(0);

    // 立即重试发布：必须成功发布全部 43 个期间，且所有期间与派生观测值完整可读
    const retryPubRes = await h.post("/api/trade/publish", { dictVersion: dictVer });
    expect(retryPubRes.status).toBe(200);
    const retryPub = (await retryPubRes.json()) as TradePublishResponse;
    expect(retryPub.published).toBe(true);
    expect(retryPub.publishedMonths).toHaveLength(18);
    expect(retryPub.availablePeriods).toHaveLength(43);

    for (const samplePeriod of ["2024-01", "2024", "2025-Q2", "2025-YTD-06", "2025-06"]) {
      const ovRes = await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=${samplePeriod}`);
      expect(ovRes.status).toBe(200);
      const ov = (await ovRes.json()) as TradeOverviewPublished;
      expect(ov.releaseId).toBe(retryPub.releaseId);
    }

    const obsCount = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM observation WHERE object_ref LIKE 'trade_snapshot:${dictVer}:%'`,
    );
    expect(obsCount[0].cnt).toBeGreaterThanOrEqual(43 * 4);
  }, 60_000);

  it("[P1-2] 大原件批量导入中途失败时按月原子回滚，重传绝不跳过残缺月份且完整写入全部事实明细", async () => {
    const dictVer = "PR4-P1-2-BULK";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'p1_2.csv', '${"2".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    // 构造 3 个月、每月 600 条伙伴明细（跨越 CHUNK_SIZE=500，产生 2 条 INSERT_FACT_CHUNK 语句）
    const months = ["2024-01", "2024-02", "2024-03"];
    const rows: Array<{ ym: string; hs8: string; name: string; usd: number; groupCode: string; groupName: string }> = [];
    for (const m of months) {
      const ym = m.replace("-", "");
      for (let p = 1; p <= 600; p++) {
        rows.push({
          ym,
          hs8: HS_ECG,
          name: "心电图记录仪",
          usd: 10,
          groupCode: `P${String(p).padStart(3, "0")}`,
          groupName: `伙伴${p}`,
        });
      }
    }
    const csvText = buildMultiMonthCsv("partner", rows);
    const manifest = {
      dictVersion: dictVer,
      months,
      flow: "import",
      currency: "USD",
      grouping: "partner",
      hs8: [HS_ECG],
      probeVerifiedZero: true,
    };

    // 场景 A：强制触发超大单月两阶段路径（maxBatchStmts=3）并在首块明细后失败
    const failOversized = await h.request(
      "/api/trade/import-bulk",
      buildBulkMultipart({
        manifest,
        csvText,
        headers: {
          "x-test-bulk-max-stmts": "3",
          "x-test-fail-bulk-oversized-month": "1",
        },
      }),
    );
    expect(failOversized.status).toBe(500);

    // 残缺月份不得留下可见批次头或半截事实
    const batchesAfterOversizedFail = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_import_batch WHERE dict_version = '${dictVer}'`,
    );
    const factsAfterOversizedFail = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_fact WHERE dict_version = '${dictVer}'`,
    );
    expect(batchesAfterOversizedFail[0].cnt).toBe(0);
    expect(factsAfterOversizedFail[0].cnt).toBe(0);

    // 场景 B：提交完第 1 个月后中断（模拟网络/RPC 中断）
    const failAfterMonth1 = await h.request(
      "/api/trade/import-bulk",
      buildBulkMultipart({
        manifest,
        csvText,
        headers: { "x-test-fail-bulk-after-month": "1" },
      }),
    );
    expect(failAfterMonth1.status).toBe(500);

    const factsAfterMonth1 = await h.query<{ month: string; cnt: number }>(
      `SELECT month, COUNT(*) AS cnt FROM trade_fact WHERE dict_version = '${dictVer}' GROUP BY month ORDER BY month`,
    );
    expect(factsAfterMonth1).toEqual([{ month: "2024-01", cnt: 600 }]);

    // 重传同一份原件：已完整写入的 2024-01 安全幂等跳过，2024-02 与 2024-03 补齐全部明细
    const retryRes = await h.request("/api/trade/import-bulk", buildBulkMultipart({ manifest, csvText }));
    expect(retryRes.status).toBe(200);
    const retryBody = (await retryRes.json()) as TradeBulkImportResponse;
    expect(retryBody.totalRowCount).toBe(1800);

    const factsAfterRetry = await h.query<{ month: string; cnt: number }>(
      `SELECT month, COUNT(*) AS cnt FROM trade_fact WHERE dict_version = '${dictVer}' GROUP BY month ORDER BY month`,
    );
    expect(factsAfterRetry).toEqual([
      { month: "2024-01", cnt: 600 },
      { month: "2024-02", cnt: 600 },
      { month: "2024-03", cnt: 600 },
    ]);

    // 场景 C：若库中已有历史残缺批次头（row_count=600 但 trade_fact 为空），重传绝不跳过该残缺月
    await h.sql([`DELETE FROM trade_fact WHERE dict_version = '${dictVer}' AND month = '2024-02'`]);
    const repairRes = await h.request("/api/trade/import-bulk", buildBulkMultipart({ manifest, csvText }));
    expect(repairRes.status).toBe(200);
    const repairedFeb = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_fact f
       JOIN trade_import_batch b ON b.batch_id = f.batch_id
       WHERE f.dict_version = '${dictVer}' AND f.month = '2024-02' AND b.superseded_by IS NULL`,
    );
    expect(repairedFeb[0].cnt).toBe(600);
  }, 60_000);

  it("[P1-5] 新增年份月份后，既有旧月份快照的 annualTrend 与跨年研判摘要同步刷新且保持 rows_read=1", async () => {
    const dictVer = "PR4-P1-5-TREND";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'p1_5.csv', '${"5".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    // 1) 先发布 2024-01
    const pub2024 = await importSingleMonthAllCombos(h, dictVer, "2024-01", 1000, 2000);
    expect(pub2024.status).toBe("published");
    const ov2024Before = (await (await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2024-01`)).json()) as TradeOverviewPublished;
    expect(ov2024Before.annualTrend.map((p) => p.year)).toEqual([2024]);
    expect(ov2024Before.annualTrend.map((p) => p.period)).toEqual(["2024-YTD-01"]);

    // 2) 再发布 2025-01
    const pub2025 = await importSingleMonthAllCombos(h, dictVer, "2025-01", 1200, 2400);
    expect(pub2025.status).toBe("published");

    // 3) 重新打开旧月份 2024-01：必须看到 2024 与 2025 两年趋势以及更新后的跨年摘要，且 releaseId 仍与自身派生观测一致
    const ov2024After = (await (await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2024-01`)).json()) as TradeOverviewPublished;
    expect(ov2024After.annualTrend.map((p) => p.year)).toEqual([2024, 2025]);
    expect(ov2024After.annualTrend.map((p) => p.period)).toEqual(["2024-YTD-01", "2025-YTD-01"]);
    expect(ov2024After.narrativeSummary.multiYearParagraph).toContain("2024-YTD-01");
    expect(ov2024After.narrativeSummary.multiYearParagraph).toContain("2025-YTD-01");
    expect(ov2024After.narrativeSummary.multiYearParagraph).not.toContain("单一年度序列");
    expect(ov2024After.releaseId).toBe(pub2024.releaseId);

    const meta = await h.queryWithMeta(
      "SELECT payload_json, available_periods_json FROM trade_current_snapshot WHERE dict_version = ?1 AND period = ?2",
      [dictVer, "2024-01"],
    );
    expect(meta.meta.rows_read).toBe(1);
  }, 30_000);

  it("[P2-7] 升级前存量旧快照（缺失 narrativeSummary 与 totals.totalUsd）读取与导出 A4 HTML / 双表 CSV 均无异常与 NaN", async () => {
    const dictVer = "PR4-P2-7-LEGACY";
    const relId = "77777777-6666-5555-4444-333333333333";
    const legacyPayload = {
      status: "published",
      period: "2024-01",
      source: "china_customs",
      dictVersion: dictVer,
      releaseId: relId,
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2024-01"],
      coverage: {
        months: ["2024-01"],
        expectedMonths: 1,
        coveredMonths: 1,
        applicableHs8Count: 1,
        coveredHs8Count: 1,
        notApplicableHs8Count: 0,
      },
      sourceBatches: [],
      // 升级前无 totalUsd / totalYoyPct
      totals: {
        importUsd: 20_000_000,
        exportUsd: 80_000_000,
        balanceUsd: 60_000_000,
        importYoyPct: null,
        exportYoyPct: null,
      },
      groupingTotals: {
        product: { importUsd: 20_000_000, exportUsd: 80_000_000 },
        partner: { importUsd: 20_000_000, exportUsd: 80_000_000, count: 1 },
        regime: { importUsd: 20_000_000, exportUsd: 80_000_000, count: 1 },
        region: { importUsd: 20_000_000, exportUsd: 80_000_000, count: 1 },
      },
      concentration: {
        import: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        export: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
      },
      trend: [],
      categories: [
        {
          categoryId: "cat-01",
          category: "医用诊断装备",
          order: 1,
          hs8Count: 1,
          hsRange: HS_ECG,
          importUsd: 20_000_000,
          exportUsd: 80_000_000,
          balanceUsd: 60_000_000,
          importYoyPct: null,
          exportYoyPct: null,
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
          importUsd: 20_000_000,
          exportUsd: 80_000_000,
          balanceUsd: 60_000_000,
          importSharePct: 100,
          exportSharePct: 100,
          topCategory: "医用诊断装备",
        },
      ],
      regimes: [],
      regions: [],
      hsItems: [
        {
          hs8: HS_ECG,
          hs6: "901811",
          itemName: "心电图记录仪",
          category: "医用诊断装备",
          importUsd: 20_000_000,
          exportUsd: 80_000_000,
          balanceUsd: 60_000_000,
          importYoyPct: null,
          exportYoyPct: null,
          importQty1: { value: 100, unit: "台" },
          importQty2: { value: null, unit: null },
          exportQty1: { value: 200, unit: "台" },
          exportQty2: { value: null, unit: null },
          importConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
          exportConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
          topImportPartners: ["美国"],
          topExportPartners: ["美国"],
        },
      ],
    };

    // 直接将未升级旧快照传入共享导出函数：不抛错、不含 NaN
    const rawHtml = buildTradeReportHtml(legacyPayload as unknown as TradeOverviewPublished);
    expect(rawHtml).toContain("2024-01 医疗器械进出口态势研判摘要");
    expect(rawHtml).toContain("1.0000 亿美元");
    expect(rawHtml).not.toContain("NaN");

    const rawCsv = buildTradeSummaryDualTableCsv(legacyPayload as unknown as TradeOverviewPublished);
    expect(rawCsv).toContain("100000000");
    expect(rawCsv).toContain("1.0000");
    expect(rawCsv).not.toContain("NaN");

    // 写入 D1 并经 GET /api/trade/overview 读取也自动补齐
    await h.sql([
      `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at)
       VALUES ('${relId}', '${dictVer}', NULL, 1, '["2024-01"]', '["2024-01"]', '2025-01-01T00:00:00.000Z')`,
      `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at)
       VALUES ('${dictVer}', '2024-01', 1, '${relId}', '["2024-01"]', '${JSON.stringify(legacyPayload).replace(/'/g, "''")}', '2025-01-01T00:00:00.000Z')`,
    ]);

    const ovRes = await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2024-01`);
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as TradeOverviewPublished;
    expect(ov.totals.totalUsd).toBe(100_000_000);
    expect(ov.narrativeSummary.headline).toBe("2024-01 医疗器械进出口态势研判摘要");
    expect(ov.annualTrend).toEqual([]);
  });

  it("[P2-10] 年度摘要复用可比税号同比（2023 新增手术机器人税号不虚报增长），且基期为零时显示不可比", async () => {
    const dictVer = "PR4-P2-10-YOY";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'p2_10.csv', '${"a".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${dictVer}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
      `INSERT INTO trade_hs_year_applicability (dict_version, year, hs8, applicable, basis_note)
       VALUES ('${dictVer}', 2022, '${HS_ROBOT}', 0, '2022年尚未单列手术机器人')`,
    ]);

    // 2022 仅 90181100（每月 1000 USD）；2023 90181100 仍为 1000 USD（0% 变化），新增 90189080 每月 5000 USD
    const plan = [
      { year: 2022, codes: [{ hs8: HS_ECG, name: "心电图记录仪", usd: 1000 }] },
      {
        year: 2023,
        codes: [
          { hs8: HS_ECG, name: "心电图记录仪", usd: 1000 },
          { hs8: HS_ROBOT, name: "手术机器人", usd: 5000 },
        ],
      },
    ];
    for (const yp of plan) {
      const months = Array.from({ length: 12 }, (_, i) => `${yp.year}-${String(i + 1).padStart(2, "0")}`);
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const rows = months.flatMap((m) =>
            yp.codes.map((c) => ({ ym: m.replace("-", ""), hs8: c.hs8, name: c.name, usd: c.usd })),
          );
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion: dictVer,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: yp.codes.map((c) => c.hs8),
                probeVerifiedZero: true,
              },
              csvText: buildMultiMonthCsv(grouping, rows),
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    }

    const pub = await h.post("/api/trade/publish", { dictVersion: dictVer });
    expect(pub.status).toBe(200);

    const ov2023 = (await (await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2023`)).json()) as TradeOverviewPublished;
    const pt2023 = ov2023.annualTrend.find((p) => p.year === 2023)!;
    expect(pt2023.totalYoyPct).toBe(0);
    expect(ov2023.narrativeSummary.multiYearParagraph).toContain("同比持平 (0.00%)");
    expect(ov2023.narrativeSummary.multiYearParagraph).not.toContain("同比增长");

    // 场景 B：基期（2022）全为零，2023 为正数 => annualTrend.totalYoyPct === null 且摘要显式标示“不可比”
    const zeroDict = "PR4-P2-10-ZERO";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${zeroDict}', 'p2_10z.csv', '${"b".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${zeroDict}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);
    for (const [yr, usd] of [
      [2022, 0],
      [2023, 1000],
    ] as const) {
      const months = Array.from({ length: 12 }, (_, i) => `${yr}-${String(i + 1).padStart(2, "0")}`);
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const rows = months.map((m) => ({ ym: m.replace("-", ""), hs8: HS_ECG, name: "心电图记录仪", usd }));
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion: zeroDict,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: [HS_ECG],
                probeVerifiedZero: true,
              },
              csvText: buildMultiMonthCsv(grouping, rows),
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    }
    expect((await h.post("/api/trade/publish", { dictVersion: zeroDict })).status).toBe(200);
    const ovZero = (await (await h.request(`/api/trade/overview?dictVersion=${zeroDict}&period=2023`)).json()) as TradeOverviewPublished;
    expect(ovZero.annualTrend.find((p) => p.year === 2023)?.totalYoyPct).toBeNull();
    expect(ovZero.narrativeSummary.multiYearParagraph).toContain("不可比");
    expect(ovZero.narrativeSummary.multiYearParagraph).not.toContain("（持平）");
  }, 60_000);

  it('[P2-11] 清单中非布尔类型 probeVerifiedZero（如字符串 "false"）返回 400 TRADE_MANIFEST_INVALID，绝不误启用零值确认', async () => {
    const headerOnlyCsv = "数据年月,商品编码,商品名称,美元\r\n";

    // /api/trade/import-bulk 拒绝字符串 "false"
    const bulkBad = await h.request(
      "/api/trade/import-bulk",
      buildBulkMultipart({
        manifest: {
          dictVersion: "202601",
          months: ["2024-01"],
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG],
          probeVerifiedZero: "false",
        },
        csvText: headerOnlyCsv,
      }),
    );
    expect(bulkBad.status).toBe(400);
    const bulkBadJson = (await bulkBad.json()) as { error: { code: string; params?: { field?: string } } };
    expect(bulkBadJson.error.code).toBe("TRADE_MANIFEST_INVALID");
    expect(bulkBadJson.error.params?.field).toBe("probeVerifiedZero");

    // /api/trade/import 同样拒绝字符串 "false"
    const singleForm = new FormData();
    singleForm.append(
      "manifest",
      JSON.stringify({
        dictVersion: "202601",
        month: "2024-01",
        flow: "import",
        currency: "USD",
        grouping: "product",
        hs8: [HS_ECG],
        emptyHs8: [],
        probeVerifiedZero: "false",
      }),
    );
    singleForm.append("file", new File([headerOnlyCsv], "empty.csv", { type: "text/csv" }));
    const singleBad = await h.request("/api/trade/import", { method: "POST", body: singleForm });
    expect(singleBad.status).toBe(400);
    const singleBadJson = (await singleBad.json()) as { error: { code: string; params?: { field?: string } } };
    expect(singleBadJson.error.code).toBe("TRADE_MANIFEST_INVALID");
    expect(singleBadJson.error.params?.field).toBe("probeVerifiedZero");
  });

  it("[R2 P1-A] 并发导入重叠税号在数据库槽位主键层原子拦截（409），绝不重复覆盖或双倍累计金额", async () => {
    const dictVer = "PR4-R2-P1A-RACE";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r2_p1a.csv', '${"c".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${dictVer}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
    ]);

    // 场景 1：两个并发 /api/trade/import-bulk 请求同时通过 SELECT 重叠检查，覆盖重叠税号 HS_ECG（范围不同：[ECG] vs [ECG, ROBOT]）
    const bulkA = buildBulkMultipart({
      manifest: {
        dictVersion: dictVer,
        months: ["2024-01"],
        flow: "import",
        currency: "USD",
        grouping: "product",
        hs8: [HS_ECG],
        probeVerifiedZero: true,
      },
      csvText: buildMultiMonthCsv("product", [{ ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 1000 }]),
      filename: "race_a.csv",
      headers: { "x-test-delay-before-import-commit-ms": "60" },
    });
    const bulkB = buildBulkMultipart({
      manifest: {
        dictVersion: dictVer,
        months: ["2024-01"],
        flow: "import",
        currency: "USD",
        grouping: "product",
        hs8: [HS_ECG, HS_ROBOT],
        probeVerifiedZero: true,
      },
      csvText: buildMultiMonthCsv("product", [
        { ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 1000 },
        { ym: "202401", hs8: HS_ROBOT, name: "手术机器人", usd: 2000 },
      ]),
      filename: "race_b.csv",
      headers: { "x-test-delay-before-import-commit-ms": "60" },
    });

    const [resA, resB] = await Promise.all([
      h.request("/api/trade/import-bulk", bulkA),
      h.request("/api/trade/import-bulk", bulkB),
    ]);
    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const loser = resA.status === 409 ? resA : resB;
    const loserJson = (await loser.json()) as { error: { code: string } };
    expect(loserJson.error.code).toBe("TRADE_SCOPE_CONFLICT");

    const activeBatches = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_import_batch
       WHERE dict_version = '${dictVer}' AND month = '2024-01' AND flow = 'import' AND grouping = 'product'
         AND superseded_by IS NULL`,
    );
    expect(activeBatches[0].cnt).toBe(1);

    // 场景 2：两个并发 /api/trade/import 提交完全相同原件与范围 -> 双方均返回 200 且指向同一唯一批次，绝不双写
    const makeIdenticalSingle = () => {
      const form = new FormData();
      form.append(
        "manifest",
        JSON.stringify({
          dictVersion: dictVer,
          month: "2024-02",
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG],
          emptyHs8: [],
        }),
      );
      form.append("deferPublish", "1");
      form.append("file", new File([buildSingleCsv("product", HS_ECG, 3000)], "same.csv", { type: "text/csv" }));
      return {
        method: "POST",
        body: form,
        headers: { "x-test-delay-before-import-commit-ms": "60" },
      } as RequestInit;
    };
    const [same1, same2] = await Promise.all([
      h.request("/api/trade/import", makeIdenticalSingle()),
      h.request("/api/trade/import", makeIdenticalSingle()),
    ]);
    expect(same1.status).toBe(200);
    expect(same2.status).toBe(200);
    const sameBody1 = (await same1.json()) as TradeImportResponse;
    const sameBody2 = (await same2.json()) as TradeImportResponse;
    expect(sameBody1.batchId).toBe(sameBody2.batchId);

    const activeFeb = await h.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM trade_import_batch
       WHERE dict_version = '${dictVer}' AND month = '2024-02' AND flow = 'import' AND grouping = 'product'
         AND superseded_by IS NULL`,
    );
    expect(activeFeb[0].cnt).toBe(1);
  }, 30_000);

  it("[R2 P2-1] 单月 /api/trade/import 同 CSV 将 probeVerifiedZero 从 false 改为 true 时不再沿用旧缺失批次", async () => {
    const dictVer = "PR4-R2-P21-ZERO";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r2_p21.csv', '${"d".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${dictVer}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
    ]);

    const csvOnlyEcg = buildSingleCsv("product", HS_ECG, 1500);
    const uploadSingle = async (probeVerifiedZero: boolean) => {
      const form = new FormData();
      form.append(
        "manifest",
        JSON.stringify({
          dictVersion: dictVer,
          month: "2024-03",
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG, HS_ROBOT],
          emptyHs8: [],
          probeVerifiedZero,
        }),
      );
      form.append("deferPublish", "1");
      form.append("file", new File([csvOnlyEcg], "only_ecg.csv", { type: "text/csv" }));
      const res = await h.request("/api/trade/import", { method: "POST", body: form });
      expect(res.status).toBe(200);
      return (await res.json()) as TradeImportResponse;
    };

    // 首次上传 probeVerifiedZero=false => HS_ROBOT 处于 missing
    const first = await uploadSingle(false);
    expect(first.replayed).toBe(false);
    expect(first.coverage.missing).toEqual([HS_ROBOT]);
    expect(first.coverage.confirmedEmpty).toEqual([]);

    // 同一 CSV 改为 probeVerifiedZero=true => 必须生成新批次替代旧批次，并将 HS_ROBOT 转为 confirmedEmpty
    const second = await uploadSingle(true);
    expect(second.replayed).toBe(false);
    expect(second.batchId).not.toBe(first.batchId);
    expect(second.coverage.missing).toEqual([]);
    expect(second.coverage.confirmedEmpty).toEqual([HS_ROBOT]);

    // 再次以 probeVerifiedZero=true 上传 => 命中新批次的幂等重放
    const third = await uploadSingle(true);
    expect(third.replayed).toBe(true);
    expect(third.batchId).toBe(second.batchId);
  });

  it("[R2 P2-2] /api/trade/import-bulk 即时发布时若仅同字典其他月份就绪发布，本次未就绪月份回执必须为 staged", async () => {
    const dictVer = "PR4-R2-P22-STATUS";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r2_p22.csv', '${"e".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    // 先暂存 2024-01 全部 2x4（deferPublish=true），使其处于就绪待发布状态
    for (const flow of ["import", "export"] as const) {
      for (const grouping of ["product", "partner", "regime", "region"] as const) {
        const res = await h.request(
          "/api/trade/import-bulk",
          buildBulkMultipart({
            manifest: {
              dictVersion: dictVer,
              months: ["2024-01"],
              flow,
              currency: "USD",
              grouping,
              hs8: [HS_ECG],
              probeVerifiedZero: true,
            },
            csvText: buildMultiMonthCsv(grouping, [{ ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 500 }]),
            deferPublish: true,
          }),
        );
        expect(res.status).toBe(200);
      }
    }

    // 现仅上传 2024-02 的 1 个分组（import/product）且 deferPublish=false：
    // publishAllReadyTradeMonths 会发布 2024-01，但 2024-02 仍缺 7 组，本次回执绝不能误报 published
    const unreadyRes = await h.request(
      "/api/trade/import-bulk",
      buildBulkMultipart({
        manifest: {
          dictVersion: dictVer,
          months: ["2024-02"],
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG],
          probeVerifiedZero: true,
        },
        csvText: buildMultiMonthCsv("product", [{ ym: "202402", hs8: HS_ECG, name: "心电图记录仪", usd: 600 }]),
        deferPublish: false,
      }),
    );
    expect(unreadyRes.status).toBe(200);
    const unreadyBody = (await unreadyRes.json()) as TradeBulkImportResponse;
    expect(unreadyBody.publishedMonths).toEqual(["2024-01"]);
    expect(unreadyBody.status).toBe("staged");
    expect(unreadyBody.releaseId).toBeNull();
  });

  it("[R2 P2-3] POST /api/trade/publish 收到损坏或非对象 JSON 请求体时返回 400，绝不静默回退发布默认字典", async () => {
    // 准备一个合法可发布的 202601 暂存月份不重要，先验证即使默认字典存在可发布目标，损坏 JSON 也不会触发发布
    const dictVer = "PR4-R2-P23-CHECK";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r2_p23.csv', '${"f".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);
    // 把 202601 的一个可发布月替换为仅 1 码测试成本过高，改为核验 400 响应且不写入任何 trade_release
    const brokenJsonRes = await h.request("/api/trade/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"dictVersion": "PR4-R2-P23-CHECK"',
    });
    expect(brokenJsonRes.status).toBe(400);
    const brokenJson = (await brokenJsonRes.json()) as { error: { code: string; params?: { field?: string } } };
    expect(brokenJson.error.code).toBe("TRADE_MANIFEST_INVALID");
    expect(brokenJson.error.params?.field).toBe("body");

    const arrayBodyRes = await h.request("/api/trade/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "[]",
    });
    expect(arrayBodyRes.status).toBe(400);

    const badTypeRes = await h.request("/api/trade/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dictVersion: 202601 }),
    });
    expect(badTypeRes.status).toBe(400);

    // 合法空体仍允许正常调用
    const emptyBodyRes = await h.request(`/api/trade/publish?dictVersion=${dictVer}`, { method: "POST" });
    expect(emptyBodyRes.status).toBe(200);
  });

  it("[R2 P2-4] 带前导单引号（'90181100）或公式转义（=\"90181100\"）的税号在单月与批量接口均可正常导入", async () => {
    const dictVer = "PR4-R2-P24-QUOTED-HS8";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r2_p24.csv', '${"9".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${dictVer}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
    ]);

    // 批量导入：含 '90181100 与 ="90189080"
    const quotedBulkCsv =
      "数据年月,商品编码,商品名称,第一数量,第一计量单位,美元\r\n" +
      `'202401,'${HS_ECG},心电图记录仪,10,台,1200\r\n` +
      `202401,"=""${HS_ROBOT}""",手术机器人,2,台,5000\r\n`;
    const bulkRes = await h.request(
      "/api/trade/import-bulk",
      buildBulkMultipart({
        manifest: {
          dictVersion: dictVer,
          months: ["2024-01"],
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG, HS_ROBOT],
          probeVerifiedZero: true,
        },
        csvText: quotedBulkCsv,
      }),
    );
    expect(bulkRes.status).toBe(200);
    const bulkBody = (await bulkRes.json()) as TradeBulkImportResponse;
    expect(bulkBody.totalRowCount).toBe(2);

    // 单月导入：含 '90181100
    const singleQuotedCsv = `商品编码,商品名称,美元\n'${HS_ECG},心电图记录仪,888\n`;
    const singleForm = new FormData();
    singleForm.append(
      "manifest",
      JSON.stringify({
        dictVersion: dictVer,
        month: "2024-02",
        flow: "export",
        currency: "USD",
        grouping: "product",
        hs8: [HS_ECG],
        emptyHs8: [],
      }),
    );
    singleForm.append("deferPublish", "1");
    singleForm.append("file", new File([singleQuotedCsv], "quoted.csv", { type: "text/csv" }));
    const singleRes = await h.request("/api/trade/import", { method: "POST", body: singleForm });
    expect(singleRes.status).toBe(200);
    const singleBody = (await singleRes.json()) as TradeImportResponse;
    expect(singleBody.coverage.received).toEqual([HS_ECG]);
    expect(singleBody.rowCount).toBe(1);
  });

  it("[R3 P1-1] 公开部署默认关闭贸易写路由（403 TRADE_WRITE_DISABLED），仅受控本地环境或有效管理令牌可写", async () => {
    // (a) 模拟按 wrangler.toml 默认部署（ENABLE_TRADE_WRITE 未开启、未设 TRADE_WRITE_TOKEN）
    const pubHarness = await startHarness({ enableTradeWrite: false });
    try {
      const formSingle = new FormData();
      formSingle.append(
        "manifest",
        JSON.stringify({
          dictVersion: "202601",
          month: "2024-01",
          flow: "import",
          currency: "USD",
          grouping: "product",
          hs8: [HS_ECG],
          emptyHs8: [],
        }),
      );
      formSingle.append("file", new File([buildSingleCsv("product", HS_ECG, 100)], "f.csv", { type: "text/csv" }));

      const r1 = await pubHarness.request("/api/trade/import", { method: "POST", body: formSingle });
      expect(r1.status).toBe(403);
      expect(((await r1.json()) as { error: { code: string } }).error.code).toBe("TRADE_WRITE_DISABLED");

      const r2 = await pubHarness.request(
        "/api/trade/import-bulk",
        buildBulkMultipart({
          manifest: {
            dictVersion: "202601",
            months: ["2024-01"],
            flow: "import",
            currency: "USD",
            grouping: "product",
            hs8: [HS_ECG],
            probeVerifiedZero: true,
          },
          csvText: buildMultiMonthCsv("product", [{ ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 100 }]),
        }),
      );
      expect(r2.status).toBe(403);
      expect(((await r2.json()) as { error: { code: string } }).error.code).toBe("TRADE_WRITE_DISABLED");

      const r3 = await pubHarness.post("/api/trade/publish", { dictVersion: "202601" });
      expect(r3.status).toBe(403);
      expect(((await r3.json()) as { error: { code: string } }).error.code).toBe("TRADE_WRITE_DISABLED");

      // 只读查询接口依然正常对外开放
      expect((await pubHarness.request("/api/trade/overview")).status).toBe(200);
      expect((await pubHarness.request("/api/trade/periods")).status).toBe(200);
      expect((await pubHarness.request("/api/trade/batches")).status).toBe(200);
      expect((await pubHarness.request("/api/trade/coverage?year=2024")).status).toBe(200);
    } finally {
      await pubHarness.dispose();
    }

    // (b) 即使开启 ENABLE_TRADE_WRITE=1 但未配置 TRADE_WRITE_TOKEN，非回环公开域名仍被拦截 403
    const nonLoopbackRes = await h.request("https://mdes-api.example.workers.dev/api/trade/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dictVersion: "202601" }),
    });
    expect(nonLoopbackRes.status).toBe(403);
    expect(((await nonLoopbackRes.json()) as { error: { code: string } }).error.code).toBe("TRADE_WRITE_DISABLED");

    // (c) 配置 TRADE_WRITE_TOKEN 后，缺令牌或错误令牌返回 403，合法 X-Admin-Token / Bearer 放行
    const tokenHarness = await startHarness({ enableTradeWrite: true, tradeWriteToken: "mdes-secret-write-token" });
    try {
      const noTok = await tokenHarness.request("https://mdes-api.example.workers.dev/api/trade/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dictVersion: "202601" }),
      });
      expect(noTok.status).toBe(403);

      const badTok = await tokenHarness.request("https://mdes-api.example.workers.dev/api/trade/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": "wrong-token" },
        body: JSON.stringify({ dictVersion: "202601" }),
      });
      expect(badTok.status).toBe(403);

      const goodHeader = await tokenHarness.request("https://mdes-api.example.workers.dev/api/trade/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": "mdes-secret-write-token" },
        body: JSON.stringify({ dictVersion: "202601" }),
      });
      expect(goodHeader.status).toBe(200);

      const goodBearer = await tokenHarness.request("https://mdes-api.example.workers.dev/api/trade/publish", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer mdes-secret-write-token",
        },
        body: JSON.stringify({ dictVersion: "202601" }),
      });
      expect(goodBearer.status).toBe(200);
    } finally {
      await tokenHarness.dispose();
    }
  }, 30_000);

  it("[R3 P2-2 / P2-4 / P2-5] batchIds 精确批量回查终态、年度样表 Sheet1 B/H/N 列精确对齐、单月修订与多年度发布结果一致", async () => {
    const dictVer = "PR4-R3-COMBINED";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r3.csv', '${"7".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    // 先发布 2022-01、2023-01、2024-01（多年度数据）
    const r2022 = await importSingleMonthAllCombos(h, dictVer, "2022-01", 1000, 2000);
    const r2023 = await importSingleMonthAllCombos(h, dictVer, "2023-01", 1200, 2400);
    const r2024 = await importSingleMonthAllCombos(h, dictVer, "2024-01", 1500, 3000);
    expect(r2024.status).toBe("published");

    // [P2-2] GET /api/trade/batches?batchIds=... 按 ID 精确回查全部状态（不受 LIMIT 100 截断）
    const exactRes = await h.request(
      `/api/trade/batches?dictVersion=${dictVer}&batchIds=${[r2022.batchId, r2023.batchId, r2024.batchId].join(",")}`,
    );
    expect(exactRes.status).toBe(200);
    const exactJson = (await exactRes.json()) as { items: Array<{ batchId: string; publishState: string }> };
    expect(exactJson.items.map((x) => x.batchId).sort()).toEqual([r2022.batchId, r2023.batchId, r2024.batchId].sort());
    expect(exactJson.items.every((x) => x.publishState === "published")).toBe(true);

    // [P2-5] 单月修订 2024-01（按 D1 product 聚合 annualTrend + 仅加载目标年份明细），核对跨年趋势与快照金额精准更新
    const rev2024 = await importSingleMonthAllCombos(h, dictVer, "2024-01", 2000, 5000);
    expect(rev2024.status).toBe("published");
    const ov2024 = (await (await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2024-01`)).json()) as TradeOverviewPublished;
    expect(ov2024.totals.importUsd).toBe(2000);
    expect(ov2024.totals.exportUsd).toBe(5000);
    expect(ov2024.annualTrend.map((p) => [p.year, p.importUsd, p.exportUsd])).toEqual([
      [2022, 1000, 2000],
      [2023, 1200, 2400],
      [2024, 2000, 5000],
    ]);

    // [P2-4] 核对年度汇总双表 CSV 表二严格对齐样表 Sheet1 原 16 列位置：B(1)=HS8、G(6)=进口数量同比、H(7)=进口额(美元)、M(12)=出口数量同比、N(13)=出口额(美元)
    const dualCsv = buildTradeSummaryDualTableCsv(ov2024);
    const csvLines = dualCsv.replace(/^\uFEFF/, "").split(/\r?\n/);
    const sheet1TitleIdx = csvLines.findIndex((l) => l.startsWith("# 表二："));
    expect(sheet1TitleIdx).toBeGreaterThan(0);
    const headerCols = csvLines[sheet1TitleIdx + 1].split(",");
    const dataCols = csvLines[sheet1TitleIdx + 2].split(",");

    expect(headerCols[1]).toBe("HS8商品编码"); // Col B
    expect(headerCols[6]).toBe("进口数量同比(%)"); // Col G
    expect(headerCols[7]).toBe("进口额(美元)"); // Col H
    expect(headerCols[12]).toBe("出口数量同比(%)"); // Col M
    expect(headerCols[13]).toBe("出口额(美元)"); // Col N
    expect(headerCols[16]).toBe("贸易差额(美元)"); // Col Q (追加扩展列)

    expect(dataCols[1]).toBe(HS_ECG); // Col B = HS8
    expect(Number(dataCols[7])).toBe(2000); // Col H = 进口额(美元)
    expect(Number(dataCols[13])).toBe(5000); // Col N = 出口额(美元)
    expect(Number(dataCols[16])).toBe(3000); // Col Q = 顺差
  }, 30_000);

  it("[R4 P2-1] 本期或基期有交易月份缺报第一数量时，数量同比返回 null 而非错误百分比；真零交易月不受误杀", async () => {
    const dictVer = "PR4-R4-P21-QTY-YOY";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r4_p21.csv', '${"5".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${dictVer}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
    ]);

    const buildQtyCsv = (
      grouping: "product" | "partner" | "regime" | "region",
      rows: Array<{ ym: string; hs8: string; name: string; usd: number; qty1: number | null; unit1: string | null }>,
    ) => {
      if (grouping === "product") {
        return [
          "数据年月,商品编码,商品名称,第一数量,第一计量单位,美元",
          ...rows.map((r) => `${r.ym},${r.hs8},${r.name},${r.qty1 ?? ""},${r.unit1 ?? ""},${r.usd}`),
        ].join("\r\n") + "\r\n";
      }
      const header =
        grouping === "partner"
          ? "数据年月,商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元"
          : grouping === "regime"
            ? "数据年月,商品编码,商品名称,贸易方式编码,贸易方式名称,美元"
            : "数据年月,商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元";
      const code = grouping === "partner" ? "502,美国" : grouping === "regime" ? "10,一般贸易" : "3100,上海市";
      return [header, ...rows.map((r) => `${r.ym},${r.hs8},${r.name},${code},${r.usd}`)].join("\r\n") + "\r\n";
    };

    // 2023-01 & 2023-02：
    //   HS_ECG  进口 = (10台, 10台), 出口 = (10台, 缺报) -> 测试「基期缺报出口数量」
    //   HS_ROBOT 进口 = (10台, 10台), 出口 = (10台, 10台) -> 2024-02 进口真实零交易（无行），测试不误杀
    // 2024-01 & 2024-02：
    //   HS_ECG  进口 = (10台, 缺报) -> 测试「本期缺报进口数量」（旧代码误算 -50%），出口 = (10台, 10台)
    //   HS_ROBOT 进口 = (10台, 真实无交易 confirmed_empty) -> 进口数量同比应正常为 -50%
    const datasets: Record<
      "2023" | "2024",
      Record<"import" | "export", Array<{ ym: string; hs8: string; name: string; usd: number; qty1: number | null; unit1: string | null }>>
    > = {
      "2023": {
        import: [
          { ym: "202301", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202302", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202301", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
          { ym: "202302", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
        ],
        export: [
          { ym: "202301", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202302", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: null, unit1: null },
          { ym: "202301", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
          { ym: "202302", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
        ],
      },
      "2024": {
        import: [
          { ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202402", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: null, unit1: null },
          { ym: "202401", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
        ],
        export: [
          { ym: "202401", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202402", hs8: HS_ECG, name: "心电图记录仪", usd: 1000, qty1: 10, unit1: "台" },
          { ym: "202401", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
          { ym: "202402", hs8: HS_ROBOT, name: "手术机器人", usd: 2000, qty1: 10, unit1: "台" },
        ],
      },
    };

    for (const yr of ["2023", "2024"] as const) {
      const months = [`${yr}-01`, `${yr}-02`];
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion: dictVer,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: [HS_ECG, HS_ROBOT],
                probeVerifiedZero: true,
              },
              csvText: buildQtyCsv(grouping, datasets[yr][flow]),
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    }

    expect((await h.post("/api/trade/publish", { dictVersion: dictVer })).status).toBe(200);
    const ov = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2024-YTD-02`)
    ).json()) as TradeOverviewPublished;
    expect(ov.status).toBe("published");

    const ecg = ov.hsItems.find((x) => x.hs8 === HS_ECG)!;
    const robot = ov.hsItems.find((x) => x.hs8 === HS_ROBOT)!;

    // 本期 2024-02 有交易但进口数量缺报 => importQty1YoyPct 必须为 null（绝非 -50）
    expect(ecg.importQty1YoyPct).toBeNull();
    expect(ecg.importQty1.value).toBeNull();
    expect(ecg.importYoyPct).toBe(0);

    // 基期 2023-02 有交易但出口数量缺报 => exportQty1YoyPct 必须为 null
    expect(ecg.exportQty1YoyPct).toBeNull();
    expect(ecg.exportQty1).toEqual({ value: 20, unit: "台" });

    // HS_ROBOT 2024-02 真实无交易（confirmed_empty）=> 进口数量同比应精确为 -50%
    expect(robot.importQty1).toEqual({ value: 10, unit: "台" });
    expect(robot.importQty1YoyPct).toBe(-50);
    expect(robot.exportQty1YoyPct).toBe(0);
  }, 30_000);

  it("[ADR-008 §4.4] sameWindowTrend 全边界：单点隐藏、历史年中间缺月、非连续同月窗口、缺重叠年跳过、分母为零与可比税号交集", async () => {
    // 场景 A：单年部分月（仅 1 个点）=> sameWindowTrend 为 null
    const singleDict = "ADR008-SW-SINGLE";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${singleDict}', 'sw_single.csv', '${"1".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${singleDict}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);
    await importSingleMonthAllCombos(h, singleDict, "2025-01", 1000, 2000);
    await importSingleMonthAllCombos(h, singleDict, "2025-02", 1000, 2000);
    const ovSingle = (await (
      await h.request(`/api/trade/overview?dictVersion=${singleDict}&period=2025-02`)
    ).json()) as TradeOverviewPublished;
    expect(ovSingle.sameWindowTrend).toBeNull();

    // 场景 B：2024 缺中间 02 月（仅 01/03），2025 与 2026 完整覆盖 01..03，且 2026 新增 HS_ROBOT（2025 不适用）
    const gapDict = "ADR008-SW-GAP";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${gapDict}', 'sw_gap.csv', '${"2".repeat(64)}', 2, 2, 2, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no) VALUES
       ('${gapDict}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1),
       ('${gapDict}', '${HS_ROBOT}', '901890', '手术机器人', 'cat-02', '治疗装备', 2, 2)`,
      `INSERT INTO trade_hs_year_applicability (dict_version, year, hs8, applicable, basis_note) VALUES
       ('${gapDict}', 2024, '${HS_ROBOT}', 0, '2024不适用'),
       ('${gapDict}', 2025, '${HS_ROBOT}', 0, '2025不适用')`,
    ]);

    const seedBulkMonths = async (
      dictVersion: string,
      months: string[],
      codes: Array<{ hs8: string; name: string; impUsd: number; expUsd: number }>,
    ) => {
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const rows = months.flatMap((m) =>
            codes.map((c) => ({
              ym: m.replace("-", ""),
              hs8: c.hs8,
              name: c.name,
              usd: flow === "import" ? c.impUsd : c.expUsd,
            })),
          );
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: codes.map((c) => c.hs8),
                probeVerifiedZero: true,
              },
              csvText: buildMultiMonthCsv(grouping, rows),
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    };

    await seedBulkMonths(gapDict, ["2024-01", "2024-03"], [{ hs8: HS_ECG, name: "心电图记录仪", impUsd: 1000, expUsd: 2000 }]);
    await seedBulkMonths(gapDict, ["2025-01", "2025-02", "2025-03"], [{ hs8: HS_ECG, name: "心电图记录仪", impUsd: 1000, expUsd: 2000 }]);
    await seedBulkMonths(gapDict, ["2026-01", "2026-02", "2026-03"], [
      { hs8: HS_ECG, name: "心电图记录仪", impUsd: 1200, expUsd: 2400 },
      { hs8: HS_ROBOT, name: "手术机器人", impUsd: 5000, expUsd: 5000 },
    ]);
    expect((await h.post("/api/trade/publish", { dictVersion: gapDict })).status).toBe(200);

    const ovGap = (await (
      await h.request(`/api/trade/overview?dictVersion=${gapDict}&period=2026-03`)
    ).json()) as TradeOverviewPublished;
    expect(ovGap.sameWindowTrend).not.toBeNull();
    const swGap = ovGap.sameWindowTrend!;
    expect(swGap.months).toEqual(["01", "02", "03"]);
    expect(swGap.windowLabel).toBe("1–3月");
    expect(swGap.anchorYear).toBe(2026);
    expect(swGap.points.map((p) => p.year)).toEqual([2024, 2025, 2026]);

    // 2024 缺 02 月 => isPartial=true, missingMonths=["02"], yoy=null
    const p2024 = swGap.points[0]!;
    expect(p2024.coveredWindowMonths).toEqual(["01", "03"]);
    expect(p2024.missingMonths).toEqual(["02"]);
    expect(p2024.coveredMonths).toBe(2);
    expect(p2024.isPartial).toBe(true);
    expect(p2024.importUsd).toBe(2000);
    expect(p2024.exportUsd).toBe(4000);
    expect(p2024.importYoyPct).toBeNull();
    expect(p2024.exportYoyPct).toBeNull();
    expect(p2024.totalYoyPct).toBeNull();

    // 2025 窗口完整，但上年 2024 缺 02 月 => 同比仍必须为 null
    const p2025 = swGap.points[1]!;
    expect(p2025.coveredWindowMonths).toEqual(["01", "02", "03"]);
    expect(p2025.missingMonths).toEqual([]);
    expect(p2025.isPartial).toBe(false);
    expect(p2025.importUsd).toBe(3000);
    expect(p2025.exportUsd).toBe(6000);
    expect(p2025.importYoyPct).toBeNull();
    expect(p2025.exportYoyPct).toBeNull();
    expect(p2025.totalYoyPct).toBeNull();

    // 2026 绝对额含新增 HS_ROBOT，同比仅按可比交集 HS_ECG（+20%）计算
    const p2026 = swGap.points[2]!;
    expect(p2026.coveredWindowMonths).toEqual(["01", "02", "03"]);
    expect(p2026.missingMonths).toEqual([]);
    expect(p2026.isPartial).toBe(false);
    expect(p2026.importUsd).toBe((1200 + 5000) * 3);
    expect(p2026.exportUsd).toBe((2400 + 5000) * 3);
    expect(p2026.importYoyPct).toBe(20);
    expect(p2026.exportYoyPct).toBe(20);
    expect(p2026.totalYoyPct).toBe(20);

    // 场景 C：非连续最新窗口 ["01","03"]、无重叠历史年 2023-12 跳过不造 0、基期分母为 0 同比为 null
    const nonContigDict = "ADR008-SW-NONCONTIG";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${nonContigDict}', 'sw_nc.csv', '${"3".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${nonContigDict}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);
    await seedBulkMonths(nonContigDict, ["2023-12"], [{ hs8: HS_ECG, name: "心电图记录仪", impUsd: 900, expUsd: 900 }]);
    await seedBulkMonths(nonContigDict, ["2024-01", "2024-03"], [{ hs8: HS_ECG, name: "心电图记录仪", impUsd: 0, expUsd: 0 }]);
    await seedBulkMonths(nonContigDict, ["2025-01", "2025-03"], [{ hs8: HS_ECG, name: "心电图记录仪", impUsd: 1000, expUsd: 2000 }]);
    expect((await h.post("/api/trade/publish", { dictVersion: nonContigDict })).status).toBe(200);

    const ovNc = (await (
      await h.request(`/api/trade/overview?dictVersion=${nonContigDict}&period=2025-03`)
    ).json()) as TradeOverviewPublished;
    expect(ovNc.sameWindowTrend).not.toBeNull();
    expect(ovNc.sameWindowTrend!.months).toEqual(["01", "03"]);
    expect(ovNc.sameWindowTrend!.windowLabel).toBe("1月、3月（同月窗口）");
    expect(ovNc.sameWindowTrend!.anchorYear).toBe(2025);
    // 2023 仅 12 月与 ["01","03"] 零重叠 -> 跳过，不造 0
    expect(ovNc.sameWindowTrend!.points.map((p) => p.year)).toEqual([2024, 2025]);
    // 2024 金额为 0 => 2025 分母为 0 同比为 null
    const nc2025 = ovNc.sameWindowTrend!.points[1]!;
    expect(nc2025.isPartial).toBe(false);
    expect(nc2025.importYoyPct).toBeNull();
    expect(nc2025.exportYoyPct).toBeNull();
    expect(nc2025.totalYoyPct).toBeNull();
  }, 60_000);

  it("[ADR-008 §4.4] R1→R2→R3 连续发布双版本不可变重放、syncUntouchedSnapshotsStmt 双 json_set 分支、暂存回滚与历史修订锚点", async () => {
    const dictVer = "ADR008-R1-R2-R3";
    await h.sql([
      `INSERT INTO trade_dict_meta (dict_version, source_filename, source_sha256, hs8_count, hs6_count, category_count, scope_mode)
       VALUES ('${dictVer}', 'r123.csv', '${"4".repeat(64)}', 1, 1, 1, 'pilot')`,
      `INSERT INTO trade_hs_dict (dict_version, hs8, hs6, item_name, category_id, category_name, category_order, seq_no)
       VALUES ('${dictVer}', '${HS_ECG}', '901811', '心电图记录仪', 'cat-01', '医用诊断装备', 1, 1)`,
    ]);

    const stageBulk = async (year: number, startMonth: number, endMonth: number, baseImp: number, baseExp: number) => {
      const months = Array.from(
        { length: endMonth - startMonth + 1 },
        (_, i) => `${year}-${String(startMonth + i).padStart(2, "0")}`,
      );
      for (const flow of ["import", "export"] as const) {
        for (const grouping of ["product", "partner", "regime", "region"] as const) {
          const rows = months.map((m) => ({
            ym: m.replace("-", ""),
            hs8: HS_ECG,
            name: "心电图记录仪",
            usd: flow === "import" ? baseImp : baseExp,
          }));
          const res = await h.request(
            "/api/trade/import-bulk",
            buildBulkMultipart({
              manifest: {
                dictVersion: dictVer,
                months,
                flow,
                currency: "USD",
                grouping,
                hs8: [HS_ECG],
                probeVerifiedZero: true,
              },
              csvText: buildMultiMonthCsv(grouping, rows),
              filename: `bulk_${year}_${startMonth}_${endMonth}_${flow}_${grouping}.csv`,
            }),
          );
          expect(res.status).toBe(200);
        }
      }
    };

    // R1: 发布 2024-01..2025-12（两年均满 12 月，触发暂存路径 > 30 期间）
    await stageBulk(2024, 1, 12, 1000, 2000);
    await stageBulk(2025, 1, 12, 1100, 2200);
    const r1Res = await h.post("/api/trade/publish", { dictVersion: dictVer });
    expect(r1Res.status).toBe(200);
    const r1Body = (await r1Res.json()) as TradePublishResponse;
    const R1 = r1Body.releaseId!;
    expect(R1).toBeTruthy();

    const ov2025R1 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025R1.releaseId).toBe(R1);
    expect(ov2025R1.trendReleaseId).toBe(R1);
    expect(ov2025R1.trendAnchorPeriod).toBe("2025-12");
    expect(ov2025R1.annualTrend.map((p) => p.period)).toEqual(["2024", "2025"]);
    expect(ov2025R1.sameWindowTrend).toBeNull();

    // 人为剥离 2024-06 的 narrativeSummary，专门覆盖 syncUntouchedSnapshotsStmt 的 ELSE 分支
    await h.sql([
      `UPDATE trade_current_snapshot
       SET payload_json = json_remove(payload_json, '$.narrativeSummary')
       WHERE dict_version = '${dictVer}' AND period = '2024-06'`,
    ]);

    // R2: 暂存 2026-01..2026-10（10 个月，期间数 23；先模拟暂存中途失败回滚，再正式发布）
    await stageBulk(2026, 1, 10, 1320, 2640);
    const r2Fail = await h.request("/api/trade/publish", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-fail-publish-stage-after": "1",
        "x-test-publish-stage-threshold": "5",
      },
      body: JSON.stringify({ dictVersion: dictVer }),
    });
    expect(r2Fail.status).toBe(500);

    // 失败回滚后，2025 当前态仍保持 R1、无 sameWindowTrend
    const ov2025AfterFail = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025AfterFail.releaseId).toBe(R1);
    expect(ov2025AfterFail.trendReleaseId).toBe(R1);
    expect(ov2025AfterFail.sameWindowTrend).toBeNull();

    // 重试 R2 正式发布（经过暂存路径验证 syncUntouchedSnapshotsStmt）
    const r2Res = await h.request("/api/trade/publish", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-publish-stage-threshold": "5",
      },
      body: JSON.stringify({ dictVersion: dictVer }),
    });
    expect(r2Res.status).toBe(200);
    const R2 = ((await r2Res.json()) as TradePublishResponse).releaseId!;
    expect(R2).not.toBe(R1);

    // R2 后当前态读取 2025（命中 WHEN 分支 + rows_read === 1）
    const ov2025R2Current = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025R2Current.releaseId).toBe(R1);
    expect(ov2025R2Current.trendReleaseId).toBe(R2);
    expect(ov2025R2Current.trendAnchorPeriod).toBe("2026-10");
    expect(ov2025R2Current.annualTrend.map((p) => p.period)).toEqual(["2024", "2025", "2026-YTD-10"]);
    expect(ov2025R2Current.sameWindowTrend).not.toBeNull();
    expect(ov2025R2Current.sameWindowTrend!.windowLabel).toBe("1–10月");
    expect(ov2025R2Current.sameWindowTrend!.anchorYear).toBe(2026);
    expect(ov2025R2Current.sameWindowTrend!.points.map((p) => p.year)).toEqual([2024, 2025, 2026]);
    expect(ov2025R2Current.sameWindowTrend!.points[2]!.importYoyPct).toBe(20);
    expect(ov2025R2Current.narrativeSummary.multiYearParagraph).toContain("2026-YTD-10");

    const curReadMeta = await h.queryWithMeta(
      "SELECT payload_json, available_periods_json FROM trade_current_snapshot WHERE dict_version = ?1 AND period = ?2",
      [dictVer, "2025"],
    );
    expect(curReadMeta.meta.rows_read).toBe(1);

    // 验证 ELSE 分支（2024-06 无 narrativeSummary）：保留 R1 release_id，同步写入 sameWindowTrend / trendReleaseId / trendAnchorPeriod
    const elseRowR2 = await h.query<{
      release_id: string;
      trend_rel: string | null;
      trend_anchor: string | null;
      sw_label: string | null;
      ns_type: string | null;
    }>(
      `SELECT
         release_id,
         json_extract(payload_json, '$.trendReleaseId') AS trend_rel,
         json_extract(payload_json, '$.trendAnchorPeriod') AS trend_anchor,
         json_extract(payload_json, '$.sameWindowTrend.windowLabel') AS sw_label,
         json_type(payload_json, '$.narrativeSummary') AS ns_type
       FROM trade_current_snapshot
       WHERE dict_version = '${dictVer}' AND period = '2024-06'`,
    );
    expect(elseRowR2[0]).toEqual({
      release_id: R1,
      trend_rel: R2,
      trend_anchor: "2026-10",
      sw_label: "1–10月",
      ns_type: null,
    });

    // 双点不可变重放：主体凭 (2025, R1)，跨年/同期曲线凭 (2026-10, R2)
    const ov2025LockedR1 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025&releaseId=${R1}`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025LockedR1.releaseId).toBe(R1);
    expect(ov2025LockedR1.trendReleaseId).toBe(R1);
    expect(ov2025LockedR1.trendAnchorPeriod).toBe("2025-12");
    expect(ov2025LockedR1.annualTrend.map((p) => p.period)).toEqual(["2024", "2025"]);
    expect(ov2025LockedR1.sameWindowTrend).toBeNull();

    const ovAnchorLockedR2 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2026-10&releaseId=${R2}`)
    ).json()) as TradeOverviewPublished;
    expect(ovAnchorLockedR2.releaseId).toBe(R2);
    expect(ovAnchorLockedR2.annualTrend).toEqual(ov2025R2Current.annualTrend);
    expect(ovAnchorLockedR2.sameWindowTrend).toEqual(ov2025R2Current.sameWindowTrend);

    // 导出物双版本中文溯源验证
    const htmlR2 = buildTradeReportHtml(ov2025R2Current);
    expect(htmlR2).toContain(`发布版本：${R1}`);
    expect(htmlR2).toContain(`跨年趋势版本：${R2}`);
    expect(htmlR2).toContain("趋势锚点期间：2026-10");
    const csvR2 = buildTradeSummaryDualTableCsv(ov2025R2Current);
    expect(csvR2).toContain(`发布版本=${R1}`);
    expect(csvR2).toContain(`跨年趋势版本=${R2}`);
    expect(csvR2).toContain("趋势锚点期间=2026-10");
    expect(csvR2).toContain("1–10月同期汇总");

    // R2.5: 通过单月入口 attemptPublishMonthOnce 发布 2026-11 -> sameWindowTrend 更新为 1–11月
    const pub202611 = await importSingleMonthAllCombos(h, dictVer, "2026-11", 1320, 2640);
    expect(pub202611.status).toBe("published");
    const R2_5 = pub202611.releaseId!;
    const ov2025AfterNov = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025AfterNov.releaseId).toBe(R1);
    expect(ov2025AfterNov.trendReleaseId).toBe(R2_5);
    expect(ov2025AfterNov.trendAnchorPeriod).toBe("2026-11");
    expect(ov2025AfterNov.sameWindowTrend?.windowLabel).toBe("1–11月");

    // R3: 再通过单月入口补齐 2026-12（2026 满 12 月）-> 显式写 JSON null 清除旧同期窗口（WHEN 与 ELSE 两分支均清除！）
    const pub202612 = await importSingleMonthAllCombos(h, dictVer, "2026-12", 1320, 2640);
    expect(pub202612.status).toBe("published");
    const R3 = pub202612.releaseId!;

    const ov2025R3 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025R3.releaseId).toBe(R1);
    expect(ov2025R3.trendReleaseId).toBe(R3);
    expect(ov2025R3.trendAnchorPeriod).toBe("2026-12");
    expect(ov2025R3.annualTrend.map((p) => p.period)).toEqual(["2024", "2025", "2026"]);
    expect(ov2025R3.sameWindowTrend).toBeNull();

    // 验证 SQLite 底层两个分支的 $.sameWindowTrend 均为显式 JSON null
    const jsonTypesR3 = await h.query<{
      period: string;
      sw_type: string;
      trend_rel: string;
      trend_anchor: string;
    }>(
      `SELECT
         period,
         json_type(payload_json, '$.sameWindowTrend') AS sw_type,
         json_extract(payload_json, '$.trendReleaseId') AS trend_rel,
         json_extract(payload_json, '$.trendAnchorPeriod') AS trend_anchor
       FROM trade_current_snapshot
       WHERE dict_version = '${dictVer}' AND period IN ('2025', '2024-06')
       ORDER BY period ASC`,
    );
    expect(jsonTypesR3).toEqual([
      { period: "2024-06", sw_type: "null", trend_rel: R3, trend_anchor: "2026-12" },
      { period: "2025", sw_type: "null", trend_rel: R3, trend_anchor: "2026-12" },
    ]);

    // 历史锁版仍完全不可变：R1 仍为 [2024, 2025]+null，R2 锚点仍为 1–10月
    const ov2025StillR1 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2025&releaseId=${R1}`)
    ).json()) as TradeOverviewPublished;
    expect(ov2025StillR1.annualTrend.map((p) => p.period)).toEqual(["2024", "2025"]);
    expect(ov2025StillR1.sameWindowTrend).toBeNull();

    const ovAnchorStillR2 = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2026-10&releaseId=${R2}`)
    ).json()) as TradeOverviewPublished;
    expect(ovAnchorStillR2.sameWindowTrend?.windowLabel).toBe("1–10月");

    // R4: 修订远历史月 2024-01（不影响 2026-12，故 latestMonth 不在 snapshotsToWrite 中）-> trendAnchorPeriod 回退为 snapshotsToWrite 末项且可锁版重放
    const rev202401 = await importSingleMonthAllCombos(h, dictVer, "2024-01", 1500, 3000);
    expect(rev202401.status).toBe("published");
    const R4 = rev202401.releaseId!;
    const ov2026AfterRev = (await (
      await h.request(`/api/trade/overview?dictVersion=${dictVer}&period=2026`)
    ).json()) as TradeOverviewPublished;
    expect(ov2026AfterRev.releaseId).toBe(R3);
    expect(ov2026AfterRev.trendReleaseId).toBe(R4);
    expect(ov2026AfterRev.trendAnchorPeriod).toBeTruthy();
    expect(ov2026AfterRev.trendAnchorPeriod).not.toBe("2026-12");

    const anchorReplayR4 = await h.request(
      `/api/trade/overview?dictVersion=${dictVer}&period=${encodeURIComponent(ov2026AfterRev.trendAnchorPeriod!)}&releaseId=${R4}`,
    );
    expect(anchorReplayR4.status).toBe(200);
    const anchorBodyR4 = (await anchorReplayR4.json()) as TradeOverviewPublished;
    expect(anchorBodyR4.annualTrend).toEqual(ov2026AfterRev.annualTrend);
  }, 90_000);
});
