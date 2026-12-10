import { Suspense, useCallback, useMemo, type MouseEvent } from "react";
import { Link, Outlet, ScrollRestoration, useLocation, useMatches } from "react-router";
import { AppFooter, AppHeader, type AppHeaderSlot } from "@/components/itei";
import { HeaderSearchBar } from "@/components/layout/header-search-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentTitle } from "@/lib/theme";
import {
  buildMobileDrawerGroups,
  isNavDestinationCurrent,
  PRODUCT_NAME,
  resolveActiveNavKey,
  TOP_NAV_SLOTS,
} from "./nav";
import { ThemeMenu } from "./theme-menu";

export type RouteHandle = { title?: string };

/**
 * 前台公共外框（阶段 5 统一修订版）：
 * - 白底双线两行紧凑页眉：第 1 行品牌 + 常驻全站搜索框 + 原生主题菜单；第 2 行九槽主导航（仅此行吸顶）；
 * - 窄屏（<1024px）收起业务导航进右侧抽屉（底部保留「数据管理」），保留常驻搜索框；
 * - 底部 1200px 对齐深蓝页脚 AppFooter（仅桌面显示，公开页脚不含 /admin）。
 */
export function AppShell() {
  const { pathname, search } = useLocation();
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as
    | RouteHandle
    | undefined;
  useDocumentTitle(title?.title);

  const handleSkipToMain = useCallback((e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById("main");
    el?.focus();
    el?.scrollIntoView?.();
  }, []);

  const activeNavKey = resolveActiveNavKey(pathname, search);

  const headerSlots = useMemo<AppHeaderSlot[]>(
    () =>
      TOP_NAV_SLOTS.map((slot) => {
        if (slot.kind === "link") {
          return {
            key: slot.key,
            label: slot.label,
            kind: "link",
            href: slot.href,
            stage: slot.stage,
            current: activeNavKey === slot.key,
          };
        }
        return {
          key: slot.key,
          label: slot.label,
          kind: "disclosure",
          align: slot.align,
          stage: slot.stage,
          current: activeNavKey === slot.key,
          items: slot.children.map((child) => ({
            href: child.href,
            label: child.label,
            stage: child.stage,
            current: isNavDestinationCurrent(child.href, pathname, search),
          })),
        };
      }),
    [activeNavKey, pathname, search],
  );

  const drawerGroups = useMemo(() => buildMobileDrawerGroups(pathname, search), [pathname, search]);

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <a
        href="#main"
        onClick={handleSkipToMain}
        className="sr-only z-(--z-toast) bg-surface px-4 py-2 button text-link focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-ring"
      >
        跳到主要内容
      </a>
      <AppHeader
        title={PRODUCT_NAME}
        slots={headerSlots}
        searchSlot={<HeaderSearchBar />}
        drawerGroups={drawerGroups}
        actions={<ThemeMenu />}
      />
      {import.meta.env.MODE === "demo" && (
        <p role="note" className="border-b border-border bg-info-bg px-4 py-1.5 text-center caption text-ink md:px-6">
          离线演示版：采用本所标准样例序列运行，数据变更暂存于当前浏览器会话。
        </p>
      )}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <AppFooter
        left={PRODUCT_NAME}
        center="机械工业仪器仪表综合技术经济研究所（ITEI）"
        right={
          <>
            <Link to="/statistics" className="text-on-brand underline-offset-4 hover:underline focus-ring">
              统计成果库
            </Link>
            {" · "}
            <Link to="/reports" className="text-on-brand underline-offset-4 hover:underline focus-ring">
              研究报告
            </Link>
            {" · "}
            <Link to="/system" className="text-on-brand underline-offset-4 hover:underline focus-ring">
              指标与统计口径
            </Link>
          </>
        }
      />
      <ScrollRestoration />
    </div>
  );
}

function PageFallback() {
  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8" aria-busy="true">
      <span className="sr-only">页面加载中</span>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
