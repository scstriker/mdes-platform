import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, MemoryRouter, RouterProvider, type LoaderFunctionArgs, type RouteObject } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "../src/app/app-shell";
import {
  buildMobileDrawerGroups,
  isNavDestinationCurrent,
  TOP_NAV_SLOTS,
} from "../src/app/nav";
import {
  appRoutes,
  gatedPage,
  productsLegacyRedirectLoader,
  technologiesLegacyRedirectLoader,
} from "../src/app/router";
import { MVP_CORE_LINKS, MvpQuickStrip } from "../src/components/layout/mvp-quick-strip";
import { UnderConstructionGate } from "../src/components/layout/under-construction-gate";
import OverviewPage from "../src/pages/overview";

function findPublicRoute(path: string): RouteObject | undefined {
  const publicRoot = appRoutes.find((r) => r.path === "/");
  const errorBranch = publicRoot?.children?.[0];
  return errorBranch?.children?.find((r) => r.path === path);
}

describe("一期顶栏视觉区分、报告直达入口与建设中门控（MVP Banner & Construction Gate）", () => {
  it("TOP_NAV_SLOTS 保持 9 槽顺序、标注 4 项 mvp / 5 项 building，且「报告与统计」提供 6 项直达入口", () => {
    expect(TOP_NAV_SLOTS.map((s) => [s.key, s.label, s.stage])).toEqual([
      ["overview", "总览", "mvp"],
      ["reports-stats", "报告与统计", "mvp"],
      ["registration", "注册准入", "mvp"],
      ["product", "产品与采购", "building"],
      ["enterprise", "企业与机构", "building"],
      ["policy", "政策监管", "building"],
      ["ip", "知识产权", "building"],
      ["trade", "进出口贸易", "mvp"],
      ["swg26", "SWG26 工作组", "building"],
    ]);

    const reportsStats = TOP_NAV_SLOTS.find((s) => s.key === "reports-stats");
    expect(reportsStats?.kind).toBe("disclosure");
    if (reportsStats?.kind === "disclosure") {
      expect(reportsStats.children.map((c) => [c.label, c.href])).toEqual([
        ["产业链专题报告", "/reports/mdes-2026q3-high-end-imaging-report"],
        ["大规模设备更新报告", "/reports/mdes-topic-equipment-renewal-policy"],
        ["研究报告目录", "/reports"],
        ["统计成果库", "/statistics"],
        ["企业名录（275 家）", "/statistics/STAT-ENT-BENCHMARK-POOL"],
        ["指标与统计口径", "/system"],
      ]);
    }
  });

  it("isNavDestinationCurrent 精确互斥匹配专题报告 slug、报告目录、企业名录与统计成果库", () => {
    const imagingSlug = "/reports/mdes-2026q3-high-end-imaging-report";
    const renewalSlug = "/reports/mdes-topic-equipment-renewal-policy";
    const benchmarkSlug = "/statistics/STAT-ENT-BENCHMARK-POOL";

    // 精确专题报告 slug 不与 /reports 冲突
    expect(isNavDestinationCurrent(imagingSlug, imagingSlug)).toBe(true);
    expect(isNavDestinationCurrent("/reports", imagingSlug)).toBe(false);
    expect(isNavDestinationCurrent(renewalSlug, imagingSlug)).toBe(false);

    expect(isNavDestinationCurrent(renewalSlug, renewalSlug)).toBe(true);
    expect(isNavDestinationCurrent("/reports", renewalSlug)).toBe(false);
    expect(isNavDestinationCurrent(imagingSlug, renewalSlug)).toBe(false);

    // /reports 匹配目录与其他报告详情
    expect(isNavDestinationCurrent("/reports", "/reports")).toBe(true);
    expect(isNavDestinationCurrent("/reports", "/reports/other-topic-report")).toBe(true);
    expect(isNavDestinationCurrent(imagingSlug, "/reports")).toBe(false);

    // 企业名录 slug 不与 /statistics 冲突
    expect(isNavDestinationCurrent(benchmarkSlug, benchmarkSlug)).toBe(true);
    expect(isNavDestinationCurrent("/statistics", benchmarkSlug)).toBe(false);

    // /statistics 匹配统计库与其他统计详情
    expect(isNavDestinationCurrent("/statistics", "/statistics")).toBe(true);
    expect(isNavDestinationCurrent("/statistics", "/statistics/STAT-REG-CLASS3-TREND")).toBe(true);
    expect(isNavDestinationCurrent(benchmarkSlug, "/statistics")).toBe(false);
    expect(isNavDestinationCurrent(benchmarkSlug, "/statistics/STAT-REG-CLASS3-TREND")).toBe(false);
  });

  it("AppShell 桌面顶栏区分 4 项已开放深蓝加粗蓝点与 5 项在建弱化提示，移动端抽屉分组携带 stage 标识", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: <AppShell />,
          children: [{ index: true, element: <h1>产业总览</h1>, handle: { title: "产业总览" } }],
        },
      ],
      { initialEntries: ["/"] },
    );

    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    const navHtml = html.match(/<nav\b[^>]*aria-label="主导航"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(navHtml).toContain("bg-brand-sky");
    expect(navHtml).toContain("rounded-pill");
    expect(navHtml).toContain("text-brand-navy");
    expect(navHtml).toContain("text-ink-muted");
    expect(navHtml).not.toContain("text-ink-disabled");
    expect(navHtml).not.toContain("text-brand-sky");
    expect(navHtml).toContain("hidden");
    expect(navHtml).toContain("xl:inline");
    expect(navHtml).toContain("在建");
    expect(navHtml).toContain('title="产品与采购（建设中）"');
    expect(navHtml).toContain('title="SWG26 工作组（建设中）"');
    expect(navHtml).not.toContain('aria-label="产品与采购（正在建设）"');
    expect(navHtml).not.toContain('aria-label="SWG26 工作组（正在建设）"');
    expect((navHtml.match(/bg-brand-sky/g) ?? []).length).toBe(4);
    // 5 项「在建」全部内嵌于 <button>/<a> 内部，实现点击/悬停/焦点统一命中
    const interactiveSlots = [...navHtml.matchAll(/<(?:a|button)\b[^>]*>[\s\S]*?<\/(?:a|button)>/g)];
    expect(interactiveSlots).toHaveLength(9);
    expect(interactiveSlots.filter((m) => m[0].includes(">在建<"))).toHaveLength(5);

    // 公开页脚直链一期开放入口，不链向在建 /swg26
    const footerHtml = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? "";
    expect(footerHtml).toContain('href="/statistics"');
    expect(footerHtml).toContain('href="/reports"');
    expect(footerHtml).toContain('href="/system"');
    expect(footerHtml).not.toContain('href="/swg26"');

    const drawerGroups = buildMobileDrawerGroups("/", "");
    expect(drawerGroups.find((g) => g.id === "overview")?.stage).toBe("mvp");
    expect(drawerGroups.find((g) => g.id === "reports-stats")?.stage).toBe("mvp");
    expect(drawerGroups.find((g) => g.id === "registration")?.stage).toBe("mvp");
    expect(drawerGroups.find((g) => g.id === "trade")?.stage).toBe("mvp");
    expect(drawerGroups.find((g) => g.id === "product")?.stage).toBe("building");
    expect(drawerGroups.find((g) => g.id === "enterprise")?.stage).toBe("building");
    expect(drawerGroups.find((g) => g.id === "policy")?.stage).toBe("building");
    expect(drawerGroups.find((g) => g.id === "ip")?.stage).toBe("building");
    expect(drawerGroups.find((g) => g.id === "swg26")?.stage).toBe("building");
    expect(drawerGroups.find((g) => g.id === "platform-admin")?.stage).toBeUndefined();
  });

  it("MVP_CORE_LINKS 与 MvpQuickStrip 提供 6 项一期直达入口，并置于首页 HeroCarousel 之上", () => {
    expect(MVP_CORE_LINKS.map((l) => [l.label, l.href])).toEqual([
      ["注册准入", "/regulation/registrations"],
      ["进出口贸易", "/trade"],
      ["统计成果库", "/statistics"],
      ["企业名录", "/statistics/STAT-ENT-BENCHMARK-POOL"],
      ["产业链专题报告", "/reports/mdes-2026q3-high-end-imaging-report"],
      ["大规模设备更新报告", "/reports/mdes-topic-equipment-renewal-policy"],
    ]);

    const stripHtml = renderToStaticMarkup(
      <MemoryRouter>
        <MvpQuickStrip />
      </MemoryRouter>,
    );
    expect(stripHtml).toContain("一期已开放");
    for (const item of MVP_CORE_LINKS) {
      expect(stripHtml).toContain(item.label);
      expect(stripHtml).toContain(`href="${item.href}"`);
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const overviewHtml = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/"]}>
          <OverviewPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const stripIdx = overviewHtml.indexOf("一期已开放");
    const heroIdx = overviewHtml.indexOf('aria-roledescription="轮播"');
    expect(stripIdx).toBeGreaterThan(-1);
    expect(heroIdx).toBeGreaterThan(-1);
    expect(stripIdx).toBeLessThan(heroIdx);
  });

  it("UnderConstructionGate 默认展示建设中插画、面包屑与 6 项一期入口，带 ?preview=1 时直出底层页面", () => {
    const gatedHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/products"]}>
        <UnderConstructionGate
          sectionName="产品与采购"
          pageTitle="产品型号与唯一标识"
          description="正在归集产品型号与 UDI 数据。"
        >
          <div data-testid="real-page">真实底层页面内容</div>
        </UnderConstructionGate>
      </MemoryRouter>,
    );

    expect(gatedHtml).not.toContain("真实底层页面内容");
    expect(gatedHtml).toContain('aria-label="位置"');
    expect(gatedHtml).toContain("产业总览");
    expect(gatedHtml).toContain("产品与采购");
    expect(gatedHtml).toContain("产品型号与唯一标识正在建设中");
    expect(gatedHtml).toContain("栏目建设中 · 底层数据持续归集");
    expect(gatedHtml).toContain('alt="栏目正在建设示意图"');
    expect(gatedHtml).toContain('width="1344"');
    expect(gatedHtml).toContain('height="756"');
    expect(gatedHtml).toContain("返回产业总览");
    expect(gatedHtml).toContain("浏览统计成果库");
    expect(gatedHtml).toContain("优先体验一期已开放内容");
    for (const item of MVP_CORE_LINKS) {
      expect(gatedHtml).toContain(`href="${item.href}"`);
    }

    const previewHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/products?preview=1"]}>
        <UnderConstructionGate
          sectionName="产品与采购"
          pageTitle="产品型号与唯一标识"
          description="正在归集产品型号与 UDI 数据。"
        >
          <div data-testid="real-page">真实底层页面内容</div>
        </UnderConstructionGate>
      </MemoryRouter>,
    );

    expect(previewHtml).toContain("真实底层页面内容");
    expect(previewHtml).not.toContain("产品型号与唯一标识正在建设中");
  });

  it("router.tsx 仅对 5 大在建栏目（13 条路由）套用 UnderConstructionGate，一期开放路由保持畅通且保留历史重定向 loader", async () => {
    const gatedPaths = [
      "products",
      "products/:slug",
      "markets",
      "markets/:slug",
      "enterprises",
      "enterprises/:slug",
      "institutions",
      "policies",
      "sources",
      "papers",
      "patents",
      "standards",
      "swg26",
    ];

    for (const p of gatedPaths) {
      const route = findPublicRoute(p);
      expect(route, `路由 ${p} 应存在`).toBeDefined();
      expect(typeof route!.lazy, `路由 ${p} 应保持懒加载`).toBe("function");
      const loaded = await (route!.lazy as () => Promise<{ Component: React.ComponentType }>)();
      const rendered = renderToStaticMarkup(
        <MemoryRouter initialEntries={[`/${p.replace(":slug", "sample")}`]}>
          <loaded.Component />
        </MemoryRouter>,
      );
      expect(rendered, `路由 ${p} 默认应展示建设中门控`).toContain("栏目建设中 · 底层数据持续归集");
      expect(rendered, `路由 ${p} 默认应展示一期入口`).toContain("优先体验一期已开放内容");
    }

    // 验证 gatedPage 默认访问不预拉底层业务 chunk，仅在 ?preview=1 时按需触发 loader
    const spyLoader = vi.fn(async () => ({
      default: function MockInnerPage() {
        return <h1>底层真实页面</h1>;
      },
    }));
    const lazyRoute = gatedPage(
      { sectionName: "测试栏目", pageTitle: "测试页", description: "测试描述" },
      spyLoader,
    );
    const loadedGated = await lazyRoute();
    expect(spyLoader).not.toHaveBeenCalled();

    const defaultHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/test-gated"]}>
        <loadedGated.Component />
      </MemoryRouter>,
    );
    expect(defaultHtml).toContain("测试页正在建设中");
    expect(spyLoader).not.toHaveBeenCalled();

    // 传入 ?preview=1 时，Suspense 挂载 LazyInner 触发 spyLoader
    renderToStaticMarkup(
      <MemoryRouter initialEntries={["/test-gated?preview=1"]}>
        <loadedGated.Component />
      </MemoryRouter>,
    );
    expect(spyLoader).toHaveBeenCalledTimes(1);

    // technologiesLegacyRedirectLoader 保留 preview=1 参数
    const techListRes = technologiesLegacyRedirectLoader({
      params: {},
      request: new Request("https://example.test/technologies?q=MRI&preview=1"),
    } as unknown as LoaderFunctionArgs) as Response;
    expect(techListRes.headers.get("Location")).toBe("/products?q=MRI&preview=1");

    const tech5tRes = technologiesLegacyRedirectLoader({
      params: { slug: "ultra-high-field-5t-mri" },
      request: new Request("https://example.test/technologies/ultra-high-field-5t-mri?preview=1"),
    } as unknown as LoaderFunctionArgs) as Response;
    expect(tech5tRes.headers.get("Location")).toBe("/products/umr-jupiter?section=technology&preview=1");

    // /products 仍保留 productsLegacyRedirectLoader
    const productsRoute = findPublicRoute("products");
    expect(productsRoute?.loader).toBe(productsLegacyRedirectLoader);

    // 关键一期开放路由（含 /policies/guidelines）不得被门控拦截
    const openPaths = [
      "trade",
      "reports",
      "statistics",
      "system",
      "regulation/registrations",
      "policies/guidelines",
      "search",
    ];
    for (const p of openPaths) {
      const route = findPublicRoute(p);
      expect(route, `开放路由 ${p} 应存在`).toBeDefined();
      expect(typeof route!.lazy).toBe("function");
      const loaded = await (route!.lazy as () => Promise<{ Component: React.ComponentType }>)();
      expect(loaded.Component.name, `开放路由 ${p} 不应包在 GatedRoutePage 中`).not.toBe("GatedRoutePage");
    }
  });
});
