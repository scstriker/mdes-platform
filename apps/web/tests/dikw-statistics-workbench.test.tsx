import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import {
  buildEnterprisePoolOutput,
  buildMriSpecificationOutput,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
  toStatisticListItem,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_STATISTICS,
  type Statistic,
  type StatisticCitedByReport,
  type StatisticDetailResponse,
  type StatisticListPage,
  type StatisticVersionsResponse,
} from "@mdes/shared";
import { demoFetch } from "../src/demo/demo-api";
import { queryKeys } from "../src/lib/api/queries";
import StatisticDetailPage from "../src/pages/statistic-detail";
import StatisticsIndexPage from "../src/pages/statistics";

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function renderDetail(
  stat: Statistic,
  opts: {
    isRetired?: boolean;
    citedByReports?: StatisticCitedByReport[];
    related?: Statistic[];
  } = {},
): string {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const detail: StatisticDetailResponse = {
    statistic: stat,
    latest_version: stat.version,
    is_historical_version: false,
    is_retired_archive: opts.isRetired ?? false,
    related: (opts.related ?? V2_SEED_STATISTICS.filter((s) => s.statistic_id !== stat.statistic_id).slice(0, 3)).map(
      (s) => toStatisticListItem(s, s.version),
    ),
    cited_by_reports: opts.citedByReports ?? [],
  };
  const versions: StatisticVersionsResponse = {
    statistic_id: stat.statistic_id,
    latest_version: stat.version,
    items: [
      {
        version: stat.version,
        content_hash: stat.content_hash,
        published_at: stat.published_at,
      },
    ],
  };

  qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, undefined), detail);
  qc.setQueryData(queryKeys.statisticVersions(stat.statistic_id), versions);

  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <NuqsTestingAdapter searchParams="">
        <MemoryRouter initialEntries={[`/statistics/${stat.statistic_id}`]}>
          <Routes>
            <Route path="/statistics/:id" element={<StatisticDetailPage />} />
          </Routes>
        </MemoryRouter>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
}

describe("Phase 4 DIKW 成果库六形态工作台（TDD 核验）", () => {
  it("StatisticsIndexPage 呈现 6 种成果形态筛选、指标回溯链路与无逗号自然中文读数", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const listPage: StatisticListPage = {
      items: V2_SEED_STATISTICS.map((s) => toStatisticListItem(s, s.version)),
      total: V2_SEED_STATISTICS.length,
      limit: 100,
      offset: 0,
    };
    qc.setQueryData(
      queryKeys.statistics({
        q: undefined,
        form: undefined,
        cluster: undefined,
        v3_seq: undefined,
        topic: undefined,
        entity: undefined,
        limit: 50,
      }),
      listPage,
    );

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/statistics"]}>
            <Routes>
              <Route path="/statistics" element={<StatisticsIndexPage />} />
            </Routes>
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    expect(text).toContain("ITEI 研判 · 成果库");
    for (const label of ["全部", "统计图表", "监测简报", "产品图鉴", "技术规格", "结构化表单", "企业名录"]) {
      expect(text).toContain(label);
    }
    expect(text).toContain("指标回溯：");
    expect(html).toContain('href="/system/38"');
    expect(html).toContain('href="/system/01"');
    expect(text).not.toContain("2026-YTD-10");
    expect(text).not.toContain("STAT-");
  });

  it("demoFetch /api/statistics 返回全部 10 项活跃真源成果，且屏蔽 7 项已下线旧原型", async () => {
    const res = await demoFetch("/api/statistics?limit=100");
    expect(res.status).toBe(200);
    const body = (await res.json()) as StatisticListPage;
    const ids = body.items.map((i) => i.statistic_id);
    expect(ids).toHaveLength(10);
    expect(ids).toContain("STAT-TRD-OVERALL-ANNUAL");
    expect(ids).toContain("STAT-TRD-MONTHLY-BRIEFING");
    expect(ids).toContain("STAT-REG-CHANNELS-MATRIX");
    expect(ids).toContain("STAT-REG-INNOV-GALLERY");
    expect(ids).toContain("STAT-PRD-5T-MRI-SPEC");
    expect(ids).toContain("STAT-ENT-BENCHMARK-POOL");
    expect(ids).not.toContain("STAT-REG-CLASS3-TREND");
    expect(ids).not.toContain("STAT-MKT-MRI-PROCUREMENT");

    // 按形态筛选
    const briefRes = await demoFetch("/api/statistics?form=briefing");
    const briefPage = (await briefRes.json()) as StatisticListPage;
    expect(briefPage.items.map((i) => i.statistic_id)).toEqual(["STAT-TRD-MONTHLY-BRIEFING"]);

    // 详情返回被第三层深度报告引用列表
    const uihDetailRes = await demoFetch("/api/statistics/STAT-ENT-UIH-RD-RATIO");
    const uihDetail = (await uihDetailRes.json()) as StatisticDetailResponse;
    expect(uihDetail.is_retired_archive).toBe(false);
    expect(uihDetail.cited_by_reports?.some((r) => r.slug === "mdes-2026q3-high-end-imaging-report")).toBe(true);
  });

  it("StatisticDetailPage 完整分发渲染 6 种成果形态、常显 02 指标回溯与 03 反向引用", async () => {
    // 1. chart + cited_by_reports（联影医疗年报核验）
    const uihStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-ENT-UIH-RD-RATIO")!;
    const chartHtml = renderDetail(uihStat, {
      citedByReports: [
        {
          slug: "mdes-2026q3-high-end-imaging-report",
          title: "中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）",
          issue_label: "2026 年第 3 期",
          pinned_version: "2026.12.1",
        },
      ],
    });
    expect(chartHtml).toContain('data-slot="figure-canvas"');
    expect(chartHtml).toContain("指标回溯与数据边界");
    expect(chartHtml).toContain("被第三层权威发布引用");
    expect(chartHtml).toContain('href="/reports/mdes-2026q3-high-end-imaging-report"');
    expect(chartHtml).not.toContain("企业档案（uih）");

    // 2. briefing（月度运行监测简报）
    const briefDetailRes = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING");
    const briefDetail = (await briefDetailRes.json()) as StatisticDetailResponse;
    const briefHtml = renderDetail(briefDetail.statistic);
    const briefText = stripTags(briefHtml);
    expect(briefText).toContain("监测简报");
    expect(briefText).toContain("一、当期进出口总体规模");
    expect(briefText).toContain("下载可打印简报");

    // 3. matrix_table（三通道注册审评核验对照表）
    const matrixHtml = renderDetail(buildRegChannelsMatrixOutput());
    const matrixText = stripTags(matrixHtml);
    expect(matrixText).toContain("结构化表单");
    expect(matrixText).toContain("已批准上市（个）");
    expect(matrixText).toContain("公示中（项）");
    expect(matrixText).toContain("在审评（项）");
    expect(matrixHtml).toContain('href="/regulation/registrations"');

    // 4. product_gallery（32 张官方产品实拍图鉴）
    const galleryHtml = renderDetail(buildRegProductGalleryOutput());
    const galleryText = stripTags(galleryHtml);
    expect(galleryText).toContain("产品图鉴");
    expect(galleryText).toContain("32 款");
    expect(galleryHtml).toContain("/images/products/");

    // 5. specification（5.0T uMR Jupiter vs 3.0T uMR 880 技术规格对照卡）
    const specHtml = renderDetail(buildMriSpecificationOutput());
    const specText = stripTags(specHtml);
    expect(specText).toContain("技术规格");
    expect(specText).toContain("uMR Jupiter");
    expect(specText).toContain("uMR 880");
    expect(specText).toContain("联影 uMR Jupiter（5.0T 超导磁共振）");
    expect(specHtml).not.toContain("型号档案（umr-jupiter）");

    // 6. enterprise_pool（275 家标杆企业池画廊）
    const poolHtml = renderDetail(buildEnterprisePoolOutput());
    const poolText = stripTags(poolHtml);
    expect(poolText).toContain("企业名录");
    expect(poolText).toContain("275");
    expect(poolText).toContain("Medtech Big 100");
    expect(poolHtml).toContain("/images/enterprises/");
    expect(poolText).toContain("切换深色 Logo 底板");
    expect(poolText).toContain("下载当前企业名录");

    // 7. 已下线历史快照只读提示
    const retiredStat = V2_RETIRED_STATISTIC_SNAPSHOTS.find((s) => s.statistic_id === "STAT-REG-CLASS3-TREND")!;
    const retiredHtml = renderDetail(retiredStat, { isRetired: true });
    expect(stripTags(retiredHtml)).toContain("已从现行发布目录归档下线");
  });
});
