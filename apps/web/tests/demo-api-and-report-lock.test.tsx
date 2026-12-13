import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogDetailResponse,
  type GlobalSearchResult,
  type StatisticDetailResponse,
  type StatisticListPage,
  type StatisticVersionsResponse,
} from "@mdes/shared";
import { demoFetch } from "../src/demo/demo-api";
import { queryKeys } from "../src/lib/api/queries";
import ReportDetailPage from "../src/pages/report-detail";

function renderReportPageWithClient(qc: QueryClient, slug = "mdes-2026q3-high-end-imaging-report"): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(
        MemoryRouter,
        { initialEntries: [`/reports/${slug}`] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: "/reports/:slug", element: createElement(ReportDetailPage) }),
        ),
      ),
    ),
  );
}

describe("PR #5 / PR #6 审查修复核验：离线 demo-api 不可变版本快照、海关修订 ETag 与研究报告锁版防回退", () => {
  it("离线 demo-api 在 /api/statistics 列表、详情、历史 ?v=、强 ETag 与版本列表中完整支持海关修订版（r4/r3/r2/r1）与种子多版本不可变快照", async () => {
    const listRes = await demoFetch("/api/statistics?topic=trade");
    expect(listRes.status).toBe(200);
    const listPage = (await listRes.json()) as StatisticListPage;
    const trdItem = listPage.items.find((i) => i.statistic_id === "STAT-TRD-OVERALL-ANNUAL");
    expect(trdItem).toBeDefined();
    expect(trdItem?.version).toBe("2026-10.20bd2985.r4");

    const latestRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL");
    expect(latestRes.status).toBe(200);
    const latestEtag = latestRes.headers.get("etag");
    const legacyLatestEtag = '"trd-annual-20bd2985-105c-4927-982a-cbd68a71562b"';
    expect(latestEtag).toMatch(/^"sha256-[0-9a-f]{24}"$/);
    expect(latestEtag).not.toBe(legacyLatestEtag);
    const latestDetail = (await latestRes.json()) as StatisticDetailResponse;
    expect(latestDetail.statistic.version).toBe("2026-10.20bd2985.r4");
    expect(latestDetail.latest_version).toBe("2026-10.20bd2985.r4");
    expect(latestDetail.is_historical_version).toBe(false);
    expect(latestDetail.statistic.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(latestDetail.statistic.subtitle).toBe("");
    expect(latestDetail.statistic.coverage.sample_scope).toMatch(/8 位(?:医疗器械)?海关税号/);
    expect(latestDetail.statistic.dataset.series).toHaveLength(4);
    // demo parity: r4 使用真实发布时间戳（2026-11-26T12:00:00Z），不伪造 11-29
    expect(latestDetail.statistic.published_at).toBe("2026-11-26T12:00:00Z");
    expect(trdItem?.published_at).toBe("2026-11-26T12:00:00Z");

    // 持有旧版强 ETag 访问最新 URL 返回 200（非陈旧 304），持有新 ETag 返回 304
    const staleRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL", {
      headers: { "If-None-Match": legacyLatestEtag },
    });
    expect(staleRes.status).toBe(200);
    const notModLatest = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL", {
      headers: { "If-None-Match": latestEtag! },
    });
    expect(notModLatest.status).toBe(304);

    // 显式请求同一 release 的历史 r3、r2 与 r1 版本分别返回各自不可变快照与强 ETag
    const r3SameRelRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2026-10.20bd2985.r3");
    expect(r3SameRelRes.status).toBe(200);
    expect(r3SameRelRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const r3SameRel = (await r3SameRelRes.json()) as StatisticDetailResponse;
    expect(r3SameRel.statistic.version).toBe("2026-10.20bd2985.r3");
    expect(r3SameRel.latest_version).toBe("2026-10.20bd2985.r4");
    expect(r3SameRel.is_historical_version).toBe(true);
    expect(r3SameRel.statistic.title).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(r3SameRel.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");
    expect(r3SameRel.statistic.content_hash).not.toBe(latestDetail.statistic.content_hash);

    const r2SameRelRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2026-10.20bd2985.r2");
    expect(r2SameRelRes.status).toBe(200);
    expect(r2SameRelRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const r2SameRel = (await r2SameRelRes.json()) as StatisticDetailResponse;
    expect(r2SameRel.statistic.version).toBe("2026-10.20bd2985.r2");
    expect(r2SameRel.latest_version).toBe("2026-10.20bd2985.r4");
    expect(r2SameRel.is_historical_version).toBe(true);
    expect(r2SameRel.statistic.dataset.series).toHaveLength(2);
    expect(r2SameRel.statistic.content_hash).not.toBe(latestDetail.statistic.content_hash);

    const legacySameRelRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2026-10.20bd2985");
    expect(legacySameRelRes.status).toBe(200);
    expect(legacySameRelRes.headers.get("etag")).toBe(legacyLatestEtag);
    expect(legacySameRelRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const legacySameRel = (await legacySameRelRes.json()) as StatisticDetailResponse;
    expect(legacySameRel.statistic.version).toBe("2026-10.20bd2985");
    expect(legacySameRel.latest_version).toBe("2026-10.20bd2985.r4");
    expect(legacySameRel.is_historical_version).toBe(true);
    expect(legacySameRel.statistic.subtitle).toContain("164 项 HS8 汇总");

    // 历史 ?v= 锁版访问旧发布批次快照并标记 is_historical_version = true
    const histRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2025-12.11111111");
    expect(histRes.status).toBe(200);
    expect(histRes.headers.get("etag")).toBe('"trd-annual-11111111-2222-3333-4444-555555555555"');
    expect(histRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const histDetail = (await histRes.json()) as StatisticDetailResponse;
    expect(histDetail.statistic.version).toBe("2025-12.11111111");
    expect(histDetail.latest_version).toBe("2026-10.20bd2985.r4");
    expect(histDetail.is_historical_version).toBe(true);
    expect(histDetail.statistic.dataset.periods).toEqual(["2022", "2023", "2024", "2025"]);

    const verRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL/versions");
    expect(verRes.status).toBe(200);
    const verBody = (await verRes.json()) as StatisticVersionsResponse;
    expect(verBody.items.map((v) => v.version)).toEqual([
      "2026-10.20bd2985.r4",
      "2026-10.20bd2985.r3",
      "2026-10.20bd2985.r2",
      "2026-10.20bd2985",
      "2025-12.11111111.r4",
      "2025-12.11111111.r3",
      "2025-12.11111111.r2",
      "2025-12.11111111",
    ]);
    // demo parity: 2025-12 批次于 2026-02-15 发布，r4/r3/r2 详情与 /versions 均输出 2026-02-15T08:00:00Z；r1 保持 2025-11-27
    expect(verBody.items.find((v) => v.version === "2026-10.20bd2985.r4")?.published_at).toBe("2026-11-26T12:00:00Z");
    expect(verBody.items.find((v) => v.version === "2026-10.20bd2985.r3")?.published_at).toBe("2026-11-26T12:00:00Z");
    expect(verBody.items.find((v) => v.version === "2026-10.20bd2985.r2")?.published_at).toBe("2026-11-26T12:00:00Z");
    expect(verBody.items.find((v) => v.version === "2025-12.11111111.r4")?.published_at).toBe("2026-02-15T08:00:00Z");
    expect(verBody.items.find((v) => v.version === "2025-12.11111111.r3")?.published_at).toBe("2026-02-15T08:00:00Z");
    expect(verBody.items.find((v) => v.version === "2025-12.11111111.r2")?.published_at).toBe("2026-02-15T08:00:00Z");
    expect(verBody.items.find((v) => v.version === "2025-12.11111111")?.published_at).toBe("2025-11-27T00:00:00Z");
    const histR2Res = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2025-12.11111111.r2");
    expect(histR2Res.status).toBe(200);
    const histR2Detail = (await histR2Res.json()) as StatisticDetailResponse;
    expect(histR2Detail.statistic.published_at).toBe("2026-02-15T08:00:00Z");
    expect(histR2Detail.statistic.content_hash).toBe(
      verBody.items.find((v) => v.version === "2025-12.11111111.r2")?.content_hash,
    );
    const histR3Res = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2025-12.11111111.r3");
    expect(histR3Res.status).toBe(200);
    const histR3Detail = (await histR3Res.json()) as StatisticDetailResponse;
    expect(histR3Detail.statistic.published_at).toBe("2026-02-15T08:00:00Z");
    expect(histR3Detail.statistic.title).toBe("中国医疗器械年度进出口总额与贸易差额走势");
    expect(histR3Detail.statistic.subtitle).toBe("164 项 8 位医疗器械海关税号汇总 · 单位：亿美元");
    expect(histR3Detail.statistic.content_hash).toBe(
      verBody.items.find((v) => v.version === "2025-12.11111111.r3")?.content_hash,
    );
    const histR4Res = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2025-12.11111111.r4");
    expect(histR4Res.status).toBe(200);
    const histR4Detail = (await histR4Res.json()) as StatisticDetailResponse;
    expect(histR4Detail.statistic.published_at).toBe("2026-02-15T08:00:00Z");
    expect(histR4Detail.statistic.title).toBe("医疗器械年度进出口额与贸易差额");
    expect(histR4Detail.statistic.subtitle).toBe("");
    expect(histR4Detail.statistic.content_hash).toBe(
      verBody.items.find((v) => v.version === "2025-12.11111111.r4")?.content_hash,
    );
    expect(histDetail.statistic.published_at).toBe("2025-11-27T00:00:00Z");

    const missRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2025-12.deadbeef");
    expect(missRes.status).toBe(404);
    const badRevRes = await demoFetch("/api/statistics/STAT-TRD-OVERALL-ANNUAL?v=2026-10.20bd2985.r1");
    expect(badRevRes.status).toBe(404);

    // P1-1 离线演示多版本一致：STAT-TRD-MRI-HS8 最新版为 2026.12.3，历史 ?v=2026.10.1 与 ?v=2026.12.1 保留原出处与原 ETag
    const mriLatestRes = await demoFetch("/api/statistics/STAT-TRD-MRI-HS8");
    expect(mriLatestRes.status).toBe(200);
    const mriLatest = (await mriLatestRes.json()) as StatisticDetailResponse;
    expect(mriLatest.statistic.version).toBe("2026.12.3");
    expect(mriLatest.statistic.sources[0]?.document_title).toContain("中国海关统计数据在线查询平台");

    const mriHistRes = await demoFetch("/api/statistics/STAT-TRD-MRI-HS8?v=2026.10.1");
    expect(mriHistRes.status).toBe(200);
    expect(mriHistRes.headers.get("etag")).toBe('"sha256-trd-mri-hs8-2026101"');
    const mriHist = (await mriHistRes.json()) as StatisticDetailResponse;
    expect(mriHist.is_historical_version).toBe(true);
    expect(mriHist.latest_version).toBe("2026.12.3");
    expect(mriHist.statistic.sources[0]?.document_title).toBe(
      "中国海关统计数据在线查询平台 & MDES 2024 金标准对账表",
    );

    const searchRes = await demoFetch(`/api/search?q=${encodeURIComponent("年度进出口额")}`);
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as GlobalSearchResult;
    expect(searchBody.v2_hits?.some((h) => h.id === "STAT-TRD-OVERALL-ANNUAL")).toBe(true);
  });

  it("研究报告详情页在锁版统计 loading / API 报错 / 版本不匹配时严禁回退至本地未锁版 seed", async () => {
    const reportRecord = V2_SEED_CATALOG_RECORDS.find(
      (r) => r.kind === "report" && r.slug === "mdes-2026q3-high-end-imaging-report",
    )!;
    const reportCatalogDetail: CatalogDetailResponse = {
      record: reportRecord,
      related_records: [],
      related_statistics: [],
    };

    // 1. Loading 态：展示骨架屏占位，不展示未校验的本地 seed 图表或「版本永久锁定」
    const loadingQc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    loadingQc.setQueryData(
      queryKeys.catalogDetail("report", "mdes-2026q3-high-end-imaging-report"),
      reportCatalogDetail,
    );
    const loadingHtml = renderReportPageWithClient(loadingQc);
    expect(loadingHtml).toContain("正在加载锁定统计快照 STAT-ENT-UIH-RD-RATIO@v2026.12.1");
    expect(loadingHtml).not.toContain("版本永久锁定：v2026.12.1");

    // 2. Error 态（如 API 404/500）：即使 V2_SEED_STATISTICS 含同名统计，也必须告警而绝不回退渲染图表
    const errorQc = new QueryClient({
      defaultOptions: { queries: { retry: false, retryOnMount: false } },
    });
    errorQc.setQueryData(
      queryKeys.catalogDetail("report", "mdes-2026q3-high-end-imaging-report"),
      reportCatalogDetail,
    );
    await errorQc
      .fetchQuery({
        queryKey: queryKeys.statisticDetail("STAT-ENT-UIH-RD-RATIO", "2026.12.1"),
        queryFn: async () => {
          throw new Error("locked snapshot unavailable");
        },
        retry: false,
      })
      .catch(() => undefined);

    const errorHtml = renderReportPageWithClient(errorQc);
    expect(errorHtml).toContain("缺少或无法核验锁定的统计版本快照 STAT-ENT-UIH-RD-RATIO@v2026.12.1");
    expect(errorHtml).toContain("禁用本地未锁版种子回退");
    expect(errorHtml).not.toContain("版本永久锁定：v2026.12.1");
    expect(errorHtml).not.toContain("fig-report-stat-ent-uih-rd-ratio");

    // 3. 版本漂移防御：若返回对象 version 与锁定版本不一致（如误返回 2026.09.1），同样拒绝渲染
    const mismatchQc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mismatchQc.setQueryData(
      queryKeys.catalogDetail("report", "mdes-2026q3-high-end-imaging-report"),
      reportCatalogDetail,
    );
    const seedUih = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;
    mismatchQc.setQueryData(queryKeys.statisticDetail("STAT-ENT-UIH-RD-RATIO", "2026.12.1"), {
      statistic: { ...seedUih, version: "2026.09.1" },
      latest_version: "2026.09.1",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);

    const mismatchHtml = renderReportPageWithClient(mismatchQc);
    expect(mismatchHtml).toContain("与出版锁定版本 v2026.12.1 不一致，已拒绝渲染以防数据漂移");
    expect(mismatchHtml).not.toContain("版本永久锁定：");
  });
});
