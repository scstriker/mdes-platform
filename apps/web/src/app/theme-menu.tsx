import { useCallback, useEffect, useId, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { IconCheck, IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { setThemePreference, useResolvedTheme, useThemePreference, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "跟随系统" },
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
];

/**
 * 页眉右侧的主题切换（原生 WAI-ARIA Disclosure，无 role="menu"）：
 * - 触发按钮使用 aria-expanded + aria-controls；
 * - 展开面板使用语义化列表与 aria-pressed 选项按钮，支持 Escape / 外部点击 / 焦点移出关闭，
 *   并在 Escape 或选中切换后将焦点归还触发按钮。
 */
export function ThemeMenu() {
  const pref = useThemePreference();
  const resolved = useResolvedTheme();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const Icon = pref === "system" ? IconDeviceDesktop : resolved === "dark" ? IconMoon : IconSun;
  const activeLabel = OPTIONS.find((o) => o.value === pref)?.label ?? "跟随系统";

  useEffect(() => {
    if (!open) return;

    function onDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }

    function onDocPointerDown(e: MouseEvent | PointerEvent) {
      const target = e.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function onDocFocusIn(e: FocusEvent) {
      const target = e.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", onDocKeyDown);
    document.addEventListener("mousedown", onDocPointerDown);
    document.addEventListener("focusin", onDocFocusIn);
    return () => {
      document.removeEventListener("keydown", onDocKeyDown);
      document.removeEventListener("mousedown", onDocPointerDown);
      document.removeEventListener("focusin", onDocFocusIn);
    };
  }, [open]);

  const handleContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }, [open]);

  const handleContainerBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!open) return;
    const next = e.relatedTarget as Node | null;
    if (next && containerRef.current && !containerRef.current.contains(next)) {
      setOpen(false);
    }
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onKeyDown={handleContainerKeyDown}
      onBlur={handleContainerBlur}
    >
      <Button
        ref={triggerRef}
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`主题：${activeLabel}，点击切换`}
        title={`主题设置（当前：${activeLabel}）`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Icon aria-hidden="true" />
      </Button>

      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-(--z-dropdown) mt-1 min-w-36 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised py-1 shadow-modal"
        >
          <p className="border-b border-border bg-surface-sunken px-3 py-1.5 caption text-ink-muted">
            界面主题
          </p>
          <ul className="py-0.5">
            {OPTIONS.map((o) => {
              const selected = pref === o.value;
              return (
                <li key={o.value}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setThemePreference(o.value);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left body-sm transition-colors duration-150 hover:bg-info-bg focus-ring-inset",
                      selected ? "bg-info-bg font-semibold text-brand-navy" : "text-ink",
                    )}
                  >
                    <span className="inline-flex size-4 shrink-0 items-center justify-center">
                      {selected && <IconCheck size={14} aria-hidden="true" className="text-brand-navy" />}
                    </span>
                    <span>{o.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
