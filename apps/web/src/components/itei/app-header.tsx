import { useEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type ReactNode, type RefObject } from "react";
import { Link, useLocation } from "react-router";
import { IconMenu2, IconSearch, type Icon } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { IteiLogo } from "./logo";
import type { NavItem } from "./nav";
import { NavDisclosure, type NavDisclosureItem } from "./nav-disclosure";

export type AppHeaderLinkSlot = {
  key: string;
  label: string;
  kind: "link";
  href: string;
  stage?: "mvp" | "building";
  current?: boolean;
};

export type AppHeaderDisclosureSlot = {
  key: string;
  label: string;
  kind: "disclosure";
  heading?: string;
  align?: "start" | "end";
  stage?: "mvp" | "building";
  items: readonly NavDisclosureItem[];
  current?: boolean;
};

export type AppHeaderSlot = AppHeaderLinkSlot | AppHeaderDisclosureSlot;

export type AppHeaderDrawerItem = {
  href: string;
  label: string;
  description?: string;
  icon?: Icon;
  current?: boolean;
};

export type AppHeaderDrawerGroup = {
  id: string;
  title: string;
  stage?: "mvp" | "building";
  items: readonly AppHeaderDrawerItem[];
};

export type AppHeaderProps = {
  /** 平台或当前页标题 */
  title: ReactNode;
  /** 可选：扁平链接主导航（用于单行简约场景如后台或验收页） */
  nav?: NavItem[];
  /** 可选：公共门户九槽两级导航（桌面端触发两行紧凑页眉：第 1 行品牌与搜索，第 2 行 9 槽导航并吸顶） */
  slots?: readonly AppHeaderSlot[];
  /** 可选：公共门户常驻搜索框（桌面置第 1 行右侧、窄屏 <1024px 置第 2 行通栏常驻） */
  searchSlot?: ReactNode;
  /** 可选：<1024px 顶栏菜单抽屉分组（传入后在右侧工具区显示 lg:hidden 菜单按钮） */
  drawerGroups?: readonly AppHeaderDrawerGroup[];
  /** 可选：兼容旧触发式搜索按钮（未传 searchSlot 时展示） */
  onSearchOpen?: () => void;
  /** 可选：页眉搜索触发按钮引用（供弹层取消时恢复键盘焦点） */
  searchTriggerRef?: RefObject<HTMLButtonElement | null>;
  /** 右侧操作区（主题切换等），窄屏仍显示 */
  actions?: ReactNode;
  /** 吸顶。/__design 里展示静态样例时关掉 */
  sticky?: boolean;
  className?: string;
};

/**
 * AppHeader 白底双线变体（阶段 5 统一修订版）：
 * - 传入 `slots` 时启用桌面两行紧凑页眉（第 1 行 48px 标志/标题/常驻搜索/主题；第 2 行 40px 九槽主导航 + 6px ITEI 底双线，总高 94px）：
 *   滚动时通过 `lg:sticky lg:-top-12` 仅第 2 行主导航（46px）吸顶；当键盘焦点进入第 1 行（如按 / 聚焦搜索或 Shift+Tab）时即时展开至 `lg:top-0` 防遮挡（WCAG 2.2 SC 2.4.11）。
 * - 窄屏（`<1024px`）：第 1 行标志/标题/主题/菜单抽屉按钮，第 2 行常驻全站搜索框，九槽导航收进右侧 Sheet 抽屉（底部保留「数据管理」）。
 * - 未传 `slots`（如数据后台 AdminShell 或 `/__design` 静态样例）时维持单行 56px 紧凑布局。
 */
export function AppHeader({
  title,
  nav = [],
  slots,
  searchSlot,
  drawerGroups,
  onSearchOpen,
  searchTriggerRef,
  actions,
  sticky = true,
  className,
}: AppHeaderProps) {
  const { pathname, search } = useLocation();
  const routeKey = `${pathname}${search}`;
  const [openSlotKey, setOpenSlotKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [brandBarFocused, setBrandBarFocused] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closedDrawerByLinkRef = useRef(false);
  const prevRouteKeyRef = useRef(routeKey);

  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      setOpenSlotKey(null);
      setDrawerOpen(false);
    }
  }, [routeKey]);

  const hasSlots = Boolean(slots && slots.length > 0);
  const hasFlatNav = !hasSlots && nav.length > 0;
  const hasDrawer = Boolean(drawerGroups && drawerGroups.length > 0);
  const showSearchButton = Boolean(!searchSlot && onSearchOpen);
  const hasRightControls = Boolean(showSearchButton || actions || hasDrawer);

  function handleBrandBarFocus() {
    setBrandBarFocused(true);
  }

  function handleBrandBarBlur(e: ReactFocusEvent<HTMLDivElement>) {
    const next = e.relatedTarget as Node | null;
    if (!next || !e.currentTarget.contains(next)) {
      setBrandBarFocused(false);
    }
  }

  return (
    <header
      className={cn(
        "bg-surface",
        sticky &&
          (hasSlots
            ? cn("relative z-(--z-header) lg:sticky lg:-top-12", brandBarFocused && "lg:top-0")
            : "sticky top-0 z-(--z-header)"),
        className,
      )}
    >
      {/* 第 1 行：标志 + 平台名 + 常驻搜索框（宽屏同行、窄屏自动折行常驻）+ 主题设置与窄屏菜单按钮 */}
      <div
        onFocus={hasSlots ? handleBrandBarFocus : undefined}
        onBlur={hasSlots ? handleBrandBarBlur : undefined}
        className={cn(
          "mx-auto flex w-full max-w-content items-center gap-x-2 px-3 md:px-4 xl:gap-x-4 xl:px-8",
          hasSlots
            ? searchSlot
              ? "flex-wrap gap-y-2 py-2 lg:h-12 lg:flex-nowrap lg:py-0"
              : "h-12"
            : "h-14",
        )}
      >
        <Link to="/" className="order-1 flex shrink-0 items-center focus-ring" aria-label="ITEI，返回首页">
          <IteiLogo />
        </Link>
        <div className="order-2 min-w-0 flex-1 truncate title-nav text-brand-navy md:title-header">{title}</div>

        {hasFlatNav && (
          <nav aria-label="主导航" className="order-3 hidden h-full shrink-0 items-center lg:flex lg:gap-4">
            {nav.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                aria-current={item.current ? "page" : undefined}
                className={cn(
                  "border-b-2 border-transparent py-1 button whitespace-nowrap text-ink",
                  "transition-colors duration-150 ease-out hover:text-brand-navy focus-ring",
                  "aria-[current=page]:border-brand-navy aria-[current=page]:text-brand-navy",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        {hasSlots && searchSlot && (
          <div className="order-4 basis-full lg:order-3 lg:w-80 lg:shrink-0 lg:basis-auto xl:w-96">
            {searchSlot}
          </div>
        )}

        {hasRightControls && (
          <div className="order-3 flex shrink-0 items-center gap-0 md:gap-1 lg:order-4">
            {showSearchButton && (
              <Button
                ref={searchTriggerRef}
                variant="ghost"
                size="icon"
                onClick={onSearchOpen}
                aria-label="全站搜索"
                title="全站搜索（快捷键 /）"
              >
                <IconSearch aria-hidden="true" />
              </Button>
            )}
            {actions}
            {hasDrawer && (
              <Sheet
                open={drawerOpen}
                onOpenChange={(next) => {
                  if (next) closedDrawerByLinkRef.current = false;
                  setDrawerOpen(next);
                }}
              >
                <SheetTrigger asChild>
                  <Button
                    ref={menuTriggerRef}
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="打开全站导航菜单"
                    aria-expanded={drawerOpen}
                  >
                    <IconMenu2 aria-hidden="true" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="right"
                  className="w-5/6 max-w-sm overflow-y-auto p-0"
                  onCloseAutoFocus={(e) => {
                    if (closedDrawerByLinkRef.current) {
                      closedDrawerByLinkRef.current = false;
                      return;
                    }
                    e.preventDefault();
                    menuTriggerRef.current?.focus();
                  }}
                >
                  <SheetHeader className="border-b border-border bg-surface py-3.5 pl-4 pr-12">
                    <SheetTitle>全站导航</SheetTitle>
                    <SheetDescription className="sr-only">全站栏目与平台入口</SheetDescription>
                  </SheetHeader>
                  <nav aria-label="全站导航菜单" className="grid gap-4 px-4 py-4 pb-6">
                    {drawerGroups!.map((group) => {
                      const isSingleDirect =
                        group.items.length === 1 && group.items[0]!.label === group.title;
                      const stageHint =
                        group.stage === "mvp" ? "已开放" : group.stage === "building" ? "正在建设" : null;
                      const isBuildingGroup = group.stage === "building";
                      return (
                        <section key={group.id} data-nav-stage={group.stage} className="grid gap-1.5">
                          {!isSingleDirect && (
                            <div className="flex items-center justify-between gap-2">
                              <h3
                                className={cn(
                                  "caption font-semibold",
                                  group.stage === "mvp" ? "text-brand-navy" : "text-ink-muted",
                                )}
                              >
                                {group.title}
                              </h3>
                              {stageHint && (
                                <span
                                  className={cn(
                                    "caption",
                                    group.stage === "mvp" ? "text-brand-navy" : "text-ink-muted",
                                  )}
                                >
                                  {stageHint}
                                </span>
                              )}
                            </div>
                          )}
                          <ul className="grid gap-1">
                            {group.items.map((item) => {
                              const ItemIcon = item.icon;
                              return (
                                <li key={item.href}>
                                  <Link
                                    to={item.href}
                                    aria-current={item.current ? "page" : undefined}
                                    onClick={() => {
                                      closedDrawerByLinkRef.current = true;
                                      setDrawerOpen(false);
                                    }}
                                    className={cn(
                                      "flex items-center gap-2.5 border border-border bg-surface px-3 py-2 transition-colors duration-150 ease-out hover:border-brand-navy hover:bg-info-bg focus-ring",
                                      "aria-[current=page]:border-brand-navy aria-[current=page]:bg-info-bg",
                                    )}
                                  >
                                    {ItemIcon && (
                                      <ItemIcon
                                        size={16}
                                        aria-hidden="true"
                                        className={cn(
                                          "shrink-0",
                                          isBuildingGroup ? "text-ink-muted" : "text-brand-navy",
                                        )}
                                      />
                                    )}
                                    <span
                                      className={cn(
                                        "min-w-0 flex-1 truncate body-sm",
                                        isBuildingGroup ? "font-normal text-ink-muted" : "font-semibold text-ink",
                                        item.current && "font-semibold text-brand-navy",
                                      )}
                                    >
                                      {item.label}
                                    </span>
                                    {isSingleDirect && stageHint && (
                                      <span
                                        className={cn(
                                          "shrink-0 caption",
                                          group.stage === "mvp" ? "text-brand-navy" : "text-ink-muted",
                                        )}
                                      >
                                        {stageHint}
                                      </span>
                                    )}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      );
                    })}
                  </nav>
                  <div className="mt-auto border-t border-border bg-surface-sunken px-4 py-3 caption text-ink-muted">
                    机械工业仪器仪表综合技术经济研究所（ITEI）
                  </div>
                </SheetContent>
              </Sheet>
            )}
          </div>
        )}
      </div>

      {/* 桌面第 2 行：九槽主导航（滚动时吸顶） */}
      {hasSlots && (
        <div className="hidden border-t border-border bg-surface lg:block">
          <div className="mx-auto flex h-10 w-full max-w-content items-center px-4 xl:px-8">
            <nav
              aria-label="主导航"
              className="hidden h-full w-full items-center justify-between gap-2 lg:flex xl:gap-4"
            >
              {slots!.map((slot) => {
                if (slot.kind === "disclosure") {
                  return (
                    <NavDisclosure
                      key={slot.key}
                      label={slot.label}
                      heading={slot.heading}
                      items={slot.items}
                      active={slot.current}
                      stage={slot.stage}
                      align={slot.align}
                      open={openSlotKey === slot.key}
                      onOpenChange={(nextOpen) =>
                        setOpenSlotKey((prev) => (nextOpen ? slot.key : prev === slot.key ? null : prev))
                      }
                    />
                  );
                }
                const isMvp = slot.stage === "mvp";
                const isBuilding = slot.stage === "building";
                return (
                  <Link
                    key={slot.key}
                    to={slot.href}
                    data-nav-stage={slot.stage}
                    aria-current={slot.current ? "page" : undefined}
                    title={isBuilding ? `${slot.label}（建设中）` : undefined}
                    onClick={() => setOpenSlotKey(null)}
                    className={cn(
                      "inline-flex items-center gap-1.5 border-b-2 border-transparent py-1 button whitespace-nowrap",
                      "transition-colors duration-150 ease-out focus-ring",
                      isMvp
                        ? "px-1.5 font-semibold text-brand-navy hover:text-brand-navy-deep aria-[current=page]:border-brand-navy aria-[current=page]:bg-info-bg/50 aria-[current=page]:text-brand-navy"
                        : isBuilding
                          ? "font-normal text-ink-muted hover:text-ink aria-[current=page]:border-brand-navy aria-[current=page]:text-ink"
                          : "text-ink hover:text-brand-navy aria-[current=page]:border-brand-navy aria-[current=page]:text-brand-navy",
                    )}
                  >
                    {isMvp && (
                      <span
                        aria-hidden="true"
                        className="inline-block h-1.5 w-1.5 shrink-0 rounded-pill bg-brand-sky"
                      />
                    )}
                    <span>{slot.label}</span>
                    {isBuilding && (
                      <span
                        aria-hidden="true"
                        className="hidden whitespace-nowrap caption font-normal text-ink-muted xl:inline"
                      >
                        在建
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <div aria-hidden="true" className="h-0.75 bg-brand-navy" />
      <div aria-hidden="true" className="mt-px h-0.5 bg-brand-sky" />
    </header>
  );
}
