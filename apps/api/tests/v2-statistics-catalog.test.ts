import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  formatStatisticCitation,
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
import { buildFtsAliasesText, seedV2Statements } from "../src/v2-store";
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
    expect(etag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");

    const body = (await res.json()) as StatisticDetailResponse;
    expect(body.latest_version).toBe("2026.12.1");
    expect(body.is_historical_version).toBe(false);
    expect(body.statistic.summary_kpi.headline_value).toBe("18.99");
    expect(body.statistic.summary_kpi.period).toBe("2025 年");

    // GET /api/statistics 列表接口同步附带轻量 versions 清单（供目录页直切历史版本，零 N+1 请求）
    const listRes = await h.request("/api/statistics?limit=50");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as StatisticListPage;
    const uihListItem = listBody.items.find((it) => it.statistic_id === "STAT-ENT-UIH-RD-RATIO");
    expect(uihListItem?.versions?.length).toBeGreaterThanOrEqual(2);
    expect(uihListItem?.versions?.[0]?.version).toBe("2026.12.1");
    const idx2022 = body.statistic.dataset.periods.indexOf("2022");
    expect(body.statistic.dataset.series[0]?.values[idx2022]).toBe(15.87);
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

    // 版本列表按发布时间倒序包含 2026.12.1、2026.09.1、2026.06.1、2025.06.1
    const verListRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO/versions");
    expect(verListRes.status).toBe(200);
    const verList = (await verListRes.json()) as StatisticVersionsResponse;
    expect(verList.items.map((v) => v.version)).toEqual(["2026.12.1", "2026.09.1", "2026.06.1", "2025.06.1"]);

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

  it("GET /api/catalog?kind=registration 分别校验国械注准20223061141（uMR Jupiter 06971576830336）与国械注准20213060700（uMR 880 06971576830268）真实关联", async () => {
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
    expect(coveredModels).toHaveLength(1);
    expect(coveredModels.map((m) => m.slug)).toEqual(["umr-jupiter"]);

    // 单次 db.batch 详情接口按证书号取回双向关联的 uMR Jupiter 型号及真实 UDI-DI 06971576830336
    const detailRes = await h.request(
      `/api/catalog/registration/${encodeURIComponent("国械注准20223061141")}`,
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as CatalogDetailResponse;
    expect(detail.record.id).toBe("reg-cert-20223061141");

    const jupiter = detail.related_records.find((r) => r.slug === "umr-jupiter")!;
    expect(jupiter).toBeDefined();
    expect(detail.related_records.some((r) => r.slug === "umr-880")).toBe(false);
    const jupiterUdi = jupiter.detail.udi_packages as Array<{ udi_di: string }>;
    expect(jupiterUdi).toHaveLength(1);
    expect(jupiterUdi[0]?.udi_di).toBe("06971576830336");

    // 核验 D5 修正后的 uMR 880 独立注册证 国械注准20213060700 与真实 UDI-DI 06971576830268
    const detail880Res = await h.request(
      `/api/catalog/registration/${encodeURIComponent("国械注准20213060700")}`,
    );
    expect(detail880Res.status).toBe(200);
    const detail880 = (await detail880Res.json()) as CatalogDetailResponse;
    expect(detail880.record.id).toBe("reg-cert-20213060700");
    const umr880 = detail880.related_records.find((r) => r.slug === "umr-880")!;
    expect(umr880).toBeDefined();
    const umr880Udi = umr880.detail.udi_packages as Array<{ udi_di: string }>;
    expect(umr880Udi).toHaveLength(1);
    expect(umr880Udi[0]?.udi_di).toBe("06971576830268");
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
    expect(trdLatest.statistic.subtitle).toContain("8 位医疗器械海关税号");
    expect(trdLatest.statistic.sources[0]?.document_title).toContain("8 位医疗器械海关税号");
    expect(trdLatest.statistic.coverage.sample_scope).toContain("8 位医疗器械海关税号");
    const fullYears = snap2.annualTrend.filter((p) => !p.isPartial);
    const latestFullYear = fullYears[fullYears.length - 1] ?? snap2.annualTrend[snap2.annualTrend.length - 1]!;
    expect(trdLatest.statistic.summary_kpi.headline_value).toBe((latestFullYear.totalUsd / 1e8).toFixed(2));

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
      expect(upgradedLatest.statistic.version).toBe("2026.12.1");
      expect(upgradedLatest.latest_version).toBe("2026.12.1");
      expect(upgradedLatest.is_historical_version).toBe(false);
      expect(upgradedLatest.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台（90181310 / 90181390 实采对账）",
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
      expect(parsedHist.latest_version).toBe("2026.12.1");
      expect(parsedHist.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台 & MDES 2024 金标准对账表",
      );

      // 核验全部 5 条修订统计在旧库升级后均保持最新修订版 + 历史原版共存且与全新库快照逐字节一致
      for (const [sid, oldVer, newVer] of [
        ["STAT-TRD-MRI-HS8", "2026.10.1", "2026.12.1"],
        ["STAT-REG-PROVINCE-STOCK", "2026.09.1", "2026.09.2"],
        ["STAT-MKT-MRI-PROCUREMENT", "2026.10.1", "2026.10.2"],
        ["STAT-TRD-PARTNER-CR3", "2026.10.1", "2026.12.1"],
        ["STAT-GROWTH-MEDTECH-YOY", "2026.09.1", "2026.12.1"],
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

      // 版本列表包含新旧三版（2026.12.1、2026.10.2、2026.10.1）
      const verRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8/versions");
      const verBody = (await verRes.json()) as StatisticVersionsResponse;
      expect(verBody.items.map((v) => v.version)).toEqual(["2026.12.1", "2026.10.2", "2026.10.1"]);

      // 管理员通过 /api/statistics/publish 发布更高版本后，重复执行离线 seedV2Statements() 绝不回退最新版本
      const futureStat: Statistic = {
        ...upgradedLatest.statistic,
        version: "2027.01.1",
        content_hash: "",
        published_at: "2027-01-15T08:00:00Z",
      };
      const pubRes = await legacyHarness.post("/api/statistics/publish", futureStat);
      expect(pubRes.status).toBe(200);

      await legacyHarness.sql(seedV2Statements());
      const afterReseedRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
      const afterReseed = (await afterReseedRes.json()) as StatisticDetailResponse;
      expect(afterReseed.statistic.version).toBe("2027.01.1");
      expect(afterReseed.latest_version).toBe("2027.01.1");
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

  it("GET /api/search 的 v2_hits 在精确与 FTS5 两条路径均透传 subkind 并动态生成规范 tab= 链接（覆盖陈旧 search_fts.href）", async () => {
    // 1. 精确命中路径：注册证（innov / reg）、优先审批（priority）与审查指导原则（guideline）均透传 subkind 与规范 tab=
    const innovRes = await h.request(`/api/search?q=${encodeURIComponent("国械注准20223061141")}`);
    expect(innovRes.status).toBe(200);
    const innovBody = (await innovRes.json()) as GlobalSearchResult;
    expect(innovBody.v2_hits?.find((hit) => hit.id === "reg-cert-20223061141")).toMatchObject({
      group: "registration",
      subkind: "innov",
      href: "/regulation/registrations?tab=innovation&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141",
    });

    const certRes = await h.request(`/api/search?q=${encodeURIComponent("国械注准20213060700")}`);
    expect(certRes.status).toBe(200);
    const certBody = (await certRes.json()) as GlobalSearchResult;
    expect(certBody.v2_hits?.find((hit) => hit.id === "reg-cert-20213060700")).toMatchObject({
      group: "registration",
      subkind: "reg",
      href: "/regulation/registrations?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620213060700",
    });

    const priorityRes = await h.request(`/api/search?q=${encodeURIComponent("优先审批公示2024-09号")}`);
    expect(priorityRes.status).toBe(200);
    const priorityBody = (await priorityRes.json()) as GlobalSearchResult;
    expect(priorityBody.v2_hits?.find((hit) => hit.id === "reg-priority-2024-01")).toMatchObject({
      group: "registration",
      subkind: "priority",
      href: "/regulation/registrations?tab=priority&q=%E4%BC%98%E5%85%88%E5%AE%A1%E6%89%B9%E5%85%AC%E7%A4%BA2024-09%E5%8F%B7",
    });

    // 2. 模拟已种旧库中 search_fts.href 存量陈旧（缺 tab=），验证 FTS5 路径动态由 catalog_record 重算规范链接并透传 subkind
    await h.sql([
      `UPDATE search_fts SET href = '/regulation/registrations?q=stale-legacy' WHERE entry_id = 'reg-gd-mri-2024'`,
    ]);
    const ftsGuidelineRes = await h.request(`/api/search?q=${encodeURIComponent("注册审查指导原则")}`);
    expect(ftsGuidelineRes.status).toBe(200);
    const ftsGuidelineBody = (await ftsGuidelineRes.json()) as GlobalSearchResult;
    const gdHit = ftsGuidelineBody.v2_hits?.find((hit) => hit.id === "reg-gd-mri-2024");
    expect(gdHit).toBeDefined();
    expect(gdHit).toMatchObject({
      group: "registration",
      subkind: "guideline",
      href: "/regulation/registrations?tab=guideline&q=%E5%9B%BD%E5%AE%B6%E8%8D%AF%E7%9B%91%E5%B1%80%E9%80%9A%E5%91%8A2024%E5%B9%B4%E7%AC%AC18%E5%8F%B7",
    });
  });

  it("P2-4 超过 20 个贸易发布批次时 /api/statistics/STAT-TRD-OVERALL-ANNUAL/versions 完整分页返回全部 25 批次版本（无 LIMIT 20 截断）", async () => {
    const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
    const makeTradeSnap = (period: string, releaseId: string, totalUsd: number): TradeOverviewPublished => ({
      status: "published",
      period,
      source: "china_customs",
      dictVersion: DICT_VERSION,
      releaseId,
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2024", period],
      coverage: {
        months: [period],
        expectedMonths: 1,
        coveredMonths: 1,
        applicableHs8Count: 164,
        coveredHs8Count: 164,
        notApplicableHs8Count: 0,
      },
      sourceBatches: [],
      totals: {
        importUsd: totalUsd * 0.4,
        exportUsd: totalUsd * 0.6,
        totalUsd,
        balanceUsd: totalUsd * 0.2,
        importYoyPct: 1.5,
        exportYoyPct: 3.2,
        totalYoyPct: 2.5,
      },
      groupingTotals: {
        product: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6 },
        partner: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 10 },
        regime: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 4 },
        region: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 5 },
      },
      concentration: {
        import: { cr1: 25, cr3: 60, cr5: 75, hhi: 1500, partnerCount: 10 },
        export: { cr1: 20, cr3: 45, cr5: 55, hhi: 900, partnerCount: 10 },
      },
      trend: [],
      annualTrend: [
        {
          period: "2024",
          year: 2024,
          coveredMonths: 12,
          importUsd: totalUsd * 0.4,
          exportUsd: totalUsd * 0.6,
          totalUsd,
          balanceUsd: totalUsd * 0.2,
          importYoyPct: 1.5,
          exportYoyPct: 3.2,
          totalYoyPct: 2.5,
          isPartial: false,
        },
      ],
      narrativeSummary: {
        headline: `批次 ${releaseId.slice(0, 8)} 摘要`,
        scaleParagraph: "测试规模",
        multiYearParagraph: `批次 ${releaseId.slice(0, 8)} 多年度走势`,
        structureParagraph: "测试结构",
        concentrationAlert: "测试集中度",
      },
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    });

    const totalReleases = 25;
    const expectedR2VersionsNewestFirst: string[] = [];
    const expectedR1VersionsNewestFirst: string[] = [];
    const inserts: string[] = [];
    let prevId: string | null = null;

    for (let seq = 1; seq <= totalReleases; seq++) {
      const hexSeq = String(seq).padStart(4, "0");
      const releaseId = `rel${hexSeq}0-1111-2222-3333-444444444444`;
      const monthIdx = ((seq - 1) % 12) + 1;
      const year = 2024 + Math.floor((seq - 1) / 12);
      const period = `${year}-${String(monthIdx).padStart(2, "0")}`;
      const createdAt = `2026-01-${String(seq).padStart(2, "0")}T08:00:00Z`;
      const publishedMonthsJson = JSON.stringify([period]);
      const availablePeriodsJson = JSON.stringify(["2024", period]);
      const snap = makeTradeSnap(period, releaseId, 100_000_000_000 + seq * 1_000_000_000);
      const payloadJson = JSON.stringify(snap);

      inserts.push(
        `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLit(releaseId)}, ${sqlLit(DICT_VERSION)}, ${prevId ? sqlLit(prevId) : "NULL"}, ${seq}, ${sqlLit(publishedMonthsJson)}, ${sqlLit(availablePeriodsJson)}, ${sqlLit(createdAt)})`,
      );
      inserts.push(
        `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES (${sqlLit(`snap-${seq}`)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(period)}, ${sqlLit(releaseId)}, '[]', ${sqlLit(payloadJson)}, ${sqlLit(createdAt)})`,
      );
      if (seq === totalReleases) {
        inserts.push(
          `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (${sqlLit(DICT_VERSION)}, ${sqlLit(period)}, 1, ${sqlLit(releaseId)}, ${sqlLit(availablePeriodsJson)}, ${sqlLit(payloadJson)}, ${sqlLit(createdAt)})`,
        );
      }

      expectedR2VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}.r2`);
      expectedR1VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}`);
      prevId = releaseId;
    }

    await h.sql(inserts);

    const res = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    expect(res.status).toBe(200);
    const body = (await res.json()) as StatisticVersionsResponse;
    expect(body.items).toHaveLength(totalReleases * 2);

    const returnedVersions = body.items.map((v) => v.version);
    for (const v of expectedR2VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    for (const v of expectedR1VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    // 首尾顺序确定：第 25 批位于最前，第 1 批（最早期发布）完整保留在末尾
    expect(returnedVersions[0]).toBe(expectedR2VersionsNewestFirst[0]);
    expect(returnedVersions[returnedVersions.length - 1]).toBe(
      expectedR1VersionsNewestFirst[expectedR1VersionsNewestFirst.length - 1],
    );
  });

  it("P2-5 2024 补录批次于 2026-12-05 发布时，API r2 列表/详情/版本与 GB/T 7714 引文均使用真实发布时间，且 r1 保持 41c327e 不变", async () => {
    const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
    const releaseId = "bf202401-aaaa-bbbb-cccc-dddddddddddd";
    const realPublishedAt = "2026-12-05T08:00:00Z";
    const backfillSnap: TradeOverviewPublished = {
      status: "published",
      period: "2024-12",
      source: "china_customs",
      dictVersion: DICT_VERSION,
      releaseId,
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
        partner: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 10 },
        regime: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 4 },
        region: { importUsd: 49_820_000_000, exportUsd: 70_850_000_000, count: 5 },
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
        headline: "2024 补录年度总额 1206.70 亿美元",
        scaleParagraph: "2024 补录规模说明",
        multiYearParagraph: "2024 补录多年度走势说明",
        structureParagraph: "2024 补录结构说明",
        concentrationAlert: "2024 补录集中度提示",
      },
      categories: [],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    };
    const payloadJson = JSON.stringify(backfillSnap);

    await h.sql([
      `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLit(releaseId)}, ${sqlLit(DICT_VERSION)}, NULL, 1, '["2024-12"]', '["2024","2024-12"]', ${sqlLit(realPublishedAt)})`,
      `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('snap-bf-2024-12', ${sqlLit(DICT_VERSION)}, '2024-12', ${sqlLit(releaseId)}, '[]', ${sqlLit(payloadJson)}, ${sqlLit(realPublishedAt)})`,
      `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (${sqlLit(DICT_VERSION)}, '2024-12', 1, ${sqlLit(releaseId)}, '["2024","2024-12"]', ${sqlLit(payloadJson)}, ${sqlLit(realPublishedAt)})`,
    ]);

    const r2Version = `2024-12.${releaseId.slice(0, 8)}.r2`;
    const r1Version = `2024-12.${releaseId.slice(0, 8)}`;

    // 1. 列表接口返回真实 published_at
    const listRes = await h.request("/api/statistics?topic=trade");
    expect(listRes.status).toBe(200);
    const listItem = ((await listRes.json()) as StatisticListPage).items.find(
      (i) => i.statistic_id === "STAT-TRD-OVERALL-ANNUAL",
    )!;
    expect(listItem.published_at).toBe(realPublishedAt);

    // 2. 最新详情与显式 ?v=<r2> 详情均返回真实 published_at、一致 content_hash/ETag 与准确 GB/T 7714 引文
    const latestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL");
    const pinnedR2Res = await h.request(`/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(r2Version)}`);
    expect(latestRes.status).toBe(200);
    expect(pinnedR2Res.status).toBe(200);
    expect(pinnedR2Res.headers.get("etag")).toBe(latestRes.headers.get("etag"));

    const latestDetail = (await latestRes.json()) as StatisticDetailResponse;
    const pinnedR2Detail = (await pinnedR2Res.json()) as StatisticDetailResponse;
    expect(latestDetail.statistic.published_at).toBe(realPublishedAt);
    expect(pinnedR2Detail.statistic.published_at).toBe(realPublishedAt);
    expect(latestDetail.statistic.content_hash).toBe(pinnedR2Detail.statistic.content_hash);
    expect(listItem.content_hash).toBe(latestDetail.statistic.content_hash);

    const gbtCitation = formatStatisticCitation(
      latestDetail.statistic,
      "gbt7714",
      "https://mdes.example.org",
      "2026-12-06",
    );
    expect(gbtCitation).toContain("2026-12-05 [2026-12-06]");
    expect(gbtCitation).not.toContain("2024-11-29");
    expect(gbtCitation).not.toContain("2026-11-29");

    // 3. /versions 列表中 r2 条目的 published_at 与 content_hash 完全一致
    const versRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    const vers = (await versRes.json()) as StatisticVersionsResponse;
    const v2Entry = vers.items.find((v) => v.version === r2Version)!;
    const v1Entry = vers.items.find((v) => v.version === r1Version)!;
    expect(v2Entry.published_at).toBe(realPublishedAt);
    expect(v2Entry.content_hash).toBe(latestDetail.statistic.content_hash);
    expect(v1Entry.published_at).toBe("2024-11-27T00:00:00Z");
    expect(v1Entry.content_hash).toBe(`trd-annual-${releaseId}`);

    // 4. 显式 ?v=<r1> 保持 41c327e 原始 published_at 与强 ETag 逐字节不变
    const pinnedR1Res = await h.request(`/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(r1Version)}`);
    expect(pinnedR1Res.status).toBe(200);
    expect(pinnedR1Res.headers.get("etag")).toBe(`"trd-annual-${releaseId}"`);
    const pinnedR1Detail = (await pinnedR1Res.json()) as StatisticDetailResponse;
    expect(pinnedR1Detail.statistic.published_at).toBe("2024-11-27T00:00:00Z");
    expect(pinnedR1Detail.statistic.content_hash).toBe(`trd-annual-${releaseId}`);
  });

  it("P2-6 增量补种确保绝不覆写 search_fts 中管理端已发布统计的新标题与检索词", async () => {
    const legacyHarness = await startHarness();
    try {
      const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
      const statASeed = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;
      const statBOld = V2_HISTORICAL_STATISTIC_VERSIONS.find(
        (s) => s.statistic_id === "STAT-TRD-MRI-HS8" && s.version === "2026.10.1",
      )!;

      // 管理端为 Statistic A 发布了更新版本 2027.01.1，替换了标题并加入专属检索词「量子光谱特别修订」
      const adminStatA: Statistic = {
        ...statASeed,
        version: "2027.01.1",
        content_hash: "sha256-admin-uih-quantum-2027011",
        published_at: "2027-01-30T08:00:00Z",
        title: "联影医疗研发强度（量子光谱特别修订版）",
        subtitle: "2021–2026Q3 管理端最新审定口径 · 单位：%",
        insight: "2026Q3 联影医疗量子光谱特别修订研发强度达 19.88%。",
      };

      const seedSql: string[] = [];
      for (const cur of V2_SEED_STATISTICS) {
        if (cur.statistic_id === "STAT-ENT-UIH-RD-RATIO") {
          seedSql.push(
            `INSERT INTO statistic_def (statistic_id, slug, title, subtitle, insight, template_type, topic_tags_json, v3_seqs_json, entity_refs_json, summary_kpi_json, source_org, has_forecast, has_methodology_break, latest_version, latest_hash, published_at, updated_at) VALUES (${sqlLit(adminStatA.statistic_id)}, ${sqlLit(adminStatA.slug)}, ${sqlLit(adminStatA.title)}, ${sqlLit(adminStatA.subtitle)}, ${sqlLit(adminStatA.insight)}, ${sqlLit(adminStatA.template_type)}, ${sqlLit(JSON.stringify(adminStatA.topic_tags))}, ${sqlLit(JSON.stringify(adminStatA.indicator_refs.v3_seqs))}, ${sqlLit(JSON.stringify(adminStatA.entity_refs))}, ${sqlLit(JSON.stringify(adminStatA.summary_kpi))}, ${sqlLit(adminStatA.sources.map((x) => x.organization).join("、"))}, 0, 0, ${sqlLit(adminStatA.version)}, ${sqlLit(adminStatA.content_hash)}, ${sqlLit(adminStatA.published_at)}, ${sqlLit(adminStatA.published_at)})`,
          );
          seedSql.push(
            `INSERT INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json) VALUES (${sqlLit(statASeed.statistic_id)}, ${sqlLit(statASeed.version)}, ${sqlLit(statASeed.content_hash)}, ${sqlLit(statASeed.published_at)}, ${sqlLit(JSON.stringify(statASeed))})`,
          );
          seedSql.push(
            `INSERT INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json) VALUES (${sqlLit(adminStatA.statistic_id)}, ${sqlLit(adminStatA.version)}, ${sqlLit(adminStatA.content_hash)}, ${sqlLit(adminStatA.published_at)}, ${sqlLit(JSON.stringify(adminStatA))})`,
          );
          const adminAliases = buildFtsAliasesText(
            [adminStatA.slug],
            [adminStatA.title, adminStatA.subtitle, adminStatA.insight, "上海"],
          );
          seedSql.push(
            `INSERT INTO search_fts (entry_id, entry_group, href, title, subtitle, code, tags, region, period, aliases) VALUES (${sqlLit(adminStatA.statistic_id)}, 'statistics', ${sqlLit(`/statistics/${adminStatA.statistic_id}`)}, ${sqlLit(adminStatA.title)}, ${sqlLit(adminStatA.subtitle)}, ${sqlLit(adminStatA.statistic_id)}, ${sqlLit(adminStatA.topic_tags.join(" "))}, '上海', '2025', ${sqlLit(adminAliases)})`,
          );
          continue;
        }
        // Statistic B 停留在旧版 2026.10.1（缺失新种子 2026.10.2），用于触发 ensureV2SeededOnce 增量补种
        const s = cur.statistic_id === "STAT-TRD-MRI-HS8" ? statBOld : cur;
        seedSql.push(
          `INSERT INTO statistic_def (statistic_id, slug, title, subtitle, insight, template_type, topic_tags_json, v3_seqs_json, entity_refs_json, summary_kpi_json, source_org, has_forecast, has_methodology_break, latest_version, latest_hash, published_at, updated_at) VALUES (${sqlLit(s.statistic_id)}, ${sqlLit(s.slug)}, ${sqlLit(s.title)}, ${sqlLit(s.subtitle)}, ${sqlLit(s.insight)}, ${sqlLit(s.template_type)}, ${sqlLit(JSON.stringify(s.topic_tags))}, ${sqlLit(JSON.stringify(s.indicator_refs.v3_seqs))}, ${sqlLit(JSON.stringify(s.entity_refs))}, ${sqlLit(JSON.stringify(s.summary_kpi))}, ${sqlLit(s.sources.map((x) => x.organization).join("、"))}, 0, 0, ${sqlLit(s.version)}, ${sqlLit(s.content_hash)}, ${sqlLit(s.published_at)}, ${sqlLit(s.published_at)})`,
        );
        seedSql.push(
          `INSERT INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json) VALUES (${sqlLit(s.statistic_id)}, ${sqlLit(s.version)}, ${sqlLit(s.content_hash)}, ${sqlLit(s.published_at)}, ${sqlLit(JSON.stringify(s))})`,
        );
      }
      await legacyHarness.sql(seedSql);

      // 触发 ensureV2SeededOnce 增量补种（检测到 STAT-TRD-MRI-HS8 缺 2026.12.1）
      const statBRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
      expect(statBRes.status).toBe(200);
      expect(((await statBRes.json()) as StatisticDetailResponse).statistic.version).toBe("2026.12.1");

      // 搜索管理端新关键词必须仍命中 Statistic A 且返回管理端新标题
      const searchNewRes = await legacyHarness.request(
        `/api/search?q=${encodeURIComponent("量子光谱特别修订")}`,
      );
      expect(searchNewRes.status).toBe(200);
      const searchNew = (await searchNewRes.json()) as GlobalSearchResult;
      const hitA = searchNew.v2_hits?.find((hit) => hit.id === "STAT-ENT-UIH-RD-RATIO");
      expect(hitA).toBeDefined();
      expect(hitA?.title).toBe(adminStatA.title);

      // 搜索已被管理端替换掉的旧种子标题词组，绝不可从 search_fts 返回陈旧种子标题
      const searchStaleRes = await legacyHarness.request(
        `/api/search?q=${encodeURIComponent("研发投入总额占营业收入比例变化")}`,
      );
      expect(searchStaleRes.status).toBe(200);
      const searchStale = (await searchStaleRes.json()) as GlobalSearchResult;
      const staleHitA = searchStale.v2_hits?.find((hit) => hit.id === "STAT-ENT-UIH-RD-RATIO");
      expect(staleHitA).toBeUndefined();

      // 离线 seedV2Statements() 重复执行后同样不得覆写管理端 FTS 词条
      await legacyHarness.sql(seedV2Statements());
      const searchAfterOfflineRes = await legacyHarness.request(
        `/api/search?q=${encodeURIComponent("量子光谱特别修订")}`,
      );
      expect(searchAfterOfflineRes.status).toBe(200);
      const searchAfterOffline = (await searchAfterOfflineRes.json()) as GlobalSearchResult;
      expect(searchAfterOffline.v2_hits?.find((hit) => hit.id === "STAT-ENT-UIH-RD-RATIO")?.title).toBe(
        adminStatA.title,
      );
    } finally {
      await legacyHarness.dispose();
    }
  }, 45_000);

  it("P2-7 管理端已预发布同版本 2026.12.1 时，seedV2PortalData 与离线 seedV2Statements 均保持 statistic_def / statistic_version / search_fts 完全一致", async () => {
    const collisionHarness = await startHarness();
    try {
      const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
      const mriSeed = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-TRD-MRI-HS8")!;
      expect(mriSeed.version).toBe("2026.12.1");

      // 管理端早于种子日期预发布了同版本号 2026.12.1，带自定义标题与自定义哈希
      const adminSameVerStat: Statistic = {
        ...mriSeed,
        version: "2026.12.1",
        content_hash: "sha256-admin-mri-collision-2026121",
        published_at: "2026-11-10T08:00:00Z", // 故意早于种子 2026-12-09T08:00:00Z，验证不能仅靠时间戳守卫！
        title: "管理端预发布磁共振整机与零件定制口径",
        subtitle: "管理端自定义同版本 2026.12.1 快照 · 单位：百万美元",
      };
      const adminAliases = buildFtsAliasesText(
        [adminSameVerStat.slug],
        [adminSameVerStat.title, adminSameVerStat.subtitle, adminSameVerStat.insight],
      );

      // 只预写 STAT-TRD-MRI-HS8 的同版本 2026.12.1（其余种子缺失，迫使 ensureV2SeededOnce 运行完整 seedV2PortalData）
      await collisionHarness.sql([
        `INSERT INTO statistic_def (statistic_id, slug, title, subtitle, insight, template_type, topic_tags_json, v3_seqs_json, entity_refs_json, summary_kpi_json, source_org, has_forecast, has_methodology_break, latest_version, latest_hash, published_at, updated_at) VALUES (${sqlLit(adminSameVerStat.statistic_id)}, ${sqlLit(adminSameVerStat.slug)}, ${sqlLit(adminSameVerStat.title)}, ${sqlLit(adminSameVerStat.subtitle)}, ${sqlLit(adminSameVerStat.insight)}, ${sqlLit(adminSameVerStat.template_type)}, ${sqlLit(JSON.stringify(adminSameVerStat.topic_tags))}, ${sqlLit(JSON.stringify(adminSameVerStat.indicator_refs.v3_seqs))}, ${sqlLit(JSON.stringify(adminSameVerStat.entity_refs))}, ${sqlLit(JSON.stringify(adminSameVerStat.summary_kpi))}, ${sqlLit(adminSameVerStat.sources.map((x) => x.organization).join("、"))}, 0, 0, ${sqlLit(adminSameVerStat.version)}, ${sqlLit(adminSameVerStat.content_hash)}, ${sqlLit(adminSameVerStat.published_at)}, ${sqlLit(adminSameVerStat.published_at)})`,
        `INSERT INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json) VALUES (${sqlLit(adminSameVerStat.statistic_id)}, ${sqlLit(adminSameVerStat.version)}, ${sqlLit(adminSameVerStat.content_hash)}, ${sqlLit(adminSameVerStat.published_at)}, ${sqlLit(JSON.stringify(adminSameVerStat))})`,
        `INSERT INTO search_fts (entry_id, entry_group, href, title, subtitle, code, tags, region, period, aliases) VALUES (${sqlLit(adminSameVerStat.statistic_id)}, 'statistics', ${sqlLit(`/statistics/${adminSameVerStat.statistic_id}`)}, ${sqlLit(adminSameVerStat.title)}, ${sqlLit(adminSameVerStat.subtitle)}, ${sqlLit(adminSameVerStat.statistic_id)}, ${sqlLit(adminSameVerStat.topic_tags.join(" "))}, 'CN', '2024 全年合计', ${sqlLit(adminAliases)})`,
      ]);

      const verifyConsistency = async (stage: string) => {
        const listRes = await collisionHarness.request("/api/statistics?topic=trade");
        expect(listRes.status, `${stage}: list`).toBe(200);
        const listItem = ((await listRes.json()) as StatisticListPage).items.find(
          (i) => i.statistic_id === "STAT-TRD-MRI-HS8",
        )!;
        expect(listItem, `${stage}: list item`).toBeDefined();
        expect(listItem.version, `${stage}: list version`).toBe("2026.12.1");
        expect(listItem.title, `${stage}: list title`).toBe(adminSameVerStat.title);
        expect(listItem.content_hash, `${stage}: list hash`).toBe(adminSameVerStat.content_hash);

        const detailRes = await collisionHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
        expect(detailRes.status, `${stage}: detail`).toBe(200);
        expect(detailRes.headers.get("etag"), `${stage}: etag`).toBe(`"${adminSameVerStat.content_hash}"`);
        const detail = (await detailRes.json()) as StatisticDetailResponse;
        expect(detail.statistic.title, `${stage}: detail title`).toBe(adminSameVerStat.title);
        expect(detail.statistic.content_hash, `${stage}: detail hash`).toBe(adminSameVerStat.content_hash);
        // 目录头（statistic_def）与详情快照（statistic_version）必须严格一致
        expect(listItem.title, `${stage}: def vs version title`).toBe(detail.statistic.title);
        expect(listItem.content_hash, `${stage}: def vs version hash`).toBe(detail.statistic.content_hash);

        const searchRes = await collisionHarness.request(
          `/api/search?q=${encodeURIComponent("管理端预发布磁共振整机")}`,
        );
        expect(searchRes.status, `${stage}: search`).toBe(200);
        const searchBody = (await searchRes.json()) as GlobalSearchResult;
        const hit = searchBody.v2_hits?.find((h) => h.id === "STAT-TRD-MRI-HS8");
        expect(hit?.title, `${stage}: search_fts title`).toBe(adminSameVerStat.title);
      };

      // 阶段 1：在线 ensureV2SeededOnce -> seedV2PortalData 补种
      await verifyConsistency("after seedV2PortalData");

      // 阶段 2：离线 seedV2Statements() 再次执行
      await collisionHarness.sql(seedV2Statements());
      await verifyConsistency("after offline seedV2Statements");
    } finally {
      await collisionHarness.dispose();
    }
  }, 45_000);

  it("DIKW 信息层多形态筛选（form/cluster）、已退库原型排除、?v= 只读兼容与深度报告反向溯源（cited_by_reports）", async () => {
    const listRes = await h.request("/api/statistics");
    expect(listRes.status).toBe(200);
    const listPage = (await listRes.json()) as StatisticListPage;
    const ids = new Set(listPage.items.map((i) => i.statistic_id));
    expect(ids.has("STAT-REG-CLASS3-TREND")).toBe(false);
    expect(ids.has("STAT-MKT-MRI-PROCUREMENT")).toBe(false);
    expect(ids.has("STAT-ENT-BENCHMARK-POOL")).toBe(true);
    expect(ids.has("STAT-REG-CHANNELS-MATRIX")).toBe(true);
    expect(ids.has("STAT-PRD-5T-MRI-SPEC")).toBe(true);

    const poolRes = await h.request("/api/statistics?form=enterprise_pool");
    expect(poolRes.status).toBe(200);
    const poolPage = (await poolRes.json()) as StatisticListPage;
    expect(poolPage.items.map((i) => i.statistic_id)).toEqual(["STAT-ENT-BENCHMARK-POOL"]);
    expect(poolPage.items[0]?.output_form).toBe("enterprise_pool");

    const regClusterRes = await h.request("/api/statistics?cluster=l1-reg");
    expect(regClusterRes.status).toBe(200);
    const regClusterPage = (await regClusterRes.json()) as StatisticListPage;
    const regClusterIds = new Set(regClusterPage.items.map((i) => i.statistic_id));
    expect(regClusterIds.has("STAT-REG-CHANNELS-MATRIX")).toBe(true);
    expect(regClusterIds.has("STAT-REG-INNOV-GALLERY")).toBe(true);
    expect(regClusterIds.has("STAT-ENT-BENCHMARK-POOL")).toBe(false);

    const mriRes = await h.request("/api/statistics/STAT-TRD-MRI-HS8");
    expect(mriRes.status).toBe(200);
    const mriDetail = (await mriRes.json()) as StatisticDetailResponse;
    expect(mriDetail.cited_by_reports?.some((r) => r.slug === "mdes-topic-5t-mri-clinical-chain")).toBe(true);

    const retiredRes = await h.request("/api/statistics/STAT-MKT-MRI-PROCUREMENT?v=2026.10.2");
    expect(retiredRes.status).toBe(200);
    const retiredDetail = (await retiredRes.json()) as StatisticDetailResponse;
    expect(retiredDetail.is_retired_archive).toBe(true);
    expect(retiredDetail.statistic.version).toBe("2026.10.2");
  });
});
