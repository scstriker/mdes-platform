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
import { AdminShell } from "./admin-shell";
import { AppShell, type RouteHandle } from "./app-shell";
import { RouteError } from "./route-error";

const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await load()).default,
});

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
          { path: "markets", lazy: page(() => import("@/pages/markets")), handle: { title: "市场" } satisfies RouteHandle },
          { path: "markets/:slug", lazy: page(() => import("@/pages/markets")), handle: { title: "市场细分" } satisfies RouteHandle },
          { path: "technologies", lazy: page(() => import("@/pages/technologies")), handle: { title: "技术" } satisfies RouteHandle },
          { path: "technologies/:slug", lazy: page(() => import("@/pages/technologies")), handle: { title: "技术路线" } satisfies RouteHandle },
          {
            path: "products",
            loader: productsLegacyRedirectLoader,
            lazy: page(() => import("@/pages/products")),
            handle: { title: "产品" } satisfies RouteHandle,
          },
          { path: "products/:slug", lazy: page(() => import("@/pages/product-detail")), handle: { title: "产品型号详情" } satisfies RouteHandle },
          { path: "enterprises", lazy: page(() => import("@/pages/enterprises")), handle: { title: "企业" } satisfies RouteHandle },
          { path: "enterprises/:slug", lazy: page(() => import("@/pages/enterprise-detail")), handle: { title: "企业研究档案" } satisfies RouteHandle },
          { path: "trade", lazy: page(() => import("@/pages/trade")), handle: { title: "进出口贸易" } satisfies RouteHandle },
          {
            path: "reports",
            loader: reportsLegacyRedirectLoader,
            lazy: page(() => import("@/pages/reports")),
            handle: { title: "研究报告" } satisfies RouteHandle,
          },
          { path: "reports/:slug", lazy: page(() => import("@/pages/report-detail")), handle: { title: "研究报告正文" } satisfies RouteHandle },
          // 七大权威资料查询页
          { path: "statistics", lazy: page(() => import("@/pages/statistics")), handle: { title: "统计成果库" } satisfies RouteHandle },
          { path: "statistics/:id", lazy: page(() => import("@/pages/statistic-detail")), handle: { title: "单项统计工作台" } satisfies RouteHandle },
          { path: "regulation/registrations", lazy: page(() => import("@/pages/registrations")), handle: { title: "医疗器械注册准入" } satisfies RouteHandle },
          { path: "regulation/certificates", lazy: page(() => import("@/pages/registrations/certificates")), handle: { title: "医疗器械注册证书" } satisfies RouteHandle },
          { path: "institutions", lazy: page(() => import("@/pages/institutions")), handle: { title: "机构名录" } satisfies RouteHandle },
          { path: "policies", lazy: page(() => import("@/pages/policies")), handle: { title: "产业政策" } satisfies RouteHandle },
          { path: "policies/guidelines", lazy: page(() => import("@/pages/registrations/guidelines")), handle: { title: "注册审查指导原则" } satisfies RouteHandle },
          { path: "standards", lazy: page(() => import("@/pages/standards")), handle: { title: "技术标准" } satisfies RouteHandle },
          { path: "sources", lazy: page(() => import("@/pages/sources")), handle: { title: "官方来源" } satisfies RouteHandle },
          { path: "system", lazy: page(() => import("@/pages/system")), handle: { title: "指标与口径" } satisfies RouteHandle },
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
