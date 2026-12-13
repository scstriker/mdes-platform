import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  computeSourceDocSha256,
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
    expect(body.latest_version).toBe("2026.12.3");
    expect(body.is_historical_version).toBe(false);
    expect(body.statistic.summary_kpi.headline_value).toBe("18.99");
    expect(body.statistic.summary_kpi.period).toBe("2025 年");

    // GET /api/statistics 列表接口同步附带轻量 versions 清单（供目录页直切历史版本，零 N+1 请求）
    const listRes = await h.request("/api/statistics?limit=50");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as StatisticListPage;
    const uihListItem = listBody.items.find((it) => it.statistic_id === "STAT-ENT-UIH-RD-RATIO");
    expect(uihListItem?.versions?.length).toBeGreaterThanOrEqual(3);
    expect(uihListItem?.versions?.[0]?.version).toBe("2026.12.3");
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

    // 版本列表按发布时间倒序包含 2026.12.3、2026.12.1、2026.09.1、2026.06.1、2025.06.1
    const verListRes = await h.request("/api/statistics/STAT-ENT-UIH-RD-RATIO/versions");
    expect(verListRes.status).toBe(200);
    const verList = (await verListRes.json()) as StatisticVersionsResponse;
    expect(verList.items.map((v) => v.version)).toEqual([
      "2026.12.3",
      "2026.12.1",
      "2026.09.1",
      "2026.06.1",
      "2025.06.1",
    ]);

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
    const expectedLatestTradeVer = `2024-12.${release2.slice(0, 8)}.r4`;
    const expectedLatestR3TradeVer = `2024-12.${release2.slice(0, 8)}.r3`;
    const expectedLatestR2TradeVer = `2024-12.${release2.slice(0, 8)}.r2`;
    const expectedLegacyLatestTradeVer = `2024-12.${release2.slice(0, 8)}`;
    const expectedHistR4TradeVer = `2024-12.${release1.slice(0, 8)}.r4`;
    const expectedHistR3TradeVer = `2024-12.${release1.slice(0, 8)}.r3`;
    const expectedHistR2TradeVer = `2024-12.${release1.slice(0, 8)}.r2`;
    const expectedHistR1TradeVer = `2024-12.${release1.slice(0, 8)}`;
    const legacyLatestEtag = `"trd-annual-${release2}"`;
    const legacyHistEtag = `"trd-annual-${release1}"`;

    // 默认最新 URL 返回 r4 四序列精简短标题版与全新内容派生强 ETag
    const trdLatestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL");
    expect(trdLatestRes.status).toBe(200);
    const latestTradeEtag = trdLatestRes.headers.get("etag");
    expect(latestTradeEtag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(latestTradeEtag).not.toBe(legacyLatestEtag);
    const trdLatest = (await trdLatestRes.json()) as StatisticDetailResponse;
    expect(trdLatest.statistic.version).toBe(expectedLatestTradeVer);
    expect(trdLatest.latest_version).toBe(expectedLatestTradeVer);
    expect(trdLatest.is_historical_version).toBe(false);
    expect(trdLatest.statistic.dataset.series).toHaveLength(4);
    expect(trdLatest.statistic.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(trdLatest.statistic.subtitle).toBe("");
    expect(trdLatest.statistic.sources[0]?.document_title).toContain("8 位医疗器械海关税号");
    expect(trdLatest.statistic.coverage.sample_scope).toContain("8 位医疗器械海关税号");
    const fullYears = snap2.annualTrend.filter((p) => !p.isPartial);
    const latestFullYear = fullYears[fullYears.length - 1] ?? snap2.annualTrend[snap2.annualTrend.length - 1]!;
    expect(trdLatest.statistic.summary_kpi.headline_value).toBe((latestFullYear.totalUsd / 1e8).toFixed(2));

    // 同一 release2 的 r3 历史版仍可逐字节精确回放（四序列长标题+副标题版，独立 ETag 与 immutable 强缓存）
    const trdLatestR3Res = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedLatestR3TradeVer)}`,
    );
    expect(trdLatestR3Res.status).toBe(200);
    expect(trdLatestR3Res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const trdLatestR3Etag = trdLatestR3Res.headers.get("etag");
    expect(trdLatestR3Etag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(trdLatestR3Etag).not.toBe(latestTradeEtag);
    expect(trdLatestR3Etag).not.toBe(legacyLatestEtag);
    const trdLatestR3 = (await trdLatestR3Res.json()) as StatisticDetailResponse;
    expect(trdLatestR3.statistic.version).toBe(expectedLatestR3TradeVer);
    expect(trdLatestR3.latest_version).toBe(expectedLatestTradeVer);
    expect(trdLatestR3.is_historical_version).toBe(true);
    expect(trdLatestR3.statistic.dataset.series).toHaveLength(4);
    expect(trdLatestR3.statistic.title).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(trdLatestR3.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");

    // 同一 release2 的 r2 历史版仍可精确回放（双序列中文修订版，独立 ETag）
    const trdLatestR2Res = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedLatestR2TradeVer)}`,
    );
    expect(trdLatestR2Res.status).toBe(200);
    const trdLatestR2Etag = trdLatestR2Res.headers.get("etag");
    expect(trdLatestR2Etag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(trdLatestR2Etag).not.toBe(latestTradeEtag);
    expect(trdLatestR2Etag).not.toBe(legacyLatestEtag);
    const trdLatestR2 = (await trdLatestR2Res.json()) as StatisticDetailResponse;
    expect(trdLatestR2.statistic.version).toBe(expectedLatestR2TradeVer);
    expect(trdLatestR2.latest_version).toBe(expectedLatestTradeVer);
    expect(trdLatestR2.is_historical_version).toBe(true);
    expect(trdLatestR2.statistic.dataset.series).toHaveLength(2);
    expect(trdLatestR2.statistic.subtitle).toContain("8 位海关税号汇总");

    // P1-2 核心回归：持有旧版强 ETag（trd-annual-<release2>）访问最新 URL 必须返回 200（绝不误返陈旧 304）
    const staleCacheLatestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL", {
      headers: { "If-None-Match": legacyLatestEtag },
    });
    expect(staleCacheLatestRes.status).toBe(200);
    expect(staleCacheLatestRes.headers.get("etag")).toBe(latestTradeEtag);

    // 持有最新 r3 强 ETag 访问最新 URL 正常命中 304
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

    // 旧发布批次 release1 的历史 r1、r2、r3 版本均可按 ?v= 精确锁版取回且各自独立 ETag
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

    const trdHistR3Res = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedHistR3TradeVer)}`,
    );
    expect(trdHistR3Res.status).toBe(200);
    const trdHistR3 = (await trdHistR3Res.json()) as StatisticDetailResponse;
    expect(trdHistR3.statistic.version).toBe(expectedHistR3TradeVer);
    expect(trdHistR3.is_historical_version).toBe(true);
    expect(trdHistR3.statistic.dataset.series).toHaveLength(4);
    expect(trdHistR3.statistic.title).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(trdHistR3.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");

    const trdHistR4Res = await h.request(
      `/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(expectedHistR4TradeVer)}`,
    );
    expect(trdHistR4Res.status).toBe(200);
    const trdHistR4 = (await trdHistR4Res.json()) as StatisticDetailResponse;
    expect(trdHistR4.statistic.version).toBe(expectedHistR4TradeVer);
    expect(trdHistR4.is_historical_version).toBe(true);
    expect(trdHistR4.statistic.dataset.series).toHaveLength(4);
    expect(trdHistR4.statistic.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(trdHistR4.statistic.subtitle).toBe("");
    expect(trdHistR4.statistic.content_hash).not.toBe(trdHistR3.statistic.content_hash);

    // /versions 列表包含 r4 / r3 / r2 / r1 全部修订版本，且每条 content_hash 与对应 ETag 一致
    const trdVersRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    expect(trdVersRes.status).toBe(200);
    const trdVers = (await trdVersRes.json()) as StatisticVersionsResponse;
    expect(trdVers.latest_version).toBe(expectedLatestTradeVer);
    expect(trdVers.items[0]?.version).toBe(expectedLatestTradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedLatestR3TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedLatestR2TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedLegacyLatestTradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR4TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR3TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR2TradeVer);
    expect(trdVers.items.map((v) => v.version)).toContain(expectedHistR1TradeVer);
    expect(trdVers.items.find((v) => v.version === expectedLatestTradeVer)?.content_hash).toBe(
      trdLatest.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedLatestR3TradeVer)?.content_hash).toBe(
      trdLatestR3.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedLatestR2TradeVer)?.content_hash).toBe(
      trdLatestR2.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedLegacyLatestTradeVer)?.content_hash).toBe(
      `trd-annual-${release2}`,
    );
    expect(trdVers.items.find((v) => v.version === expectedHistR4TradeVer)?.content_hash).toBe(
      trdHistR4.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedHistR3TradeVer)?.content_hash).toBe(
      trdHistR3.statistic.content_hash,
    );
    expect(trdVers.items.find((v) => v.version === expectedHistR2TradeVer)?.content_hash).toBe(
      trdHistR2.statistic.content_hash,
    );

    // 非 MRI 单税号（90181100）入库绝不覆盖 STAT-TRD-MRI-HS8 静态种子基线
    const mriBaselineRes = await h.request("/api/statistics/STAT-TRD-MRI-HS8");
    expect(mriBaselineRes.status).toBe(200);
    const mriBaseline = (await mriBaselineRes.json()) as StatisticDetailResponse;
    expect(mriBaseline.statistic.version).toBe("2026.12.3");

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
      expect(upgradedLatest.statistic.version).toBe("2026.12.3");
      expect(upgradedLatest.latest_version).toBe("2026.12.3");
      expect(upgradedLatest.is_historical_version).toBe(false);
      expect(upgradedLatest.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台（税号 90181310 / 90181390）",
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
      expect(parsedHist.latest_version).toBe("2026.12.3");
      expect(parsedHist.statistic.sources[0]?.document_title).toBe(
        "中国海关统计数据在线查询平台 & MDES 2024 金标准对账表",
      );

      // 核验全部 5 条修订统计在旧库升级后均保持最新修订版 + 历史原版共存且与全新库快照逐字节一致
      for (const [sid, oldVer, newVer] of [
        ["STAT-TRD-MRI-HS8", "2026.10.1", "2026.12.3"],
        ["STAT-REG-PROVINCE-STOCK", "2026.09.1", "2026.09.2"],
        ["STAT-MKT-MRI-PROCUREMENT", "2026.10.1", "2026.10.2"],
        ["STAT-TRD-PARTNER-CR3", "2026.10.1", "2026.12.3"],
        ["STAT-GROWTH-MEDTECH-YOY", "2026.09.1", "2026.12.3"],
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

      // 版本列表包含新旧四版（2026.12.3、2026.12.1、2026.10.2、2026.10.1）
      const verRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8/versions");
      const verBody = (await verRes.json()) as StatisticVersionsResponse;
      expect(verBody.items.map((v) => v.version)).toEqual(["2026.12.3", "2026.12.1", "2026.10.2", "2026.10.1"]);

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
    const expectedR4VersionsNewestFirst: string[] = [];
    const expectedR3VersionsNewestFirst: string[] = [];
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

      expectedR4VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}.r4`);
      expectedR3VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}.r3`);
      expectedR2VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}.r2`);
      expectedR1VersionsNewestFirst.unshift(`${period}.${releaseId.slice(0, 8)}`);
      prevId = releaseId;
    }

    await h.sql(inserts);

    const res = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    expect(res.status).toBe(200);
    const body = (await res.json()) as StatisticVersionsResponse;
    expect(body.items).toHaveLength(totalReleases * 4);

    const returnedVersions = body.items.map((v) => v.version);
    for (const v of expectedR4VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    for (const v of expectedR3VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    for (const v of expectedR2VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    for (const v of expectedR1VersionsNewestFirst) {
      expect(returnedVersions).toContain(v);
    }
    // 首尾顺序确定：第 25 批 r4 位于最前，第 1 批（最早期发布）r1 完整保留在末尾
    expect(returnedVersions[0]).toBe(expectedR4VersionsNewestFirst[0]);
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

    const r4Version = `2024-12.${releaseId.slice(0, 8)}.r4`;
    const r3Version = `2024-12.${releaseId.slice(0, 8)}.r3`;
    const r2Version = `2024-12.${releaseId.slice(0, 8)}.r2`;
    const r1Version = `2024-12.${releaseId.slice(0, 8)}`;

    // 1. 列表接口返回真实 published_at 与 r4 最新版
    const listRes = await h.request("/api/statistics?topic=trade");
    expect(listRes.status).toBe(200);
    const listItem = ((await listRes.json()) as StatisticListPage).items.find(
      (i) => i.statistic_id === "STAT-TRD-OVERALL-ANNUAL",
    )!;
    expect(listItem.version).toBe(r4Version);
    expect(listItem.published_at).toBe(realPublishedAt);

    // 2. 最新详情与显式 ?v=<r4>/<r3>/<r2> 详情均返回真实 published_at、一致 content_hash/ETag 与准确 GB/T 7714 引文
    const latestRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL");
    const pinnedR4Res = await h.request(`/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(r4Version)}`);
    const pinnedR3Res = await h.request(`/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(r3Version)}`);
    const pinnedR2Res = await h.request(`/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=${encodeURIComponent(r2Version)}`);
    expect(latestRes.status).toBe(200);
    expect(pinnedR4Res.status).toBe(200);
    expect(pinnedR3Res.status).toBe(200);
    expect(pinnedR2Res.status).toBe(200);
    expect(pinnedR4Res.headers.get("etag")).toBe(latestRes.headers.get("etag"));
    expect(pinnedR3Res.headers.get("etag")).not.toBe(latestRes.headers.get("etag"));
    expect(pinnedR2Res.headers.get("etag")).not.toBe(latestRes.headers.get("etag"));

    const latestDetail = (await latestRes.json()) as StatisticDetailResponse;
    const pinnedR4Detail = (await pinnedR4Res.json()) as StatisticDetailResponse;
    const pinnedR3Detail = (await pinnedR3Res.json()) as StatisticDetailResponse;
    const pinnedR2Detail = (await pinnedR2Res.json()) as StatisticDetailResponse;
    expect(latestDetail.statistic.published_at).toBe(realPublishedAt);
    expect(pinnedR4Detail.statistic.published_at).toBe(realPublishedAt);
    expect(pinnedR3Detail.statistic.published_at).toBe(realPublishedAt);
    expect(pinnedR2Detail.statistic.published_at).toBe(realPublishedAt);
    expect(latestDetail.statistic.content_hash).toBe(pinnedR4Detail.statistic.content_hash);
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

    // 3. /versions 列表中 r4 / r3 / r2 / r1 条目的 published_at 与 content_hash 完全一致
    const versRes = await h.request("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    const vers = (await versRes.json()) as StatisticVersionsResponse;
    const v4Entry = vers.items.find((v) => v.version === r4Version)!;
    const v3Entry = vers.items.find((v) => v.version === r3Version)!;
    const v2Entry = vers.items.find((v) => v.version === r2Version)!;
    const v1Entry = vers.items.find((v) => v.version === r1Version)!;
    expect(v4Entry.published_at).toBe(realPublishedAt);
    expect(v4Entry.content_hash).toBe(latestDetail.statistic.content_hash);
    expect(v3Entry.published_at).toBe(realPublishedAt);
    expect(v3Entry.content_hash).toBe(pinnedR3Detail.statistic.content_hash);
    expect(v2Entry.published_at).toBe(realPublishedAt);
    expect(v2Entry.content_hash).toBe(pinnedR2Detail.statistic.content_hash);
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

      // 触发 ensureV2SeededOnce 增量补种（检测到 STAT-TRD-MRI-HS8 缺 2026.12.3）
      const statBRes = await legacyHarness.request("/api/statistics/STAT-TRD-MRI-HS8");
      expect(statBRes.status).toBe(200);
      expect(((await statBRes.json()) as StatisticDetailResponse).statistic.version).toBe("2026.12.3");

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

  it("P2-7 管理端已预发布同版本 2026.12.3 时，seedV2PortalData 与离线 seedV2Statements 均保持 statistic_def / statistic_version / search_fts 完全一致", async () => {
    const collisionHarness = await startHarness();
    try {
      const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
      const mriSeed = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-TRD-MRI-HS8")!;
      expect(mriSeed.version).toBe("2026.12.3");

      // 管理端早于种子日期预发布了同版本号 2026.12.3，带自定义标题与自定义哈希
      const adminSameVerStat: Statistic = {
        ...mriSeed,
        version: "2026.12.3",
        content_hash: "sha256-admin-mri-collision-2026123",
        published_at: "2026-11-10T08:00:00Z", // 故意早于种子 2026-12-12T20:00:00Z，验证不能仅靠时间戳守卫！
        title: "管理端预发布磁共振整机与零件定制口径",
        subtitle: "管理端自定义同版本 2026.12.3 快照 · 单位：百万美元",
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
        expect(listItem.version, `${stage}: list version`).toBe("2026.12.3");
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

    // 离线 seedV2Statements 单条 SQL 严格控制在 D1 100 KB 上限以内
    const maxSeedStmtBytes = Math.max(...seedV2Statements().map((s) => Buffer.byteLength(s, "utf8")));
    expect(maxSeedStmtBytes).toBeLessThan(65_000);

    // 活跃总库（23 静态/派生种子 + 2 海关实时派生；无海关快照时列表返回 23 项，包含新增 4 项 2026.12.2 统计报表）
    for (const newId of [
      "STAT-REG-2025-INNOV-SPECTRUM",
      "STAT-REG-2025-STANDARDS-SYSTEM",
      "STAT-TRD-2025-TRADE-BARRIERS",
      "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
    ]) {
      expect(ids.has(newId), `活跃统计列表应包含新增成果 ${newId}`).toBe(true);
    }

    // 深度报告反向溯源：仅暴露两篇公开年度旗舰报告（@2026.12.3），屏蔽退居归档的旧专题报告草稿
    const stdRes = await h.request("/api/statistics/STAT-REG-2025-STANDARDS-SYSTEM");
    expect(stdRes.status).toBe(200);
    const stdDetail = (await stdRes.json()) as StatisticDetailResponse;
    expect(stdDetail.statistic.version).toBe("2026.12.3");
    expect(stdDetail.statistic.title).toBe("现行医疗器械标准构成与年度新发");
    expect(stdDetail.statistic.subtitle).toBe("");
    expect(stdDetail.cited_by_reports).toEqual([
      expect.objectContaining({
        slug: "mdes-2025-medical-device-registration-report",
        pinned_version: "2026.12.3",
      }),
    ]);

    const barrierRes = await h.request("/api/statistics/STAT-TRD-2025-TRADE-BARRIERS");
    expect(barrierRes.status).toBe(200);
    const barrierDetail = (await barrierRes.json()) as StatisticDetailResponse;
    expect(barrierDetail.statistic.version).toBe("2026.12.3");
    expect(barrierDetail.cited_by_reports).toEqual([
      expect.objectContaining({
        slug: "mdes-2025-medical-device-trade-report",
        pinned_version: "2026.12.3",
      }),
    ]);

    // 原 11 项 ?v=2026.12.1 与全部已上线 ?v=2026.12.2 历史快照均冻结保留，支持 200 不可变无损回放
    const histOverview121Res = await h.request("/api/statistics/STAT-REG-2025-NMPA-OVERVIEW?v=2026.12.1");
    expect(histOverview121Res.status).toBe(200);
    expect(histOverview121Res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const histOverview121 = (await histOverview121Res.json()) as StatisticDetailResponse;
    expect(histOverview121.statistic.version).toBe("2026.12.1");
    expect(histOverview121.latest_version).toBe("2026.12.3");
    expect(histOverview121.is_historical_version).toBe(true);

    for (const hist122Id of [
      "STAT-REG-2025-NMPA-OVERVIEW",
      "STAT-REG-2025-STANDARDS-SYSTEM",
      "STAT-TRD-2025-TRADE-BARRIERS",
      "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
      "STAT-REG-CHANNELS-MATRIX",
      "STAT-ENT-BENCHMARK-POOL",
    ]) {
      const hist122Res = await h.request(`/api/statistics/${hist122Id}?v=2026.12.2`);
      expect(hist122Res.status, `${hist122Id}?v=2026.12.2 应 200 无损回放`).toBe(200);
      expect(hist122Res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
      const hist122 = (await hist122Res.json()) as StatisticDetailResponse;
      expect(hist122.statistic.version).toBe("2026.12.2");
      expect(hist122.latest_version).toBe("2026.12.3");
      expect(hist122.is_historical_version).toBe(true);
    }

    const mriRes = await h.request("/api/statistics/STAT-TRD-MRI-HS8");
    expect(mriRes.status).toBe(200);
    const mriDetail = (await mriRes.json()) as StatisticDetailResponse;
    expect(mriDetail.cited_by_reports ?? []).toEqual([]);

    const retiredRes = await h.request("/api/statistics/STAT-MKT-MRI-PROCUREMENT?v=2026.10.2");
    expect(retiredRes.status).toBe(200);
    const retiredDetail = (await retiredRes.json()) as StatisticDetailResponse;
    expect(retiredDetail.is_retired_archive).toBe(true);
    expect(retiredDetail.statistic.version).toBe("2026.10.2");
  });

  it("PR #9 任务1: 月报/CR3/出口YoY/MRI 分流历史回放与版本枚举（无不存在的 r1/r2）+ MRI 税号 trade_fact 实时派生", async () => {
    const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
    const rel1 = "aa112233-1111-2222-3333-444444444444";
    const rel2 = "bb445566-1111-2222-3333-444444444444";
    const created1 = "2026-12-10T01:00:00Z";
    const created2 = "2026-12-10T02:00:00Z";

    const months1 = [
      ...Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, "0")}`),
      "2025-01",
    ];
    const months2 = [...months1, "2025-02"];

    const makeRichSnap = (
      period: string,
      releaseId: string,
      totalUsd: number,
      cr3Pct: number,
      exportYoy2024: number,
    ): TradeOverviewPublished => ({
      status: "published",
      period,
      source: "china_customs",
      dictVersion: DICT_VERSION,
      releaseId,
      units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
      availablePeriods: ["2024", "2025-YTD-01", period],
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
        importYoyPct: 2.1,
        exportYoyPct: 4.5,
        totalYoyPct: 3.4,
      },
      groupingTotals: {
        product: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6 },
        partner: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 10 },
        regime: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 4 },
        region: { importUsd: totalUsd * 0.4, exportUsd: totalUsd * 0.6, count: 5 },
      },
      concentration: {
        import: { cr1: 30, cr3: cr3Pct, cr5: 78, hhi: 1700, partnerCount: 20 },
        export: { cr1: 22, cr3: 45, cr5: 56, hhi: 950, partnerCount: 30 },
      },
      trend: [],
      annualTrend: [
        {
          period: "2022",
          year: 2022,
          coveredMonths: 12,
          importUsd: 40_000_000_000,
          exportUsd: 60_000_000_000,
          totalUsd: 100_000_000_000,
          balanceUsd: 20_000_000_000,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
          isPartial: false,
        },
        {
          period: "2023",
          year: 2023,
          coveredMonths: 12,
          importUsd: 42_000_000_000,
          exportUsd: 63_000_000_000,
          totalUsd: 105_000_000_000,
          balanceUsd: 21_000_000_000,
          importYoyPct: 5.0,
          exportYoyPct: 5.0,
          totalYoyPct: 5.0,
          isPartial: false,
        },
        {
          period: "2024",
          year: 2024,
          coveredMonths: 12,
          importUsd: 44_000_000_000,
          exportUsd: 68_000_000_000,
          totalUsd: 112_000_000_000,
          balanceUsd: 24_000_000_000,
          importYoyPct: 4.76,
          exportYoyPct: exportYoy2024,
          totalYoyPct: 6.67,
          isPartial: false,
        },
      ],
      narrativeSummary: {
        headline: `${period} 贸易简报`,
        scaleParagraph: "规模平稳",
        multiYearParagraph: "多年度稳步增长",
        structureParagraph: "结构优化",
        concentrationAlert: "集中度可控",
      },
      categories: [
        {
          categoryId: "cat-ivd",
          category: "IVD",
          order: 1,
          hs8Count: 20,
          hsRange: "3002-3822",
          importUsd: 12_000_000_000,
          exportUsd: 8_000_000_000,
          balanceUsd: -4_000_000_000,
          importYoyPct: 1.2,
          exportYoyPct: 3.4,
          importConcentration: { cr1: 32, cr3: cr3Pct, cr5: 80, hhi: 1800, partnerCount: 18 },
          exportConcentration: { cr1: 20, cr3: 45, cr5: 60, hhi: 950, partnerCount: 25 },
          topImportPartners: ["美国", "德国", "日本"],
          topExportPartners: ["美国", "德国", "印度"],
        },
        {
          categoryId: "cat-imaging",
          category: "医学影像设备",
          order: 2,
          hs8Count: 15,
          hsRange: "9018-9022",
          importUsd: 9_000_000_000,
          exportUsd: 11_000_000_000,
          balanceUsd: 2_000_000_000,
          importYoyPct: -1.5,
          exportYoyPct: 6.2,
          importConcentration: { cr1: 28, cr3: cr3Pct - 8, cr5: 72, hhi: 1500, partnerCount: 15 },
          exportConcentration: { cr1: 18, cr3: 42, cr5: 55, hhi: 880, partnerCount: 28 },
          topImportPartners: ["德国", "美国", "荷兰"],
          topExportPartners: ["美国", "俄罗斯", "巴西"],
        },
      ],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
    });

    const snap1Month = makeRichSnap("2025-01", rel1, 10_000_000_000, 66.5, 7.94);
    const snap1Ytd = makeRichSnap("2025-YTD-01", rel1, 10_000_000_000, 66.5, 7.94);
    const snap2Month = makeRichSnap("2025-02", rel2, 11_500_000_000, 71.2, 8.25);
    const snap2Ytd = makeRichSnap("2025-YTD-02", rel2, 21_500_000_000, 71.2, 8.25);

    const setupSql: string[] = [
      `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLit(rel1)}, ${sqlLit(DICT_VERSION)}, NULL, 1, ${sqlLit(JSON.stringify(months1))}, ${sqlLit(JSON.stringify(["2024", "2025-01", "2025-YTD-01"]))}, ${sqlLit(created1)})`,
      `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLit(rel2)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(rel1)}, 2, ${sqlLit(JSON.stringify(months2))}, ${sqlLit(JSON.stringify(["2024", "2025-01", "2025-02", "2025-YTD-01", "2025-YTD-02"]))}, ${sqlLit(created2)})`,
      `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r1-m', ${sqlLit(DICT_VERSION)}, '2025-01', ${sqlLit(rel1)}, '[]', ${sqlLit(JSON.stringify(snap1Month))}, ${sqlLit(created1)})`,
      `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r1-ytd', ${sqlLit(DICT_VERSION)}, '2025-YTD-01', ${sqlLit(rel1)}, '[]', ${sqlLit(JSON.stringify(snap1Ytd))}, ${sqlLit(created1)})`,
      `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r2-m', ${sqlLit(DICT_VERSION)}, '2025-02', ${sqlLit(rel2)}, '[]', ${sqlLit(JSON.stringify(snap2Month))}, ${sqlLit(created2)})`,
      `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r2-ytd', ${sqlLit(DICT_VERSION)}, '2025-YTD-02', ${sqlLit(rel2)}, '[]', ${sqlLit(JSON.stringify(snap2Ytd))}, ${sqlLit(created2)})`,
      `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (${sqlLit(DICT_VERSION)}, '2025-02', 1, ${sqlLit(rel2)}, ${sqlLit(JSON.stringify(["2024", "2025-01", "2025-02", "2025-YTD-01", "2025-YTD-02"]))}, ${sqlLit(JSON.stringify(snap2Month))}, ${sqlLit(created2)})`,
      `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (${sqlLit(DICT_VERSION)}, '2025-YTD-02', 0, ${sqlLit(rel2)}, ${sqlLit(JSON.stringify(["2024", "2025-01", "2025-02", "2025-YTD-01", "2025-YTD-02"]))}, ${sqlLit(JSON.stringify(snap2Ytd))}, ${sqlLit(created2)})`,
    ];

    // 写入 2024 全年（12 个月）与 2025-01、2025-02 的 MRI 进口商品事实（90181310 / 90181390）
    for (const m of months2) {
      const batchId = `mri-batch-${m}`;
      const relForMonth = m === "2025-02" ? rel2 : rel1;
      const completeUsd = m.startsWith("2024-") ? 10_000_000 : 12_000_000; // 2024 全年 120M；2025 每月 12M
      const partsUsd = m.startsWith("2024-") ? 15_000_000 : 20_000_000; // 2024 全年 180M；2025 每月 20M
      setupSql.push(
        `INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES (${sqlLit(batchId)}, 'mri.csv', 'completed', 2, 0, '[]', ${sqlLit(created1)})`,
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, created_at) VALUES (${sqlLit(batchId)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(m)}, 'import', 'USD', 'product', ${sqlLit(`${DICT_VERSION}|${m}|import|USD|product|90181310,90181390`)}, '["90181310","90181390"]', '[]', '["90181310","90181390"]', '[]', '[]', 'mri.csv', 'sha', '[]', 2, 'published', ${sqlLit(created1)})`,
        `INSERT INTO trade_active_scope (scope_key, dict_version, month, flow, grouping, batch_id, release_id, updated_at) VALUES (${sqlLit(`${DICT_VERSION}|${m}|import|USD|product|90181310,90181390`)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(m)}, 'import', 'product', ${sqlLit(batchId)}, ${sqlLit(relForMonth)}, ${sqlLit(created2)})`,
        `INSERT INTO trade_fact (batch_id, dict_version, month, flow, grouping, hs8, item_name, group_code, group_name, usd_scaled, usd_raw) VALUES (${sqlLit(batchId)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(m)}, 'import', 'product', '90181310', '核磁共振成像装置', 'ALL', '全部', ${completeUsd * 10000}, '${completeUsd}')`,
        `INSERT INTO trade_fact (batch_id, dict_version, month, flow, grouping, hs8, item_name, group_code, group_name, usd_scaled, usd_raw) VALUES (${sqlLit(batchId)}, ${sqlLit(DICT_VERSION)}, ${sqlLit(m)}, 'import', 'product', '90181390', '核磁共振成像装置零件', 'ALL', '全部', ${partsUsd * 10000}, '${partsUsd}')`,
      );
    }
    await h.sql(setupSql);

    // 1. 月度监测简报：多批次历史不 404，版本列表仅列 r4/r3（绝不列 r1/r2）且哈希与 ETag 一致
    const briefVersRes = await h.request("/api/statistics/STAT-TRD-MONTHLY-BRIEFING/versions");
    expect(briefVersRes.status).toBe(200);
    const briefVers = (await briefVersRes.json()) as StatisticVersionsResponse;
    expect(briefVers.latest_version).toBe(`2025-02.${rel2.slice(0, 8)}.r4`);
    expect(briefVers.items.map((v) => v.version)).toEqual([
      `2025-02.${rel2.slice(0, 8)}.r4`,
      `2025-02.${rel2.slice(0, 8)}.r3`,
      `2025-01.${rel1.slice(0, 8)}.r4`,
      `2025-01.${rel1.slice(0, 8)}.r3`,
    ]);
    expect(
      briefVers.items.some((v) => v.version.endsWith(".r2") || (!v.version.endsWith(".r4") && !v.version.endsWith(".r3"))),
    ).toBe(false);

    const briefHistR4Res = await h.request(
      `/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r4`)}`,
    );
    expect(briefHistR4Res.status).toBe(200);
    const briefHistR4 = (await briefHistR4Res.json()) as StatisticDetailResponse;
    expect(briefHistR4.is_historical_version).toBe(true);
    expect(briefHistR4.statistic.title).toBe("2025 年 1 月医疗器械进出口简报");
    expect(briefHistR4.statistic.subtitle).toBe("");
    expect(briefVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r4`)?.content_hash).toBe(
      briefHistR4.statistic.content_hash,
    );

    const briefHistR3Res = await h.request(
      `/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r3`)}`,
    );
    expect(briefHistR3Res.status).toBe(200);
    expect(briefHistR3Res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const briefHistR3 = (await briefHistR3Res.json()) as StatisticDetailResponse;
    expect(briefHistR3.is_historical_version).toBe(true);
    expect(briefHistR3.statistic.title).toBe("2025 年 1 月中国医疗器械海关进出口运行监测简报");
    expect(briefHistR3.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号月度统计汇总");
    expect(briefHistR3.statistic.content_hash).not.toBe(briefHistR4.statistic.content_hash);
    expect(briefVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r3`)?.content_hash).toBe(
      briefHistR3.statistic.content_hash,
    );

    // 月报不存在 r2 / r1 版本 -> 404
    expect(
      (await h.request(`/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r2`)}`)).status,
    ).toBe(404);
    expect(
      (await h.request(`/api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}`)}`)).status,
    ).toBe(404);

    // 2. STAT-TRD-PARTNER-CR3：合并实时 YTD .r4/.r3 与 DB 历史种子版本，历史 ?v= 精确回放
    const cr3VersRes = await h.request("/api/statistics/STAT-TRD-PARTNER-CR3/versions");
    expect(cr3VersRes.status).toBe(200);
    const cr3Vers = (await cr3VersRes.json()) as StatisticVersionsResponse;
    expect(cr3Vers.latest_version).toBe(`2025-YTD-02.${rel2.slice(0, 8)}.r4`);
    expect(cr3Vers.items.map((v) => v.version)).toContain(`2025-YTD-02.${rel2.slice(0, 8)}.r4`);
    expect(cr3Vers.items.map((v) => v.version)).toContain(`2025-YTD-02.${rel2.slice(0, 8)}.r3`);
    expect(cr3Vers.items.map((v) => v.version)).toContain(`2025-YTD-01.${rel1.slice(0, 8)}.r4`);
    expect(cr3Vers.items.map((v) => v.version)).toContain(`2025-YTD-01.${rel1.slice(0, 8)}.r3`);
    expect(cr3Vers.items.map((v) => v.version)).toContain("2026.12.1");
    expect(cr3Vers.items.some((v) => v.version.endsWith(".r2"))).toBe(false);

    const cr3HistRes = await h.request(
      `/api/statistics/STAT-TRD-PARTNER-CR3?v=${encodeURIComponent(`2025-YTD-01.${rel1.slice(0, 8)}.r4`)}`,
    );
    expect(cr3HistRes.status).toBe(200);
    const cr3Hist = (await cr3HistRes.json()) as StatisticDetailResponse;
    expect(cr3Hist.is_historical_version).toBe(true);
    expect(cr3Hist.statistic.title).toBe("十一大海关品类进口来源集中度排名");
    expect(cr3Hist.statistic.subtitle).toBe("");
    expect(cr3Hist.statistic.summary_kpi.headline_value).toBe("66.50");
    expect(cr3Vers.items.find((v) => v.version === `2025-YTD-01.${rel1.slice(0, 8)}.r4`)?.content_hash).toBe(
      cr3Hist.statistic.content_hash,
    );

    const cr3HistR3Res = await h.request(
      `/api/statistics/STAT-TRD-PARTNER-CR3?v=${encodeURIComponent(`2025-YTD-01.${rel1.slice(0, 8)}.r3`)}`,
    );
    expect(cr3HistR3Res.status).toBe(200);
    const cr3HistR3 = (await cr3HistR3Res.json()) as StatisticDetailResponse;
    expect(cr3HistR3.statistic.title).toBe("中国医疗器械 11 大海关品类进口伙伴集中度（CR3）排名");
    expect(cr3HistR3.statistic.subtitle).toContain("官方 11 大医疗器械海关品类");
    expect(cr3Vers.items.find((v) => v.version === `2025-YTD-01.${rel1.slice(0, 8)}.r3`)?.content_hash).toBe(
      cr3HistR3.statistic.content_hash,
    );

    // 3. STAT-GROWTH-MEDTECH-YOY：合并实时 .r4/.r3 与 DB 种子，历史 ?v= 精确回放且无 r2
    const yoyVersRes = await h.request("/api/statistics/STAT-GROWTH-MEDTECH-YOY/versions");
    expect(yoyVersRes.status).toBe(200);
    const yoyVers = (await yoyVersRes.json()) as StatisticVersionsResponse;
    expect(yoyVers.latest_version).toBe(`2025-02.${rel2.slice(0, 8)}.r4`);
    expect(yoyVers.items.map((v) => v.version)).toContain(`2025-01.${rel1.slice(0, 8)}.r4`);
    expect(yoyVers.items.map((v) => v.version)).toContain(`2025-01.${rel1.slice(0, 8)}.r3`);
    expect(yoyVers.items.map((v) => v.version)).toContain("2026.12.1");
    expect(yoyVers.items.some((v) => v.version.endsWith(".r2"))).toBe(false);

    const yoyHistRes = await h.request(
      `/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r4`)}`,
    );
    expect(yoyHistRes.status).toBe(200);
    const yoyHist = (await yoyHistRes.json()) as StatisticDetailResponse;
    expect(yoyHist.statistic.title).toBe("医疗器械海关出口额年度同比增速");
    expect(yoyHist.statistic.subtitle).toBe("");
    expect(yoyHist.statistic.summary_kpi.headline_value).toBe("+7.94");
    expect(yoyVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r4`)?.content_hash).toBe(
      yoyHist.statistic.content_hash,
    );

    const yoyHistR3Res = await h.request(
      `/api/statistics/STAT-GROWTH-MEDTECH-YOY?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r3`)}`,
    );
    expect(yoyHistR3Res.status).toBe(200);
    const yoyHistR3 = (await yoyHistR3Res.json()) as StatisticDetailResponse;
    expect(yoyHistR3.statistic.title).toBe("中国医疗器械海关出口额年度同比增速走势");
    expect(yoyHistR3.statistic.subtitle).toBe("完整年度同口径医疗器械海关出口额同比增速 · 单位：%");
    expect(yoyVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r3`)?.content_hash).toBe(
      yoyHistR3.statistic.content_hash,
    );

    // 4. STAT-TRD-MRI-HS8：按 trade_fact 实时派生（2024 完整年 + 2025-YTD-02），历史 rel1 按 2025-YTD-01 回放 r4/r3
    const mriLatestRes = await h.request("/api/statistics/STAT-TRD-MRI-HS8");
    expect(mriLatestRes.status).toBe(200);
    const mriLatest = (await mriLatestRes.json()) as StatisticDetailResponse;
    expect(mriLatest.statistic.version).toBe(`2025-02.${rel2.slice(0, 8)}.r4`);
    expect(mriLatest.statistic.dataset.periods).toEqual(["2024", "2025-YTD-02"]);
    expect(mriLatest.statistic.dataset.series[0]?.values).toEqual([120, 24]); // 90181310 (M USD)
    expect(mriLatest.statistic.dataset.series[1]?.values).toEqual([180, 40]); // 90181390 (M USD)

    const mriVersRes = await h.request("/api/statistics/STAT-TRD-MRI-HS8/versions");
    expect(mriVersRes.status).toBe(200);
    const mriVers = (await mriVersRes.json()) as StatisticVersionsResponse;
    expect(mriVers.latest_version).toBe(`2025-02.${rel2.slice(0, 8)}.r4`);
    expect(mriVers.items.map((v) => v.version)).toContain(`2025-02.${rel2.slice(0, 8)}.r4`);
    expect(mriVers.items.map((v) => v.version)).toContain(`2025-02.${rel2.slice(0, 8)}.r3`);
    expect(mriVers.items.map((v) => v.version)).toContain(`2025-01.${rel1.slice(0, 8)}.r4`);
    expect(mriVers.items.map((v) => v.version)).toContain(`2025-01.${rel1.slice(0, 8)}.r3`);
    expect(mriVers.items.map((v) => v.version)).toContain("2026.12.1");
    expect(mriVers.items.some((v) => v.version.endsWith(".r2"))).toBe(false);

    const mriHistRes = await h.request(
      `/api/statistics/STAT-TRD-MRI-HS8?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r4`)}`,
    );
    expect(mriHistRes.status).toBe(200);
    const mriHist = (await mriHistRes.json()) as StatisticDetailResponse;
    expect(mriHist.is_historical_version).toBe(true);
    expect(mriHist.statistic.title).toBe("磁共振装置整机与零件年度进口对比");
    expect(mriHist.statistic.subtitle).toBe("");
    expect(mriHist.statistic.dataset.periods).toEqual(["2024", "2025-YTD-01"]);
    expect(mriHist.statistic.dataset.series[0]?.values).toEqual([120, 12]);
    expect(mriHist.statistic.dataset.series[1]?.values).toEqual([180, 20]);
    expect(mriVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r4`)?.content_hash).toBe(
      mriHist.statistic.content_hash,
    );

    const mriHistR3Res = await h.request(
      `/api/statistics/STAT-TRD-MRI-HS8?v=${encodeURIComponent(`2025-01.${rel1.slice(0, 8)}.r3`)}`,
    );
    expect(mriHistR3Res.status).toBe(200);
    const mriHistR3 = (await mriHistR3Res.json()) as StatisticDetailResponse;
    expect(mriHistR3.is_historical_version).toBe(true);
    expect(mriHistR3.statistic.title).toBe("中国磁共振成像装置整机与零件年度进口金额对比");
    expect(mriHistR3.statistic.subtitle).toBe("8 位海关税号 90181310（成套装置）与 90181390（专用零件） · 单位：百万美元");
    expect(mriVers.items.find((v) => v.version === `2025-01.${rel1.slice(0, 8)}.r3`)?.content_hash).toBe(
      mriHistR3.statistic.content_hash,
    );
  });

  it("PR #9 任务2: 新导入带图注册记录实时进入图鉴并生成内容寻址不可变 ?v= 快照，管理员发布新版时目录/详情/版本统一选版", async () => {
    const regHarness = await startHarness();
    try {
      // 1. 先自举注册种子（未改动内容时应直接复用 2026.12.3，不产生额外版本膨胀；库内含 2026.12.3 与冻结 2026.12.2 共 2 版）
      const warmReg = await regHarness.request("/api/registrations/special-reviews?limit=5");
      expect(warmReg.status).toBe(200);

      const seedGalleryRes = await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY");
      expect(seedGalleryRes.status).toBe(200);
      const seedGallery = (await seedGalleryRes.json()) as StatisticDetailResponse;
      expect(seedGallery.statistic.version).toBe("2026.12.3");
      const seedGalleryCount =
        seedGallery.statistic.artifact_payload?.kind === "product_gallery"
          ? seedGallery.statistic.artifact_payload.total_count
          : 0;

      const versBefore = await regHarness.query<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM statistic_version WHERE statistic_id = 'STAT-REG-INNOV-GALLERY'",
      );
      expect(Number(versBefore[0]?.cnt)).toBe(2);

      // 2. 导入一条全新带 product_image 的创新器械记录
      const newDocBase = {
        doc_id: "doc:nmpa:2026-12-10-new-photon-ct",
        doc_type: "nmpa_approval_notice" as const,
        title: "国家药监局批准光子计数能谱CT上市公告",
        source_org: "NMPA" as const,
        source_url: "https://www.nmpa.gov.cn/zhuanti/cxylqx/cxylqxlb/20261210photon.html",
        published_date: "2026-12-10",
        page_count: 1,
        excerpt_page: "第 1 页",
        excerpt_text: "光子计数能谱CT系统通过创新医疗器械特别审查获批上市。",
        parsed_json: {
          channel: "innovation",
          product_image: {
            url: "/images/products/test-photon-ct.png",
            caption: "光子计数能谱CT主机实拍图",
            source_label: "注册人官方技术资料",
            model_spec: "uCT Ultima Photon",
          },
        },
        parser_version: "v1",
        fetched_at: "2026-12-10T01:00:00.000Z",
      };

      const importRes = await regHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "new_photon_ct.json",
        dry_run: false,
        source_docs: [{ ...newDocBase, source_sha256: computeSourceDocSha256(newDocBase) }],
        special_reviews: [
          {
            id: "innov:2026-CQZ2699901",
            channel_type: "innovation",
            v3_seq: "02",
            indicator_id: "INN-030",
            acceptance_or_batch_no: "CQZ2699901",
            product_name: "光子计数能谱X射线计算机体层摄影设备",
            product_category: "医学影像设备",
            applicant_name: "上海测试光子影像科技有限公司",
            enterprise_slug: null,
            region: "上海",
            apply_year: 2026,
            apply_or_publicity_date: "2026-12-10",
            review_stage: "approved",
            approval_year: 2026,
            approval_date: "2026-12-10",
            reg_no: "国械注准20263069901",
            reason_or_highlight: "国产首台临床型光子计数能谱CT",
            primary_doc_id: newDocBase.doc_id,
            review_report_doc_id: null,
            updated_at: "2026-12-10T01:05:00.000Z",
          },
        ],
      });
      expect(importRes.status).toBe(200);

      // 3. 图鉴立即包含新导入图片并生成确定性内容寻址版本 2026.12.3-r.<8hex>
      const updatedGalleryRes = await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY");
      expect(updatedGalleryRes.status).toBe(200);
      const updatedGallery = (await updatedGalleryRes.json()) as StatisticDetailResponse;
      expect(updatedGallery.statistic.version).toMatch(/^2026\.12\.3-r\.[0-9a-f]{8}$/);
      expect(updatedGallery.latest_version).toBe(updatedGallery.statistic.version);
      expect(updatedGallery.is_historical_version).toBe(false);
      expect(updatedGallery.statistic.artifact_payload?.kind).toBe("product_gallery");
      if (updatedGallery.statistic.artifact_payload?.kind === "product_gallery") {
        expect(updatedGallery.statistic.artifact_payload.total_count).toBe(seedGalleryCount + 1);
        expect(
          updatedGallery.statistic.artifact_payload.items.some(
            (item) => item.id === "innov:2026-CQZ2699901" && item.image_url === "/images/products/test-photon-ct.png",
          ),
        ).toBe(true);
      }

      const derivedVer1 = updatedGallery.statistic.version;
      // 重复读取零版本膨胀
      await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY");
      const versAfter1 = await regHarness.query<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM statistic_version WHERE statistic_id = 'STAT-REG-INNOV-GALLERY'",
      );
      expect(Number(versAfter1[0]?.cnt)).toBe(3);

      // 3b. 再导入第二条带图记录产生新版本，旧版 ?v=<derivedVer1> 与原种子 ?v=2026.12.2 均严格不可变
      const secondDocBase = {
        ...newDocBase,
        doc_id: "doc:nmpa:2026-12-10-new-pet-mr",
        title: "国家药监局批准一体化PET/MR上市公告",
        parsed_json: {
          channel: "innovation",
          product_image: {
            url: "/images/products/test-pet-mr.png",
            caption: "一体化PET/MR实拍图",
            source_label: "注册人官方技术资料",
          },
        },
        fetched_at: "2026-12-10T02:00:00.000Z",
      };
      const importRes2 = await regHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "new_pet_mr.json",
        dry_run: false,
        source_docs: [{ ...secondDocBase, source_sha256: computeSourceDocSha256(secondDocBase) }],
        special_reviews: [
          {
            id: "innov:2026-CQZ2699902",
            channel_type: "innovation",
            v3_seq: "02",
            indicator_id: "INN-030",
            acceptance_or_batch_no: "CQZ2699902",
            product_name: "一体化正电子发射及磁共振成像系统",
            product_category: "医学影像设备",
            applicant_name: "上海测试光子影像科技有限公司",
            enterprise_slug: null,
            region: "上海",
            apply_year: 2026,
            apply_or_publicity_date: "2026-12-10",
            review_stage: "approved",
            approval_year: 2026,
            approval_date: "2026-12-10",
            reg_no: "国械注准20263069902",
            reason_or_highlight: "高灵敏度一体化PET/MR",
            primary_doc_id: secondDocBase.doc_id,
            review_report_doc_id: null,
            updated_at: "2026-12-10T02:05:00.000Z",
          },
        ],
      });
      expect(importRes2.status).toBe(200);

      const updatedGallery2 = (await (
        await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY")
      ).json()) as StatisticDetailResponse;
      const derivedVer2 = updatedGallery2.statistic.version;
      expect(derivedVer2).toMatch(/^2026\.12\.3-r\.[0-9a-f]{8}$/);
      expect(derivedVer2).not.toBe(derivedVer1);

      // 复制引文 ?v=<derivedVer1>、当前基线种子 ?v=2026.12.3 与历史冻结 ?v=2026.12.2 均永久可复现当时数据
      const pinnedDerivedRes = await regHarness.request(
        `/api/statistics/STAT-REG-INNOV-GALLERY?v=${encodeURIComponent(derivedVer1)}`,
      );
      expect(pinnedDerivedRes.status).toBe(200);
      expect(pinnedDerivedRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
      const pinnedDerived = (await pinnedDerivedRes.json()) as StatisticDetailResponse;
      expect(pinnedDerived.is_historical_version).toBe(true);
      expect(pinnedDerived.latest_version).toBe(derivedVer2);
      expect(pinnedDerived.statistic.content_hash).toBe(updatedGallery.statistic.content_hash);

      const pinnedSeedRes = await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY?v=2026.12.3");
      expect(pinnedSeedRes.status).toBe(200);
      const pinnedSeed = (await pinnedSeedRes.json()) as StatisticDetailResponse;
      expect(pinnedSeed.is_historical_version).toBe(true);
      expect(pinnedSeed.latest_version).toBe(derivedVer2);
      expect(pinnedSeed.statistic.content_hash).toBe(seedGallery.statistic.content_hash);

      const pinnedHist122Res = await regHarness.request("/api/statistics/STAT-REG-INNOV-GALLERY?v=2026.12.2");
      expect(pinnedHist122Res.status).toBe(200);
      const pinnedHist122 = (await pinnedHist122Res.json()) as StatisticDetailResponse;
      expect(pinnedHist122.is_historical_version).toBe(true);
      expect(pinnedHist122.statistic.version).toBe("2026.12.2");

      // 4. 管理员发布更高版本 STAT-REG-CHANNELS-MATRIX（2027.01.1）后，目录、详情与 /versions 三处 latest_version 完全一致
      const matrixBefore = (await (
        await regHarness.request("/api/statistics/STAT-REG-CHANNELS-MATRIX")
      ).json()) as StatisticDetailResponse;
      const adminMatrix: Statistic = {
        ...matrixBefore.statistic,
        version: "2027.01.1",
        content_hash: "",
        published_at: "2027-01-15T08:00:00Z",
        title: "中国医疗器械三通道注册审评审批情况对照表（2027 审定版）",
      };
      const pubMatrixRes = await regHarness.post("/api/statistics/publish", adminMatrix);
      expect(pubMatrixRes.status).toBe(200);

      const [catListRes, matDetailRes, matVersRes] = await Promise.all([
        regHarness.request("/api/statistics?limit=50"),
        regHarness.request("/api/statistics/STAT-REG-CHANNELS-MATRIX"),
        regHarness.request("/api/statistics/STAT-REG-CHANNELS-MATRIX/versions"),
      ]);
      const catList = (await catListRes.json()) as StatisticListPage;
      const matDetail = (await matDetailRes.json()) as StatisticDetailResponse;
      const matVers = (await matVersRes.json()) as StatisticVersionsResponse;
      const catItem = catList.items.find((i) => i.statistic_id === "STAT-REG-CHANNELS-MATRIX")!;

      expect(catItem.version).toBe("2027.01.1");
      expect(catItem.latest_version).toBe("2027.01.1");
      expect(catItem.title).toBe(adminMatrix.title);
      expect(matDetail.statistic.version).toBe("2027.01.1");
      expect(matDetail.latest_version).toBe("2027.01.1");
      expect(matDetail.is_historical_version).toBe(false);
      expect(matDetail.statistic.title).toBe(adminMatrix.title);
      expect(matVers.latest_version).toBe("2027.01.1");
      expect(matVers.items[0]?.version).toBe("2027.01.1");
    } finally {
      await regHarness.dispose();
    }
  }, 45_000);

  it("PR #9 任务4: 已退库成果彻底移出公开精确与全文搜索，同时保留 /api/statistics/:id 历史直链只读归档", async () => {
    for (const query of [
      "STAT-MKT-MRI-PROCUREMENT",
      "STAT-REG-CLASS3-TREND",
      "china-public-hospital-mri-procurement",
    ]) {
      const searchRes = await h.request(`/api/search?q=${encodeURIComponent(query)}`);
      expect(searchRes.status).toBe(200);
      const searchBody = (await searchRes.json()) as GlobalSearchResult;
      const hitIds = (searchBody.v2_hits ?? []).map((hit) => hit.id);
      expect(hitIds, `query=${query} 不应召回已退库统计`).not.toContain("STAT-MKT-MRI-PROCUREMENT");
      expect(hitIds, `query=${query} 不应召回已退库统计`).not.toContain("STAT-REG-CLASS3-TREND");
    }

    // 历史直链只读归档仍可正常访问
    const archiveRes = await h.request("/api/statistics/STAT-MKT-MRI-PROCUREMENT?v=2026.10.2");
    expect(archiveRes.status).toBe(200);
    const archiveDetail = (await archiveRes.json()) as StatisticDetailResponse;
    expect(archiveDetail.is_retired_archive).toBe(true);
    expect(archiveDetail.statistic.statistic_id).toBe("STAT-MKT-MRI-PROCUREMENT");
  });

  it("ensureV2SeededOnce 在既有 D1 上检测到种子 catalog_record 修订时自动刷新报告内容且绝不改动历史 statistic_version 哈希", async () => {
    const existingHarness = await startHarness();
    try {
      // 1. 先按全量种子初始化旧库，再将 rep-brf-2026q3 回写为旧版标题/时间/正文以模拟升级前的既有 D1
      await existingHarness.sql(seedV2Statements());
      const staleDetail = JSON.stringify({
        issue_label: "2026 年第 3 期",
        published_date: "2026-11-15",
        core_conclusion: "旧版存量报告摘要",
        chapters: [],
      });
      const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;
      await existingHarness.sql([
        `UPDATE catalog_record
         SET title = '旧版未刷新报告标题',
             updated_at = '2026-11-26T00:00:00Z',
             detail_json = ${sqlLit(staleDetail)}
         WHERE id = 'rep-brf-2026q3'`,
      ]);

      // 记录升级前历史 statistic_version 原文与哈希
      const beforeHistRows = await existingHarness.query<{
        statistic_id: string;
        version: string;
        content_hash: string;
        payload_json: string;
      }>(
        "SELECT statistic_id, version, content_hash, payload_json FROM statistic_version WHERE statistic_id = 'STAT-TRD-MRI-HS8' AND version = '2026.10.1'",
      );
      expect(beforeHistRows).toHaveLength(1);
      const beforeHist = beforeHistRows[0]!;

      // 2. 首次请求触发 ensureV2SeededOnce，应检测到 catalog_record 过期并自动刷新
      const res = await existingHarness.request("/api/catalog/report/mdes-2026q3-high-end-imaging-report");
      expect(res.status).toBe(200);
      const body = (await res.json()) as CatalogDetailResponse;
      expect(body.record.title).not.toBe("旧版未刷新报告标题");
      expect(body.record.updated_at).not.toBe("2026-11-26T00:00:00Z");
      expect(body.record.detail.core_conclusion).not.toBe("旧版存量报告摘要");
      expect(Array.isArray(body.record.detail.chapters)).toBe(true);
      expect((body.record.detail.chapters as unknown[]).length).toBeGreaterThanOrEqual(3);

      // 3. 历史 statistic_version 行必须逐字节保持不变
      const afterHistRows = await existingHarness.query<{
        statistic_id: string;
        version: string;
        content_hash: string;
        payload_json: string;
      }>(
        "SELECT statistic_id, version, content_hash, payload_json FROM statistic_version WHERE statistic_id = 'STAT-TRD-MRI-HS8' AND version = '2026.10.1'",
      );
      expect(afterHistRows).toHaveLength(1);
      expect(afterHistRows[0]).toEqual(beforeHist);
    } finally {
      await existingHarness.dispose();
    }
  }, 45_000);
});
