import { lazy, Suspense, type ComponentType } from "react";
import {
  createBrowserRouter,
  createHashRouter,
  Navigate,
  redirect,
  useLocation,
  useParams,
  type LoaderFunctionArgs,
  type RouteObject,
} from "react-router";
import { UnderConstructionGate } from "@/components/layout/under-construction-gate";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminShell } from "./admin-shell";
import { AppShell, type RouteHandle } from "./app-shell";
import { RouteError } from "./route-error";

const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});

export type GatedPageMeta = {
  sectionName: string;
  pageTitle: string;
  description: string;
};

function GatedPageFallback() {
  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8" aria-busy="true">
      <span className="sr-only">页面加载中</span>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

/**
 * 延迟门控包装器：仅在 `?preview=1` 时由 React.lazy 触发底层页面 chunk 加载，
 * 默认访问在建栏目时不下载任何底层业务代码。
 */
export const gatedPage = (
  meta: GatedPageMeta,
  load: () => Promise<{ default: ComponentType }>,
) => {
  const LazyInner = lazy(load);
  function GatedRoutePage() {
    return (
      <UnderConstructionGate {...meta}>
        <Suspense fallback={<GatedPageFallback />}>
          <LazyInner />
        </Suspense>
      </UnderConstructionGate>
    );
  }
  return async () => ({ Component: GatedRoutePage });
};

const GATE_META = {
  markets: {
    sectionName: "产品",
    pageTitle: "采购成交与临床启用",
    description: "该栏目将提供医疗装备公开招采成交统计、临床装机分布及典型品类应用监测。",
  },
  products: {
    sectionName: "产品",
    pageTitle: "产品型号与唯一标识",
    description: "该栏目将整合医疗器械唯一标识（UDI-DI）、核心型号技术参数与代表性产品路线档案。",
  },
  productDetail: {
    sectionName: "产品",
    pageTitle: "产品型号档案",
    description: "该栏目将整合医疗器械唯一标识（UDI-DI）、核心型号技术参数与代表性产品路线档案。",
  },
  enterprises: {
    sectionName: "企业与机构",
    pageTitle: "企业档案",
    description: "该栏目将提供医疗器械重点企业画像、区域分布与产品谱系监测；一期可先查阅统计成果库中的 275 家企业名录。",
  },
  institutions: {
    sectionName: "企业与机构",
    pageTitle: "研发与服务机构",
    description: "该栏目将收录检验检测、临床试验、创新中心等医疗装备研发与公共服务机构名录。",
  },
  policies: {
    sectionName: "政策监管",
    pageTitle: "产业政策",
    description: "该栏目将系统归集国家及部委医疗装备产业规划、财政金融与设备更新专项政策条款。",
  },
  guidelines: {
    sectionName: "注册准入",
    pageTitle: "注册审查指导原则",
    description: "该栏目将整合国家药监局医疗器械技术审评中心（CMDE）现行与修订注册审查指导原则目录及临床评价适用说明。",
  },
  sources: {
    sectionName: "政策监管",
    pageTitle: "监管年报与官方文件",
    description: "该栏目将汇总药监年报、权威统计公报与官方溯源文献目录。",
  },
  papers: {
    sectionName: "知识产权",
    pageTitle: "论文",
    description: "该栏目将提供医疗装备核心领域高水平学术论文监测与研究机构产出分析。",
  },
  patents: {
    sectionName: "知识产权",
    pageTitle: "专利",
    description: "该栏目将提供医疗器械发明专利布局、关键技术分支与创新主体监测。",
  },
  standards: {
    sectionName: "知识产权",
    pageTitle: "标准",
    description: "该栏目将汇聚医疗器械国家标准、行业标准与团体标准现行有效目录。",
  },
  swg26: {
    sectionName: "SWG26 工作组",
    pageTitle: "全国医疗装备产业与应用标准化工作组",
    description: "该栏目将集中发布 SWG26 工作组组织架构、标准体系建设动态与工作简报。",
  },
} satisfies Record<string, GatedPageMeta>;

function PreserveQueryRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

function PreserveParamRedirect({ prefix, param }: { prefix: string; param: string }) {
  const params = useParams();
  const { search, hash } = useLocation();
  const val = params[param] ?? "";
  return <Navigate to={`${prefix}/${encodeURIComponent(val)}${search}${hash}`} replace />;
}

/**
 * 历史锚点书签统一映射至独立统计详情页或对应资料页（保留原始 query 参数）：
 * - /#fig-overview-provinces、/#fig-enterprises-provinces、/enterprises#fig-enterprises-provinces -> /statistics/STAT-REG-PROVINCE-STOCK
 * - /#fig-overview-density、/#fig-enterprises-density、/enterprises#fig-enterprises-density -> /statistics/STAT-REG-DENSITY-PER100
 * - /#fig-overview-class3-trend、/products#fig-products-trend -> /statistics/STAT-REG-CLASS3-TREND
 * - /markets#fig-markets-mri-procurement -> /statistics/STAT-MKT-MRI-PROCUREMENT
 * - /markets#fig-markets-mri-hs8 -> /statistics/STAT-TRD-MRI-HS8
 * - /enterprises#institutions-directory -> /institutions
 */
export function resolveLegacyHashRedirect(pathname: string, hash: string, search = ""): string | null {
  if (!hash) return null;
  const normalizedPath = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  let target: string | null = null;

  if (normalizedPath === "/") {
    if (hash === "#fig-overview-provinces" || hash === "#fig-enterprises-provinces") {
      target = "/statistics/STAT-REG-PROVINCE-STOCK";
    } else if (hash === "#fig-overview-density" || hash === "#fig-enterprises-density") {
      target = "/statistics/STAT-REG-DENSITY-PER100";
    } else if (hash === "#fig-overview-class3-trend") {
      target = "/statistics/STAT-REG-CLASS3-TREND";
    }
  } else if (normalizedPath === "/markets") {
    if (hash === "#fig-markets-mri-procurement") {
      target = "/statistics/STAT-MKT-MRI-PROCUREMENT";
    } else if (hash === "#fig-markets-mri-hs8") {
      target = "/statistics/STAT-TRD-MRI-HS8";
    }
  } else if (normalizedPath === "/products" && hash === "#fig-products-trend") {
    target = "/statistics/STAT-REG-CLASS3-TREND";
  } else if (normalizedPath === "/enterprises") {
    if (hash === "#institutions-directory") {
      target = "/institutions";
    } else if (hash === "#fig-enterprises-provinces") {
      target = "/statistics/STAT-REG-PROVINCE-STOCK";
    } else if (hash === "#fig-enterprises-density") {
      target = "/statistics/STAT-REG-DENSITY-PER100";
    }
  }

  if (!target) return null;
  const normalizedSearch = search && search !== "?" ? (search.startsWith("?") ? search : `?${search}`) : "";
  return normalizedSearch ? `${target}${normalizedSearch}` : target;
}

export function PublicShellWithRedirects() {
  const { pathname, search, hash } = useLocation();
  const target = resolveLegacyHashRedirect(pathname, hash, search);
  if (target) {
    return <Navigate to={target} replace />;
  }
  return <AppShell />;
}

const LEGACY_PRODUCT_CHANNEL_TO_TAB: Record<string, string> = {
  innov: "innovation",
  reg: "cert",
  priority: "priority",
};

export function productsLegacyRedirectLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const channel = url.searchParams.get("channel")?.trim().toLowerCase() ?? "";
  const mappedTab = LEGACY_PRODUCT_CHANNEL_TO_TAB[channel];
  if (mappedTab) {
    const next = new URLSearchParams();
    next.set("tab", mappedTab);
    for (const [key, value] of url.searchParams.entries()) {
      if (key === "channel" || key === "tab") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      next.append(key, normalized);
    }
    return redirect(`/regulation/registrations?${next.toString()}`);
  }
  if (url.searchParams.get("q")?.trim() === "第三类首次注册") {
    return redirect("/statistics/STAT-REG-CLASS3-TREND");
  }
  return null;
}

export function reportsLegacyRedirectLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab")?.trim().toLowerCase() ?? "";
  if (tab === "policies") {
    const next = new URLSearchParams();
    for (const [key, value] of url.searchParams.entries()) {
      if (key === "tab") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      next.append(key, normalized);
    }
    const qs = next.toString();
    return redirect(qs ? `/policies?${qs}` : "/policies");
  }
  if (tab === "guidelines") {
    const next = new URLSearchParams();
    next.set("tab", "guideline");
    for (const [key, value] of url.searchParams.entries()) {
      if (key === "tab" || key === "subkind") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      next.append(key, normalized);
    }
    return redirect(`/regulation/registrations?${next.toString()}`);
  }
  return null;
}

export function technologiesLegacyRedirectLoader({ params, request }: LoaderFunctionArgs) {
  const slug = params.slug?.trim().toLowerCase() ?? "";
  const url = new URL(request.url);
  if (slug === "ultra-high-field-5t-mri") {
    const next = new URLSearchParams({ section: "technology" });
    const preview = url.searchParams.get("preview")?.trim();
    if (preview) next.set("preview", preview);
    return redirect(`/products/umr-jupiter?${next.toString()}`);
  }
  const next = new URLSearchParams();
  for (const key of ["q", "category", "preview"]) {
    const val = url.searchParams.get(key)?.trim();
    if (val) next.set(key, val);
  }
  const qs = next.toString();
  return redirect(qs ? `/products?${qs}` : "/products");
}

function TechnologiesLegacyRedirect() {
  const { slug } = useParams<{ slug?: string }>();
  const { search } = useLocation();
  const src = new URLSearchParams(search);
  if (slug?.trim().toLowerCase() === "ultra-high-field-5t-mri") {
    const next = new URLSearchParams({ section: "technology" });
    const preview = src.get("preview")?.trim();
    if (preview) next.set("preview", preview);
    return <Navigate to={`/products/umr-jupiter?${next.toString()}`} replace />;
  }
  const next = new URLSearchParams();
  for (const key of ["q", "category", "preview"]) {
    const val = src.get(key)?.trim();
    if (val) next.set(key, val);
  }
  const qs = next.toString();
  return <Navigate to={qs ? `/products?${qs}` : "/products"} replace />;
}

export const appRoutes: RouteObject[] = [
  {
    path: "/",
    element: <PublicShellWithRedirects />,
    hydrateFallbackElement: <div className="min-h-dvh bg-surface" aria-busy="true" />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, lazy: page(() => import("@/pages/overview")), handle: { title: "产业总览" } satisfies RouteHandle },
          { path: "search", lazy: page(() => import("@/pages/search")), handle: { title: "全站检索" } satisfies RouteHandle },
          { path: "markets", lazy: gatedPage(GATE_META.markets, () => import("@/pages/markets")), handle: { title: "采购成交与临床启用" } satisfies RouteHandle },
          { path: "markets/:slug", lazy: gatedPage(GATE_META.markets, () => import("@/pages/markets")), handle: { title: "采购成交与临床启用" } satisfies RouteHandle },
          // 历史 /technologies 路由平滑归入具体产品型号「技术路线」或产品目录（底层 pages/technologies 源码完整保留）
          {
            path: "technologies",
            loader: technologiesLegacyRedirectLoader,
            element: <TechnologiesLegacyRedirect />,
          },
          {
            path: "technologies/:slug",
            loader: technologiesLegacyRedirectLoader,
            element: <TechnologiesLegacyRedirect />,
          },
          {
            path: "products",
            loader: productsLegacyRedirectLoader,
            lazy: gatedPage(GATE_META.products, () => import("@/pages/products")),
            handle: { title: "产品型号与唯一标识" } satisfies RouteHandle,
          },
          { path: "products/:slug", lazy: gatedPage(GATE_META.productDetail, () => import("@/pages/product-detail")), handle: { title: "产品型号档案" } satisfies RouteHandle },
          { path: "enterprises", lazy: gatedPage(GATE_META.enterprises, () => import("@/pages/enterprises")), handle: { title: "企业档案" } satisfies RouteHandle },
          { path: "enterprises/:slug", lazy: gatedPage(GATE_META.enterprises, () => import("@/pages/enterprise-detail")), handle: { title: "企业档案" } satisfies RouteHandle },
          { path: "trade", lazy: page(() => import("@/pages/trade")), handle: { title: "进出口贸易" } satisfies RouteHandle },
          {
            path: "reports",
            loader: reportsLegacyRedirectLoader,
            lazy: page(() => import("@/pages/reports")),
            handle: { title: "研究报告" } satisfies RouteHandle,
          },
          { path: "reports/:slug", lazy: page(() => import("@/pages/report-detail")), handle: { title: "研究报告正文" } satisfies RouteHandle },
          // 知识产权（论文 / 专利 / 标准）与 SWG26 工作组直达页
          { path: "papers", lazy: gatedPage(GATE_META.papers, () => import("@/pages/papers")), handle: { title: "论文" } satisfies RouteHandle },
          { path: "patents", lazy: gatedPage(GATE_META.patents, () => import("@/pages/patents")), handle: { title: "专利" } satisfies RouteHandle },
          { path: "standards", lazy: gatedPage(GATE_META.standards, () => import("@/pages/standards")), handle: { title: "标准" } satisfies RouteHandle },
          { path: "swg26", lazy: gatedPage(GATE_META.swg26, () => import("@/pages/swg26")), handle: { title: "全国医疗装备产业与应用标准化工作组" } satisfies RouteHandle },
          // 统计、注册准入、机构、政策与口径目录
          { path: "statistics", lazy: page(() => import("@/pages/statistics")), handle: { title: "统计成果库" } satisfies RouteHandle },
          { path: "statistics/:id", lazy: page(() => import("@/pages/statistic-detail")), handle: { title: "统计详情" } satisfies RouteHandle },
          { path: "regulation/registrations", lazy: page(() => import("@/pages/registrations")), handle: { title: "注册与审批查询" } satisfies RouteHandle },
          { path: "regulation/certificates", lazy: page(() => import("@/pages/registrations/certificates")), handle: { title: "医疗器械注册证书" } satisfies RouteHandle },
          { path: "institutions", lazy: gatedPage(GATE_META.institutions, () => import("@/pages/institutions")), handle: { title: "研发与服务机构" } satisfies RouteHandle },
          { path: "policies", lazy: gatedPage(GATE_META.policies, () => import("@/pages/policies")), handle: { title: "产业政策" } satisfies RouteHandle },
          { path: "policies/guidelines", lazy: gatedPage(GATE_META.guidelines, () => import("@/pages/registrations/guidelines")), handle: { title: "注册审查指导原则" } satisfies RouteHandle },
          { path: "sources", lazy: gatedPage(GATE_META.sources, () => import("@/pages/sources")), handle: { title: "监管年报与官方文件" } satisfies RouteHandle },
          { path: "system", lazy: page(() => import("@/pages/system")), handle: { title: "指标与统计口径" } satisfies RouteHandle },
          { path: "system/:seq", lazy: page(() => import("@/pages/system-detail")), handle: { title: "指标详情" } satisfies RouteHandle },
          // 历史书签零闪烁重定向
          {
            path: "topics/products/:slug",
            loader: ({ params, request }) => {
              const url = new URL(request.url);
              return redirect(`/markets/${encodeURIComponent(params.slug ?? "")}${url.search}`);
            },
            element: <PreserveParamRedirect prefix="/markets" param="slug" />,
          },
          {
            path: "topics/enterprises/:slug",
            loader: ({ params, request }) => {
              const url = new URL(request.url);
              return redirect(`/enterprises/${encodeURIComponent(params.slug ?? "")}${url.search}`);
            },
            element: <PreserveParamRedirect prefix="/enterprises" param="slug" />,
          },
          // 前后台信息架构与路由分层（生产环境访问控制由网关侧 Cloudflare Access 独立承载）
          { path: "indicators", element: <PreserveQueryRedirect to="/admin/indicators" /> },
          { path: "indicators/:id", element: <PreserveParamRedirect prefix="/admin/indicators" param="id" /> },
          { path: "observations", element: <PreserveQueryRedirect to="/admin/observations" /> },
          { path: "monitoring", element: <Navigate to="/trade" replace /> },
          { path: "regions", element: <Navigate to="/enterprises" replace /> },
          { path: "research", element: <Navigate to="/reports" replace /> },
          { path: "import", element: <PreserveQueryRedirect to="/admin/import" /> },
          { path: "__design", lazy: page(() => import("@/pages/design")), handle: { title: "组件验收" } satisfies RouteHandle },
          { path: "*", lazy: page(() => import("@/pages/not-found")), handle: { title: "页面不存在" } satisfies RouteHandle },
        ],
      },
    ],
  },
  {
    path: "/admin",
    element: <AdminShell />,
    hydrateFallbackElement: <div className="min-h-dvh bg-surface" aria-busy="true" />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, lazy: page(() => import("@/pages/admin/overview")), handle: { title: "入库概况" } satisfies RouteHandle },
          { path: "import", lazy: page(() => import("@/pages/admin/import")), handle: { title: "新建导入" } satisfies RouteHandle },
          { path: "batches", lazy: page(() => import("@/pages/admin/batches")), handle: { title: "导入记录" } satisfies RouteHandle },
          {
            path: "indicators",
            handle: { title: "工程指标库" } satisfies RouteHandle,
            children: [
              { index: true, lazy: page(() => import("@/pages/catalog")), handle: { title: "工程指标库" } satisfies RouteHandle },
              { path: ":id", lazy: page(() => import("@/pages/indicator")), handle: { title: "工程指标档案" } satisfies RouteHandle },
            ],
          },
          { path: "observations", lazy: page(() => import("@/pages/observations")), handle: { title: "观测值核查" } satisfies RouteHandle },
          { path: "*", lazy: page(() => import("@/pages/not-found")), handle: { title: "页面不存在" } satisfies RouteHandle },
        ],
      },
    ],
  },
];

export const router =
  typeof document !== "undefined"
    ? import.meta.env.MODE === "demo"
      ? createHashRouter(appRoutes)
      : createBrowserRouter(appRoutes)
    : (null as unknown as ReturnType<typeof createBrowserRouter>);
