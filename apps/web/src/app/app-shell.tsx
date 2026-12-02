import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Link, Outlet, ScrollRestoration, useLocation, useMatches } from "react-router";
import { AppFooter, AppHeader, type AppHeaderSlot } from "@/components/itei";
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

const HeaderSearchDialog = lazy(() => import("@/components/layout/header-search-dialog"));

export type RouteHandle = { title?: string };

/**
 * 前台公共外框（ADR-008）：
 * - 白底双线页眉（V3.0 八槽单行顶栏 + 原生 Disclosure + 右侧搜索/主题/<1024px 菜单抽屉）+ 内容区 + 单行细页脚 AppFooter（lg 及以上显示）。
 * - 公开门户不再渲染底部 TabBar；跳至主内容链接采用 preventDefault + focus/scrollIntoView 以兼容 HashRouter。
 */
export function AppShell() {
  const { pathname, search } = useLocation();
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as
    | RouteHandle
    | undefined;
  useDocumentTitle(title?.title);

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

  const handleSkipToMain = useCallback((e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById("main");
    el?.focus();
    el?.scrollIntoView?.();
  }, []);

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
            current: activeNavKey === slot.key,
          };
        }
        return {
          key: slot.key,
          label: slot.label,
          kind: "disclosure",
          heading: slot.v3Domain,
          align: slot.align,
          current: activeNavKey === slot.key,
          items: slot.children.map((child) => ({
            href: child.href,
            label: child.label,
            description: child.description,
            icon: child.icon,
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
        drawerGroups={drawerGroups}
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
