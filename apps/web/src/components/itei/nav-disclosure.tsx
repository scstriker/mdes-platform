import { useCallback, useEffect, useId, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useLocation } from "react-router";
import { IconChevronDown, type Icon } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export type NavDisclosureItem = {
  href: string;
  label: string;
  description?: string;
  icon?: Icon;
  stage?: "mvp" | "building";
  current?: boolean;
};

export type NavDisclosureProps = {
  /** 触发按钮标签 */
  label: string;
  /** 面板内导航链接列表 */
  items: readonly NavDisclosureItem[];
  /** 可选：面板顶部域标题（如 V3.0 一级指标名称） */
  heading?: string;
  /** 当前路由是否落在该分组下 */
  active?: boolean;
  /** 栏目开放阶段（一期已开放 / 建设中） */
  stage?: "mvp" | "building";
  /** 面板对齐边：左侧槽位默认 start（left-0），右侧两槽传 end（right-0） */
  align?: "start" | "end";
  /** 受控展开态（由 AppHeader 统一管理以保证同刻至多一开） */
  open?: boolean;
  /** 受控状态回调 */
  onOpenChange?: (open: boolean) => void;
  /** 非受控初始展开态 */
  defaultOpen?: boolean;
  className?: string;
};

/**
 * 原生 WAI-ARIA Disclosure 导航分组（ADR-008）：
 * - 稳定挂载原生 `<button type="button" aria-expanded aria-controls>`，绝不因开合或切 query 重挂 DOM。
 * - 面板采用语义化 `<ul><li><Link>`，不使用 `role="menu"` / `role="menuitem"`。
 * - 支持 Tab/Shift+Tab 移出容器自动关闭、Escape 关闭并归还焦点、外部点击关闭及 `pathname + search` 变化自动关闭。
 */
export function NavDisclosure({
  label,
  items,
  heading,
  active = false,
  stage,
  align = "start",
  open: controlledOpen,
  onOpenChange,
  defaultOpen = false,
  className,
}: NavDisclosureProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openRef = useRef(isOpen);
  openRef.current = isOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      openRef.current = next;
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  // 监听 pathname + search 变化（覆盖同路径切换 query），自动关闭已展开面板
  const { pathname, search } = useLocation();
  const routeKey = `${pathname}${search}`;
  const prevRouteKeyRef = useRef(routeKey);
  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      if (openRef.current) {
        setOpen(false);
      }
    }
  }, [routeKey, setOpen]);

  // 展开期间监听文档级 Escape、外部点击与焦点移出
  useEffect(() => {
    if (!isOpen) return;

    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !openRef.current) return;
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }

    function handleDocMouseDown(e: MouseEvent) {
      if (!openRef.current) return;
      const target = e.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleDocFocusIn(e: FocusEvent) {
      if (!openRef.current) return;
      const target = e.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleDocKeyDown);
    document.addEventListener("mousedown", handleDocMouseDown);
    document.addEventListener("focusin", handleDocFocusIn);
    return () => {
      document.removeEventListener("keydown", handleDocKeyDown);
      document.removeEventListener("mousedown", handleDocMouseDown);
      document.removeEventListener("focusin", handleDocFocusIn);
    };
  }, [isOpen, setOpen]);

  const handleContainerKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Escape" && openRef.current) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    },
    [setOpen],
  );

  const handleContainerBlur = useCallback(
    (e: ReactFocusEvent<HTMLDivElement>) => {
      if (!openRef.current) return;
      const next = e.relatedTarget as Node | null;
      if (next && containerRef.current && !containerRef.current.contains(next)) {
        setOpen(false);
      }
    },
    [setOpen],
  );

  const isMvp = stage === "mvp";
  const isBuilding = stage === "building";

  return (
    <div
      ref={containerRef}
      data-nav-stage={stage}
      className={cn("relative flex h-full items-center", className)}
      onKeyDown={handleContainerKeyDown}
      onBlur={handleContainerBlur}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-current={active ? "page" : undefined}
        title={isBuilding ? `${label}（建设中）` : undefined}
        onClick={() => setOpen(!isOpen)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 border-b-2 border-transparent py-1 button whitespace-nowrap",
          "transition-colors duration-150 ease-out focus-ring",
          isMvp
            ? "px-1.5 font-semibold text-brand-navy hover:text-brand-navy-deep aria-[current=page]:border-brand-navy aria-[current=page]:bg-info-bg/50 aria-[current=page]:text-brand-navy"
            : isBuilding
              ? "font-normal text-ink-muted hover:text-ink aria-[current=page]:border-brand-navy aria-[current=page]:text-ink"
              : "text-ink hover:text-brand-navy aria-[current=page]:border-brand-navy aria-[current=page]:text-brand-navy",
          isOpen && (isBuilding ? "text-ink" : "text-brand-navy"),
        )}
      >
        {isMvp && (
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-pill bg-brand-sky" />
        )}
        <span>{label}</span>
        <IconChevronDown
          size={15}
          aria-hidden="true"
          className={cn("shrink-0 transition-transform duration-150 ease-out", isOpen && "rotate-180")}
        />
        {isBuilding && (
          <span
            aria-hidden="true"
            className="hidden whitespace-nowrap caption font-normal text-ink-muted xl:inline"
          >
            在建
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id={panelId}
          className={cn(
            "absolute top-full z-(--z-dropdown) mt-px border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal",
            heading || items.some((i) => Boolean(i.description)) ? "w-80" : "min-w-44 w-max",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {heading && (
            <p className="border-b border-border bg-surface-sunken px-4 py-2 caption text-ink-muted">{heading}</p>
          )}
          <ul className="divide-y divide-border py-1">
            {items.map((item) => {
              const ItemIcon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    to={item.href}
                    aria-current={item.current ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "group flex items-center gap-2.5 px-4 py-2.5 transition-colors duration-150 ease-out hover:bg-info-bg focus-ring-inset",
                      item.description && "items-start",
                      item.current && "bg-info-bg",
                    )}
                  >
                    {ItemIcon && (
                      <ItemIcon
                        size={16}
                        aria-hidden="true"
                        className={cn("shrink-0 text-brand-navy", item.description && "mt-0.5")}
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block whitespace-nowrap body-sm group-hover:text-brand-navy",
                          item.stage === "building" ? "font-normal text-ink-muted" : "font-semibold text-ink",
                          item.current && "font-semibold text-brand-navy",
                        )}
                      >
                        {item.label}
                      </span>
                      {item.description && (
                        <span className="mt-0.5 block caption text-ink-muted">{item.description}</span>
                      )}
                    </span>
                    {item.stage === "building" && (
                      <span className="shrink-0 caption font-normal text-ink-muted">在建</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
