import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { StatisticVersionEntry } from "@mdes/shared";
import { IconCheck, IconChevronDown, IconHistory } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export type StatisticVersionPickerProps = {
  /** 全部可用版本（建议按发布时间倒序） */
  versions: readonly StatisticVersionEntry[];
  /** 当前展示的版本号 */
  currentVersion: string;
  /** 最新现行版本号 */
  latestVersion: string;
  /** 当前统计成果展示用名称（无障碍标签） */
  labelPrefix?: string;
  /** 视觉形态：header（详情页标题区 h-8 按钮）| inline（成果库列表页轻量行内触发） */
  variant?: "header" | "inline";
  /** 可选：统一对齐现行版展示日期（YYYY-MM-DD），消除自动派生与手动修订的日期倒挂 */
  latestDisplayDate?: string;
  /** 选中版本回调（isLatest 为 true 表示现行版） */
  onSelectVersion: (version: string, isLatest: boolean) => void;
};

type GroupedVersionList = {
  year: string | null;
  items: StatisticVersionEntry[];
};

function compareVersionEntries(
  a: StatisticVersionEntry,
  b: StatisticVersionEntry,
  latestVersion: string,
): number {
  if (a.version === latestVersion && b.version !== latestVersion) return -1;
  if (b.version === latestVersion && a.version !== latestVersion) return 1;
  return b.published_at.localeCompare(a.published_at) || b.version.localeCompare(a.version);
}

function buildVersionGroups(
  versions: readonly StatisticVersionEntry[],
  latestVersion: string,
): GroupedVersionList[] {
  const sorted = [...versions].sort((a, b) => compareVersionEntries(a, b, latestVersion));
  // 版本超过 8 条时按年份分组，稀疏 2–8 条直接平铺呈现
  if (sorted.length <= 8) {
    return [{ year: null, items: sorted }];
  }
  const byYear = new Map<string, StatisticVersionEntry[]>();
  for (const v of sorted) {
    const y = v.published_at.slice(0, 4) || "其他";
    const list = byYear.get(y) ?? [];
    list.push(v);
    byYear.set(y, list);
  }
  return [...byYear.entries()].map(([year, items]) => ({ year, items }));
}

export function StatisticVersionPicker({
  versions,
  currentVersion,
  latestVersion,
  labelPrefix,
  variant = "header",
  latestDisplayDate,
  onSelectVersion,
}: StatisticVersionPickerProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const dedupedVersions = useMemo(() => {
    const map = new Map<string, StatisticVersionEntry>();
    for (const v of versions) {
      if (!map.has(v.version)) map.set(v.version, v);
    }
    const list = [...map.values()].map((v) => {
      if (latestDisplayDate && v.version === latestVersion) {
        const day = v.published_at.slice(0, 10);
        if (day < latestDisplayDate) {
          return { ...v, published_at: `${latestDisplayDate}${v.published_at.slice(10) || "T00:00:00Z"}` };
        }
      }
      return v;
    });
    return list.sort((a, b) => compareVersionEntries(a, b, latestVersion));
  }, [versions, latestVersion, latestDisplayDate]);

  const dateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of dedupedVersions) {
      const day = v.published_at.slice(0, 10);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return counts;
  }, [dedupedVersions]);

  const groups = useMemo(
    () => buildVersionGroups(dedupedVersions, latestVersion),
    [dedupedVersions, latestVersion],
  );

  useEffect(() => {
    if (!open) return;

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
  }, [open]);

  const handleContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && openRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }, []);

  const handleContainerBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!openRef.current) return;
    const next = e.relatedTarget as Node | null;
    if (next && containerRef.current && !containerRef.current.contains(next)) {
      setOpen(false);
    }
  }, []);

  const currentEntry =
    dedupedVersions.find((v) => v.version === currentVersion) ?? dedupedVersions[0];
  if (!currentEntry) return null;

  const currentDay = currentEntry.published_at.slice(0, 10);
  const isCurrentLatest = currentEntry.version === latestVersion;
  const hasMultiple = dedupedVersions.length > 1;

  // 单版本成果：严守极简铁律，不渲染假下拉箭头与伪交互按钮
  if (!hasMultiple) {
    if (variant === "inline") {
      return (
        <span data-testid="stat-version-single" className="body-sm tabular-nums text-ink-muted whitespace-nowrap">
          {currentDay}
        </span>
      );
    }
    return (
      <span
        data-testid="stat-version-single"
        aria-label="发布版本"
        className="inline-flex h-8 shrink-0 items-center gap-1.5 px-1 caption tabular-nums text-ink-muted whitespace-nowrap"
      >
        <IconHistory size={14} aria-hidden="true" className="shrink-0" />
        <span>{currentDay}</span>
      </span>
    );
  }

  const triggerLabel =
    variant === "header"
      ? `${currentDay}（${isCurrentLatest ? "现行" : "历史"}）`
      : currentDay;

  const ariaLabel = labelPrefix ? `${labelPrefix}版本切换` : "版本切换";

  return (
    <div
      ref={containerRef}
      onKeyDown={handleContainerKeyDown}
      onBlur={handleContainerBlur}
      className="relative inline-flex shrink-0"
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid={variant === "header" ? "btn-stat-version-picker" : "btn-row-version-picker"}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          variant === "header"
            ? cn(
                "inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border px-3 body-sm font-semibold tabular-nums transition-colors focus-ring whitespace-nowrap",
                isCurrentLatest
                  ? "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy"
                  : "border-brand-navy bg-info-bg text-brand-navy hover:bg-surface",
              )
            : "inline-flex cursor-pointer items-center gap-1 rounded-sm px-1.5 py-0.5 body-sm font-semibold tabular-nums text-brand-navy transition-colors hover:bg-surface hover:underline focus-ring whitespace-nowrap",
        )}
      >
        {variant === "header" && (
          <IconHistory size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
        )}
        <span>{triggerLabel}</span>
        <IconChevronDown
          size={variant === "header" ? 14 : 13}
          aria-hidden="true"
          className={cn(
            "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="listbox"
          aria-label={ariaLabel}
          data-slot="stat-version-menu"
          className={cn(
            "absolute right-0 top-full z-(--z-dropdown) border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal",
            variant === "header" ? "mt-1.5 w-64" : "mt-1 w-56",
          )}
        >
          <div className="max-h-72 overflow-y-auto py-1">
            {groups.map((grp) => (
              <div key={grp.year ?? "all"}>
                {grp.year && (
                  <div className="border-b border-border bg-surface-sunken px-3 py-1 caption font-semibold tabular-nums text-ink-muted">
                    {grp.year} 年
                  </div>
                )}
                <ul className="divide-y divide-border">
                  {grp.items.map((ver) => {
                    const isSelected = ver.version === currentVersion;
                    const isLatest = ver.version === latestVersion;
                    const day = ver.published_at.slice(0, 10);
                    const hasSameDayConflict = (dateCounts.get(day) ?? 0) > 1;
                    return (
                      <li key={ver.version}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(false);
                            onSelectVersion(ver.version, isLatest);
                          }}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left body-sm tabular-nums transition-colors hover:bg-info-bg focus-ring-inset",
                            isSelected ? "bg-info-bg font-semibold text-brand-navy" : "text-ink",
                          )}
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span>{day}</span>
                            {hasSameDayConflict && (
                              <span className="caption font-normal text-ink-muted">({ver.version})</span>
                            )}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1.5 caption">
                            <span className={isLatest ? "font-semibold text-brand-navy" : "text-ink-muted"}>
                              {isLatest ? "现行" : "历史"}
                            </span>
                            {isSelected && (
                              <IconCheck size={14} aria-hidden="true" className="text-brand-navy" />
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
