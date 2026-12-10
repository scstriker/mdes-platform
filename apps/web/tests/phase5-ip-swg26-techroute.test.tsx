import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes, type LoaderFunctionArgs } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { buildCatalogRecordHref, V2_SEED_CATALOG_RECORDS } from "@mdes/shared";
import { technologiesLegacyRedirectLoader } from "../src/app/router";
import { SYSTEM_INDICATORS } from "../src/content/system-v3";
import EnterpriseDetailPage from "../src/pages/enterprise-detail";
import PapersQueryPage from "../src/pages/papers";
import PatentsQueryPage from "../src/pages/patents";
import ProductDetailPage from "../src/pages/product-detail";
import Swg26Page, { SWG26_OFFICIAL_ORG_URL } from "../src/pages/swg26";

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function createTestQc() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

describe("阶段 5 第三批：知识产权（论文/专利/标准）、SWG26 工作组与型号技术路线归位", () => {
  it("论文页（/papers）展示指标 36 口径说明、规范列表列头与诚实空态（零虚构）", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/papers"]}>
        <PapersQueryPage />
      </MemoryRouter>,
    );
    const text = stripTags(html);

    expect(html).toContain("<h1");
    expect(text).toContain("论文");
    expect(text).toContain("指标 36");
    expect(text).toContain("题名");
    expect(text).toContain("作者与机构");
    expect(text).toContain("期刊");
    expect(text).toContain("发表年份");
    expect(text).toContain("DOI 与原文");
    expect(text).toContain("暂无已收录论文");
    expect(html).toContain('href="/system/36"');
    expect(html).toContain('href="/patents"');
    expect(html).toContain('href="/standards"');
    expect(html).toContain('href="/swg26"');
  });

  it("专利页（/patents）展示指标 35 口径说明、申请/授权分栏与诚实空态（零虚构）", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/patents"]}>
        <PatentsQueryPage />
      </MemoryRouter>,
    );
    const text = stripTags(html);

    expect(html).toContain("<h1");
    expect(text).toContain("专利");
    expect(text).toContain("指标 35");
    expect(text).toContain("专利申请");
    expect(text).toContain("专利授权");
    expect(text).toContain("申请号 / 公开号");
    expect(text).toContain("状态");
    expect(text).toContain("来源");
    expect(text).toContain("暂无已收录专利");
    expect(html).toContain('href="/system/35"');
    expect(html).toContain('href="/papers"');
    expect(html).toContain('href="/standards"');
  });

  it("SWG26 工作组页（/swg26）使用正式名称、官方核验登记链接、在研计划 20243439-T-469 及诚实已发布标准空态", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/swg26"]}>
        <Swg26Page />
      </MemoryRouter>,
    );
    const text = stripTags(html);

    expect(html).toContain("<h1");
    expect(text).toContain("全国医疗装备产业与应用标准化工作组");
    expect(text).toContain("SAC/SWG26");
    expect(text).toContain("国家标准化管理委员会");
    expect(text).toContain("工业和信息化部、国家药品监督管理局");
    expect(text).toContain("机械工业仪器仪表综合技术经济研究所（ITEI）");
    expect(text).toContain("101 名委员");
    expect(html).toContain(SWG26_OFFICIAL_ORG_URL);

    // 已核验在研标准计划
    expect(text).toContain("在研标准计划");
    expect(text).toContain("20243439-T-469");
    expect(text).toContain("医疗装备信息集成 基础模型");

    // 已发布标准严守零虚构红线：不列未经官方平台逐项核验归口的标准号
    expect(text).toContain("已发布标准");
    expect(text).toContain("暂无经逐项核验归口的已发布标准");
    expect(text).not.toContain("GB/T 46857.1-2025");
  });

  it("产品型号档案将「技术路线」紧随「规格参数」之后，彻底修复 uMR 880（3.0 T）与 uMR Jupiter（5.0 T）错配", () => {
    const renderModel = (slug: string) => {
      const qc = createTestQc();
      return renderToStaticMarkup(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[`/products/${slug}`]}>
            <Routes>
              <Route path="/products/:slug" element={<ProductDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    };

    // 1. uMR Jupiter (5.0 T)
    const jupiterHtml = renderModel("umr-jupiter");
    const jupiterText = stripTags(jupiterHtml);
    expect(jupiterHtml).toContain('id="model-tech-section"');
    expect(jupiterHtml.indexOf('id="model-specs-heading"')).toBeLessThan(
      jupiterHtml.indexOf('id="model-tech-section"'),
    );
    expect(jupiterHtml.indexOf('id="model-tech-section"')).toBeLessThan(
      jupiterHtml.indexOf('id="model-reg-heading"'),
    );
    expect(jupiterText).toContain("5.0 T 超导磁体与 8 通道多源并行射频发射系统");
    expect(jupiterText).toContain("CQZ2200057");
    expect(jupiterHtml).toContain("/products?compare=umr-jupiter,umr-880");
    expect(jupiterHtml).not.toContain("/technologies");

    // 2. uMR 880 (3.0 T) — 绝不可再错配 5 T 专题链接或出现 5.0 T 描述
    const m880Html = renderModel("umr-880");
    const m880Text = stripTags(m880Html);
    expect(m880Html).toContain('id="model-tech-section"');
    expect(m880Text).toContain("3.0 T 宽孔径超导磁体与双源并行射频发射架构");
    expect(m880Text).toContain("双源并行射频发射与全数字光射频接收系统");
    expect(m880Html).not.toContain("ultra-high-field-5t-mri");
    expect(m880Html).not.toContain("/technologies");
    expect(m880Text).not.toContain("5.0 T");

    // 3. 图迈 MT-1000
    const toumaiHtml = renderModel("toumai-mt-1000");
    const toumaiText = stripTags(toumaiHtml);
    expect(toumaiHtml).toContain('id="model-tech-section"');
    expect(toumaiText).toContain("四臂主从遥操作微创外科机械臂与双通道三维立体视觉架构");
    expect(toumaiHtml).not.toContain("/technologies");

    // 种子数据核验：uMR 880 已彻底清除旧 tech_route_slug
    const seed880 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "mdl-umr-880");
    expect(seed880?.detail?.tech_route_slug).toBeUndefined();
    expect(seed880?.detail?.technology_route).toBeDefined();

    // 企业详情页联影医疗不再指向 /technologies，改为直达 uMR Jupiter 技术路线
    const entHtml = renderToStaticMarkup(
      <QueryClientProvider client={createTestQc()}>
        <MemoryRouter initialEntries={["/enterprises/united-imaging"]}>
          <Routes>
            <Route path="/enterprises/:slug" element={<EnterpriseDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(entHtml).toContain("/products/umr-jupiter?section=technology");
    expect(entHtml).not.toContain("/technologies");
  });

  it("历史 /technologies 路由、指标目录 35–37 入口与 buildCatalogRecordHref 全部平滑对齐新落点", () => {
    const callLoader = (url: string, slug?: string) =>
      technologiesLegacyRedirectLoader({
        request: new Request(url),
        params: slug ? { slug } : {},
        context: undefined,
      } as unknown as LoaderFunctionArgs) as Response;

    const r1 = callLoader("https://mdes.example/technologies/ultra-high-field-5t-mri", "ultra-high-field-5t-mri");
    expect(r1.status).toBe(302);
    expect(r1.headers.get("Location")).toBe("/products/umr-jupiter?section=technology");

    const r2 = callLoader("https://mdes.example/technologies?q=%E7%A3%81%E5%85%B1%E6%8C%AF&category=mri");
    expect(r2.status).toBe(302);
    expect(r2.headers.get("Location")).toBe("/products?q=%E7%A3%81%E5%85%B1%E6%8C%AF&category=mri");

    const r3 = callLoader("https://mdes.example/technologies");
    expect(r3.status).toBe(302);
    expect(r3.headers.get("Location")).toBe("/products");

    expect(SYSTEM_INDICATORS.find((i) => i.seq === "35")?.subpageHref).toBe("/patents");
    expect(SYSTEM_INDICATORS.find((i) => i.seq === "36")?.subpageHref).toBe("/papers");
    expect(SYSTEM_INDICATORS.find((i) => i.seq === "37")?.subpageHref).toBe("/standards");

    expect(
      buildCatalogRecordHref({
        kind: "technology",
        slug: "ultra-high-field-5t-mri",
        title: "5T 超导磁共振",
      }),
    ).toBe("/products/umr-jupiter?section=technology");
  });
});
