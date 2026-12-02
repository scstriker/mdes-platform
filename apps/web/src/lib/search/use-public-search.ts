import { useEffect, useMemo, useState } from "react";
import type { GlobalSearchResult } from "@mdes/shared";
import { useGlobalSearch, useTradeOverview } from "@/lib/api";
import type { IdentifierDirectMatch } from "./identifier-matcher";
import type { PublicSearchScope, SearchSuggestionItem } from "./search-scopes";

export const PUBLIC_SEARCH_DEBOUNCE_MS = 150;

type SearchModules = {
  index: typeof import("./search-index");
  matcher: typeof import("./identifier-matcher");
};

let cachedModules: SearchModules | null = null;
let pendingModules: Promise<SearchModules> | null = null;

export function preloadPublicSearchModules(): Promise<SearchModules> {
  if (cachedModules) return Promise.resolve(cachedModules);
  if (!pendingModules) {
    pendingModules = Promise.all([
      import("./search-index"),
      import("./identifier-matcher"),
    ]).then(([index, matcher]) => {
      cachedModules = { index, matcher };
      return cachedModules;
    });
  }
  return pendingModules;
}

/**
 * 强校验服务端 /api/search 返回结果是否严格匹配当前目标查询词且非 placeholderData，
 * 阻断请求飞行期间上一关键词命中串入当前列表。
 */
export function isFreshGlobalSearchData(
  data: GlobalSearchResult | undefined,
  expectedQuery: string,
  isPlaceholderData = false,
): data is GlobalSearchResult {
  if (isPlaceholderData || !data) return false;
  const expected = expectedQuery.trim();
  return expected.length > 0 && data.query.trim() === expected;
}

export type UsePublicSearchOptions = {
  enabled: boolean;
  limit?: number;
  scope?: PublicSearchScope;
  debounceMs?: number;
};

export type PublicSearchSuggestions = {
  scopedMatches: SearchSuggestionItem[];
  liveMatches: SearchSuggestionItem[];
  secondaryMatches: SearchSuggestionItem[];
  globalTotal: number;
};

export type UsePublicSearchResult = {
  debouncedQuery: string;
  isDebouncing: boolean;
  indexLoaded: boolean;
  directMatch: IdentifierDirectMatch | null;
  suggestions: PublicSearchSuggestions;
  liveObsTotal: number;
  liveObsItems: SearchSuggestionItem[];
  v2Capped: boolean;
  regCapped: boolean;
};

const EMPTY_SUGGESTIONS: PublicSearchSuggestions = {
  scopedMatches: [],
  liveMatches: [],
  secondaryMatches: [],
  globalTotal: 0,
};

/**
 * 供 HeaderSearchDialog 与 ScopedSearchBar 共用的公开门户检索 Hook：
 * - 按需懒加载检索索引与严格标识符匹配模块；
 * - 对服务端 /api/search 施加 150 ms 防抖，本地目录与标识符识别即时响应；
 * - 复用 TanStack Query 缓存键并强制校验 `!isPlaceholderData && data.query.trim() === debouncedQuery.trim()` 彻底防串数。
 */
export function usePublicSearch(
  rawQuery: string,
  opts: UsePublicSearchOptions,
): UsePublicSearchResult {
  const { enabled, limit = 6, scope = "/search", debounceMs = PUBLIC_SEARCH_DEBOUNCE_MS } = opts;
  const trimmedRaw = rawQuery.trim();

  const [mods, setMods] = useState<SearchModules | null>(() => cachedModules);
  const [debouncedQuery, setDebouncedQuery] = useState<string>(() =>
    enabled && debounceMs <= 0 ? trimmedRaw : "",
  );

  useEffect(() => {
    if (!enabled || mods) return;
    let active = true;
    void preloadPublicSearchModules().then((loaded) => {
      if (active) setMods(loaded);
    });
    return () => {
      active = false;
    };
  }, [enabled, mods]);

  useEffect(() => {
    if (!enabled || !trimmedRaw) {
      setDebouncedQuery("");
      return;
    }
    if (debounceMs <= 0) {
      setDebouncedQuery(trimmedRaw);
      return;
    }
    const timer = globalThis.setTimeout(() => {
      setDebouncedQuery(trimmedRaw);
    }, debounceMs);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [enabled, trimmedRaw, debounceMs]);

  const isDebouncing = enabled && trimmedRaw.length > 0 && debouncedQuery !== trimmedRaw;

  const liveSearch = useGlobalSearch(
    debouncedQuery,
    limit,
    enabled && debouncedQuery.length > 0,
    false,
  );
  const liveTrade = useTradeOverview(undefined, undefined, enabled && trimmedRaw.length > 0);

  const freshLiveData =
    !isDebouncing &&
    debouncedQuery === trimmedRaw &&
    isFreshGlobalSearchData(liveSearch.data, debouncedQuery, liveSearch.isPlaceholderData)
      ? liveSearch.data
      : null;

  return useMemo<UsePublicSearchResult>(() => {
    if (!mods || !trimmedRaw) {
      return {
        debouncedQuery,
        isDebouncing,
        indexLoaded: Boolean(mods),
        directMatch: null,
        suggestions: EMPTY_SUGGESTIONS,
        liveObsTotal: 0,
        liveObsItems: [],
        v2Capped: false,
        regCapped: false,
      };
    }

    const directMatch = mods.matcher.matchStrictIdentifier(trimmedRaw, {
      liveTrade: liveTrade.data,
      regHits: freshLiveData?.reg_hits,
    });

    const pub = mods.index.queryPublicSuggestions(trimmedRaw, scope, liveTrade.data);
    const serverReg = (freshLiveData?.reg_hits ?? []).map((h) =>
      mods.index.mapRegSearchHitToSuggestion(h, trimmedRaw),
    );
    const serverV2 = (freshLiveData?.v2_hits ?? []).map((h) =>
      mods.index.mapUnifiedV2HitToSuggestion(h, trimmedRaw),
    );

    const canonicalModels = pub.scopedMatches.filter((m) => m.scopeLabel === "产品型号");
    const otherLocalScoped = pub.scopedMatches.filter((m) => m.scopeLabel !== "产品型号");
    const scopedServerReg = serverReg.filter((h) => scope === "/search" || h.scope === scope);
    const scopedServerV2 = serverV2.filter((h) => scope === "/search" || h.scope === scope);

    const mergedScoped: SearchSuggestionItem[] = [];
    const indexById = new Map<string, number>();
    const pushUnique = (item: SearchSuggestionItem) => {
      const existingIdx = indexById.get(item.id);
      if (existingIdx !== undefined) {
        if (item.aliasNote && !mergedScoped[existingIdx]!.aliasNote) {
          mergedScoped[existingIdx] = { ...mergedScoped[existingIdx]!, aliasNote: item.aliasNote };
        }
        return;
      }
      indexById.set(item.id, mergedScoped.length);
      mergedScoped.push(item);
    };

    for (const item of canonicalModels) pushUnique(item);
    for (const item of scopedServerReg) pushUnique(item);
    for (const item of scopedServerV2) pushUnique(item);
    for (const item of otherLocalScoped) pushUnique(item);

    const liveObsTotal = freshLiveData?.observations.total ?? 0;
    const liveObsItems = (freshLiveData?.observations.items ?? []).map((hit) =>
      mods.index.mapObservationHitToSuggestion(hit, trimmedRaw),
    );

    const v2Capped = (freshLiveData?.v2_hits?.length ?? 0) >= limit;
    const regCapped = (freshLiveData?.reg_hits?.length ?? 0) >= limit;

    return {
      debouncedQuery,
      isDebouncing,
      indexLoaded: true,
      directMatch,
      suggestions: {
        scopedMatches: mergedScoped.slice(0, 6),
        liveMatches: liveObsItems.slice(0, 3),
        secondaryMatches: pub.indicatorMatches.slice(0, 3),
        globalTotal: Math.max(pub.globalTotal, mergedScoped.length),
      },
      liveObsTotal,
      liveObsItems,
      v2Capped,
      regCapped,
    };
  }, [mods, trimmedRaw, debouncedQuery, isDebouncing, scope, limit, liveTrade.data, freshLiveData]);
}
