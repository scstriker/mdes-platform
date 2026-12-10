import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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
  current?: boolean;
};

export type AppHeaderDisclosureSlot = {
  key: string;
  label: string;
  kind: "disclosure";
  heading?: string;
  align?: "start" | "end";
  items: readonly NavDisclosureItem[];
  current?: boolean;
};

export type AppHeaderSlot = AppHeaderLinkSlot | AppHeaderDisclosureSlot;

export type AppHeaderDrawerItem = {
  href: string;
  label: string;
  description?: string;
  icon: Icon;
  current?: boolean;
};

export type AppHeaderDrawerGroup = {
  id: string;
  title: string;
  items: readonly AppHeaderDrawerItem[];
};

export type AppHeaderProps = {
  /** 平台或当前页标题 */
  title: ReactNode;
  /** 可选：扁平链接主导航（兼容简单场景或空导航） */
  nav?: NavItem[];
  /** 可选：V3.0 八槽顶栏导航（支持直达链接与原生 WAI-ARIA Disclosure，同刻至多一开） */
  slots?: readonly AppHeaderSlot[];
  /** 可选：<1024px 顶栏菜单抽屉分组（传入后在右侧工具区显示 lg:hidden 菜单按钮） */
  drawerGroups?: readonly AppHeaderDrawerGroup[];
  /** 可选：点击页眉搜索图标时打开按需全站搜索弹层 */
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
 * AppHeader 白底变体（ADR-002 / ADR-008）：
 * 高 56px（含底双线 62px）：左标志、中标题、右 V3.0 八槽主导航（lg 及以上显示）与工具区；
 * <1024px 隐藏水平主导航，由右侧菜单按钮展开 Sheet 抽屉承接全站公开目的地与平台入口。
 */
export function AppHeader({
  title,
  nav = [],
  slots,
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
  const hasNav = hasSlots || hasFlatNav;
  const hasDrawer = Boolean(drawerGroups && drawerGroups.length > 0);
  const hasRightControls = Boolean(onSearchOpen || actions || hasDrawer);

  return (
    <header className={cn("bg-surface", sticky && "sticky top-0 z-(--z-header)", className)}>
      <div className="mx-auto flex h-14 w-full max-w-content items-center gap-2 px-3 md:px-4 xl:gap-4 xl:px-8">
        <Link to="/" className="flex shrink-0 items-center focus-ring" aria-label="ITEI，返回首页">
          <IteiLogo />
        </Link>
        <div className="min-w-0 flex-1 truncate title-nav text-brand-navy md:title-header">{title}</div>
        {hasNav && (
          <nav aria-label="主导航" className="hidden h-full shrink-0 items-center lg:flex lg:gap-1.5 xl:gap-4">
            {hasSlots
              ? slots!.map((slot) => {
                  if (slot.kind === "disclosure") {
                    return (
                      <NavDisclosure
                        key={slot.key}
                        label={slot.label}
                        heading={slot.heading}
                        items={slot.items}
                        active={slot.current}
                        align={slot.align}
                        open={openSlotKey === slot.key}
                        onOpenChange={(nextOpen) =>
                          setOpenSlotKey((prev) => (nextOpen ? slot.key : prev === slot.key ? null : prev))
                        }
                      />
                    );
                  }
                  return (
                    <Link
                      key={slot.key}
                      to={slot.href}
                      aria-current={slot.current ? "page" : undefined}
                      onClick={() => setOpenSlotKey(null)}
                      className={cn(
                        "border-b-2 border-transparent py-1 button whitespace-nowrap text-ink",
                        "transition-colors duration-150 ease-out hover:text-brand-navy focus-ring",
                        "aria-[current=page]:border-brand-navy aria-[current=page]:text-brand-navy",
                      )}
                    >
                      {slot.label}
                    </Link>
                  );
                })
              : nav.map((item) => (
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
        {hasRightControls && (
          <div className="flex shrink-0 items-center gap-0 md:gap-1">
            {onSearchOpen && (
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
                    <SheetDescription>按 V3.0 指标体系组织的全部公开栏目与平台入口</SheetDescription>
                  </SheetHeader>
                  <nav aria-label="全站导航菜单" className="grid gap-5 px-4 py-4 pb-6">
                    {drawerGroups!.map((group) => (
                      <section key={group.id} className="grid gap-1.5">
                        <h3 className="label text-brand-navy">{group.title}</h3>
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
                                    "flex items-start gap-2.5 border border-border bg-surface px-3 py-2.5 transition-colors duration-150 ease-out hover:border-brand-navy hover:bg-info-bg focus-ring",
                                    "aria-[current=page]:border-brand-navy aria-[current=page]:bg-info-bg",
                                  )}
                                >
                                  <ItemIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                                  <span className="min-w-0 flex-1">
                                    <span
                                      className={cn(
                                        "block body-sm font-semibold text-ink",
                                        item.current && "text-brand-navy",
                                      )}
                                    >
                                      {item.label}
                                    </span>
                                    {item.description && (
                                      <span className="mt-0.5 block caption text-ink-muted">{item.description}</span>
                                    )}
                                  </span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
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
      <div aria-hidden="true" className="h-0.75 bg-brand-navy" />
      <div aria-hidden="true" className="mt-px h-0.5 bg-brand-sky" />
    </header>
  );
}
