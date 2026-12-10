import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { IconCalendar, IconChevronDown, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { classifyTradePeriod, formatTradePeriodLabel } from "@/lib/trade-format";
import { cn } from "@/lib/utils";

type CalendarMode = "year" | "quarter" | "month";

const CALENDAR_MODE_TABS: readonly { key: CalendarMode; label: string }[] = [
  { key: "year", label: "年度" },
  { key: "quarter", label: "季度" },
  { key: "month", label: "月度" },
];

const QUARTERS = [1, 2, 3, 4] as const;
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function parseYearOfPeriod(period: string): number | null {
  const m = /^(\d{4})/.exec(period.trim());
  return m ? Number(m[1]) : null;
}

function resolveInitialMode(period: string): CalendarMode {
  const kind = classifyTradePeriod(period);
  if (kind === "year" || kind === "quarter" || kind === "month") return kind;
  return "month";
}

export type TradePeriodPickerProps = {
  currentPeriod: string;
  availablePeriods: readonly string[];
  onSelect: (period: string) => void;
};

/**
 * 日历式统计期间选择器（仅提供 年度 / 季度 / 月度 三档，不展示冗余累计项）：
 * - 单一触发按钮展开弹层，按年份网格 / 2×2 季度网格 / 4×3 月历网格呈现，未发布期间自动置灰；
 * - 支持 Escape 关闭并回焦触发按钮、点击外部或焦点离开自动关闭。
 */
export function TradePeriodPicker({ currentPeriod, availablePeriods, onSelect }: TradePeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CalendarMode>(() => resolveInitialMode(currentPeriod));

  const parsedIndex = useMemo(() => {
    const years = new Set<number>();
    const quartersByYear = new Map<number, Set<number>>();
    const monthsByYear = new Map<number, Set<number>>();
    const allYears = new Set<number>();
    const allMonthsSorted: string[] = [];

    const addPeriod = (raw: string) => {
      const p = raw.trim();
      if (!p) return;
      if (/^\d{4}$/.test(p)) {
        const y = Number(p);
        years.add(y);
        allYears.add(y);
        return;
      }
      const qm = /^(\d{4})-Q([1-4])$/.exec(p);
      if (qm) {
        const y = Number(qm[1]);
        const q = Number(qm[2]);
        allYears.add(y);
        let set = quartersByYear.get(y);
        if (!set) {
          set = new Set<number>();
          quartersByYear.set(y, set);
        }
        set.add(q);
        return;
      }
      const mm = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(p);
      if (mm) {
        const y = Number(mm[1]);
        const m = Number(mm[2]);
        allYears.add(y);
        allMonthsSorted.push(p);
        let set = monthsByYear.get(y);
        if (!set) {
          set = new Set<number>();
          monthsByYear.set(y, set);
        }
        set.add(m);
        return;
      }
      const fallbackYear = parseYearOfPeriod(p);
      if (fallbackYear !== null) allYears.add(fallbackYear);
    };

    for (const p of availablePeriods) addPeriod(p);
    addPeriod(currentPeriod);

    const sortedYears = [...allYears].sort((a, b) => a - b);
    allMonthsSorted.sort();
    const earliestMonth = allMonthsSorted[0] ?? null;
    const latestMonth = allMonthsSorted[allMonthsSorted.length - 1] ?? null;

    return {
      years,
      quartersByYear,
      monthsByYear,
      sortedYears,
      earliestMonth,
      latestMonth,
    };
  }, [availablePeriods, currentPeriod]);

  const currentYear =
    parseYearOfPeriod(currentPeriod) ??
    parsedIndex.sortedYears[parsedIndex.sortedYears.length - 1] ??
    new Date().getFullYear();

  const [displayYear, setDisplayYear] = useState<number>(currentYear);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    setMode(resolveInitialMode(currentPeriod));
    setDisplayYear(currentYear);
  }, [currentPeriod, currentYear]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const handleBlur = (e: ReactFocusEvent<HTMLDivElement>) => {
    if (!open) return;
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && containerRef.current?.contains(nextTarget)) return;
    setOpen(false);
  };

  const minYear = parsedIndex.sortedYears[0] ?? displayYear;
  const maxYear = parsedIndex.sortedYears[parsedIndex.sortedYears.length - 1] ?? displayYear;
  const canStepPrev = displayYear > minYear;
  const canStepNext = displayYear < maxYear;

  const handlePick = (code: string) => {
    setOpen(false);
    if (code !== currentPeriod) {
      onSelect(code);
    }
  };

  const availQuarters = parsedIndex.quartersByYear.get(displayYear);
  const availMonths = parsedIndex.monthsByYear.get(displayYear);

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className="relative shrink-0"
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid="btn-trade-period-picker"
        aria-label={`选择已发布统计期间：${formatTradePeriodLabel(currentPeriod)}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink tabular-nums transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
      >
        <IconCalendar size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
        <span>{formatTradePeriodLabel(currentPeriod)}</span>
        <IconChevronDown
          size={14}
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
          data-slot="trade-period-popover"
          className="absolute left-0 top-full z-(--z-dropdown) mt-1.5 w-72 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised p-3 shadow-modal sm:left-auto sm:right-0"
        >
          {/* 年度 / 季度 / 月度 三档切换 */}
          <div role="tablist" aria-label="统计期间口径" className="mb-3 grid grid-cols-3 border-b border-border">
            {CALENDAR_MODE_TABS.map((tab) => {
              const active = mode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(tab.key)}
                  className={cn(
                    "-mb-px cursor-pointer border-b-2 py-1.5 body-sm font-semibold transition-colors focus-ring-inset",
                    active
                      ? "border-brand-navy text-brand-navy"
                      : "border-transparent text-ink-muted hover:text-brand-navy",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mode === "year" ? (
            <div className="grid grid-cols-3 gap-1.5">
              {parsedIndex.sortedYears.map((y) => {
                const code = String(y);
                const enabled = parsedIndex.years.has(y);
                const selected = currentPeriod === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={!enabled}
                    title={enabled ? `${y}年全年` : `${y}年尚未满全年`}
                    onClick={() => handlePick(code)}
                    className={cn(
                      "h-8 rounded-sm border caption tabular-nums transition-colors focus-ring",
                      selected
                        ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                        : enabled
                          ? "cursor-pointer border-border bg-surface text-ink hover:border-brand-navy hover:bg-info-bg hover:text-brand-navy"
                          : "cursor-not-allowed border-transparent bg-surface-sunken text-ink-disabled",
                    )}
                  >
                    {y}年
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-2.5">
              <div className="flex items-center justify-between px-0.5">
                <button
                  type="button"
                  aria-label="上一年"
                  disabled={!canStepPrev}
                  onClick={() => canStepPrev && setDisplayYear((y) => y - 1)}
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink transition-colors focus-ring",
                    canStepPrev
                      ? "cursor-pointer hover:border-brand-navy hover:text-brand-navy"
                      : "cursor-not-allowed text-ink-disabled",
                  )}
                >
                  <IconChevronLeft size={14} aria-hidden="true" />
                </button>
                <span className="body-sm font-semibold text-ink tabular-nums">{displayYear} 年</span>
                <button
                  type="button"
                  aria-label="下一年"
                  disabled={!canStepNext}
                  onClick={() => canStepNext && setDisplayYear((y) => y + 1)}
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink transition-colors focus-ring",
                    canStepNext
                      ? "cursor-pointer hover:border-brand-navy hover:text-brand-navy"
                      : "cursor-not-allowed text-ink-disabled",
                  )}
                >
                  <IconChevronRight size={14} aria-hidden="true" />
                </button>
              </div>

              {mode === "quarter" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {QUARTERS.map((q) => {
                    const code = `${displayYear}-Q${q}`;
                    const enabled = Boolean(availQuarters?.has(q));
                    const selected = currentPeriod === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        disabled={!enabled}
                        onClick={() => handlePick(code)}
                        className={cn(
                          "h-8 rounded-sm border caption tabular-nums transition-colors focus-ring",
                          selected
                            ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                            : enabled
                              ? "cursor-pointer border-border bg-surface text-ink hover:border-brand-navy hover:bg-info-bg hover:text-brand-navy"
                              : "cursor-not-allowed border-transparent bg-surface-sunken text-ink-disabled",
                        )}
                      >
                        第 {q} 季度
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-1.5">
                  {MONTHS.map((m) => {
                    const mm = String(m).padStart(2, "0");
                    const code = `${displayYear}-${mm}`;
                    const enabled = Boolean(availMonths?.has(m));
                    const selected = currentPeriod === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        disabled={!enabled}
                        onClick={() => handlePick(code)}
                        className={cn(
                          "h-8 rounded-sm border caption tabular-nums transition-colors focus-ring",
                          selected
                            ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                            : enabled
                              ? "cursor-pointer border-border bg-surface text-ink hover:border-brand-navy hover:bg-info-bg hover:text-brand-navy"
                              : "cursor-not-allowed border-transparent bg-surface-sunken text-ink-disabled",
                        )}
                      >
                        {m}月
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-border pt-2 caption text-ink-muted tabular-nums">
            <span>
              {parsedIndex.earliestMonth && parsedIndex.latestMonth
                ? `已发布：${parsedIndex.earliestMonth} 至 ${parsedIndex.latestMonth}`
                : "已发布期间"}
            </span>
            <span>置灰为未发布</span>
          </div>
        </div>
      )}
    </div>
  );
}
