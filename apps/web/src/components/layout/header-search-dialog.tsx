import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { IconArrowRight, IconChevronDown, IconSearch, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGlobalSearch, useTradeOverview } from "@/lib/api";
import {
  buildPublicSearchUrl,
  PUBLIC_SCOPES,
  resolveDefaultPublicScope,
  VISIBLE_PUBLIC_SCOPES,
  type PublicSearchScope,
  type SearchSuggestionItem,
} from "@/lib/search/search-scopes";

type SearchIndexModule = typeof import("@/lib/search/search-index");

let cachedSearchIndex: SearchIndexModule | null = null;
let pendingSearchIndex: Promise<SearchIndexModule> | null = null;

function loadSearchIndex(): Promise<SearchIndexModule> {
  if (cachedSearchIndex) return Promise.resolve(cachedSearchIndex);
  if (!pendingSearchIndex) {
    pendingSearchIndex = import("@/lib/search/search-index").then((mod) => {
      cachedSearchIndex = mod;
      return mod;
    });
  }
  return pendingSearchIndex;
}

export function submitHeaderSearch(opts: {
  query: string;
  scope: PublicSearchScope;
  navigate: (to: string) => void;
  onDone: () => void;
}) {
  const url = buildPublicSearchUrl({
    q: opts.query.trim(),
    scope: opts.scope,
  });
  opts.onDone();
  opts.navigate(url);
}

export type HeaderSearchPanelProps = {
  inputRef?: RefObject<HTMLInputElement | null>;
  onDone: () => void;
};

export function HeaderSearchPanel({ inputRef: externalInputRef, onDone }: HeaderSearchPanelProps) {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const scopeSelectId = useId();
  const searchInputId = useId();
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const initialScope = resolveDefaultPublicScope(
    pathname,
    pathname === "/search" ? searchParams.get("scope") : null,
  );
  const initialQuery = pathname === "/search" ? (searchParams.get("q") ?? "") : "";

  const [scope, setScope] = useState<PublicSearchScope>(initialScope);
  const [query, setQuery] = useState<string>(initialQuery);
  const [indexMod, setIndexMod] = useState<SearchIndexModule | null>(() => cachedSearchIndex);

  const trimmed = query.trim();

  useEffect(() => {
    if (indexMod) return;
    let active = true;
    void loadSearchIndex().then((mod) => {
      if (active) setIndexMod(mod);
    });
    return () => {
      active = false;
    };
  }, [indexMod]);

  const livePublicSearch = useGlobalSearch(trimmed, 6, trimmed.length > 0);
  const liveTrade = useTradeOverview(undefined, undefined, trimmed.length > 0);

  const activeMeta = PUBLIC_SCOPES.find((s) => s.scope === scope) ?? PUBLIC_SCOPES[0];
  const selectValue: PublicSearchScope = VISIBLE_PUBLIC_SCOPES.some((s) => s.scope === scope)
    ? scope
    : "/search";
  const isDomainFiltered = scope !== "/search";

  const suggestions = useMemo(() => {
    if (!indexMod || !trimmed) {
      return {
        scopedMatches: [] as SearchSuggestionItem[],
        liveMatches: [] as SearchSuggestionItem[],
        secondaryMatches: [] as SearchSuggestionItem[],
        globalTotal: 0,
        liveObsTotal: 0,
      };
    }

    const pub = indexMod.queryPublicSuggestions(trimmed, scope, liveTrade.data);
    const serverReg = (livePublicSearch.data?.reg_hits ?? []).map((h) =>
      indexMod.mapRegSearchHitToSuggestion(h, trimmed),
    );
    const serverV2 = (livePublicSearch.data?.v2_hits ?? []).map((h) =>
      indexMod.mapUnifiedV2HitToSuggestion(h, trimmed),
    );
    const seenIds = new Set(pub.scopedMatches.map((m) => m.id));
    const mergedScoped = [...pub.scopedMatches];
    for (const hit of [...serverReg, ...serverV2]) {
      if (seenIds.has(hit.id)) continue;
      if (scope === "/search" || hit.scope === scope) {
        mergedScoped.push(hit);
        seenIds.add(hit.id);
      }
    }

    const liveObsTotal = livePublicSearch.data?.observations.total ?? 0;
    const liveMatches = (livePublicSearch.data?.observations.items ?? [])
      .slice(0, 3)
      .map((hit) => indexMod.mapObservationHitToSuggestion(hit, trimmed));

    return {
      scopedMatches: mergedScoped.slice(0, 5),
      liveMatches,
      secondaryMatches: pub.indicatorMatches.slice(0, 3),
      globalTotal: Math.max(pub.globalTotal, mergedScoped.length),
      liveObsTotal,
    };
  }, [indexMod, trimmed, scope, liveTrade.data, livePublicSearch.data]);

  function navigateToSuggestion(item: SearchSuggestionItem) {
    onDone();
    if (item.scope === "/system" && item.href.startsWith("/system/")) {
      void navigate(item.href);
      return;
    }
    const targetScope = item.id.startsWith("live-obs-")
      ? "observations"
      : (item.scope as PublicSearchScope);
    void navigate(
      buildPublicSearchUrl({
        q: trimmed || item.title,
        scope: targetScope,
        item: item.id,
      }),
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitHeaderSearch({
      query,
      scope,
      navigate: (to) => void navigate(to),
      onDone,
    });
  }

  const flatCount = trimmed
    ? suggestions.scopedMatches.length +
      suggestions.liveMatches.length +
      suggestions.secondaryMatches.length +
      1
    : activeMeta.hotQueries.length;

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && query === "" && isDomainFiltered) {
      setScope("/search");
      return;
    }
    if (e.key === "ArrowDown" && flatCount > 0) {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    }
  }

  function onOptionKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      optionRefs.current[(idx + 1) % flatCount]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (idx === 0) {
        inputRef.current?.focus();
      } else {
        optionRefs.current[idx - 1]?.focus();
      }
    }
  }

  const liveOffset = suggestions.scopedMatches.length;
  const secondaryOffset = liveOffset + suggestions.liveMatches.length;
  const allResultsIndex = secondaryOffset + suggestions.secondaryMatches.length;
  const hasAnyMatches =
    suggestions.scopedMatches.length > 0 ||
    suggestions.liveMatches.length > 0 ||
    suggestions.secondaryMatches.length > 0;

  optionRefs.current.length = flatCount;

  return (
    <div className="grid gap-4">
      <form onSubmit={handleSubmit} role="search" className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <div className="relative shrink-0 sm:w-40">
          <label htmlFor={scopeSelectId} className="sr-only">
            检索范围
          </label>
          <select
            id={scopeSelectId}
            aria-label="检索范围"
            value={selectValue}
            onChange={(e) => setScope(e.target.value as PublicSearchScope)}
            className="h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-strong bg-surface-sunken pr-8 pl-3 body-sm font-semibold text-brand-navy focus-ring"
          >
            {VISIBLE_PUBLIC_SCOPES.map((s) => (
              <option key={s.scope} value={s.scope}>
                {s.label}
              </option>
            ))}
          </select>
          <IconChevronDown
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-muted"
          />
        </div>

        <div className="flex h-10 min-w-0 flex-1 items-center rounded-sm border border-border-strong bg-surface px-2.5 focus-within:border-brand-navy">
          <IconSearch size={18} className="shrink-0 text-ink-muted" aria-hidden="true" />
          <label htmlFor={searchInputId} className="sr-only">
            检索关键词
          </label>
          <input
            ref={inputRef}
            id={searchInputId}
            name="q"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={activeMeta.placeholder}
            className="h-full min-w-0 flex-1 bg-transparent px-2.5 body text-ink outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="清空输入内容"
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center text-ink-muted hover:text-ink focus-ring"
            >
              <IconX size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <Button type="submit" className="h-10 shrink-0 px-5">
          检索
        </Button>
      </form>

      <div className="max-h-96 overflow-y-auto border-t border-border pt-3">
        {!trimmed ? (
          <div className="grid gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="caption font-semibold text-ink-muted">常用检索</p>
              {isDomainFiltered && (
                <button
                  type="button"
                  onClick={() => setScope("/search")}
                  className="cursor-pointer caption font-semibold text-link hover:underline focus-ring"
                >
                  切换至全站检索
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {activeMeta.hotQueries.map((hq, idx) => (
                <button
                  key={hq.label}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  onKeyDown={(e) => onOptionKeyDown(e, idx)}
                  onClick={() => {
                    if (hq.href) {
                      onDone();
                      void navigate(hq.href);
                    } else {
                      submitHeaderSearch({
                        query: hq.query,
                        scope,
                        navigate: (to) => void navigate(to),
                        onDone,
                      });
                    }
                  }}
                  className="cursor-pointer rounded-sm border border-border bg-surface-sunken px-3 py-1.5 body-sm text-ink transition-colors hover:border-brand-navy hover:bg-info-bg hover:text-brand-navy focus-ring"
                >
                  {hq.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            {!indexMod ? (
              <p className="py-2 body-sm text-ink-muted">正在加载检索索引…</p>
            ) : !hasAnyMatches ? (
              <p className="py-2 body-sm text-ink-muted">未匹配到快速预览词条，可按回车查看全站搜索结果。</p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {suggestions.scopedMatches.map((item, idx) => (
                  <li key={item.id}>
                    <button
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      onKeyDown={(e) => onOptionKeyDown(e, idx)}
                      onClick={() => navigateToSuggestion(item)}
                      className="flex w-full cursor-pointer items-start justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-info-bg focus:bg-info-bg focus-ring"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="body-sm font-semibold text-ink">{item.title}</span>
                          <span className="caption text-ink-muted">
                            {scope === "/search" ? `${item.scopeLabel} · ${item.badge}` : item.badge}
                          </span>
                        </div>
                        <p className="truncate caption text-ink-muted">{item.subtitle}</p>
                      </div>
                      <IconArrowRight size={15} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {suggestions.liveMatches.map((item, i) => {
                  const refIdx = liveOffset + i;
                  return (
                    <li key={item.id}>
                      <button
                        ref={(el) => {
                          optionRefs.current[refIdx] = el;
                        }}
                        type="button"
                        onKeyDown={(e) => onOptionKeyDown(e, refIdx)}
                        onClick={() => navigateToSuggestion(item)}
                        className="flex w-full cursor-pointer items-start justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-info-bg focus:bg-info-bg focus-ring"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="body-sm font-semibold text-ink">{item.title}</span>
                            <span className="caption text-ink-muted">{item.badge}</span>
                          </div>
                          <p className="truncate caption text-ink-muted">{item.subtitle}</p>
                        </div>
                        <IconArrowRight size={15} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
                {suggestions.secondaryMatches.map((item, i) => {
                  const refIdx = secondaryOffset + i;
                  return (
                    <li key={item.id}>
                      <button
                        ref={(el) => {
                          optionRefs.current[refIdx] = el;
                        }}
                        type="button"
                        onKeyDown={(e) => onOptionKeyDown(e, refIdx)}
                        onClick={() => navigateToSuggestion(item)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-info-bg focus:bg-info-bg focus-ring"
                      >
                        <span className="truncate body-sm font-semibold text-brand-navy">{item.title}</span>
                        <span className="shrink-0 caption text-ink-muted">{item.subtitle}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <button
              ref={(el) => {
                optionRefs.current[allResultsIndex] = el;
              }}
              type="button"
              onKeyDown={(e) => onOptionKeyDown(e, allResultsIndex)}
              onClick={() =>
                submitHeaderSearch({
                  query: trimmed,
                  scope: "/search",
                  navigate: (to) => void navigate(to),
                  onDone,
                })
              }
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-1 py-1 body-sm font-semibold text-link hover:underline focus-ring"
            >
              <span>
                {suggestions.liveObsTotal > 0
                  ? `查看「${trimmed}」全部结果（名录 ${suggestions.globalTotal} 条 · 观测 ${suggestions.liveObsTotal} 条）`
                  : `查看「${trimmed}」全部结果（共 ${suggestions.globalTotal} 条）`}
              </span>
              <IconArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export type HeaderSearchDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 打开弹层前聚焦的原始元素，取消关闭时恢复焦点 */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** 原始元素已卸载或不可聚焦时的兜底恢复目标（页眉搜索按钮） */
  fallbackFocusRef?: RefObject<HTMLElement | null>;
};

function canReceiveFocus(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || typeof el.focus !== "function") return false;
  if (el.isConnected === false) return false;
  if ("disabled" in el && Boolean((el as HTMLButtonElement).disabled)) return false;
  return true;
}

/**
 * 按需懒加载的页眉全站搜索弹层（点击页眉搜索图标或按 / 键时才加载）。
 */
export function HeaderSearchDialog({
  open,
  onOpenChange,
  returnFocusRef,
  fallbackFocusRef,
}: HeaderSearchDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const closingForNavigationRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    closingForNavigationRef.current = false;
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const handleNavigateDone = useCallback(() => {
    closingForNavigationRef.current = true;
    onOpenChange(false);
  }, [onOpenChange]);

  const handleCloseAutoFocus = useCallback(
    (event: Event) => {
      event.preventDefault();
      if (closingForNavigationRef.current) {
        closingForNavigationRef.current = false;
        return;
      }
      const target = canReceiveFocus(returnFocusRef?.current)
        ? returnFocusRef.current
        : canReceiveFocus(fallbackFocusRef?.current)
          ? fallbackFocusRef.current
          : null;
      target?.focus();
    },
    [returnFocusRef, fallbackFocusRef],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-16 max-w-2xl translate-y-0 gap-4 p-5"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>全站搜索</DialogTitle>
          <DialogDescription className="sr-only">
            按领域检索统计成果、产品型号、注册证号、企业与机构、海关税号及技术标准
          </DialogDescription>
        </DialogHeader>
        {open && <HeaderSearchPanel inputRef={inputRef} onDone={handleNavigateDone} />}
      </DialogContent>
    </Dialog>
  );
}

export default HeaderSearchDialog;
