import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import {
  detectCatalogAliasCorrection,
  V2_SEED_CATALOG_RECORDS,
  type CatalogPage,
  type GlobalSearchResult,
} from "@mdes/shared";
import { SYSTEM_INDICATORS } from "../src/content/system-v3";
import { queryKeys } from "../src/lib/api/queries";
import DesignPage from "../src/pages/design";
import InstitutionsQueryPage from "../src/pages/institutions";
import PoliciesQueryPage from "../src/pages/policies";
import RegistrationsQueryPage from "../src/pages/registrations";
import GlobalSearchPage from "../src/pages/search";
import SourcesQueryPage from "../src/pages/sources";
import StandardsQueryPage from "../src/pages/standards";
import SystemPage from "../src/pages/system";
import SystemDetailPage from "../src/pages/system-detail";

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

describe("Batch 4：资料查询页、全站检索、指标体系与组件验收页极简契约", () => {
  it("StandardsQueryPage 移除「误写纠偏测试」按钮与眉标导语，但查询 GB 9706.233-2020 仍自动触发 YY 9706.233-2021 纠偏提示与警示标签", () => {
    const seedStandards = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "standard");
    const yyStd = seedStandards.find((r) => r.id === "std-yy-9706-233-2021")!;
    const aliasCorrection = detectCatalogAliasCorrection("GB 9706.233-2020", seedStandards)!;
    expect(aliasCorrection.canonical_code).toBe("YY 9706.233-2021");

    // 1. 默认无检索词视图：无「误写纠偏测试」按钮、无 V3 指标眉标、无面包屑
    const qcDefault = createTestQueryClient();
    qcDefault.setQueryData(
      queryKeys.catalog({ kind: "standard", q: undefined, subkind: undefined, limit: 100 }),
      { items: seedStandards, total: seedStandards.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const defaultHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcDefault}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/standards"]}>
            <StandardsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const defaultText = stripTags(defaultHtml);
    expect(defaultHtml).toContain("<h1");
    expect(defaultText).not.toContain("误写纠偏测试");
    expect(defaultText).not.toContain("常用标准核验示范");
    expect(defaultText).not.toContain("V3 指标");
    expect(defaultHtml).not.toContain('aria-label="位置"');
    expect(defaultText).toContain("YY 9706.233-2021");

    // 2. 通过 URL /standards?q=GB+9706.233-2020 访问：自动触发纠偏 Notice 与警示 Tag
    const qcCorrected = createTestQueryClient();
    qcCorrected.setQueryData(
      queryKeys.catalog({ kind: "standard", q: "GB 9706.233-2020", subkind: undefined, limit: 100 }),
      {
        items: [yyStd],
        total: 1,
        limit: 100,
        offset: 0,
        alias_correction: aliasCorrection,
      } satisfies CatalogPage,
    );
    const correctedHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcCorrected}>
        <NuqsTestingAdapter searchParams="q=GB+9706.233-2020">
          <MemoryRouter initialEntries={["/standards?q=GB+9706.233-2020"]}>
            <StandardsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const correctedText = stripTags(correctedHtml);
    expect(correctedText).not.toContain("误写纠偏测试");
    expect(correctedText).toContain("标准编号纠偏提示：您输入的「GB 9706.233-2020」现行规范编号为 YY 9706.233-2021");
    expect(correctedText).toContain("标准纠偏");
    expect(correctedHtml).toContain('data-testid="std-row-std-yy-9706-233-2021"');
    expect(correctedText).toContain("YY 9706.233-2021");
  });

  it("Registrations / Institutions / Policies / Sources 四页统一使用 PageHead、去 V3 眉标与演示按钮并保留核心核验能力", () => {
    // Registrations
    const regSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "registration");
    const qcReg = createTestQueryClient();
    qcReg.setQueryData(
      queryKeys.catalog({ kind: "registration", q: undefined, region: undefined, subkind: undefined, limit: 100 }),
      { items: regSeed, total: regSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const regHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcReg}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/regulation/registrations"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const regText = stripTags(regHtml);
    expect(regHtml).toContain("<h1");
    expect(regText).not.toContain("V3 指标");
    expect(regText).not.toContain("快捷核验样本");
    expect(regText).toContain("5.0T 全身临床超导磁共振成像系统");
    expect(regText).toContain("优先审批");

    const regDrawerHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcReg}>
        <NuqsTestingAdapter searchParams="id=innov:2022-CQZ2200057">
          <MemoryRouter initialEntries={["/regulation/registrations?id=innov%3A2022-CQZ2200057"]}>
            <RegistrationsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const regDrawerText = stripTags(regDrawerHtml);
    expect(regDrawerText).toContain("国械注准20223061141");
    expect(regDrawerText).toContain("CQZ2200057");
    expect(regDrawerText).toContain("uMR Jupiter");

    // Institutions (including unknown ?subkind fallback -> inst-tab-all)
    const instSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "institution");
    const qcInst = createTestQueryClient();
    qcInst.setQueryData(
      queryKeys.catalog({ kind: "institution", subkind: "未知类型", region: undefined, q: undefined, limit: 100 }),
      { items: instSeed, total: instSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const instHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcInst}>
        <NuqsTestingAdapter searchParams="subkind=%E6%9C%AA%E7%9F%A5%E7%B1%BB%E5%9E%8B">
          <MemoryRouter initialEntries={["/institutions?subkind=%E6%9C%AA%E7%9F%A5%E7%B1%BB%E5%9E%8B"]}>
            <InstitutionsQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const instText = stripTags(instHtml);
    expect(instHtml).toContain("<h1");
    expect(instHtml).toContain('aria-labelledby="inst-tab-all"');
    expect(instText).not.toContain("V3 指标");
    expect(instText).not.toContain("常用专业快速筛选");
    expect(instText).toContain("检验检测");
    expect(instText).toContain("湖北省医疗器械质量监督检验研究院");
    expect(instText).toContain("医用超声设备");

    // Policies
    const polSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "policy");
    const qcPol = createTestQueryClient();
    qcPol.setQueryData(
      queryKeys.catalog({ kind: "policy", q: undefined, region: undefined, subkind: undefined, limit: 100 }),
      { items: polSeed, total: polSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const polHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcPol}>
        <NuqsTestingAdapter searchParams="">
          <MemoryRouter initialEntries={["/policies"]}>
            <PoliciesQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const polText = stripTags(polHtml);
    expect(polHtml).toContain("<h1");
    expect(polText).not.toContain("V3 指标");
    expect(polText).not.toContain("常用政策检索");
    expect(polText).toContain("国发〔2024〕7号");
    expect(polHtml).toContain('href="/regulation/registrations?tab=guideline"');
    expect(polHtml).not.toContain("subkind=guideline");

    // Sources (?id=rep-ann-28)
    const srcSeed = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "source");
    const qcSrc = createTestQueryClient();
    qcSrc.setQueryData(
      queryKeys.catalog({ kind: "source", q: undefined, category: undefined, period: undefined, limit: 100 }),
      { items: srcSeed, total: srcSeed.length, limit: 100, offset: 0 } satisfies CatalogPage,
    );
    const srcHtml = renderToStaticMarkup(
      <QueryClientProvider client={qcSrc}>
        <NuqsTestingAdapter searchParams="id=rep-ann-28">
          <MemoryRouter initialEntries={["/sources?id=rep-ann-28"]}>
            <SourcesQueryPage />
          </MemoryRouter>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );
    const srcText = stripTags(srcHtml);
    expect(srcHtml).toContain("<h1");
    expect(srcText).not.toContain("V3 指标");
    expect(srcText).not.toContain("高频核验年报");
    expect(srcText).toContain("已定位官方来源文献：2025 年度医疗器械注册工作报告");
    expect(srcHtml).toContain('id="source-entry-rep-ann-28"');
    expect(srcText).not.toContain("STAT-");
    expect(srcText).toContain("18.99%");
    expect(srcText).not.toContain("18.99 %");
  });

  it("GlobalSearchPage 保留页顶 ScopedSearchBar 与 #group-live-observations（实时入库观测记录），移除凑数分组标签与展开区重复直达链接", () => {
    const qc = createTestQueryClient();
    const mockLiveSearch: GlobalSearchResult = {
      query: "uMR Jupiter",
      indicators: { total: 0, items: [] },
      v2_hits: [],
      observations: {
        total: 1,
        items: [
          {
            id: "obs-1",
            indicator_id: "TRD-005",
            indicator_name: "医疗装备贸易伙伴结构",
            cluster_code: "TRD",
            period: "2026-09",
            geo: "440000",
            dims: { partner: "DE" },
            value_num: 12.5,
            value_text: null,
            unit: "亿美元",
            batch_id: "batch-12345678",
            created_at: "2026-10-01T00:00:00Z",
          },
        ],
      },
    };
    qc.setQueryData(queryKeys.search("uMR Jupiter", 30), mockLiveSearch);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/search?q=uMR+Jupiter&item=mdl-umr-jupiter"]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    // 保留页顶 ScopedSearchBar（使用 useId 替代硬编码 ID 且无搜前下拉框）与实时入库观测分组
    expect(html).toContain('role="search"');
    expect(html).not.toContain('id="system-indicator-search"');
    expect(html).not.toContain('aria-label="检索范围"');
    const searchLabelMatch = /<label[^>]*for="([^"]+)"[^>]*>检索关键词<\/label>/.exec(html);
    expect(searchLabelMatch).not.toBeNull();
    expect(html).toContain(`id="${searchLabelMatch![1]}"`);
    expect(html).toContain('type="search"');
    expect(html).toContain('id="group-live-observations"');
    expect(html).not.toContain('id="group-regulation/registrations"');
    expect(text).toContain("实时入库观测记录");
    expect(text).toContain("TRD-005");
    expect(text).toContain("已召回");
    expect(text).toContain("条档案与统计");
    expect(text).toContain("另匹配 1 条实时观测");

    // 默认情况下 #group-products 排在 #group-live-observations 之前；仅 ?item=live-obs-... 时提至首位
    expect(html.indexOf('id="group-products"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="group-products"')).toBeLessThan(html.indexOf('id="group-live-observations"'));

    const liveFocusHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/search?q=uMR+Jupiter&item=live-obs-obs-1"]}>
          <GlobalSearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(liveFocusHtml.indexOf('id="group-live-observations"')).toBeLessThan(
      liveFocusHtml.indexOf('id="group-products"'),
    );

    // 移除凑数分组标题 Tag
    expect(text).not.toContain("动态数据库");
    expect(text).not.toContain("标准统计对象");
    expect(text).not.toContain("权威实体与名录");
    expect(text).not.toContain("指标口径库");

    // 展开的 mdl-umr-jupiter 条目中不重复渲染底部直达操作链接（仅行头保留 1 处）
    const hitMatch = html.match(/<li[^>]*id="search-hit-mdl-umr-jupiter"[\s\S]*?<\/li>/);
    expect(hitMatch).not.toBeNull();
    const directLabelCount = hitMatch![0].split("查看型号详情").length - 1;
    expect(directLabelCount).toBe(1);
  });

  it("SystemPage 使用 PageHead 保留 <h1> 指标目录与 01–38 序号，移除「方法论与数据字典」眉标、重复总数块与陈旧 headlineMetric 徽章", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/system"]}>
        <SystemPage />
      </MemoryRouter>,
    );
    const text = stripTags(html);

    // 保留 <h1> 含「指标目录」及 6 张一级领域表
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
    expect(h1Match).not.toBeNull();
    expect(stripTags(h1Match![1])).toContain("指标目录");
    expect(html.match(/<table\b/g) ?? []).toHaveLength(6);

    // 保留 V3 指标序号 01–38
    for (const seq of ["01", "02", "15", "23", "28", "35", "37", "38"]) {
      expect(html).toContain(`/system/${seq}`);
      expect(text).toContain(seq);
    }

    // 移除眉标、重复总数统计块与陈旧 headlineMetric 徽章
    expect(text).not.toContain("方法论与数据字典");
    expect(text).not.toContain("体系结构总览");
    expect(text).not.toContain("数据更新机制");
    expect(text).not.toContain("2025 年境内三类首次注册 2,386 件");
    expect(html).not.toContain('id="fig-system-overview"');

    const ind24 = SYSTEM_INDICATORS.find((i) => i.seq === "24");
    expect(ind24?.subpageHref).toBe("/regulation/registrations?tab=guideline");
  });

  it("SystemDetailPage 移除 01–05 章节编号与 01–03 问题编号，且使用 formatIndicatorFrequency 绝不输出「不定期度更新」", () => {
    const qc = createTestQueryClient();
    const target = SYSTEM_INDICATORS.find((i) => i.seq === "23")!;
    const originalFreq = target.frequency;

    let html = "";
    try {
      (target as { frequency: string }).frequency = "不定期";
      html = renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={["/system/23"]}>
            <Routes>
              <Route path="/system/:seq" element={<SystemDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    } finally {
      (target as { frequency: string }).frequency = originalFreq;
    }

    const text = stripTags(html);

    // 保留 V3 指标编号 23 与名称
    expect(html).toContain("<h1");
    expect(text).toContain("23");
    expect(text).toContain(target.name);

    // 绝不渲染「不定期度更新」，应规范输出「不定期更新」
    expect(text).not.toContain("不定期度更新");
    expect(text).toContain("不定期更新");

    // 侧边章节导航与分节标题不含 01–05 装饰编号，典型问题列表不含 01–03 装饰编号
    const navMatch = html.match(/<nav[^>]*aria-label="本页章节"[\s\S]*?<\/nav>/);
    expect(navMatch).not.toBeNull();
    expect(navMatch![0]).not.toMatch(/>0[1-5]</);

    const defMatch = html.match(/<section[^>]*id="s-definition"[\s\S]*?<\/section>/);
    expect(defMatch).not.toBeNull();
    expect(defMatch![0]).not.toMatch(/>0[1-3]</);

    const caliberMatch = html.match(/<section[^>]*id="s-caliber"[\s\S]*?<\/section>/);
    expect(caliberMatch).not.toBeNull();
    expect(caliberMatch![0]).not.toMatch(/>04</);
  });

  it("DesignPage 展示 PageHead 与双模式 StatisticFigure（embedded / bare），不含 Copy for AI 与 4-Sheet 遗留文案", () => {
    const qc = createTestQueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/__design?theme=light"]}>
          <DesignPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const text = stripTags(html);

    expect(html).toContain("<h1");
    expect(text).toContain("组件验收");
    expect(text).toContain("PageHead");
    expect(text).toContain("embedded");
    expect(text).toContain("bare");
    expect(text).not.toContain("Copy for AI");
    expect(text).not.toContain("4-Sheet");
  });
});
