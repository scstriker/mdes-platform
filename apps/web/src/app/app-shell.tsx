import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet, ScrollRestoration, useLocation, useMatches } from "react-router";
import { AppFooter, AppHeader, TabBar } from "@/components/itei";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentTitle } from "@/lib/theme";
import { MOBILE_NAV, PRODUCT_NAME, PUBLIC_NAV, REFERENCE_NAV, isCurrent } from "./nav";
import { ThemeMenu } from "./theme-menu";

const HeaderSearchDialog = lazy(() => import("@/components/layout/header-search-dialog"));

export type RouteHandle = { title?: string };

/**
 * 前台公共外框：
 * - 白底双线页眉（含右侧紧凑全站搜索图标与 / 快捷键，按需懒加载搜索弹层）+ 内容区 + 单行细页脚 AppFooter / 窄屏 TabBar。
 * - 移除常驻搜索条与底部三栏声明块，首屏让位给页面正文；仅在 /search 结果页直接展平搜索栏。
 */
export function AppShell() {
  const { pathname } = useLocation();
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as
    | RouteHandle
    | undefined;
  useDocumentTitle(title?.title ? `${title.title} · ${PRODUCT_NAME}` : PRODUCT_NAME);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const searchOpenRef = useRef(false);
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openSearch = useCallback((preferredTrigger?: HTMLElement | null) => {
    if (searchOpenRef.current) return;
    if (typeof document !== "undefined") {
      const active = document.activeElement;
      const activeEl =
        active instanceof HTMLElement && active !== document.body && active !== document.documentElement
          ? active
          : null;
      returnFocusRef.current = preferredTrigger ?? activeEl ?? searchTriggerRef.current;
    }
    searchOpenRef.current = true;
    setSearchLoaded(true);
    setSearchOpen(true);
  }, []);

  const handleSearchOpenChange = useCallback((nextOpen: boolean) => {
    searchOpenRef.current = nextOpen;
    setSearchOpen(nextOpen);
  }, []);

  const handleHeaderSearchClick = useCallback(() => {
    openSearch(searchTriggerRef.current);
  }, [openSearch]);

  // 全局 "/" 快捷键打开按需搜索弹层（/search 页由页顶常驻搜索栏自行接管）
  useEffect(() => {
    function onGlobalKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (pathname === "/search" || searchOpenRef.current) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      openSearch();
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [pathname, openSearch]);

  const nav = PUBLIC_NAV.map((item) => ({ ...item, current: isCurrent(item.href, pathname) }));
  const referenceNav = REFERENCE_NAV.map((item) => ({ ...item, current: isCurrent(item.href, pathname) }));
  const directMobileMatched = MOBILE_NAV.some(
    (item) => !item.href.startsWith("#") && isCurrent(item.href, pathname),
  );
  const anySecondaryMatched =
    !directMobileMatched &&
    (nav.some((item) => item.current) || referenceNav.some((item) => item.current));

  const mobileNav = MOBILE_NAV.map((item) => ({
    ...item,
    current: item.href === "#all" ? anySecondaryMatched : isCurrent(item.href, pathname),
  }));

  const drawerGroups = [
    { title: "产业研究栏目", items: nav },
    { title: "资料查询与口径", items: referenceNav },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-surface pb-tabbar text-ink md:pb-0">
      <a
        href="#main"
        className="sr-only z-(--z-toast) bg-surface px-4 py-2 button text-link focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-ring"
      >
        跳到主要内容
      </a>
      <AppHeader
        title={PRODUCT_NAME}
        nav={nav}
        referenceNav={referenceNav}
        onSearchOpen={handleHeaderSearchClick}
        searchTriggerRef={searchTriggerRef}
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
            <Link to="/system" className="text-on-brand underline-offset-4 hover:underline focus-ring">
              统计口径
            </Link>
            {" · "}
            <Link to="/admin" className="text-on-brand underline-offset-4 hover:underline focus-ring">
              数据管理
            </Link>
          </>
        }
      />
      <TabBar nav={mobileNav} drawerGroups={drawerGroups} />
      {searchLoaded && (
        <Suspense fallback={null}>
          <HeaderSearchDialog
            open={searchOpen}
            onOpenChange={handleSearchOpenChange}
            returnFocusRef={returnFocusRef}
            fallbackFocusRef={searchTriggerRef}
          />
        </Suspense>
      )}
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
