import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { IconArrowRight, IconSearch, IconX } from "@tabler/icons-react";
import type { IdentifierDirectMatch } from "@/lib/search/identifier-matcher";
import {
  buildPublicSearchUrl,
  PUBLIC_SCOPES,
  PUBLIC_SEARCH_PLACEHOLDER,
  type SearchSuggestionItem,
} from "@/lib/search/search-scopes";
import { usePublicSearch } from "@/lib/search/use-public-search";
import { cn } from "@/lib/utils";

type SearchOption = {
  id: string;
  label: string;
  onSelect: () => void;
};

/**
 * 公共门户页眉常驻全站搜索框（桌面置第 1 行右侧，窄屏 <1024px 置第 2 行常驻）：
 * - 提示语统一为「输入名称、主题或编号」，全局 `/` 快捷键聚焦；
 * - 实施三合一中文输入法（IME）护栏（localQuery / appliedQuery 分离 + isComposingRef + nativeEvent.isComposing + keyCode === 229）；
 * - 采用 WAI-ARIA APG Combobox（role="combobox" + aria-controls + aria-activedescendant + role="listbox"），
 *   点选或方向键选定建议项直达资料，未选建议直接回车进入 `/search` 查看全部结果；
 * - 公开建议不暴露内部后台观测记录，并严格屏蔽已退库统计条目。
 */
export function HeaderSearchBar({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const inputId = useId();
  const listboxId = useId();

  const urlQuery = pathname === "/search" ? (searchParams.get("q") ?? "") : "";

  const [localQuery, setLocalQuery] = useState<string>(urlQuery);
  const [appliedQuery, setAppliedQuery] = useState<string>(urlQuery);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const isComposingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // URL 变化时同步输入框（组合态期间不覆盖用户正在输入的拼音）
  useEffect(() => {
    if (isComposingRef.current) return;
    setLocalQuery(urlQuery);
    setAppliedQuery(urlQuery);
  }, [pathname, urlQuery]);

  const trimmedApplied = appliedQuery.trim();
  const trimmedLocal = localQuery.trim();

  const { indexLoaded, serverError, directMatch, suggestions } = usePublicSearch(appliedQuery, {
    enabled: open,
    limit: 6,
    scope: "/search",
  });

  const hotQueries = PUBLIC_SCOPES[0].hotQueries;

  const previewMatches = useMemo<SearchSuggestionItem[]>(() => {
    if (!trimmedApplied) return [];
    const base = directMatch
      ? suggestions.scopedMatches.filter((item) => (item.subpageHref ?? item.href) !== directMatch.href)
      : suggestions.scopedMatches;
    return base.slice(0, 5);
  }, [trimmedApplied, suggestions.scopedMatches, directMatch]);

  const secondaryMatches = useMemo<SearchSuggestionItem[]>(() => {
    if (!trimmedApplied) return [];
    return suggestions.secondaryMatches.slice(0, 2);
  }, [trimmedApplied, suggestions.secondaryMatches]);

  // 点击外部收起下拉建议
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent | PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // 全局 "/" 快捷键聚焦常驻搜索框
  useEffect(() => {
    function onGlobalKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  function closeDropdown() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function submitAllResults(rawTerm: string) {
    const clean = rawTerm.trim();
    closeDropdown();
    void navigate(buildPublicSearchUrl({ q: clean }));
  }

  function navigateToDirect(match: IdentifierDirectMatch) {
    closeDropdown();
    void navigate(match.href);
  }

  function navigateToItem(item: SearchSuggestionItem) {
    closeDropdown();
    void navigate(item.subpageHref ?? item.href);
  }

  const flatOptions = useMemo<SearchOption[]>(() => {
    if (!trimmedApplied) {
      return hotQueries.map((hq, idx) => ({
        id: `${listboxId}-hot-${idx}`,
        label: hq.label,
        onSelect: () => {
          setLocalQuery(hq.query);
          setAppliedQuery(hq.query);
          if (hq.href) {
            closeDropdown();
            void navigate(hq.href);
          } else {
            submitAllResults(hq.query);
          }
        },
      }));
    }

    const opts: SearchOption[] = [];
    if (directMatch) {
      opts.push({
        id: `${listboxId}-direct`,
        label: directMatch.title,
        onSelect: () => navigateToDirect(directMatch),
      });
    }
    for (const item of previewMatches) {
      opts.push({
        id: `${listboxId}-item-${item.id}`,
        label: item.title,
        onSelect: () => navigateToItem(item),
      });
    }
    for (const item of secondaryMatches) {
      opts.push({
        id: `${listboxId}-sec-${item.id}`,
        label: item.title,
        onSelect: () => navigateToItem(item),
      });
    }
    opts.push({
      id: `${listboxId}-all`,
      label: `查看「${trimmedApplied}」全部搜索结果`,
      onSelect: () => submitAllResults(localQuery || trimmedApplied),
    });
    return opts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmedApplied, hotQueries, directMatch, previewMatches, secondaryMatches, listboxId, localQuery]);

  const clampedActiveIndex =
    activeIndex >= 0 && activeIndex < flatOptions.length ? activeIndex : -1;
  const activeOptionId = clampedActiveIndex >= 0 ? flatOptions[clampedActiveIndex]!.id : undefined;

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (isComposingRef.current) return;
    submitAllResults(localQuery);
  }

  function handleInputChange(nextVal: string, composing: boolean) {
    if (nextVal === localQuery && !composing) return;
    setLocalQuery(nextVal);
    setOpen(true);
    setActiveIndex(-1);
    if (!isComposingRef.current && !composing) {
      setAppliedQuery(nextVal);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // 三合一 IME 守卫（覆盖 Chrome/Firefox 及 Safari WebKit Bug 165004 的 keyCode === 229）
    if (isComposingRef.current || e.nativeEvent?.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        closeDropdown();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      if (flatOptions.length === 0) return;
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (prev + 1 >= flatOptions.length ? 0 : prev + 1));
      return;
    }

    if (e.key === "ArrowUp") {
      if (!open || flatOptions.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? -1 : prev - 1));
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (open && clampedActiveIndex >= 0) {
        flatOptions[clampedActiveIndex]!.onSelect();
      } else {
        // 未选中建议项时，按实时输入值立即直达全部搜索结果（绕过 150ms 防抖）
        submitAllResults(localQuery);
      }
    }
  }

  function clearInput() {
    setLocalQuery("");
    setAppliedQuery("");
    setActiveIndex(-1);
    if (pathname === "/search") {
      const next = new URLSearchParams(searchParams);
      next.delete("q");
      next.delete("item");
      setSearchParams(next, { replace: true, preventScrollReset: true });
    }
    inputRef.current?.focus();
    setOpen(true);
  }

  const hasAnyMatches =
    Boolean(directMatch) || previewMatches.length > 0 || secondaryMatches.length > 0;

  let optionCursor = 0;
  const directIdx = directMatch ? optionCursor++ : -1;
  const previewStartIdx = optionCursor;
  optionCursor += previewMatches.length;
  const secondaryStartIdx = optionCursor;
  optionCursor += secondaryMatches.length;
  const allResultsIdx = optionCursor;

  const liveAnnouncement = !open
    ? ""
    : !trimmedApplied
      ? `常用检索，共 ${hotQueries.length} 项`
      : !indexLoaded
        ? "正在加载检索索引"
        : hasAnyMatches
          ? `已找到 ${(directMatch ? 1 : 0) + previewMatches.length + secondaryMatches.length} 条建议`
          : "暂无快速匹配建议，按回车查看全部结果";

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <form onSubmit={handleFormSubmit} role="search" className="flex w-full items-stretch">
        <div className="flex h-8 min-w-0 flex-1 items-center rounded-l-sm border border-r-0 border-border-strong bg-surface px-2 focus-within:border-brand-navy">
          <IconSearch size={15} className="shrink-0 text-ink-muted" aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">
            检索关键词
          </label>
          <input
            ref={inputRef}
            id={inputId}
            name="q"
            type="search"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-haspopup="listbox"
            aria-activedescendant={activeOptionId}
            value={localQuery}
            onFocus={() => setOpen(true)}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              const finalVal = e.currentTarget.value;
              setLocalQuery(finalVal);
              setAppliedQuery(finalVal);
            }}
            onChange={(e) => {
              const hasFlag = Boolean(e.nativeEvent && "isComposing" in e.nativeEvent);
              const nativeComposing = hasFlag
                ? Boolean((e.nativeEvent as InputEvent).isComposing)
                : false;
              if (hasFlag && !nativeComposing && isComposingRef.current) {
                isComposingRef.current = false;
              }
              handleInputChange(e.target.value, nativeComposing);
            }}
            onKeyDown={handleKeyDown}
            placeholder={PUBLIC_SEARCH_PLACEHOLDER}
            className="h-full min-w-0 flex-1 bg-transparent px-2 body-sm text-ink outline-none"
          />
          {localQuery ? (
            <button
              type="button"
              onClick={clearInput}
              aria-label="清空输入内容"
              className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center text-ink-muted hover:text-ink focus-ring"
            >
              <IconX size={14} aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden shrink-0 border border-border bg-surface-sunken px-1 caption text-ink-muted xl:inline-block"
            >
              /
            </kbd>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-r-sm border border-brand-navy bg-brand-navy px-3.5 body-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-brand-navy-deep focus-ring"
        >
          搜索
        </button>
      </form>

      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="搜索建议"
          className="absolute top-full right-0 left-0 z-(--z-dropdown) mt-1 max-h-96 overflow-y-auto border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal"
        >
          {!trimmedApplied ? (
            <div className="grid gap-2.5 p-3">
              <p className="caption font-semibold text-ink-muted">常用检索</p>
              <div className="flex flex-wrap gap-1.5">
                {hotQueries.map((hq, idx) => {
                  const isActive = clampedActiveIndex === idx;
                  return (
                    <button
                      key={hq.label}
                      id={`${listboxId}-hot-${idx}`}
                      role="option"
                      aria-selected={isActive}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => flatOptions[idx]?.onSelect()}
                      className={cn(
                        "cursor-pointer rounded-sm border px-2.5 py-1 caption transition-colors focus-ring",
                        isActive
                          ? "border-brand-navy bg-info-bg font-semibold text-brand-navy"
                          : "border-border bg-surface-sunken text-ink hover:border-brand-navy hover:bg-info-bg hover:text-brand-navy",
                      )}
                    >
                      {hq.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {!indexLoaded ? (
                <p className="px-3 py-2.5 body-sm text-ink-muted">正在加载检索索引…</p>
              ) : (
                <>
                  {directMatch && (
                    <button
                      id={`${listboxId}-direct`}
                      role="option"
                      aria-selected={clampedActiveIndex === directIdx}
                      type="button"
                      data-testid="search-direct-match"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => navigateToDirect(directMatch)}
                      className={cn(
                        "flex w-full cursor-pointer items-start justify-between gap-2.5 px-3 py-2.5 text-left transition-colors",
                        clampedActiveIndex === directIdx
                          ? "bg-info-bg"
                          : "bg-info-bg/50 hover:bg-info-bg",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="caption font-semibold text-brand-navy">直达 · {directMatch.badge}</span>
                          <span className="body-sm font-semibold text-ink">{directMatch.title}</span>
                        </div>
                        <p className="mt-0.5 truncate caption text-ink-muted">{directMatch.subtitle}</p>
                        {directMatch.aliasNote && (
                          <p className="mt-0.5 caption font-semibold text-warning">{directMatch.aliasNote}</p>
                        )}
                      </div>
                      <IconArrowRight size={14} className="mt-1 shrink-0 text-brand-navy" aria-hidden="true" />
                    </button>
                  )}

                  {previewMatches.length > 0 && (
                    <div className="divide-y divide-border">
                      {previewMatches.map((item, i) => {
                        const idx = previewStartIdx + i;
                        const isActive = clampedActiveIndex === idx;
                        return (
                          <button
                            key={item.id}
                            id={`${listboxId}-item-${item.id}`}
                            role="option"
                            aria-selected={isActive}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => navigateToItem(item)}
                            className={cn(
                              "flex w-full cursor-pointer items-start justify-between gap-2.5 px-3 py-2 text-left transition-colors",
                              isActive ? "bg-info-bg" : "hover:bg-info-bg",
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span className="body-sm font-semibold text-ink">{item.title}</span>
                                <span className="caption text-ink-muted">
                                  {item.scopeLabel === item.badge
                                    ? item.badge
                                    : `${item.scopeLabel} · ${item.badge}`}
                                </span>
                              </div>
                              <p className="truncate caption text-ink-muted">{item.subtitle}</p>
                            </div>
                            <IconArrowRight size={14} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {secondaryMatches.length > 0 && (
                    <div className="divide-y divide-border bg-surface-sunken/50">
                      {secondaryMatches.map((item, i) => {
                        const idx = secondaryStartIdx + i;
                        const isActive = clampedActiveIndex === idx;
                        return (
                          <button
                            key={item.id}
                            id={`${listboxId}-sec-${item.id}`}
                            role="option"
                            aria-selected={isActive}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => navigateToItem(item)}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors",
                              isActive ? "bg-info-bg" : "hover:bg-info-bg",
                            )}
                          >
                            <span className="truncate body-sm font-semibold text-brand-navy">{item.title}</span>
                            <span className="shrink-0 caption text-ink-muted">指标与口径</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!hasAnyMatches && (
                    <p className="px-3 py-2.5 body-sm text-ink-muted">
                      {serverError
                        ? "检索服务暂时不可用，请按回车查看基础目录结果或稍后重试。"
                        : "未匹配到快速建议，按回车查看全部结果。"}
                    </p>
                  )}
                </>
              )}

              <button
                id={`${listboxId}-all`}
                role="option"
                aria-selected={clampedActiveIndex === allResultsIdx}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => submitAllResults(trimmedLocal || trimmedApplied)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 bg-surface-sunken px-3 py-2 body-sm font-semibold text-link transition-colors hover:underline",
                  clampedActiveIndex === allResultsIdx && "bg-info-bg underline",
                )}
              >
                <span className="truncate">查看「{trimmedLocal || trimmedApplied}」全部结果</span>
                <IconArrowRight size={14} className="shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
