import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  buildMriSpecificationOutput,
  buildRegChannelsMatrixOutput,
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

    const newRegPins = (newReg.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(newRegPins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-REG-2025-NMPA-OVERVIEW@2026.12.1",
      "STAT-REG-2025-DOMESTIC-IMPORT@2026.12.1",
      "STAT-REG-2025-CATEGORY-MATRIX@2026.12.1",
      "STAT-REG-2025-SPECIAL-CHANNELS@2026.12.1",
      "STAT-REG-2025-PROVINCIAL-CLASS2@2026.12.1",
    ]);
    const newTrdPins = (newTrd.detail.chapters as ReportChapterSpec[]).flatMap((c) => c.pinned_statistics);
    expect(newTrdPins.map((p) => `${p.statistic_id}@${p.version}`)).toEqual([
      "STAT-TRD-2025-ANNUAL-BALANCE@2026.12.1",
      "STAT-TRD-2025-PROVINCE-REGIME@2026.12.1",
      "STAT-TRD-2025-EXPORT-CATEGORIES@2026.12.1",
      "STAT-TRD-2025-TOP-PARTNERS@2026.12.1",
      "STAT-TRD-2025-IMPORT-CR3@2026.12.1",
      "STAT-TRD-2025-MRI-PARTS@2026.12.1",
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
    expect(text).toContain("1179.68 亿美元");
    expect(text).toContain("注册准入总体格局");
    expect(text).toContain("创新优先通道突破");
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

    // 5. 关键词检索：同时支持标签关键词（脑机接口）与目录展示的精简章节名（创新优先通道突破）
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
        <MemoryRouter initialEntries={["/reports?q=%E5%88%9B%E6%96%B0%E4%BC%98%E5%85%88%E9%80%9A%E9%81%93%E7%AA%81%E7%A0%B4"]}>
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
    expect(text1).not.toContain("锁定版本 v2026.12.1");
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
    qc2.setQueryData(queryKeys.statisticDetail("STAT-REG-CHANNELS-MATRIX", "2026.12.2"), {
      statistic: buildRegChannelsMatrixOutput(),
      latest_version: "2026.12.2",
      is_historical_version: false,
      related: [],
    } satisfies StatisticDetailResponse);
    const yoyStat = V2_SEED_STATISTICS.find((s) => s.statistic_id === "STAT-GROWTH-MEDTECH-YOY")!;
    qc2.setQueryData(queryKeys.statisticDetail("STAT-GROWTH-MEDTECH-YOY", "2026.12.1"), {
      statistic: yoyStat,
      latest_version: "2026.12.1",
      is_historical_version: false,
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
});
