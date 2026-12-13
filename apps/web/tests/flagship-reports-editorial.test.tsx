import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  buildEnterprisePoolOutput,
  buildMriSpecificationOutput,
  buildRegProductGalleryOutput,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogDetailResponse,
  type CatalogPage,
  type CatalogRecord,
  type ReportChapterSpec,
  type Statistic,
  type StatisticDetailResponse,
} from "@mdes/shared";
import { buildHeroSlides, ISSUE } from "../src/content/issue";
import { demoFetch } from "../src/demo/demo-api";
import { ApiError } from "../src/lib/api";
import { queryKeys } from "../src/lib/api/queries";
import ReportDetailPage from "../src/pages/report-detail";
import ReportsPage from "../src/pages/reports";

const GATED_ROUTE_PREFIXES = [
  "/products",
  "/enterprises",
  "/markets",
  "/policies",
  "/standards",
  "/institutions",
  "/sources",
  "/technologies",
  "/ip",
  "/papers",
  "/patents",
  "/swg26",
] as const;

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        retryOnMount: false,
        staleTime: Number.POSITIVE_INFINITY,
        refetchOnWindowFocus: false,
      },
    },
  });
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

describe("旗舰研究报告内容重写、多形态图卡分流、目录去冗余与智库双栏阅读排版（TDD）", () => {
  it("2 篇旗舰报告具备完整 4 章多段落正文、准确政策日期、规范公报数字与零在建死链，旧 2 篇报告标记 featured_in_catalog: false", () => {
    const newReg = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-registration")!;
    const newTrd = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-trade")!;
    const flagship1 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-brf-2026q3")!;
    const flagship2 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-topic-equipment-renewal")!;
    const legacy1 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-brf-2026q2")!;
    const legacy2 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-topic-5t-mri")!;

    expect(newReg).toBeDefined();
    expect(newTrd).toBeDefined();
    expect(flagship1).toBeDefined();
    expect(flagship2).toBeDefined();
    expect(legacy1).toBeDefined();
    expect(legacy2).toBeDefined();

    expect(newReg.title).toBe("2025医疗器械注册报告");
    expect(newTrd.title).toBe("2025医疗器械进出口分析报告");
    expect(newReg.detail.featured_in_catalog).toBe(true);
    expect(newTrd.detail.featured_in_catalog).toBe(true);
    expect(flagship1.detail.featured_in_catalog).toBe(false);
    expect(flagship2.detail.featured_in_catalog).toBe(false);
    expect(legacy1.detail.featured_in_catalog).toBe(false);
    expect(legacy2.detail.featured_in_catalog).toBe(false);

    for (const rep of [newReg, newTrd]) {
      const chapters = rep.detail.chapters as ReportChapterSpec[];
      expect(chapters).toHaveLength(5);
      const serialized = JSON.stringify(rep.detail);
      expect(serialized).not.toMatch(/增长\s*\+/);
      expect(serialized).not.toMatch(/下降\s*-/);
      for (const ch of chapters) {
        expect(Array.isArray(ch.paragraphs)).toBe(true);
        expect((ch.paragraphs ?? []).length).toBeGreaterThanOrEqual(3);
        // 专项断言：两篇 2025 年度旗舰报告每一章均包含非空二级 sections 与三级 items
        expect(Array.isArray(ch.sections), `${rep.id} ${ch.chapter_no} 必须包含 sections`).toBe(true);
        expect((ch.sections ?? []).length, `${rep.id} ${ch.chapter_no} 二级节数应 >= 2`).toBeGreaterThanOrEqual(2);
        for (const sec of ch.sections ?? []) {
          expect(sec.section_no).toMatch(/^（[一二三四五六]）$/);
          expect(sec.title.trim().length).toBeGreaterThanOrEqual(4);
          expect(Array.isArray(sec.items), `${rep.id} ${ch.chapter_no}${sec.section_no} 必须包含三级 items`).toBe(
            true,
          );
          expect(
            (sec.items ?? []).length,
            `${rep.id} ${ch.chapter_no}${sec.section_no} 三级目数应 >= 2`,
          ).toBeGreaterThanOrEqual(2);
          for (const item of sec.items ?? []) {
            expect(item.item_no).toMatch(/^\d+\.$/);
            expect(item.title.trim().length).toBeGreaterThanOrEqual(4);
            expect(item.paragraphs.length).toBeGreaterThanOrEqual(1);
          }
        }
        const allRefs = [...ch.source_refs, ...(ch.citations ?? [])];
        expect(allRefs.length).toBeGreaterThanOrEqual(1);
        for (const ref of allRefs) {
          if (ref.href.startsWith("/")) {
            for (const gated of GATED_ROUTE_PREFIXES) {
              expect(
                ref.href === gated || ref.href.startsWith(`${gated}/`) || ref.href.startsWith(`${gated}?`),
                `${rep.id} ${ch.chapter_no} 不应链接至在建路由 ${ref.href}`,
              ).toBe(false);
            }
          }
        }
      }
    }

    expect((newReg.detail.chapters as ReportChapterSpec[]).map((c) => c.title)).toEqual([
      "注册备案总体情况",
      "境内外准入与重点品类",
      "创新与优先审批进展",
      "技术标准与审评支撑",
      "审评改革与工作建议",
    ]);
    expect((newTrd.detail.chapters as ReportChapterSpec[]).map((c) => c.title)).toEqual([
      "总体规模与省市结构",
      "主要出口品类分析",
      "主要出口市场分布",
      "进口结构与关键零部件",
      "贸易限制与企业出海",
    ]);

    const newRegPins = (newReg.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(newRegPins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-REG-2025-NMPA-OVERVIEW@2026.12.3",
      "STAT-REG-2025-PROVINCIAL-CLASS2@2026.12.3",
      "STAT-REG-2025-DOMESTIC-IMPORT@2026.12.3",
      "STAT-REG-2025-CATEGORY-MATRIX@2026.12.3",
      "STAT-REG-2025-SPECIAL-CHANNELS@2026.12.3",
      "STAT-REG-2025-INNOV-SPECTRUM@2026.12.3",
      "STAT-REG-2025-STANDARDS-SYSTEM@2026.12.3",
    ]);
    const newTrdPins = (newTrd.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(newTrdPins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-TRD-2025-ANNUAL-BALANCE@2026.12.3",
      "STAT-TRD-2025-PROVINCE-REGIME@2026.12.3",
      "STAT-TRD-2025-EXPORT-CATEGORIES@2026.12.3",
      "STAT-TRD-2025-TOP-PARTNERS@2026.12.3",
      "STAT-TRD-2025-IMPORT-CR3@2026.12.3",
      "STAT-TRD-2025-MRI-PARTS@2026.12.3",
      "STAT-TRD-2025-TRADE-BARRIERS@2026.12.3",
      "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS@2026.12.3",
    ]);

    for (const rep of [flagship1, flagship2]) {
      const chapters = rep.detail.chapters as ReportChapterSpec[];
      expect(chapters).toHaveLength(4);
      const serialized = JSON.stringify(rep.detail);
      // 严守公报数字规范：禁止「增长 +」「下降 -」冗余正负号
      expect(serialized).not.toMatch(/增长\s*\+/);
      expect(serialized).not.toMatch(/下降\s*-/);

      for (const ch of chapters) {
        expect(Array.isArray(ch.paragraphs)).toBe(true);
        expect((ch.paragraphs ?? []).length).toBeGreaterThanOrEqual(2);
        const allRefs = [...ch.source_refs, ...(ch.citations ?? [])];
        expect(allRefs.length).toBeGreaterThanOrEqual(1);
        for (const ref of allRefs) {
          if (ref.href.startsWith("/")) {
            for (const gated of GATED_ROUTE_PREFIXES) {
              expect(
                ref.href === gated || ref.href.startsWith(`${gated}/`) || ref.href.startsWith(`${gated}?`),
                `${rep.id} ${ch.chapter_no} 不应链接至在建路由 ${ref.href}`,
              ).toBe(false);
            }
          }
        }
      }
    }

    // 核验报告 1 关键实证数字（无千分位 4980 万元）与 6 张嵌入图卡
    const rep1Text = JSON.stringify(flagship1);
    for (const fact of [
      "1179.68",
      "1031.84",
      "同比增长 13.47%",
      "54.29%",
      "62.42%",
      "75.88%",
      "43.78%",
      "68.29%",
      "64.70%",
      "60.69%",
      "49.45%",
      "275",
      "18.99%",
      "国械注准20223061141",
      "WXZB(2024)-016",
      "4980 万元",
    ]) {
      expect(rep1Text, `报告 1 应包含核验事实 ${fact}`).toContain(fact);
    }
    expect(rep1Text).not.toContain("4,980");
    const rep1Pins = (flagship1.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(rep1Pins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-TRD-OVERALL-ANNUAL@latest",
      "STAT-TRD-MRI-HS8@2026.12.1",
      "STAT-TRD-PARTNER-CR3@2026.12.1",
      "STAT-ENT-UIH-RD-RATIO@2026.12.1",
      "STAT-ENT-BENCHMARK-POOL@2026.12.2",
      "STAT-PRD-5T-MRI-SPEC@2026.12.3",
    ]);

    // 核验报告 2 修正后的政策发布日期（2024 年 5 月发改社会〔2024〕737号、2025 年底发改环资〔2025〕1745号）与图卡版本
    const rep2Text = JSON.stringify(flagship2);
    for (const fact of [
      "国发〔2024〕7号",
      "2024 年 5 月",
      "发改社会〔2024〕737号",
      "发改环资〔2024〕1104号",
      "发改环资〔2025〕13号",
      "2025 年底",
      "发改环资〔2025〕1745号",
      "国卫财务函〔2026〕131号",
      "工信厅联科函〔2023〕218号",
      "41",
      "26",
      "34",
      "32",
      "104.86",
      "同比增长 10.07%",
    ]) {
      expect(rep2Text, `报告 2 应包含核验事实 ${fact}`).toContain(fact);
    }
    expect(rep2Text).not.toContain("同月，国家发展改革委");
    expect(rep2Text).not.toContain("进入 2026 年，国家发展改革委");
    const rep2Pins = (flagship2.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(rep2Pins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-REG-CHANNELS-MATRIX@2026.12.2",
      "STAT-REG-INNOV-GALLERY@latest",
      "STAT-GROWTH-MEDTECH-YOY@2026.12.1",
      "STAT-TRD-MONTHLY-BRIEFING@latest",
    ]);
  });

  it("ReportsPage 目录页采用 MDPI 竖版期刊封面 + 公报导读句 + 紧凑双栏目录 + 表格/图文/封面三视图与三维筛选", () => {
    const qc = createTestQueryClient();
    const allReports = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "report");
    qc.setQueryData(queryKeys.catalog({ kind: "report" }), {
      items: allReports,
      total: allReports.length,
      limit: 50,
      offset: 0,
    } satisfies CatalogPage);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 1. 首屏专著展台与去冗余校验：公报导读句内嵌核心数（无独立 <dl> KPI 指标条）、零生造词、零统计成果库跳转
    expect(text).not.toContain("最新一期");
    expect(text).not.toContain("核心截面数据");
    expect(text).not.toContain("章节体量");
    expect(text).not.toContain("无框图集");
    expect(text).not.toContain("命中");
    expect(html).not.toContain("<dl");
    expect(html).not.toContain("report-hover-preview");
    expect(text).toContain("全部报告");
    expect(text).toContain("共 2 期");
    expect(text).toContain("2025医疗器械注册报告");
    expect(text).toContain("2025医疗器械进出口分析报告");
    expect(text).toContain("41268 项");
    expect(text).toContain("94.02%");
    expect(text).toContain("76 个");
    expect(text).toContain("25 个");
    expect(text).toContain("2082 项");
    expect(text).toContain("1179.68 亿美元");
    expect(text).toContain("注册备案总体情况");
    expect(text).toContain("创新与优先审批");
    expect(text).toContain("技术标准审评支撑");
    expect(text).toContain("阅读完整报告");
    expect(text).not.toContain("2025 年度注册报告 · 2026-12-11");
    expect(text).not.toContain("覆盖 2021–2025 年（核心截面 2025 全年）");
    expect(text).not.toContain("国家药监局本级受理注册申请 14647 项");
    expect(text).not.toContain("中国医疗器械产业链运行监测与高端医学影像专题报告（2026年版）");
    expect(text).not.toContain("医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版）");
    expect(text).not.toContain("中国医疗装备关键零部件进口集中度与供应链韧性评估");
    expect(text).not.toContain("5.0T 超导磁共振技术原理与全流程临床监测专题");
    // 默认三线表表头对齐 /statistics，视图切换器提供 表格 | 图文 | 封面
    expect(text).toContain("报告名称");
    expect(text).toContain("所属领域");
    expect(text).toContain("主要数据");
    expect(text).toContain("章节");
    expect(text).toContain("发布日期");
    expect(text).toContain("表格");
    expect(text).toContain("图文");
    expect(text).toContain("封面");
    expect(html).toContain("<table");
    expect(html).toContain("md:col-span-3");
    expect(html).toContain("md:col-span-9");
    expect(html).not.toContain('href="/statistics"');
    expect(html).not.toContain('href="/sources"');
    expect(html).toContain("?ch=1#ch-1");
    // 默认表格视图仅渲染首屏 1 张竖版期刊封面
    expect(html.match(/<img\b/g) ?? []).toHaveLength(1);

    // 2. 图文视图（?view=editorial）：极简两栏无框横排流
    const editorialViewHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?view=editorial"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const editorialArchiveHtml = editorialViewHtml.slice(editorialViewHtml.indexOf('id="fig-reports-briefings"'));
    expect(editorialArchiveHtml).not.toContain("<table");
    expect(editorialViewHtml.match(/<img\b/g) ?? []).toHaveLength(3);
    expect(stripTags(editorialArchiveHtml)).toContain("2025医疗器械注册报告");
    expect(stripTags(editorialArchiveHtml)).toContain("2025医疗器械进出口分析报告");

    // 3. 封面视图（?view=cover）：MDPI 4 列竖版期刊墙（封面下方仅极简领域框 + 日期 + 共 5 章，零重复摘要）
    const coverViewHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?view=cover"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const coverArchiveHtml = coverViewHtml.slice(coverViewHtml.indexOf('id="fig-reports-briefings"'));
    const coverArchiveText = stripTags(coverArchiveHtml);
    expect(coverArchiveHtml).not.toContain("<table");
    expect(coverViewHtml.match(/<img\b/g) ?? []).toHaveLength(3);
    expect(coverArchiveText).toContain("2025 年度 · 注册准入");
    expect(coverArchiveText).toContain("2025 年度 · 进出口贸易");
    expect(coverArchiveText).toContain("共 5 章");
    expect(coverArchiveText).not.toContain("立足“十四五”收官截面");

    // 4. 专题筛选（?topic=进出口贸易）：仅展示外贸报告并反馈共 1 期
    const tradeFilteredHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?topic=%E8%BF%9B%E5%87%BA%E5%8F%A3%E8%B4%B8%E6%98%93"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(tradeFilteredHtml)).toContain("共 1 期");
    const tradeArchiveText = stripTags(tradeFilteredHtml.slice(tradeFilteredHtml.indexOf('id="fig-reports-briefings"')));
    expect(tradeArchiveText).toContain("2025医疗器械进出口分析报告");
    expect(tradeArchiveText).not.toContain("2025医疗器械注册报告");

    // 5. 关键词检索：同时支持标签关键词（脑机接口）与目录展示的新审定精简章节名（技术标准审评支撑）
    const kwFilteredHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?q=%E8%84%91%E6%9C%BA%E6%8E%A5%E5%8F%A3"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(kwFilteredHtml)).toContain("共 1 期");
    const kwArchiveText = stripTags(kwFilteredHtml.slice(kwFilteredHtml.indexOf('id="fig-reports-briefings"')));
    expect(kwArchiveText).toContain("2025医疗器械注册报告");
    expect(kwArchiveText).not.toContain("2025医疗器械进出口分析报告");

    const shortChapterFilteredHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?q=%E6%8A%80%E6%9C%AF%E6%A0%87%E5%87%86%E5%AE%A1%E8%AF%84%E6%94%AF%E6%92%91"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(shortChapterFilteredHtml)).toContain("共 1 期");
    const shortChapterArchiveText = stripTags(
      shortChapterFilteredHtml.slice(shortChapterFilteredHtml.indexOf('id="fig-reports-briefings"')),
    );
    expect(shortChapterArchiveText).toContain("2025医疗器械注册报告");

    // 6. 指定无匹配年度（?year=2024）：保留 2024 年度筛选并渲染空态，而非静默回落展示 2025 报告
    const unmatchedYearHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?year=2024"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(unmatchedYearHtml).toContain('value="2024" selected=""');
    expect(stripTags(unmatchedYearHtml)).toContain("共 0 期");
    expect(stripTags(unmatchedYearHtml)).toContain("未找到匹配的研究报告");

    // 7. 通用无字封面报告在 ?view=cover 下必须补显可见题名
    const qcExtra = createTestQueryClient();
    const extraReport: CatalogRecord = {
      ...allReports[0]!,
      id: "rep-custom-2026-imaging",
      slug: "custom-2026-imaging-report",
      title: "2026医学影像产业链专题报告",
      period: "2026",
      detail: { ...allReports[0]!.detail, featured_in_catalog: true, published_date: "2026-12-20" },
    };
    qcExtra.setQueryData(queryKeys.catalog({ kind: "report" }), {
      items: [...allReports, extraReport],
      total: allReports.length + 1,
      limit: 50,
      offset: 0,
    } satisfies CatalogPage);
    const extraCoverHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcExtra}>
        <MemoryRouter initialEntries={["/reports?view=cover"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const extraCoverArchiveText = stripTags(
      extraCoverHtml.slice(extraCoverHtml.indexOf('id="fig-reports-briefings"')),
    );
    expect(extraCoverArchiveText).toContain("2026医学影像产业链专题报告");
    expect(extraCoverArchiveText).not.toContain("2025医疗器械注册报告");

    // 8. 空态校验（无匹配关键词）
    const emptyFilteredHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reports?q=nonexistent-xyz"]}>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(emptyFilteredHtml)).toContain("未找到匹配的研究报告");
    expect(stripTags(emptyFilteredHtml)).toContain("清除全部筛选");
  });

  it("ReportDetailPage 按 output_form 原生渲染 Specification/Briefing/MatrixTable，使用 HashRouter 安全引文按钮与干净溯源标注", async () => {
    // 1. 报告 1：验证双栏粘性目录、HashRouter 安全引文 <button>、SpecificationRenderer 实表与干净实时联动标签
    const flagship1 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-brf-2026q3")!;
    const qc1 = createTestQueryClient();
    qc1.setQueryData(queryKeys.catalogDetail("report", flagship1.slug), {
      record: flagship1,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);

    const annualFallback = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-TRD-MRI-HS8")!;
    qc1.setQueryData(queryKeys.statisticDetail("STAT-TRD-OVERALL-ANNUAL", ""), {
      statistic: {
        ...annualFallback,
        statistic_id: "STAT-TRD-OVERALL-ANNUAL",
        slug: "china-medtech-annual-trade-balance",
        version: "2026-10.20bd2985.r3",
        title: "中国医疗器械年度进出口总额与贸易差额走势",
        coverage: { ...annualFallback.coverage, time_span: "2022–2026 年 10 月" },
      },
      latest_version: "2026-10.20bd2985.r3",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);

    const mriSpec = buildMriSpecificationOutput();
    const latestVerMap = new Map(V2_SEED_STATISTICS.map((s) => [s.statistic_id, s.version]));
    for (const histStat of V2_HISTORICAL_STATISTIC_VERSIONS) {
      qc1.setQueryData(queryKeys.statisticDetail(histStat.statistic_id, histStat.version), {
        statistic: histStat,
        latest_version: latestVerMap.get(histStat.statistic_id) ?? histStat.version,
        is_historical_version: true,
        related: [],
      } satisfies StatisticDetailResponse);
    }
    for (const stat of V2_SEED_STATISTICS) {
      qc1.setQueryData(queryKeys.statisticDetail(stat.statistic_id, stat.version), {
        statistic: stat.statistic_id === "STAT-PRD-5T-MRI-SPEC" ? mriSpec : stat,
        latest_version: stat.version,
        is_historical_version: false,
        related: [],
      } satisfies StatisticDetailResponse);
    }

    const html1 = renderToStaticMarkup(
      <QueryClientProvider client={qc1}>
        <MemoryRouter initialEntries={[`/reports/${flagship1.slug}`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text1 = stripTags(html1);

    // 双栏粘性目录（lg:top-20）与结构锚点
    expect(html1).toContain("lg:grid-cols-12");
    expect(html1).toContain("lg:col-span-3");
    expect(html1).toContain("lg:sticky");
    expect(html1).toContain("lg:top-20");
    expect(html1).toContain("lg:col-span-9");
    expect(html1).toContain('aria-label="报告章节导航"');
    expect(text1).toContain("报告目录");
    expect(text1).toContain("摘要：");
    expect(text1).toContain("本报告由机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室完成");
    expect(text1).not.toContain("出版与溯源说明");
    expect(text1).not.toContain("本章数据与依据");
    expect(text1).toContain("锁定版本 v2026.12.1（已有新版 v2026.12.3）");
    expect(text1).not.toContain("实时联动快照");
    expect(text1).toContain("参考文献与数据溯源");
    expect(html1).toContain('id="report-references"');
    // 摘要分类数字高亮：规模深蓝、结构琥珀、增速/研发明蓝
    expect(html1).toContain("text-brand-navy");
    expect(html1).toContain("text-warning");
    expect(html1).toContain("text-link");

    // HashRouter 安全的文内引文 <button type="button">（绝不出现裸 href="#ref-"）
    expect(html1).not.toContain('href="#ref-');
    expect(html1).toContain('aria-label="跳转至参考文献 [1]"');
    expect(html1).toContain("align-super");

    // 正式出版图序 + SpecificationRenderer（真规格对照表而非 5 vs 3 柱图）+ 无裸露哈希版本后缀 + 全页跳转新窗口打开
    expect(text1).toContain("图 1");
    expect(text1).toContain("图 6");
    expect(text1).not.toContain("20bd2985");
    expect(text1).not.toContain("研究报告锁定快照 · STAT-");
    expect(html1).toContain('aria-label="技术规格对照"');
    expect(text1).toContain("仅看差异项");
    expect(text1).toContain("查看完整规格与出处");
    // 核验正文与参考文献区全部跳转链接均带 target="_blank"（面包屑除外）
    const bodySectionHtml = html1.slice(html1.indexOf("<aside"));
    const bodyLinks = bodySectionHtml.match(/<a\b[^>]*>/g) ?? [];
    expect(bodyLinks.length).toBeGreaterThan(10);
    for (const anchor of bodyLinks) {
      expect(anchor, `报告页内跳转链接应在新窗口打开: ${anchor}`).toContain('target="_blank"');
    }

    // 2. 报告 2：验证 MatrixTableRenderer、BriefingRenderer（由 demo-api 带真实 demo categories 派生）与 404 温和 info 提示
    const flagship2 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-topic-equipment-renewal")!;
    const demoBriefRes = await demoFetch("/api/statistics/STAT-TRD-MONTHLY-BRIEFING");
    expect(demoBriefRes.status).toBe(200);
    const demoBriefDetail = (await demoBriefRes.json()) as StatisticDetailResponse;
    expect(demoBriefDetail.statistic.artifact_payload?.kind).toBe("briefing");

    const qc2 = createTestQueryClient();
    qc2.setQueryData(queryKeys.catalogDetail("report", flagship2.slug), {
      record: flagship2,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    const histChannels2026122 = V2_HISTORICAL_STATISTIC_VERSIONS.find(
      (s) => s.statistic_id === "STAT-REG-CHANNELS-MATRIX" && s.version === "2026.12.2",
    )!;
    qc2.setQueryData(queryKeys.statisticDetail("STAT-REG-CHANNELS-MATRIX", "2026.12.2"), {
      statistic: histChannels2026122,
      latest_version: "2026.12.3",
      is_historical_version: true,
      related: [],
    } satisfies StatisticDetailResponse);
    const yoyStat = V2_HISTORICAL_STATISTIC_VERSIONS.find(
      (s) => s.statistic_id === "STAT-GROWTH-MEDTECH-YOY" && s.version === "2026.12.1",
    )!;
    qc2.setQueryData(queryKeys.statisticDetail("STAT-GROWTH-MEDTECH-YOY", "2026.12.1"), {
      statistic: yoyStat,
      latest_version: "2026.12.3",
      is_historical_version: true,
      related: [],
    } satisfies StatisticDetailResponse);
    qc2.setQueryData(queryKeys.statisticDetail("STAT-TRD-MONTHLY-BRIEFING", ""), demoBriefDetail);

    // 模拟实时图鉴 404：应呈现温和 info 提示而非 danger 红框
    await qc2
      .fetchQuery({
        queryKey: queryKeys.statisticDetail("STAT-REG-INNOV-GALLERY", ""),
        queryFn: async () => {
          throw new ApiError({ status: 404, code: "NOT_FOUND", message: "not found" });
        },
        retry: false,
      })
      .catch(() => undefined);

    const html2 = renderToStaticMarkup(
      <QueryClientProvider client={qc2}>
        <MemoryRouter initialEntries={[`/reports/${flagship2.slug}`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text2 = stripTags(html2);

    expect(text2).toContain("按审批通道");
    expect(text2).toContain("合计");
    expect(text2).toContain("查看完整统计报表");
    expect(html2).toContain('aria-label="当月主要指标"');
    expect(html2).toContain('aria-label="监测简报正文"');
    expect(text2).toContain("查看完整月度简报");
    expect(text2).toContain("当前环境尚未发布最新实时统计快照");

    // 3. ID 不一致防御：若缓存返回错误 statistic_id 必须拒绝渲染
    const qcMismatchId = createTestQueryClient();
    qcMismatchId.setQueryData(queryKeys.catalogDetail("report", flagship1.slug), {
      record: flagship1,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    const wrongStat: Statistic = {
      ...yoyStat,
      statistic_id: "STAT-WRONG-ID",
      slug: "wrong-slug",
      version: "2026.12.1",
    };
    qcMismatchId.setQueryData(queryKeys.statisticDetail("STAT-ENT-UIH-RD-RATIO", "2026.12.1"), {
      statistic: wrongStat,
      latest_version: "2026.12.1",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);
    const mismatchIdHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcMismatchId}>
        <MemoryRouter initialEntries={[`/reports/${flagship1.slug}`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(mismatchIdHtml)).toContain("与目标 STAT-ENT-UIH-RD-RATIO 不一致，已拒绝渲染");
  });

  it("ISSUE.homepageBriefings 与 buildHeroSlides 全部指向 2 篇旗舰报告及开放 MVP 工作台，零在建路由", () => {
    expect(ISSUE.homepageBriefings).toHaveLength(2);
    expect(ISSUE.homepageBriefings.map((b) => b.href)).toEqual([
      "/reports/mdes-2025-medical-device-registration-report",
      "/reports/mdes-2025-medical-device-trade-report",
    ]);

    const slides = buildHeroSlides();
    expect(slides).toHaveLength(4);
    expect(slides.map((s) => s.href)).toEqual([
      "/reports/mdes-2025-medical-device-registration-report",
      "/reports/mdes-2025-medical-device-trade-report",
      "/trade",
      "/regulation/registrations",
    ]);
  });

  it("双旗舰报告详情页渲染 h3/h4 多级标题、按节就近穿插统计图卡零重复、左侧二级 TOC 联动、五类直角引文徽标，且保留 4 篇归档旧报告与 ?v=2026.12.1 历史快照回放", async () => {
    const newReg = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-registration")!;
    const newTrd = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-trade")!;

    const seedAll2025Stats = (qc: QueryClient) => {
      for (const stat of V2_SEED_STATISTICS) {
        qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, stat.version), {
          statistic: stat,
          latest_version: stat.version,
          is_historical_version: false,
          related: [],
        } satisfies StatisticDetailResponse);
      }
    };

    // 1. 《2025医疗器械注册报告》第四章《技术标准与审评支撑》定位渲染校验
    const qcReg = createTestQueryClient();
    qcReg.setQueryData(queryKeys.catalogDetail("report", newReg.slug), {
      record: newReg,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    seedAll2025Stats(qcReg);

    const regHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcReg}>
        <MemoryRouter initialEntries={[`/reports/${newReg.slug}?ch=4#ch-4-reg-ch4-s1`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const regText = stripTags(regHtml);

    // 二级 <h3> 与三级 <h4> 标题渲染校验
    const regH3Matches = regHtml.match(/<h3\b[^>]*id="ch-\d+-[^"]+-heading"[^>]*>[\s\S]*?<\/h3>/g) ?? [];
    const regH4Matches = regHtml.match(/<h4\b[^>]*>[\s\S]*?<\/h4>/g) ?? [];
    expect(regH3Matches).toHaveLength(13);
    expect(regH4Matches).toHaveLength(33);
    expect(regH3Matches.some((h) => stripTags(h).includes("（一）国家与行业标准构成"))).toBe(true);
    expect(regH3Matches.some((h) => stripTags(h).includes("（二）新兴领域与工作组协同"))).toBe(true);
    expect(regH4Matches.some((h) => stripTags(h).includes("1. 现行两千项标准结构"))).toBe(true);
    expect(regH4Matches.some((h) => stripTags(h).includes("1. 脑机接口首发新行标"))).toBe(true);

    // 左侧二级 TOC 自动展开当前激活第四章子目录并标记 aria-current="location"
    const regTocCh4Match = regHtml.match(/data-testid="toc-sections-ch-4"[\s\S]*?<\/div>/);
    expect(regTocCh4Match).not.toBeNull();
    expect(stripTags(regTocCh4Match![0])).toContain("（一）国家与行业标准构成");
    expect(stripTags(regTocCh4Match![0])).toContain("（二）新兴领域与工作组协同");
    expect(stripTags(regTocCh4Match![0])).toContain("（三）指导原则与临床机构");
    expect(regTocCh4Match![0]).toContain('aria-current="location"');

    // 按小节就近穿插统计图卡且绝不在章尾或他节重复渲染
    const regCh4Sec1Start = regHtml.indexOf('id="ch-4-reg-ch4-s1"');
    const regCh4Sec2Start = regHtml.indexOf('id="ch-4-reg-ch4-s2"');
    const regCh5Start = regHtml.indexOf('id="ch-5"');
    expect(regCh4Sec1Start).toBeGreaterThan(0);
    expect(regCh4Sec2Start).toBeGreaterThan(regCh4Sec1Start);
    const regCh4Sec1Html = regHtml.slice(regCh4Sec1Start, regCh4Sec2Start);
    const regCh4RestHtml = regHtml.slice(regCh4Sec2Start, regCh5Start);
    expect(regCh4Sec1Html).toContain('id="fig-report-7-stat-reg-2025-standards-system"');
    expect(stripTags(regCh4Sec1Html)).toContain("图 7");
    expect(stripTags(regCh4Sec1Html)).toContain("2082");
    expect(regCh4RestHtml).not.toContain("stat-reg-2025-standards-system");

    const regFigIds = regHtml.match(/id="fig-report-\d+-[a-z0-9-]+"/g) ?? [];
    expect(regFigIds).toHaveLength(7);
    expect(new Set(regFigIds).size).toBe(7);

    // 五类直角信源分类徽标全部齐备且零圆角
    const regRefHtml = regHtml.slice(regHtml.indexOf('id="report-references"'));
    for (const [kind, label] of [
      ["official", "官方公报与法规"],
      ["corporate", "上市公司年报"],
      ["industry", "行业协会统计"],
      ["research", "市场与机构研报"],
      ["platform", "平台监测数据"],
    ] as const) {
      expect(regRefHtml).toContain(`data-citation-kind="${kind}"`);
      expect(stripTags(regRefHtml)).toContain(label);
    }
    expect(regRefHtml).not.toContain("rounded-");
    expect(regText).toContain("SAC/SWG26");

    // 2. 《2025医疗器械进出口分析报告》第五章《贸易限制与企业出海》双三线表就近穿插校验
    const qcTrd = createTestQueryClient();
    qcTrd.setQueryData(queryKeys.catalogDetail("report", newTrd.slug), {
      record: newTrd,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    seedAll2025Stats(qcTrd);

    const trdHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcTrd}>
        <MemoryRouter initialEntries={[`/reports/${newTrd.slug}?ch=5#ch-5-trd-ch5-s1`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const trdH3Matches = trdHtml.match(/<h3\b[^>]*id="ch-\d+-[^"]+-heading"[^>]*>[\s\S]*?<\/h3>/g) ?? [];
    const trdH4Matches = trdHtml.match(/<h4\b[^>]*>[\s\S]*?<\/h4>/g) ?? [];
    expect(trdH3Matches).toHaveLength(14);
    expect(trdH4Matches).toHaveLength(35);

    const trdTocCh5Match = trdHtml.match(/data-testid="toc-sections-ch-5"[\s\S]*?<\/div>/);
    expect(trdTocCh5Match).not.toBeNull();
    expect(stripTags(trdTocCh5Match![0])).toContain("（一）美欧关税与采购限制");
    expect(stripTags(trdTocCh5Match![0])).toContain("（二）上市企业境外业务");
    expect(stripTags(trdTocCh5Match![0])).toContain("（三）下一步工作建议");

    const trdSec1Start = trdHtml.indexOf('id="ch-5-trd-ch5-s1"');
    const trdSec2Start = trdHtml.indexOf('id="ch-5-trd-ch5-s2"');
    const trdSec3Start = trdHtml.indexOf('id="ch-5-trd-ch5-s3"');
    const trdRefStart = trdHtml.indexOf('id="report-references"');
    const trdSec1Html = trdHtml.slice(trdSec1Start, trdSec2Start);
    const trdSec2Html = trdHtml.slice(trdSec2Start, trdSec3Start);
    const trdSec3Html = trdHtml.slice(trdSec3Start, trdRefStart);

    expect(trdSec1Html).toContain('id="fig-report-7-stat-trd-2025-trade-barriers"');
    expect(stripTags(trdSec1Html)).toContain("(EU) 2025/1197");
    expect(stripTags(trdSec1Html)).toContain("财库〔2025〕19号");
    expect(trdSec2Html).toContain('id="fig-report-8-stat-trd-2025-leading-firms-overseas"');
    expect(stripTags(trdSec2Html)).toContain("迈瑞医疗");
    expect(stripTags(trdSec2Html)).toContain("176.50");
    expect(stripTags(trdSec2Html)).toContain("联影医疗");
    expect(stripTags(trdSec2Html)).toContain("34.31");
    expect(trdSec3Html).not.toContain("fig-report-");

    const trdFigIds = trdHtml.match(/id="fig-report-\d+-[a-z0-9-]+"/g) ?? [];
    expect(trdFigIds).toHaveLength(8);
    expect(new Set(trdFigIds).size).toBe(8);

    const trdRefHtml = trdHtml.slice(trdRefStart);
    for (const label of ["官方公报与法规", "上市公司年报", "行业协会统计", "市场与机构研报", "平台监测数据"]) {
      expect(stripTags(trdRefHtml)).toContain(label);
    }

    // 3. 补齐的 ProductGalleryRenderer 与 EnterprisePoolRenderer 报告内嵌分支验证
    const qcEmbed = createTestQueryClient();
    const syntheticEmbedReport: CatalogRecord = {
      ...newReg,
      id: "rep-embed-gallery-pool-check",
      slug: "embed-gallery-pool-check",
      detail: {
        ...newReg.detail,
        chapters: [
          {
            ...(newReg.detail.chapters as ReportChapterSpec[])[0]!,
            sections: [
              {
                section_id: "embed-s1",
                section_no: "（一）",
                title: "产品图鉴与企业池内嵌验证",
                items: [{ item_no: "1.", title: "双渲染器挂载", paragraphs: ["验证图鉴与企业名录内嵌渲染。"] }],
                pinned_statistics: [
                  { statistic_id: "STAT-REG-INNOV-GALLERY", version: "2026.12.3", figure_no: "图 1" },
                  { statistic_id: "STAT-ENT-BENCHMARK-POOL", version: "2026.12.3", figure_no: "图 2" },
                ],
              },
            ],
            pinned_statistics: [
              { statistic_id: "STAT-REG-INNOV-GALLERY", version: "2026.12.3", figure_no: "图 1" },
              { statistic_id: "STAT-ENT-BENCHMARK-POOL", version: "2026.12.3", figure_no: "图 2" },
            ],
          },
        ],
      },
    };
    qcEmbed.setQueryData(queryKeys.catalogDetail("report", syntheticEmbedReport.slug), {
      record: syntheticEmbedReport,
      related_records: [],
      related_statistics: [],
    } satisfies CatalogDetailResponse);
    qcEmbed.setQueryData(queryKeys.statisticDetail("STAT-REG-INNOV-GALLERY", "2026.12.3"), {
      statistic: buildRegProductGalleryOutput(),
      latest_version: "2026.12.3",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);
    qcEmbed.setQueryData(queryKeys.statisticDetail("STAT-ENT-BENCHMARK-POOL", "2026.12.3"), {
      statistic: buildEnterprisePoolOutput(),
      latest_version: "2026.12.3",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);
    const embedHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcEmbed}>
        <MemoryRouter initialEntries={[`/reports/${syntheticEmbedReport.slug}`]}>
          <Routes>
            <Route path="/reports/:slug" element={<ReportDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(stripTags(embedHtml)).toContain("查看完整产品图鉴");
    expect(stripTags(embedHtml)).toContain("查看完整企业名录");

    // 4. 回归断言：4 篇退居归档旧报告直链回放全部可读，且原 11 项 ?v=2026.12.1 历史锁版快照全部可正常读取
    for (const archivedSlug of [
      "mdes-2026q3-high-end-imaging-report",
      "mdes-topic-equipment-renewal-policy",
      "mdes-2026q2-customs-supply-chain-briefing",
      "mdes-topic-5t-mri-clinical-chain",
    ]) {
      const archivedRes = await demoFetch(`/api/catalog/report/${archivedSlug}`);
      expect(archivedRes.status, `归档旧报告 ${archivedSlug} 直链应保持可读`).toBe(200);
      const archivedBody = (await archivedRes.json()) as CatalogDetailResponse;
      expect(archivedBody.record.slug).toBe(archivedSlug);
      expect(archivedBody.record.detail.featured_in_catalog).toBe(false);
    }

    for (const histId of [
      "STAT-REG-2025-NMPA-OVERVIEW",
      "STAT-REG-2025-DOMESTIC-IMPORT",
      "STAT-REG-2025-CATEGORY-MATRIX",
      "STAT-REG-2025-SPECIAL-CHANNELS",
      "STAT-REG-2025-PROVINCIAL-CLASS2",
      "STAT-TRD-2025-ANNUAL-BALANCE",
      "STAT-TRD-2025-PROVINCE-REGIME",
      "STAT-TRD-2025-EXPORT-CATEGORIES",
      "STAT-TRD-2025-TOP-PARTNERS",
      "STAT-TRD-2025-IMPORT-CR3",
      "STAT-TRD-2025-MRI-PARTS",
    ]) {
      const histRes = await demoFetch(`/api/statistics/${histId}?v=2026.12.1`);
      expect(histRes.status, `${histId}?v=2026.12.1 历史快照应可正常读取`).toBe(200);
      const histBody = (await histRes.json()) as StatisticDetailResponse;
      expect(histBody.statistic.version).toBe("2026.12.1");
      expect(histBody.latest_version).toBe("2026.12.3");
      expect(histBody.is_historical_version).toBe(true);
    }

    for (const hist122Id of [
      "STAT-REG-2025-NMPA-OVERVIEW",
      "STAT-REG-2025-DOMESTIC-IMPORT",
      "STAT-REG-2025-CATEGORY-MATRIX",
      "STAT-REG-2025-SPECIAL-CHANNELS",
      "STAT-REG-2025-PROVINCIAL-CLASS2",
      "STAT-REG-2025-INNOV-SPECTRUM",
      "STAT-REG-2025-STANDARDS-SYSTEM",
      "STAT-TRD-2025-ANNUAL-BALANCE",
      "STAT-TRD-2025-PROVINCE-REGIME",
      "STAT-TRD-2025-EXPORT-CATEGORIES",
      "STAT-TRD-2025-TOP-PARTNERS",
      "STAT-TRD-2025-IMPORT-CR3",
      "STAT-TRD-2025-MRI-PARTS",
      "STAT-TRD-2025-TRADE-BARRIERS",
      "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
    ]) {
      const hist122Res = await demoFetch(`/api/statistics/${hist122Id}?v=2026.12.2`);
      expect(hist122Res.status, `${hist122Id}?v=2026.12.2 历史快照应可正常读取`).toBe(200);
      const hist122Body = (await hist122Res.json()) as StatisticDetailResponse;
      expect(hist122Body.statistic.version).toBe("2026.12.2");
      expect(hist122Body.latest_version).toBe("2026.12.3");
      expect(hist122Body.is_historical_version).toBe(true);
    }
  }, 15_000);

  it("双旗舰报告内嵌图表/三线表极简排版契约：唯一单行短图题（14～16字）、零双标题、零副标题行、零表底注记、单表隐藏表1重复头", () => {
    const newReg = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-registration")!;
    const newTrd = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "rep-flagship-2025-trade")!;

    const renderFullReport = (record: CatalogRecord) => {
      const qc = createTestQueryClient();
      qc.setQueryData(queryKeys.catalogDetail("report", record.slug), {
        record,
        related_records: [],
        related_statistics: [],
      } satisfies CatalogDetailResponse);
      for (const stat of V2_SEED_STATISTICS) {
        qc.setQueryData(queryKeys.statisticDetail(stat.statistic_id, stat.version), {
          statistic: stat,
          latest_version: stat.version,
          is_historical_version: false,
          related: [],
        } satisfies StatisticDetailResponse);
      }
      return renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[`/reports/${record.slug}`]}>
            <Routes>
              <Route path="/reports/:slug" element={<ReportDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    };

    const regHtml = renderFullReport(newReg);
    const trdHtml = renderFullReport(newTrd);

    const expectedRegFigures = [
      ["图 1", "fig-report-1-stat-reg-2025-nmpa-overview", "国家药监局注册批准量及事项构成"],
      ["图 2", "fig-report-2-stat-reg-2025-provincial-class2", "省级境内二类批准总量与首次注册"],
      ["图 3", "fig-report-3-stat-reg-2025-domestic-import", "境内三类与进口首次注册量对比"],
      ["图 4", "fig-report-4-stat-reg-2025-category-matrix", "分管理类别与体外诊断注册结构"],
      ["图 5", "fig-report-5-stat-reg-2025-special-channels", "创新与优先审批器械年度获批数"],
      ["图 6", "fig-report-6-stat-reg-2025-innov-spectrum", "创新器械目录分布与累计省域构成"],
      ["图 7", "fig-report-7-stat-reg-2025-standards-system", "现行医疗器械标准构成与年度新发"],
    ] as const;

    const expectedTrdFigures = [
      ["图 1", "fig-report-1-stat-trd-2025-annual-balance", "医疗器械年度进出口额与贸易顺差"],
      ["图 2", "fig-report-2-stat-trd-2025-province-regime", "前十大外贸省市与海关贸易方式"],
      ["图 3", "fig-report-3-stat-trd-2025-export-categories", "十一大海关品类出口额与上年对比"],
      ["图 4", "fig-report-4-stat-trd-2025-top-partners", "前十二大贸易伙伴进出口双向对比"],
      ["图 5", "fig-report-5-stat-trd-2025-import-cr3", "主要海关品类进口来源集中度排名"],
      ["图 6", "fig-report-6-stat-trd-2025-mri-parts", "磁共振整机与专用零件进口额对比"],
      ["图 7", "fig-report-7-stat-trd-2025-trade-barriers", "中外医疗器械主要贸易与采购政策"],
      ["图 8", "fig-report-8-stat-trd-2025-leading-firms-overseas", "代表性上市械企境外收入与研产布局"],
    ] as const;

    const extractFigureSection = (fullHtml: string, figId: string) => {
      const start = fullHtml.indexOf(`id="${figId}"`);
      expect(start, `应找到内嵌图卡锚点 ${figId}`).toBeGreaterThan(0);
      // 向前检查 160 字符：卡片外上方绝不渲染旧外层标题包装（label tabular-nums + body-sm font-semibold）
      const beforeSnippet = fullHtml.slice(Math.max(0, start - 160), start);
      expect(beforeSnippet).not.toContain("body-sm font-semibold text-ink");

      // 截取到下一个图卡、下一小节/章或参考文献之前
      const rest = fullHtml.slice(start);
      const nextBoundaries = [
        rest.indexOf('id="fig-report-', 20),
        rest.indexOf('<section id="ch-', 20),
        rest.indexOf('<article id="ch-', 20),
        rest.indexOf('id="report-references"', 20),
      ].filter((idx) => idx > 0);
      const endOffset = nextBoundaries.length > 0 ? Math.min(...nextBoundaries) : rest.length;
      return rest.slice(0, endOffset);
    };

    for (const [html, list] of [
      [regHtml, expectedRegFigures],
      [trdHtml, expectedTrdFigures],
    ] as const) {
      for (const [figNo, figId, shortTitle] of list) {
        expect(shortTitle.length, `${shortTitle} 必须为 14～16 字短标题`).toBeGreaterThanOrEqual(14);
        expect(shortTitle.length, `${shortTitle} 必须为 14～16 字短标题`).toBeLessThanOrEqual(16);

        const figHtml = extractFigureSection(html, figId);
        const figText = stripTags(figHtml);

        // 1. 仅渲染唯一一道 <h3> 图题（含 图 X 与短标题），无外层+内层重复标题
        const h3List = figHtml.match(/<h3\b[^>]*>[\s\S]*?<\/h3>/g) ?? [];
        expect(h3List, `${figId} 框内仅允许唯一一道 <h3> 主图题`).toHaveLength(1);
        const h3Text = stripTags(h3List[0]!);
        expect(h3Text).toContain(figNo);
        expect(h3Text).toContain(shortTitle);

        // 可见文本中短标题仅出现 1 次（排除 sr-only 的 <caption> 与 aria-label 属性）
        const visibleOnlyHtml = figHtml.replace(/<caption\b[^>]*>[\s\S]*?<\/caption>/g, "");
        const visibleOnlyText = stripTags(visibleOnlyHtml);
        expect(visibleOnlyText.split(shortTitle).length - 1, `${figId} 可见图题严禁重复出现`).toBe(1);

        // 2. 不渲染任何副标题 <p class="body-sm text-ink-muted">，且无冗余单位/年度副标题行
        expect(figHtml).not.toContain('<p class="body-sm text-ink-muted">');
        expect(figText).not.toContain("2021–2025 年度 ·");
        expect(figText).not.toContain("· 单位：");

        // 3. 不渲染任何表底「注：」附注与红色「口径调整」提示条
        expect(figText).not.toContain("注：");
        expect(figText).not.toContain("口径调整（");
      }
    }

    // 4. 专项校验单表 STAT-TRD-2025-TRADE-BARRIERS（外贸图 7）：绝不渲染内部 <h2>「表 1：...」重复标题
    const trdFig7Html = extractFigureSection(trdHtml, "fig-report-7-stat-trd-2025-trade-barriers");
    expect(trdFig7Html).not.toMatch(/<h2\b/);
    expect(stripTags(trdFig7Html)).not.toContain("表 1");

    // 对照校验多子表 STAT-REG-2025-CATEGORY-MATRIX（注册图 4）：多表模式下正常保留子表区分标题且零表底注记
    const regFig4Html = extractFigureSection(regHtml, "fig-report-4-stat-reg-2025-category-matrix");
    expect(stripTags(regFig4Html)).toContain("表 1");
    expect(stripTags(regFig4Html)).toContain("表 2");
    expect(stripTags(regFig4Html)).not.toContain("注：各省");
    expect(stripTags(regHtml)).not.toContain("锁定版本 v");
    expect(stripTags(trdHtml)).not.toContain("锁定版本 v");
  });
});
