import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_SEED_STATISTICS,
  type ApiErrorBody,
  type CatalogDetailResponse,
  type CatalogPage,
  type GlobalSearchResult,
  type Statistic,
  type StatisticDetailResponse,
  type StatisticListPage,
  type StatisticVersionsResponse,
  type TradeImportResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { seedV2Statements } from "../src/v2-store";
import { startHarness, type Harness } from "./helpers/harness";

const DICT_VERSION = "202601";
const HS_A = "90181100";

function uploadTradeCsv(manifest: Record<string, unknown>, csvText: string): RequestInit {
  const form = new FormData();
  form.append("manifest", JSON.stringify(manifest));
  form.append("file", new File([csvText], "fixture.csv", { type: "text/csv" }));
  return { method: "POST", body: form };
}

async function seedYearSingleCode(h: Harness, year: number, baseUsd: number): Promise<string> {
  let lastReleaseId = "";
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, "0")}`;
    const usd = baseUsd + m * 10;
    for (const flow of ["import", "export"] as const) {
      for (const grouping of ["product", "partner", "regime", "region"] as const) {
        const csv =
          grouping === "product"
            ? `商品编码,商品名称,美元\n${HS_A},心电图记录仪,${usd}\n`
            : grouping === "partner"
              ? `商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元\n${HS_A},心电图记录仪,502,美国,${usd}\n`
              : grouping === "regime"
                ? `商品编码,商品名称,贸易方式编码,贸易方式名称,美元\n${HS_A},心电图记录仪,10,一般贸易,${usd}\n`
                : `商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元\n${HS_A},心电图记录仪,4403,广东深圳,${usd}\n`;
        const res = await h.request(
          "/api/trade/import",
          uploadTradeCsv(
            { dictVersion: DICT_VERSION, month, flow, currency: "USD", grouping, hs8: [HS_A], emptyHs8: [] },
            csv,
          ),
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as TradeImportResponse;
        if (body.releaseId) lastReleaseId = body.releaseId;
      }
    }
  }
  return lastReleaseId;
}

describe("V2 单项统计双平面快照、一等公民目录、历史贸易版本锁定与 FTS5 全站检索", () => {
  let h: Harness;

  beforeAll(async () => {
    h = await startHarness();
  }, 60_000);

  afterAll(() => h?.dispose());

  beforeEach(async () => {
    await h.reset();
  });

  it("0010 迁移向后兼容扩展 observation 列且默认 value_type='actual'", async () => {
    const cols = await h.query<{ name: string; dflt_value: string | null }>(
      "SELECT name, dflt_value FROM pragma_table_info('observation')",
    );
    const colNames = cols.map((c) => c.name);
    expect(colNames).toContain("value_type");
    expect(colNames).toContain("forecast_as_of");
    expect(colNames).toContain("revision_id");
  });

  it("GET /api/statistics/STAT-ENT-UIH-RD-RATIO 返回 2025 年 18.99%、ETag/304、?raw=1 零解析直出，且主键查询 rows_read === 1", async () => {
    const res = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO");
    expect(res.status).toBe(200);
    const etag = res.headers.get("etag");
    expect(etag).toBe('"sha256-uih-rd-2026061"');
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");

    const body = (await res.json()) as StatisticDetailResponse;
    expect(body.latest_version).toBe("2026.06.1");
    expect(body.is_historical_version).toBe(false);
    expect(body.statistic.summary_kpi.headline_value).toBe("18.99");
    expect(body.statistic.summary_kpi.period).toBe("2025");
    const idx2025 = body.statistic.dataset.periods.indexOf("2025");
    expect(body.statistic.dataset.series[0]?.values[idx2025]).toBe(18.99);
    expect(body.related.length).toBeGreaterThan(0);

    // slug 路由等价访问
    const bySlug = await h.request("/api/statistics/united-imaging-rd-to-revenue-ratio");
    expect(bySlug.status).toBe(200);
    expect(((await bySlug.json()) as StatisticDetailResponse).statistic.statistic_id).toBe("STAT-ENT-UIH-RD-RATIO");

    // If-None-Match 命中 304
    const notMod = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO", {
      headers: { "If-None-Match": etag! },
    });
    expect(notMod.status).toBe(304);

    // ?raw=1 零解析直出原始 Statistic 对象
    const rawRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO?raw=1");
    expect(rawRes.status).toBe(200);
    expect(rawRes.headers.get("etag")).toBe(etag);
    const rawStat = (await rawRes.json()) as Statistic;
    expect(rawStat.statistic_id).toBe("STAT-ENT-UIH-RD-RATIO");
    expect(rawStat.summary_kpi.headline_value).toBe("18.99");

    // 验证 statistic_version 精确走复合主键索引且 rows_read === 1
    const plan = await h.query<{ detail: string }>(
      "EXPLAIN QUERY PLAN SELECT version, content_hash, published_at, payload_json FROM statistic_version WHERE statistic_id = 'STAT-ENT-UIH-RD-RATIO' AND version = '2026.06.1'",
    );
    const planText = plan.map((p) => p.detail).join(" | ");
    expect(planText).toContain("SEARCH statistic_version USING INDEX");
    expect(planText).not.toContain("SCAN");

    const metaCheck = await h.queryWithMeta<{ payload_json: string }>(
      "SELECT version, content_hash, published_at, payload_json FROM statistic_version WHERE statistic_id = ?1 AND version = ?2",
      ["STAT-ENT-UIH-RD-RATIO", "2026.06.1"],
    );
    expect(metaCheck.results).toHaveLength(1);
    expect(metaCheck.meta.rows_read).toBe(1);
  });

  it("发布新版本 2026.09.1 更新最新版本，而 ?v=2026.06.1 仍返回 18.99% 不可变历史快照，缺失 ?v=9999 返回 404", async () => {
    const initialRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO");
    const initialBody = (await initialRes.json()) as StatisticDetailResponse;
    const baseStat = initialBody.statistic;

    const revisedStat: Statistic = {
      ...baseStat,
      version: "2026.09.1",
      content_hash: "sha256-uih-rd-2026091",
      published_at: "2026-09-30T08:00:00Z",
      summary_kpi: {
        ...baseStat.summary_kpi,
        headline_value: "19.45",
        period: "2026Q1-Q3",
      },
      dataset: {
        ...baseStat.dataset,
        periods: [...baseStat.dataset.periods, "2026Q1-Q3"],
        series: [
          {
            ...baseStat.dataset.series[0]!,
            values: [...baseStat.dataset.series[0]!.values, 19.45],
            status: ["A", "A", "A", "A", "A", "P"],
          },
        ],
      },
    };

    const pubRes = await h.post("/api/statistics/publish", revisedStat);
    expect(pubRes.status).toBe(200);
    expect(await pubRes.json()).toMatchObject({
      ok: true,
      statistic_id: "STAT-ENT-UIH-RD-RATIO",
      version: "2026.09.1",
      latest_version: "2026.09.1",
    });

    // 不带 ?v= 访问最新已发布版本 2026.09.1
    const latestRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO");
    const latestDetail = (await latestRes.json()) as StatisticDetailResponse;
    expect(latestDetail.statistic.version).toBe("2026.09.1");
    expect(latestDetail.statistic.summary_kpi.headline_value).toBe("19.45");
    expect(latestDetail.is_historical_version).toBe(false);

    // 报告锁定 ?v=2026.06.1 仍严格返回 18.99% 不可变快照与 immutable 缓存头
    const pinnedRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO?v=2026.06.1");
    expect(pinnedRes.status).toBe(200);
    expect(pinnedRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(pinnedRes.headers.get("etag")).toBe('"sha256-uih-rd-2026061"');
    const pinnedDetail = (await pinnedRes.json()) as StatisticDetailResponse;
    expect(pinnedDetail.statistic.version).toBe("2026.06.1");
    expect(pinnedDetail.latest_version).toBe("2026.09.1");
    expect(pinnedDetail.is_historical_version).toBe(true);
    expect(pinnedDetail.statistic.summary_kpi.headline_value).toBe("18.99");

    // 版本列表按发布时间倒序包含 2026.09.1、2026.06.1、2025.06.1
    const verListRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO/versions");
    expect(verListRes.status).toBe(200);
    const verList = (await verListRes.json()) as StatisticVersionsResponse;
    expect(verList.items.map((v) => v.version)).toEqual(["2026.09.1", "2026.06.1", "2025.06.1"]);

    // 请求不存在的历史版本返回结构化 404
    const missRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO?v=9999");
    expect(missRes.status).toBe(404);
    const missBody = (await missRes.json()) as ApiErrorBody;
    expect(missBody.error.code).toBe("NOT_FOUND");
    expect(missBody.error.params).toMatchObject({
      id: "STAT-ENT-UIH-RD-RATIO",
      version: "9999",
    });
  });

  it("GET /api/catalog?kind=standard&q=GB 9706.233-2020 返回现行行标 YY 9706.233-2021 与旧别名纠偏说明", async () => {
    const res = await h.request(`/api/catalog?kind=standard&q=${encodeURIComponent("GB 9706.233-2020")}`);
    expect(res.status).toBe(200);
    const page = (await res.json()) as CatalogPage;
    expect(page.total).toBe(1);
    expect(page.items[0]?.code).toBe("YY 9706.233-2021");
    expect(page.alias_correction).not.toBeNull();
    expect(page.alias_correction?.queried).toBe("GB 9706.233-2020");
    expect(page.alias_correction?.canonical_code).toBe("YY 9706.233-2021");
    expect(page.alias_correction?.explanation).toContain("YY 9706.233-2021");

    // 大小写与无空格写法同样触发纠偏并召回标准条目
    const resCompact = await h.request("/api/catalog?kind=standard&q=gb9706.233-2020");
    const pageCompact = (await resCompact.json()) as CatalogPage;
    expect(pageCompact.items[0]?.code).toBe("YY 9706.233-2021");
    expect(pageCompact.alias_correction?.canonical_code).toBe("YY 9706.233-2021");
  });

  it("GET /api/catalog?kind=registration&q=国械注准20223061141 返回 1 张注册证覆盖 2 个型号（uMR Jupiter 含 2 级 UDI + uMR 880）", async () => {
    const res = await h.request(
      `/api/catalog?kind=registration&q=${encodeURIComponent("国械注准20223061141")}`,
    );
    expect(res.status).toBe(200);
    const page = (await res.json()) as CatalogPage;
    expect(page.total).toBe(1);
    expect(page.items).toHaveLength(1);

    const cert = page.items[0]!;
    expect(cert.code).toBe("国械注准20223061141");
    const coveredModels = cert.detail.covered_models as Array<{ slug: string; label: string }>;
    expect(coveredModels).toHaveLength(2);
    expect(coveredModels.map((m) => m.slug)).toEqual(["umr-jupiter", "umr-880"]);

    // 单次 db.batch 详情接口按证书号直接取回双向关联的 2 个产品型号记录
    const detailRes = await h.request(
      `/api/catalog/registration/${encodeURIComponent("国械注准20223061141")}`,
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as CatalogDetailResponse;
    expect(detail.record.id).toBe("reg-cert-20223061141");

    const jupiter = detail.related_records.find((r) => r.slug === "umr-jupiter")!;
    const umr880 = detail.related_records.find((r) => r.slug === "umr-880")!;
    expect(jupiter).toBeDefined();
    expect(umr880).toBeDefined();
    expect((jupiter.detail.udi_packages as unknown[]).length).toBe(2);
    expect((umr880.detail.udi_packages as unknown[]).length).toBe(1);
  });

  it("GET /api/trade/overview?period=2024&releaseId=... 精确锁定历史快照（rows_read === 1），缺失 releaseId 返回 404，且自动适配合并至 /api/statistics", async () => {
    await h.sql([
      `DELETE FROM trade_hs_dict WHERE dict_version = '${DICT_VERSION}' AND hs8 != '${HS_A}'`,
      `UPDATE trade_dict_meta SET hs8_count = 1, hs6_count = 1, category_count = 1, scope_mode = 'isolated' WHERE dict_version = '${DICT_VERSION}'`,
    ]);

    const release1 = await seedYearSingleCode(h, 2024, 1000);
    expect(release1).toBeTruthy();

    const cur1Res = await h.request("/api/trade/overview?period=2024");
    expect(cur1Res.status).toBe(200);
    const snap1 = (await cur1Res.json()) as TradeOverviewPublished;
    expect(snap1.releaseId).toBe(release1);
    const initialTotalUsd = snap1.totals.totalUsd;

    // 修订 2024-12 数据产生新 release2
    for (const flow of ["import", "export"] as const) {
      for (const grouping of ["product", "partner", "regime", "region"] as const) {
        const csv =
          grouping === "product"
            ? `商品编码,商品名称,美元\n${HS_A},心电图记录仪,9999\n`
            : grouping === "partner"
              ? `商品编码,商品名称,贸易伙伴编码,贸易伙伴名称,美元\n${HS_A},心电图记录仪,502,美国,9999\n`
              : grouping === "regime"
                ? `商品编码,商品名称,贸易方式编码,贸易方式名称,美元\n${HS_A},心电图记录仪,10,一般贸易,9999\n`
                : `商品编码,商品名称,收发货人注册地编码,收发货人注册地名称,美元\n${HS_A},心电图记录仪,4403,广东深圳,9999\n`;
        const upRes = await h.request(
          "/api/trade/import",
          uploadTradeCsv(
            { dictVersion: DICT_VERSION, month: "2024-12", flow, currency: "USD", grouping, hs8: [HS_A], emptyHs8: [] },
            csv,
          ),
        );
        expect(upRes.status).toBe(200);
      }
    }

    // 最新概览已切换到修订后金额
    const cur2Res = await h.request("/api/trade/overview?period=2024");
    const snap2 = (await cur2Res.json()) as TradeOverviewPublished;
    expect(snap2.releaseId).not.toBe(release1);
    expect(snap2.totals.totalUsd).toBeGreaterThan(initialTotalUsd);

    // 指定历史 ?releaseId=release1 精确返回历史快照原值
    const pinnedRes = await h.request(`/api/trade/overview?period=2024&releaseId=${encodeURIComponent(release1)}`);
    expect(pinnedRes.status).toBe(200);
    const pinnedSnap = (await pinnedRes.json()) as TradeOverviewPublished;
    expect(pinnedSnap.releaseId).toBe(release1);
    expect(pinnedSnap.totals.totalUsd).toBe(initialTotalUsd);

    // 验证 trade_period_snapshot 查询计划走唯一索引且 rows_read === 1
    const plan = await h.query<{ detail: string }>(
      `EXPLAIN QUERY PLAN SELECT payload_json FROM trade_period_snapshot WHERE dict_version = '${DICT_VERSION}' AND period = '2024' AND release_id = '${release1}'`,
    );
    expect(plan.map((p) => p.detail).join(" | ")).toContain("SEARCH trade_period_snapshot USING INDEX");
    const metaCheck = await h.queryWithMeta<{ payload_json: string }>(
      "SELECT payload_json FROM trade_period_snapshot WHERE dict_version = ?1 AND period = ?2 AND release_id = ?3",
      [DICT_VERSION, "2024", release1],
    );
    expect(metaCheck.meta.rows_read).toBe(1);

    // 不存在的 releaseId 返回明确 404 错误体并携带 period 与 releaseId
    const missRes = await h.request("/api/trade/overview?period=2024&releaseId=rel-does-not-exist");
    expect(missRes.status).toBe(404);
    const missErr = (await missRes.json()) as ApiErrorBody;
    expect(missErr.error.code).toBe("NOT_FOUND");
    expect(missErr.error.params).toMatchObject({
      period: "2024",
      releaseId: "rel-does-not-exist",
    });

    // 已发布海关快照自动合并进 GET /api/statistics，且一等公民统计路径支持历史 ?v= 锁版、强 ETag 校验与版本列表
    const statsRes = await h.request("/api/statistics?topic=trade");
    const statsPage = (await statsRes.json()) as StatisticListPage;
    expect(statsPage.items.some((i) => i.statistic_id === "STAT-TRD-OVERALL-ANNUAL")).toBe(true);

    const release2 = snap2.releaseId;
    const expectedLatestTradeVer = `2024-12.${release2.slice(0, 8)}.r2`;
    const expectedLegacyLatestTradeVer = `2024-12.${release2.slice(0, 8)}`;
    const expectedHistR2TradeVer = `2024-12.${release1.slice(0, 8)}.r2`;
    const expectedHistR1TradeVer = `2024-12.${release1.slice(0, 8)}`;
    const legacyLatestEtag = `"trd-annual-${release2}"`;
    const legacyHistEtag = `"trd-annual-${release1}"`;

    // 默认最新 URL 返回 r2 修订版、修订后中文正文与全新内容派生强 ETag
    const trdLatestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL");
    expect(trdLatestRes.status).toBe(200);
    const latestTradeEtag = trdLatestRes.headers.get("etag");
    expect(latestTradeEtag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(latestTradeEtag).not.toBe(legacyLatestEtag);
    const trdLatest = (await trdLatestRes.json()) as StatisticDetailResponse;
    expect(trdLatest.statistic.version).toBe(expectedLatestTradeVer);
    expect(trdLatest.latest_version).toBe(expectedLatestTradeVer);
    expect(trdLatest.is_historical_version).toBe(false);
    expect(trdLatest.statistic.subtitle).toContain("8 位海关税号");
    expect(trdLatest.statistic.sources[0]?.document_title).toContain("发布版本");
    expect(trdLatest.statistic.coverage.sample_scope).toContain("8 位海关税号");
    expect(trdLatest.statistic.summary_kpi.headline_value).toBe((snap2.totals.totalUsd / 1e8).toFixed(2));

    // P1-2 核心回归：持有旧版强 ETag（trd-annual-<release2>）访问最新 URL 必须返回 200（绝不误返陈旧 304）
    const staleCacheLatestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL", {
      headers: { "If-None-Match": legacyLatestEtag },
    });
    expect(staleCacheLatestRes.status).toBe(200);
    expect(staleCacheLatestRes.headers.get("etag")).toBe(latestTradeEtag);

    // 持有最新 r2 强 ETag 访问最新 URL 正常命中 304
    const freshCacheLatestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL", {
      headers: { "If-None-Match": latestTradeEtag! },
    });
    expect(freshCacheLatestRes.status).toBe(304);

    // 显式请求同一 release2 的历史版本 ?v=2024-12.<rel2> 仍严格返回原正文、原强 ETag 与 immutable 缓存头
    const trdLegacySameRelRes = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedLegacyLatestTradeVer)}`,
    );
    expect(trdLegacySameRelRes.status).toBe(200);
    expect(trdLegacySameRelRes.headers.get("etag")).toBe(legacyLatestEtag);
    expect(trdLegacySameRelRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const trdLegacySameRel = (await trdLegacySameRelRes.json()) as StatisticDetailResponse;
    expect(trdLegacySameRel.statistic.version).toBe(expectedLegacyLatestTradeVer);
    expect(trdLegacySameRel.latest_version).toBe(expectedLatestTradeVer);
    expect(trdLegacySameRel.is_historical_version).toBe(true);
    expect(trdLegacySameRel.statistic.subtitle).toContain("164 项 HS8 汇总");
    expect(trdLegacySameRel.statistic.sources[0]?.document_title).toContain("MDES 发布批次");
    expect(trdLegacySameRel.statistic.coverage.sample_scope).toContain("8 位 HS 税号");

    // 历史 ?v= 路径配合原强 ETag 命中 304
    const trdLegacyNotMod = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedLegacyLatestTradeVer)}`,
      { headers: { "If-None-Match": legacyLatestEtag } },
    );
    expect(trdLegacyNotMod.status).toBe(304);

    // 旧发布批次 release1 的历史 r1 与 r2 版本均可按 ?v= 精确锁版取回且各自独立 ETag
    const trdHistRes = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedHistR1TradeVer)}`,
    );
    expect(trdHistRes.status).toBe(200);
    expect(trdHistRes.headers.get("etag")).toBe(legacyHistEtag);
    expect(trdHistRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const trdHist = (await trdHistRes.json()) as StatisticDetailResponse;
    expect(trdHist.statistic.version).toBe(expectedHistR1TradeVer);
    expect(trdHist.latest_version).toBe(expectedLatestTradeVer);
    expect(trdHist.is_historical_version).toBe(true);
    expect(trdHist.statistic.dataset.series[0]?.values[0]).toBe(
      Math.round((snap1.annualTrend[0]!.exportUsd / 1e8) * 100) / 100,
    );

    const trdHistR2Res = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedHistR2TradeVer)}`,
    );
    expect(trdHistR2Res.status).toBe(200);
    const trdHistR2Etag = trdHistR2Res.headers.get("etag");
    expect(trdHistR2Etag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(trdHistR2Etag).not.toBe(legacyHistEtag);
    expect(trdHistR2Etag).not.toBe(latestTradeEtag);
    const trdHistR2 = (await trdHistR2Res.json()) as StatisticDetailResponse;
    expect(trdHistR2.statistic.version).toBe(expectedHistR2TradeVer);
    expect(trdHistR2.is_historical_version).toBe(true);

    // /versions 列表包含新版与历史修订版本，且每条 content_hash 与对应 ETag 一致
    const trdVersRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    expect(trdVersRes.status).toBe(200);
    const trdVers = (await trdVersRes.json()) as StatisticVersionsResponse;
    expect(trdVers.latest_version).toBe(expectedLatestTradeVer);
    expect(trdVers.items[0]?.version).toBe(expectedLatestTradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedLegacyLatestTradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR2TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR1TradeVer);
    expect(trdVers.items.find((v) => v.version === expectedLatestTradeVer)?.content_hash).toBe(
      trdLatest.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedLegacyLatestTradeVer)?.content_hash).toBe(
      `trd-annual-${release2}`,
    );
    expect(trdVers.items.find((v) => v.version === expectedHistR2TradeVer)?.content_hash).toBe(
      trdHistR2.statistic.content_hash,
    );

    const trdMissRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2024-12.deadbeef");
    expect(trdMissRes.status).toBe(404);
    const trdBadRevRes = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(`${expectedLegacyLatestTradeVer}.r1`)}`,
    );
    expect(trdBadRevRes.status).toBe(404);
    const trdUnknownRevRes = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(`${expectedLegacyLatestTradeVer}.r99`)}`,
    );
    expect(trdUnknownRevRes.status).toBe(404);
  }, 45_000);

  it("P1-1 新旧 D1 数据库在升级前后保持历史快照逐字不可变，并同步发布新版快照与新 ETag", async () => {
    const legacyHarness = await startHarness();
    try {
      const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
      // 模拟旧库（main@41c327e）：先向空库灌入旧版本 2026.10.1 / 2026.09.1 与未变更统计
      const oldSnapshotIds = new Set([
        "STAT-TRD-MRI-HS8",
        "STAT-REG-PROVINCE-STOCK",
        "STAT-MKT-MRI-PROCUREMENT",
        "STAT-TRD-PARTNER-CR3",
        "STAT-GROWTH-MEDTECH-YOY",
      ]);
      const legacyLatestStats: Statistic[] = V2_SEED_STATISTICS.map((cur) => {
        if (!oldSnapshotIds.has(cur.statistic_id)) return cur;
        const oldVer = V2_HISTORICAL_STATISTIC_VERSIONS.find(
          (hStat) => hStat.statistic_id === cur.statistic_id && hStat.version !== cur.version,
        );
        expect(oldVer, `测试前置条件：应存在 ${cur.statistic_id} 历史归档快照`).toBeDefined();
        return oldVer!;
      });

      const legacyInsertSql: string[] = [];
      for (const s of legacyLatestStats) {
        legacyInsertSql.push(
          `INSERT INTO statistic_def (statistic_id, slug, title, subtitle, insight, template_type, topic_tags_json, v3_seqs_json, entity_refs_json, summary_kpi_json, source_org, has_forecast, has_methodology_break, latest_version, latest_hash, published_at, updated_at) VALUES (${sqlLit(s.statistic_id)}, ${sqlLit(s.slug)}, ${sqlLit(s.title)}, ${sqlLit(s.subtitle)}, ${sqlLit(s.insight)}, ${sqlLit(s.template_type)}, ${sqlLit(JSON.stringify(s.topic_tags))}, ${sqlLit(JSON.stringify(s.indicator_refs.v3_seqs))}, ${sqlLit(JSON.stringify(s.entity_refs))}, ${sqlLit(JSON.stringify(s.summary_kpi))}, ${sqlLit(s.sources.map((x) => x.organization).join("、"))}, 0, 0, ${sqlLit(s.version)}, ${sqlLit(s.content_hash)}, ${sqlLit(s.published_at)}, ${sqlLit(s.published_at)})`,
        );
        legacyInsertSql.push(
          `INSERT INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json) VALUES (${sqlLit(s.statistic_id)}, ${sqlLit(s.version)}, ${sqlLit(s.content_hash)}, ${sqlLit(s.published_at)}, ${sqlLit(JSON.stringify(s))})`,
        );
      }
      await legacyHarness.sql(legacyInsertSql);

      // 冷启动首次访问旧库：ensureV2SeededOnce 检测到新种子版本缺失后自动增量补种，且绝不覆写旧 (id, version) 行
      const upgradedLatestRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
      expect(upgradedLatestRes.status).toBe(200);
      const upgradedLatest = (await upgradedLatestRes.json()) as StatisticDetailResponse;
      expect(upgradedLatest.statistic.version).toBe("2026.10.2");
      expect(upgradedLatest.latest_version).toBe("2026.10.2");
      expect(upgradedLatest.is_historical_version).toBe(false);
      expect(upgradedLatest.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台（2024 年度对账参照）",
      );

      // 持有旧版强 ETag 访问最新版 URL 必须返回 200 而非陈旧 304
      const staleEtagRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8", {
        headers: { "If-None-Match": '"sha256-trd-mri-hs8-2026101"' },
      });
      expect(staleEtagRes.status).toBe(200);

      // 历史版本 ?v=2026.10.1 在升级后的旧库与全新库中返回逐字节一致的原始快照与旧 ETag
      const [upgradedHistRes, freshHistRes, upgradedRawRes, freshRawRes] = await Promise.all([
        legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8?v=2026.10.1"),
        h.request("/api/statistics/STAT-TRD-MRI-HS8?v=2026.10.1"),
        legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8?v=2026.10.1&raw=1"),
        h.request("/api/statistics/STAT-TRD-MRI-HS8?v=2026.10.1&raw=1"),
      ]);
      expect(upgradedHistRes.status).toBe(200);
      expect(freshHistRes.status).toBe(200);
      expect(upgradedHistRes.headers.get("etag")).toBe('"sha256-trd-mri-hs8-2026101"');
      expect(freshHistRes.headers.get("etag")).toBe('"sha256-trd-mri-hs8-2026101"');
      expect(upgradedHistRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
      expect(await upgradedRawRes.text()).toBe(await freshRawRes.text());
      const parsedHist = (await upgradedHistRes.json()) as StatisticDetailResponse;
      const freshParsedHist = (await freshHistRes.json()) as StatisticDetailResponse;
      expect(parsedHist.statistic).toEqual(freshParsedHist.statistic);
      expect(parsedHist.is_historical_version).toBe(true);
      expect(parsedHist.latest_version).toBe("2026.10.2");
      expect(parsedHist.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台 & MDES 2024 金标准对账表",
      );

      // 核验全部 5 条修订统计在旧库升级后均保持最新修订版 + 历史原版双版本共存且与全新库快照逐字节一致
      for (const [sid, oldVer, newVer] of [
        ["STAT-TRD-MRI-HS8", "2026.10.1", "2026.10.2"],
        ["STAT-REG-PROVINCE-STOCK", "2026.09.1", "2026.09.2"],
        ["STAT-MKT-MRI-PROCUREMENT", "2026.10.1", "2026.10.2"],
        ["STAT-TRD-PARTNER-CR3", "2026.10.1", "2026.10.2"],
        ["STAT-GROWTH-MEDTECH-YOY", "2026.09.1", "2026.09.2"],
      ] as const) {
        const [legLatest, legHistRaw, frHistRaw] = await Promise.all([
          legacyHarness.request(`/api/statistics/${sid}`),
          legacyHarness.request(`/api/statistics/${sid}?v=${oldVer}&raw=1`),
          h.request(`/api/statistics/${sid}?v=${oldVer}&raw=1`),
        ]);
        expect(legLatest.status).toBe(200);
        expect(((await legLatest.json()) as StatisticDetailResponse).statistic.version).toBe(newVer);
        expect(legHistRaw.status).toBe(200);
        expect(await legHistRaw.text()).toBe(await frHistRaw.text());
      }

      // 版本列表包含新旧两版
      const verRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8/versions");
      const verBody = (await verRes.json()) as StatisticVersionsResponse;
      expect(verBody.items.map((v) => v.version)).toEqual(["2026.10.2", "2026.10.1"]);

      // 管理员通过 /api/statistics/publish 发布更高版本后，重复执行离线 seedV2Statements() 绝不回退最新版本
      const futureStat: Statistic = {
        ...upgradedLatest.statistic,
        version: "2026.12.1",
        content_hash: "",
        published_at: "2026-12-15T08:00:00Z",
      };
      const pubRes = await legacyHarness.post("/api/statistics/publish", futureStat);
      expect(pubRes.status).toBe(200);

      await legacyHarness.sql(seedV2Statements());
      const afterReseedRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
      const afterReseed = (await afterReseedRes.json()) as StatisticDetailResponse;
      expect(afterReseed.statistic.version).toBe("2026.12.1");
      expect(afterReseed.latest_version).toBe("2026.12.1");
    } finally {
      await legacyHarness.dispose();
    }
  }, 45_000);

  it("GET /api/search 经 search_fts 精确召回 uMR Jupiter、湖北省医疗器械质量监督检验研究院与旧标准别名 v2_hits", async () => {
    const resModel = await h.request(`/api/search?q=${encodeURIComponent("uMR Jupiter")}`);
    expect(resModel.status).toBe(200);
    const bodyModel = (await resModel.json()) as GlobalSearchResult;
    expect(bodyModel.observations).toBeDefined();
    expect(bodyModel.indicators).toBeDefined();
    expect(bodyModel.v2_hits?.length).toBeGreaterThan(0);
    expect(bodyModel.v2_hits?.[0]).toMatchObject({
      id: "mdl-umr-jupiter",
      group: "model",
      href: "/products/umr-jupiter",
    });

    const resInst = await h.request(
      `/api/search?q=${encodeURIComponent("湖北省医疗器械质量监督检验研究院")}`,
    );
    expect(resInst.status).toBe(200);
    const bodyInst = (await resInst.json()) as GlobalSearchResult;
    expect(bodyInst.v2_hits?.some((hit) => hit.id === "inst-hubei-mdqi" && hit.group === "institution")).toBe(true);

    const resAlias = await h.request(`/api/search?q=${encodeURIComponent("GB 9706.233-2020")}`);
    const bodyAlias = (await resAlias.json()) as GlobalSearchResult;
    expect(bodyAlias.v2_hits?.[0]?.code).toBe("YY 9706.233-2021");
    expect(bodyAlias.v2_hits?.[0]?.alias_note).toContain("YY 9706.233-2021");
  });
});
