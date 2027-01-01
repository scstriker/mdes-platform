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
import { parseAsString, useQueryStates } from "nuqs";
import {
  computeReviewStageStats,
  extractProductImageFromDocs,
  matchesQuery,
  normalizeAliasKey,
  normalizeRegNo,
  REG_SCOPE_NOTICE,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  tokenizeQuery,
  type RegChannelSummary,
  type RegChannelType,
  type RegReviewStage,
  type RegSourceDocument,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
  type RegSpecialReviewListResponse,
  type RegSummaryResponse,
} from "@mdes/shared";
import { EmptyState, formatNumber, Notice, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { UnderConstructionGate } from "@/components/layout/under-construction-gate";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api, useRegSpecialReviews, useRegSummary, type RegSpecialReviewQuery } from "@/lib/api";
import { resolveRegistrationTab, type RegTabKey } from "@/lib/registrations/tab-resolver";
import { cn } from "@/lib/utils";
import {
  IconChevronDown,
  IconChevronRight,
  IconDownload,
  IconFileSpreadsheet,
  IconFileText,
  IconFilterOff,
  IconSearch,
} from "@tabler/icons-react";
import {
  buildRegBriefingFromSummary,
  buildRegStatGroupsFromSummary,
  exportRegBriefingText,
  formatCompactProductTitle,
  formatRegChannelName,
  formatRegChannelShortTag,
  formatRegStageName,
  formatShortEnterpriseName,
  type RegChannelFilter,
  type RegStatGroupDimension,
} from "./reg-briefing";
import { RegistrationDirectoryView } from "./reg-directory-view";
import { RegDossierDrawer } from "./reg-dossier-drawer";
import { exportRegItemsCsv, exportRegReportHtml, exportRegStatsCsv } from "./reg-export";

const ALL_VALUE = "__all__";

const CHANNEL_SPECS: readonly {
  key: RegChannelType;
  label: string;
  statutoryScope: string;
  hasSpecialStages: boolean;
}[] = [
  {
    key: "regular",
    label: "常规注册",
    statutoryScope: "适用于依常规技术审评与行政审批程序申请注册的境内外第三类医疗装备。",
    hasSpecialStages: false,
  },
  {
    key: "innovation",
    label: "创新审批",
    statutoryScope:
      "适用于拥有核心技术中国发明专利、主要工作原理或者作用机理为国内首创、技术水平国际领先且具有显著临床应用价值的医疗装备。",
    hasSpecialStages: true,
  },
  {
    key: "priority",
    label: "优先审批",
    statutoryScope:
      "适用于诊断或者治疗罕见病、恶性肿瘤且具明显临床优势，诊断或者治疗老年人特有和多发疾病、专用于儿童，临床急需且国内尚无同品种获准注册，以及列入国家科技重大专项或国家重点研发计划的医疗装备。",
    hasSpecialStages: true,
  },
];

const CHANNEL_FILTER_LABEL_MAP: Record<RegChannelFilter, string> = {
  all: "全部通道",
  regular: "常规注册",
  innovation: "创新审批",
  priority: "优先审批",
};

const CN_NUMERALS = ["一", "二", "三", "四", "五", "六"] as const;
const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export const DEFAULT_SPECIAL_PAGE_SIZE = 20;

const SEED_DOC_MAP = new Map<string, RegSourceDocument>(
  REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]),
);

const SEED_SUMMARY: RegSummaryResponse = computeReviewStageStats(
  REG_SEED_SPECIAL_REVIEWS,
  REG_SEED_MRI_UDI,
);

const ROUTING_QUERY_PARSERS = {
  tab: parseAsString.withDefault(""),
  subkind: parseAsString.withDefault(""),
  channel: parseAsString.withDefault(""),
  q: parseAsString.withDefault(""),
  id: parseAsString.withDefault(""),
};

const SPECIAL_QUERY_PARSERS = {
  tab: parseAsString.withDefault(""),
  subkind: parseAsString.withDefault(""),
  channel: parseAsString.withDefault(""),
  q: parseAsString.withDefault(""),
  stage: parseAsString.withDefault(""),
  category: parseAsString.withDefault(""),
  region: parseAsString.withDefault(""),
  apply_year: parseAsString.withDefault(""),
  approval_year: parseAsString.withDefault(""),
  has_review_report: parseAsString.withDefault(""),
  id: parseAsString.withDefault(""),
  page: parseAsString.withDefault(""),
};

function buildSeedReviewListItems(params: {
  channel: RegChannelFilter;
  stage?: RegReviewStage;
  category?: string;
  region?: string;
  applyYear?: number;
  approvalYear?: number;
  hasReport?: boolean;
  q?: string;
}): RegSpecialReviewListItem[] {
  const tokens = params.q ? tokenizeQuery(params.q) : [];
  const normQ = params.q ? normalizeAliasKey(params.q) : "";
  const normRegRes = params.q ? normalizeRegNo(params.q) : null;
  const exactReg = normRegRes?.ok ? normRegRes.normalized : null;

  return REG_SEED_SPECIAL_REVIEWS.filter((r) => {
    if (params.channel !== "all" && r.channel_type !== params.channel) return false;
    if (params.stage && r.review_stage !== params.stage) return false;
    if (params.category && r.product_category !== params.category) return false;
    if (params.region && r.region !== params.region) return false;
    if (params.applyYear && r.apply_year !== params.applyYear) return false;
    if (params.approvalYear && (r.review_stage !== "approved" || r.approval_year !== params.approvalYear)) {
      return false;
    }
    if (params.hasReport && !r.review_report_doc_id) return false;
    if (tokens.length > 0) {
      if (
        (exactReg && r.reg_no === exactReg) ||
        (r.reg_no && normalizeAliasKey(r.reg_no) === normQ) ||
        normalizeAliasKey(r.acceptance_or_batch_no) === normQ
      ) {
        return true;
      }
      const primary = SEED_DOC_MAP.get(r.primary_doc_id);
      const report = r.review_report_doc_id ? SEED_DOC_MAP.get(r.review_report_doc_id) : undefined;
      const hay = [
        r.id,
        r.acceptance_or_batch_no,
        r.product_name,
        r.product_category,
        r.applicant_name,
        r.region,
        r.reg_no ?? "",
        r.reason_or_highlight,
        primary?.title ?? "",
        primary?.excerpt_text ?? "",
        report?.title ?? "",
        report?.excerpt_text ?? "",
      ].join(" ");
      if (!matchesQuery(hay, tokens)) return false;
    }
    return true;
  })
    .sort((a, b) => b.apply_or_publicity_date.localeCompare(a.apply_or_publicity_date) || a.id.localeCompare(b.id))
    .map((r) => {
      const primary = SEED_DOC_MAP.get(r.primary_doc_id);
      const report = r.review_report_doc_id ? SEED_DOC_MAP.get(r.review_report_doc_id) : undefined;
      return {
        ...r,
        primary_doc_summary: {
          doc_id: primary?.doc_id ?? r.primary_doc_id,
          doc_type: primary?.doc_type ?? "cmde_publicity",
          title: primary?.title ?? r.product_name,
          source_org: primary?.source_org ?? "CMDE",
          source_url: primary?.source_url ?? "https://www.cmde.org.cn/",
          published_date: primary?.published_date ?? r.apply_or_publicity_date,
        },
        review_report_summary: report
          ? {
              doc_id: report.doc_id,
              doc_type: report.doc_type,
              title: report.title,
              source_org: report.source_org,
              source_url: report.source_url,
              published_date: report.published_date,
              page_count: report.page_count,
              excerpt_page: report.excerpt_page,
            }
          : null,
      };
    });
}

function buildSeedReviewDetail(id: string): RegSpecialReviewDetail | null {
  const item = REG_SEED_SPECIAL_REVIEWS.find((r) => r.id === id);
  if (!item) return null;
  const primaryDoc = SEED_DOC_MAP.get(item.primary_doc_id);
  if (!primaryDoc) return null;
  const reportDoc = item.review_report_doc_id ? (SEED_DOC_MAP.get(item.review_report_doc_id) ?? null) : null;
  const linkedUdi = item.reg_no ? REG_SEED_MRI_UDI.filter((u) => u.reg_no === item.reg_no) : [];
  return {
    item,
    primary_doc: primaryDoc,
    review_report_doc: reportDoc,
    linked_udi: linkedUdi,
    product_image: extractProductImageFromDocs(item.id, primaryDoc, reportDoc),
  };
}

function parseOptionalYear(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

function parsePositivePage(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

const EXPORT_FETCH_PAGE_SIZE = 200;
const EXPORT_MAX_PAGES = 100;

export class RegExportIncompleteError extends Error {
  readonly fetched: number;
  readonly total: number | null;

  constructor(fetched: number, total: number | null, cause?: unknown) {
    const countText = total !== null ? `已获取 ${fetched}/${total} 条` : `已获取 ${fetched} 条`;
    super(`导出中止：数据拉取不完整（${countText}），请重试或缩小筛选范围`);
    this.name = "RegExportIncompleteError";
    this.fetched = fetched;
    this.total = total;
    if (cause !== undefined) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

export async function fetchAllRegSpecialReviews(
  query: Omit<RegSpecialReviewQuery, "limit" | "offset">,
  expectedTotalHint?: number,
): Promise<RegSpecialReviewListItem[]> {
  const collected: RegSpecialReviewListItem[] = [];
  let offset = 0;
  let serverTotal: number | null =
    typeof expectedTotalHint === "number" && Number.isFinite(expectedTotalHint) && expectedTotalHint >= 0
      ? expectedTotalHint
      : null;

  for (let page = 0; page < EXPORT_MAX_PAGES; page += 1) {
    let resp: RegSpecialReviewListResponse;
    try {
      resp = await api.regSpecialReviews({
        ...query,
        limit: EXPORT_FETCH_PAGE_SIZE,
        offset,
      });
    } catch (err) {
      throw new RegExportIncompleteError(collected.length, serverTotal, err);
    }

    serverTotal = resp.total;
    if (resp.items.length === 0) {
      break;
    }

    collected.push(...resp.items);
    if (collected.length >= serverTotal) {
      break;
    }
    offset += resp.items.length;
  }

  if (serverTotal === null || collected.length !== serverTotal) {
    throw new RegExportIncompleteError(collected.length, serverTotal);
  }

  return collected;
}

function stageDotClass(stage: RegReviewStage): string {
  switch (stage) {
    case "approved":
      return "bg-brand-navy";
    case "under_review":
      return "bg-brand-sky";
    case "publicized":
      return "border border-border-strong bg-surface";
    case "withdrawn":
      return "bg-border-strong";
  }
}

export default function RegistrationsQueryPage() {
  const [routingParams] = useQueryStates(ROUTING_QUERY_PARSERS, {
    shallow: false,
    history: "replace",
    scroll: false,
  });

  // 复用共享 resolveRegistrationTab：历史 ?tab=cert / ?tab=guideline / ?channel=reg / ?id=reg-gd-* 自动路由至独立目录视图
  const activeTab: RegTabKey = useMemo(() => {
    const sp = new URLSearchParams();
    if (routingParams.tab) sp.set("tab", routingParams.tab);
    if (routingParams.subkind) sp.set("subkind", routingParams.subkind);
    if (routingParams.channel) sp.set("channel", routingParams.channel);
    if (routingParams.id) sp.set("id", routingParams.id);
    if (routingParams.q) sp.set("q", routingParams.q);
    return resolveRegistrationTab(sp, {
      isValidRegNo: (val) => normalizeRegNo(val).ok,
      hasReviewMatch: (val) => buildSeedReviewListItems({ channel: "all", q: val }).length > 0,
    });
  }, [routingParams.tab, routingParams.subkind, routingParams.channel, routingParams.id, routingParams.q]);

  if (activeTab === "guideline") {
    return (
      <UnderConstructionGate
        sectionName="注册准入"
        pageTitle="注册审查指导原则"
        description="该栏目将整合国家药监局医疗装备技术审评中心（CMDE）现行与修订注册审查指导原则目录及临床评价适用说明。"
      >
        <RegistrationDirectoryView mode="guideline" legacyRoute />
      </UnderConstructionGate>
    );
  }

  if (activeTab === "cert") {
    return <RegistrationDirectoryView mode="cert" legacyRoute />;
  }

  return <RegistrationWorkspace activeChannel={activeTab} />;
}

function RegistrationWorkspace({ activeChannel }: { activeChannel: RegChannelFilter }) {
  const [params, setParams] = useQueryStates(SPECIAL_QUERY_PARSERS, {
    shallow: false,
    history: "replace",
    scroll: false,
  });

  const {
    tab: tabParam,
    subkind: subkindParam,
    channel: channelParam,
    q,
    stage: stageParam,
    category: categoryParam,
    region: regionParam,
    apply_year: applyYearParam,
    approval_year: approvalYearParam,
    has_review_report: hasReportParam,
    id: focusedId,
    page: pageParam,
  } = params;

  const [facetDim, setFacetDim] = useState<RegStatGroupDimension>("category");
  const [drawerOverrideId, setDrawerOverrideId] = useState<string | null | undefined>(undefined);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_SPECIAL_PAGE_SIZE);
  const currentPage = parsePositivePage(pageParam);
  const currentOffset = (currentPage - 1) * pageSize;

  // 中文输入法（IME）防闪空护栏：localQuery 与 URL 参数分离，组合态期间不发请求
  const [localQuery, setLocalQuery] = useState<string>(q);
  const isComposingRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalQuery(q);
    }
  }, [q]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // 当 URL 外部 ?id= 变化时同步重置本地抽屉覆写
  useEffect(() => {
    setDrawerOverrideId(undefined);
  }, [focusedId]);

  const commitQueryImmediate = useCallback(
    (nextRaw: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const trimmed = nextRaw.trim();
      const preserveAllTab = activeChannel === "all" && !tabParam && Boolean(trimmed);
      void setParams({
        ...(preserveAllTab ? { tab: "all" } : {}),
        q: trimmed ? nextRaw : null,
        page: null,
      });
    },
    [activeChannel, tabParam, setParams],
  );

  const handleQueryInputChange = useCallback(
    (nextValue: string, nativeIsComposing: boolean) => {
      setLocalQuery(nextValue);
      if (isComposingRef.current || nativeIsComposing) return;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (!nextValue.trim()) {
        void setParams({ q: null, page: null });
        return;
      }
      const preserveAllTab = activeChannel === "all" && !tabParam;
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void setParams({
          ...(preserveAllTab ? { tab: "all" } : {}),
          q: nextValue,
          page: null,
        });
      }, 180);
    },
    [activeChannel, tabParam, setParams],
  );

  // 顶部「导出」与栏目 02「下载简报」下拉菜单
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportPanelId = useId();
  const exportContainerRef = useRef<HTMLDivElement>(null);
  const exportTriggerRef = useRef<HTMLButtonElement>(null);

  const [briefingMenuOpen, setBriefingMenuOpen] = useState(false);
  const briefingPanelId = useId();
  const briefingContainerRef = useRef<HTMLDivElement>(null);
  const briefingTriggerRef = useRef<HTMLButtonElement>(null);

  const stageFilter = (
    stageParam === "publicized" ||
    stageParam === "under_review" ||
    stageParam === "approved" ||
    stageParam === "withdrawn"
      ? stageParam
      : undefined
  ) as RegReviewStage | undefined;
  const applyYearFilter = parseOptionalYear(applyYearParam);
  const approvalYearFilter = parseOptionalYear(approvalYearParam);
  const hasReportOnly = hasReportParam === "1" || hasReportParam === "true";

  const summaryQuery = useRegSummary(undefined, true);
  const summary = summaryQuery.data ?? SEED_SUMMARY;
  const channelSummary: RegChannelSummary =
    activeChannel === "all"
      ? summary.all
      : activeChannel === "regular"
        ? summary.regular
        : activeChannel === "priority"
          ? summary.priority
          : summary.innovation;

  const apiChannelParam = activeChannel === "all" ? undefined : activeChannel;

  const hasSpecialQueryFilter = Boolean(
    q.trim() || stageFilter || categoryParam || regionParam || applyYearFilter || approvalYearFilter || hasReportOnly,
  );

  // 真实服务端 total + limit/offset 分页查询（突破 100/200 行上限）
  const listSpecialQuery = useRegSpecialReviews(
    {
      channel: apiChannelParam,
      stage: stageFilter,
      category: categoryParam || undefined,
      region: regionParam || undefined,
      apply_year: applyYearFilter,
      approval_year: approvalYearFilter,
      has_review_report: hasReportOnly ? true : undefined,
      q: q.trim() || undefined,
      limit: pageSize,
      offset: currentOffset,
    },
    true,
  );

  const activeSpecialQuery = listSpecialQuery;

  const seedSpecialMatches = useMemo<RegSpecialReviewListItem[]>(() => {
    if (listSpecialQuery.data) return [];
    return buildSeedReviewListItems({
      channel: activeChannel,
      stage: stageFilter,
      category: categoryParam || undefined,
      region: regionParam || undefined,
      applyYear: applyYearFilter,
      approvalYear: approvalYearFilter,
      hasReport: hasReportOnly,
      q: q.trim() || undefined,
    });
  }, [
    listSpecialQuery.data,
    activeChannel,
    stageFilter,
    categoryParam,
    regionParam,
    applyYearFilter,
    approvalYearFilter,
    hasReportOnly,
    q,
  ]);

  const specialItems = useMemo<RegSpecialReviewListItem[]>(() => {
    if (listSpecialQuery.data) return listSpecialQuery.data.items;
    return seedSpecialMatches.slice(currentOffset, currentOffset + pageSize);
  }, [listSpecialQuery.data, seedSpecialMatches, currentOffset, pageSize]);

  const specialTotal = listSpecialQuery.data?.total ?? seedSpecialMatches.length;
  const totalPages = Math.max(1, Math.ceil(specialTotal / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const scopeNotice = activeSpecialQuery.data?.scope_notice ?? summary.scope_notice ?? REG_SCOPE_NOTICE;

  // 分面聚合与通道研判（全部直接消费后端全量聚合 channelSummary / summary，零 200 条截断）
  const { rows: facetRows, totals: facetTotals } = useMemo(
    () => buildRegStatGroupsFromSummary(channelSummary, facetDim),
    [channelSummary, facetDim],
  );
  const briefingHighlightSamples = useMemo<RegSpecialReviewListItem[]>(() => {
    if (listSpecialQuery.data) {
      return hasSpecialQueryFilter ? [] : listSpecialQuery.data.items;
    }
    return buildSeedReviewListItems({ channel: activeChannel });
  }, [listSpecialQuery.data, hasSpecialQueryFilter, activeChannel]);
  const regBriefing = useMemo(
    () => buildRegBriefingFromSummary(activeChannel, summary, briefingHighlightSamples),
    [activeChannel, summary, briefingHighlightSamples],
  );

  // 当前抽屉选中条：优先本地交互覆写，否则跟随 URL ?id= 深链（支持跨页记录独立按需加载）
  const activeDrawerId = useMemo<string | null>(() => {
    if (drawerOverrideId !== undefined) return drawerOverrideId;
    return focusedId || null;
  }, [drawerOverrideId, focusedId]);

  const activeDrawerIndex = useMemo(
    () => (activeDrawerId ? specialItems.findIndex((it) => it.id === activeDrawerId) : -1),
    [activeDrawerId, specialItems],
  );
  const activeDrawerItem = activeDrawerIndex >= 0 ? specialItems[activeDrawerIndex]! : null;
  const activeDrawerSeedFallback = useMemo(
    () => (activeDrawerId ? buildSeedReviewDetail(activeDrawerId) : null),
    [activeDrawerId],
  );

  const hasFilters = Boolean(
    q.trim() ||
      stageParam ||
      categoryParam ||
      regionParam ||
      applyYearParam ||
      approvalYearParam ||
      hasReportOnly ||
      focusedId,
  );

  function goToPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    void setParams({ page: clamped <= 1 ? null : String(clamped) });
  }

  function selectChannel(next: RegChannelFilter) {
    setDrawerOverrideId(null);
    setLocalQuery("");
    void setParams({
      tab: next === "all" ? null : next,
      subkind: null,
      channel: null,
      q: null,
      stage: null,
      category: null,
      region: null,
      apply_year: null,
      approval_year: null,
      has_review_report: null,
      id: null,
      page: null,
    });
  }

  function selectChannelFromCompareRow(target: RegChannelType) {
    if (target === activeChannel) {
      selectChannel("all");
      return;
    }
    selectChannel(target);
  }

  function selectChannelStage(targetChannel: RegChannelType, targetStage: RegReviewStage) {
    setDrawerOverrideId(null);
    if (targetChannel !== activeChannel) {
      setLocalQuery("");
      void setParams({
        tab: targetChannel,
        subkind: null,
        channel: null,
        q: null,
        stage: targetStage,
        category: null,
        region: null,
        apply_year: null,
        approval_year: null,
        has_review_report: null,
        id: null,
        page: null,
      });
      return;
    }
    const nextStage = stageFilter === targetStage && !hasReportOnly ? null : targetStage;
    void setParams({
      stage: nextStage,
      has_review_report: null,
      approval_year: nextStage && nextStage !== "approved" ? null : approvalYearParam || null,
      id: null,
      page: null,
    });
  }

  function selectChannelReportOnly(targetChannel: RegChannelType) {
    setDrawerOverrideId(null);
    if (targetChannel !== activeChannel) {
      setLocalQuery("");
      void setParams({
        tab: targetChannel,
        subkind: null,
        channel: null,
        q: null,
        stage: null,
        category: null,
        region: null,
        apply_year: null,
        approval_year: null,
        has_review_report: "1",
        id: null,
        page: null,
      });
      return;
    }
    const nextReport = hasReportOnly ? null : "1";
    void setParams({
      has_review_report: nextReport,
      stage: null,
      id: null,
      page: null,
    });
  }

  function resetFilters() {
    setDrawerOverrideId(null);
    setLocalQuery("");
    const keepTab = !tabParam && activeChannel !== "all" && (channelParam || subkindParam) ? activeChannel : undefined;
    void setParams({
      ...(keepTab ? { tab: keepTab } : {}),
      channel: null,
      subkind: null,
      q: null,
      stage: null,
      category: null,
      region: null,
      apply_year: null,
      approval_year: null,
      has_review_report: null,
      id: null,
      page: null,
    });
  }

  function selectFacetValue(value: string) {
    setDrawerOverrideId(null);
    if (facetDim === "category") {
      void setParams({ category: value || null, id: null, page: null });
    } else {
      void setParams({ region: value || null, id: null, page: null });
    }
  }

  function switchFacetDimension(nextDim: RegStatGroupDimension) {
    if (nextDim === facetDim) return;
    setFacetDim(nextDim);
    void setParams({ category: null, region: null, id: null, page: null });
  }

  const openOrToggleDrawer = useCallback(
    (itemId: string) => {
      if (activeDrawerId === itemId) {
        setDrawerOverrideId(null);
        if (focusedId) void setParams({ id: null });
      } else {
        setDrawerOverrideId(itemId);
      }
    },
    [activeDrawerId, focusedId, setParams],
  );

  const closeDrawer = useCallback(() => {
    setDrawerOverrideId(null);
    if (focusedId) {
      void setParams({ id: null });
    }
  }, [focusedId, setParams]);

  const stepDrawerPrev = useCallback(() => {
    if (activeDrawerIndex > 0) {
      const prevItem = specialItems[activeDrawerIndex - 1];
      if (prevItem) setDrawerOverrideId(prevItem.id);
    }
  }, [activeDrawerIndex, specialItems]);

  const stepDrawerNext = useCallback(() => {
    if (activeDrawerIndex >= 0 && activeDrawerIndex < specialItems.length - 1) {
      const nextItem = specialItems[activeDrawerIndex + 1];
      if (nextItem) setDrawerOverrideId(nextItem.id);
    }
  }, [activeDrawerIndex, specialItems]);

  function handleExportKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && exportOpen) {
      e.preventDefault();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }
  }

  function handleExportBlur(e: ReactFocusEvent<HTMLDivElement>) {
    if (!exportContainerRef.current?.contains(e.relatedTarget as Node | null)) {
      setExportOpen(false);
    }
  }

  function handleBriefingKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && briefingMenuOpen) {
      e.preventDefault();
      setBriefingMenuOpen(false);
      briefingTriggerRef.current?.focus();
    }
  }

  function handleBriefingBlur(e: ReactFocusEvent<HTMLDivElement>) {
    if (!briefingContainerRef.current?.contains(e.relatedTarget as Node | null)) {
      setBriefingMenuOpen(false);
    }
  }

  const approvedCount = channelSummary.by_stage.approved;
  const underReviewCount = channelSummary.by_stage.under_review;
  const publicizedCount = channelSummary.by_stage.publicized;
  const withdrawnCount = channelSummary.by_stage.withdrawn;

  const applyYearOptions = useMemo(
    () => [...channelSummary.by_apply_year].sort((a, b) => b.year - a.year),
    [channelSummary.by_apply_year],
  );
  const approvalYearOptions = useMemo(
    () => [...channelSummary.by_approval_year].sort((a, b) => b.year - a.year),
    [channelSummary.by_approval_year],
  );

  const stageFilterOptions = useMemo(() => {
    const base: { value: RegReviewStage; label: string; count: number }[] = [
      { value: "approved", label: "已获批", count: approvedCount },
      { value: "under_review", label: "审评中", count: underReviewCount },
      { value: "publicized", label: "公示中", count: publicizedCount },
    ];
    if (withdrawnCount > 0 || stageFilter === "withdrawn") {
      base.push({ value: "withdrawn", label: "已撤回", count: withdrawnCount });
    }
    return base;
  }, [approvedCount, underReviewCount, publicizedCount, withdrawnCount, stageFilter]);

  const activeFacetValue = facetDim === "category" ? categoryParam : regionParam;
  const activeChannelLabel = CHANNEL_FILTER_LABEL_MAP[activeChannel];
  const isRegularOnly = activeChannel === "regular";

  const channelTabs: readonly { key: RegChannelFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: summary.all.total },
    { key: "regular", label: "常规注册", count: summary.regular.total },
    { key: "innovation", label: "创新审批", count: summary.innovation.total },
    { key: "priority", label: "优先审批", count: summary.priority.total },
  ];

  const handleExportChannelReport = useCallback(async () => {
    setExportOpen(false);
    setBriefingMenuOpen(false);
    setExportError(null);
    const listData = listSpecialQuery.data;
    if (
      !hasSpecialQueryFilter &&
      listData &&
      currentOffset === 0 &&
      listData.items.length === listData.total
    ) {
      exportRegReportHtml(activeChannel, listData.items, scopeNotice);
      return;
    }
    try {
      const allRows = await fetchAllRegSpecialReviews(
        { channel: apiChannelParam },
        channelSummary.total,
      );
      exportRegReportHtml(activeChannel, allRows, scopeNotice);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "导出中止：数据拉取不完整，请重试或缩小筛选范围",
      );
    }
  }, [
    activeChannel,
    apiChannelParam,
    channelSummary.total,
    currentOffset,
    hasSpecialQueryFilter,
    listSpecialQuery.data,
    scopeNotice,
  ]);

  const handleExportFilteredCsv = useCallback(async () => {
    setExportOpen(false);
    setExportError(null);
    const listData = listSpecialQuery.data;
    if (listData && currentOffset === 0 && listData.items.length === listData.total) {
      exportRegItemsCsv(activeChannelLabel, listData.items, scopeNotice, hasSpecialQueryFilter);
      return;
    }
    try {
      const allRows = await fetchAllRegSpecialReviews(
        {
          channel: apiChannelParam,
          stage: stageFilter,
          category: categoryParam || undefined,
          region: regionParam || undefined,
          apply_year: applyYearFilter,
          approval_year: approvalYearFilter,
          has_review_report: hasReportOnly ? true : undefined,
          q: q.trim() || undefined,
        },
        listData?.total ?? channelSummary.total,
      );
      exportRegItemsCsv(activeChannelLabel, allRows, scopeNotice, hasSpecialQueryFilter);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "导出中止：数据拉取不完整，请重试或缩小筛选范围",
      );
    }
  }, [
    activeChannelLabel,
    apiChannelParam,
    applyYearFilter,
    approvalYearFilter,
    categoryParam,
    channelSummary.total,
    currentOffset,
    hasReportOnly,
    hasSpecialQueryFilter,
    listSpecialQuery.data,
    q,
    regionParam,
    scopeNotice,
    stageFilter,
  ]);

  return (
    <div className="w-full">
      {/* 顶部白底区：单行紧凑刊头 + 三通道注册审批制度与进展对照三线表 */}
      <section aria-label="医疗装备注册准入三通道概览" className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8">
          <PageHead
            title="医疗装备注册准入"
            lead="国家药监局注册审批进展与技术审评监测"
            className="border-b-0 pb-0"
            action={
              <div
                ref={exportContainerRef}
                onKeyDown={handleExportKeyDown}
                onBlur={handleExportBlur}
                className="relative"
              >
                <button
                  ref={exportTriggerRef}
                  type="button"
                  data-testid="btn-reg-export-menu"
                  aria-expanded={exportOpen}
                  aria-controls={exportPanelId}
                  onClick={() => setExportOpen((prev) => !prev)}
                  className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                >
                  <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                  <span>导出</span>
                  <IconChevronDown
                    size={14}
                    aria-hidden="true"
                    className={cn(
                      "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                      exportOpen && "rotate-180",
                    )}
                  />
                </button>

                {exportOpen && (
                  <div
                    id={exportPanelId}
                    data-slot="reg-export-menu"
                    className="absolute left-0 top-full z-(--z-dropdown) mt-1.5 w-80 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal md:left-auto md:right-0"
                  >
                    <ul className="divide-y divide-border py-1">
                      <li>
                        <button
                          type="button"
                          data-testid="btn-export-reg-report"
                          onClick={() => {
                            void handleExportChannelReport();
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                        >
                          <IconFileText size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                          <span className="min-w-0 flex-1">
                            <span className="block body-sm font-semibold text-ink">下载专题分析简报</span>
                            <span className="mt-0.5 block caption text-ink-muted">
                              含统计综述、汇总表与完整名录（可打印 HTML 简报）
                            </span>
                          </span>
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          data-testid="btn-export-reg-items-csv"
                          onClick={() => {
                            void handleExportFilteredCsv();
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                        >
                          <IconFileSpreadsheet
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-brand-navy"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block body-sm font-semibold text-ink">下载当前查询名录明细表</span>
                            <span className="mt-0.5 block caption text-ink-muted">
                              {hasSpecialQueryFilter
                                ? `当前筛选注册审批名录，共 ${formatNumber(specialTotal)} 条（UTF-8 CSV 表格）`
                                : `当前「${activeChannelLabel}」注册审批名录，共 ${formatNumber(specialTotal)} 条（UTF-8 CSV 表格）`}
                            </span>
                          </span>
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          data-testid="btn-export-reg-stats-csv"
                          onClick={() => {
                            setExportOpen(false);
                            exportRegStatsCsv(activeChannelLabel, facetDim, facetRows, facetTotals, scopeNotice);
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                        >
                          <IconFileSpreadsheet
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-brand-navy"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block body-sm font-semibold text-ink">下载分层汇总统计表</span>
                            <span className="mt-0.5 block caption text-ink-muted">
                              按「{facetDim === "region" ? "所在省市 / 进口" : "技术领域"}」汇总企业、批准与在审公示数（UTF-8 CSV 表格）
                            </span>
                          </span>
                        </button>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            }
          />

          {exportError && (
            <Notice
              tone="danger"
              title={exportError}
              action={
                <Button variant="ghost" size="sm" onClick={() => setExportError(null)}>
                  关闭提示
                </Button>
              }
            />
          )}

          {/* 风格 2：单句政务总起 + 三通道制度与进展对照三线表（常规 / 创新 / 优先，点行切通道、点数字直筛名录） */}
          <div className="grid gap-3.5 border-t-2 border-t-brand-navy pt-4">
            <p className="body text-ink" data-testid="reg-core-bulletin">
              国家药监局医疗装备注册实行常规注册与创新特别审查、优先审批并行管理，本页监测各通道批准与审评进展。
            </p>

            <div className="overflow-x-auto">
              <table
                aria-label="三通道注册审批制度与进展对照表"
                data-testid="reg-channel-compare-table"
                className="w-full border-collapse body-sm tabular-nums"
              >
                <thead>
                  <tr className="border-y border-border-strong caption font-semibold text-ink-muted">
                    <th scope="col" className="w-28 px-3 py-2 text-left whitespace-nowrap">
                      审批通道
                    </th>
                    <th scope="col" className="px-3 py-2 text-left">
                      适用范围
                    </th>
                    <th scope="col" className="w-32 px-3 py-2 text-right whitespace-nowrap">
                      已批准上市（个）
                    </th>
                    <th scope="col" className="w-32 px-3 py-2 text-right whitespace-nowrap">
                      公开审评报告（份）
                    </th>
                    <th scope="col" className="w-28 px-3 py-2 text-right whitespace-nowrap">
                      审评中（项）
                    </th>
                    <th scope="col" className="w-28 px-3 py-2 text-right whitespace-nowrap">
                      公示中（项）
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CHANNEL_SPECS.map((spec, idx) => {
                    const st =
                      spec.key === "regular"
                        ? summary.regular
                        : spec.key === "priority"
                          ? summary.priority
                          : summary.innovation;
                    const isCurrent = activeChannel === spec.key;
                    const isLast = idx === CHANNEL_SPECS.length - 1;
                    return (
                      <tr
                        key={spec.key}
                        data-testid={`channel-compare-row-${spec.key}`}
                        aria-current={isCurrent ? "true" : undefined}
                        onClick={() => selectChannelFromCompareRow(spec.key)}
                        className={cn(
                          "cursor-pointer border-b transition-colors",
                          isLast ? "border-b-border-strong" : "border-b-border",
                          isCurrent ? "bg-info-bg" : "hover:bg-surface-sunken",
                        )}
                      >
                        <td
                          className={cn(
                            "border-l-4 px-3 py-2.5 text-left align-middle font-bold whitespace-nowrap",
                            isCurrent ? "border-l-brand-navy text-brand-navy" : "border-l-transparent text-ink",
                          )}
                        >
                          {spec.label}
                        </td>
                        <td className="px-3 py-2.5 text-left align-middle text-ink-muted">{spec.statutoryScope}</td>
                        <td className="px-3 py-2.5 text-right align-middle">
                          <button
                            type="button"
                            data-testid={`compare-${spec.key}-approved`}
                            aria-pressed={isCurrent && stageFilter === "approved" && !hasReportOnly}
                            aria-label={`${spec.label}已批准上市 ${st.by_stage.approved} 个`}
                            onClick={(e) => {
                              e.stopPropagation();
                              selectChannelStage(spec.key, "approved");
                            }}
                            className={cn(
                              "inline-flex min-w-9 cursor-pointer items-center justify-end border-b-2 border-transparent px-1.5 py-0.5 body-sm font-bold tabular-nums text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring",
                              isCurrent &&
                                stageFilter === "approved" &&
                                !hasReportOnly &&
                                "border-b-brand-red bg-surface text-brand-navy",
                            )}
                          >
                            {formatNumber(st.by_stage.approved)}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right align-middle">
                          {spec.hasSpecialStages ? (
                            <button
                              type="button"
                              data-testid={`compare-${spec.key}-reports`}
                              aria-pressed={isCurrent && hasReportOnly}
                              aria-label={`${spec.label}附技术审评报告 ${st.with_review_report} 份`}
                              onClick={(e) => {
                                e.stopPropagation();
                                selectChannelReportOnly(spec.key);
                              }}
                              className={cn(
                                "inline-flex min-w-9 cursor-pointer items-center justify-end border-b-2 border-transparent px-1.5 py-0.5 body-sm font-bold tabular-nums text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring",
                                isCurrent && hasReportOnly && "border-b-brand-red bg-surface text-brand-navy",
                              )}
                            >
                              {formatNumber(st.with_review_report)}
                            </button>
                          ) : (
                            <span className="inline-flex min-w-9 items-center justify-end px-1.5 py-0.5 text-ink-muted">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right align-middle">
                          {spec.hasSpecialStages ? (
                            <button
                              type="button"
                              data-testid={`compare-${spec.key}-under_review`}
                              aria-pressed={isCurrent && stageFilter === "under_review"}
                              aria-label={`${spec.label}审评中 ${st.by_stage.under_review} 项`}
                              onClick={(e) => {
                                e.stopPropagation();
                                selectChannelStage(spec.key, "under_review");
                              }}
                              className={cn(
                                "inline-flex min-w-9 cursor-pointer items-center justify-end border-b-2 border-transparent px-1.5 py-0.5 body-sm font-bold tabular-nums text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring",
                                isCurrent &&
                                  stageFilter === "under_review" &&
                                  "border-b-brand-red bg-surface text-brand-navy",
                              )}
                            >
                              {formatNumber(st.by_stage.under_review)}
                            </button>
                          ) : (
                            <span className="inline-flex min-w-9 items-center justify-end px-1.5 py-0.5 text-ink-muted">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right align-middle">
                          {spec.hasSpecialStages ? (
                            <button
                              type="button"
                              data-testid={`compare-${spec.key}-publicized`}
                              aria-pressed={isCurrent && stageFilter === "publicized"}
                              aria-label={`${spec.label}公示中 ${st.by_stage.publicized} 项`}
                              onClick={(e) => {
                                e.stopPropagation();
                                selectChannelStage(spec.key, "publicized");
                              }}
                              className={cn(
                                "inline-flex min-w-9 cursor-pointer items-center justify-end border-b-2 border-transparent px-1.5 py-0.5 body-sm font-bold tabular-nums text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring",
                                isCurrent &&
                                  stageFilter === "publicized" &&
                                  "border-b-brand-red bg-surface text-brand-navy",
                              )}
                            >
                              {formatNumber(st.by_stage.publicized)}
                            </button>
                          ) : (
                            <span className="inline-flex min-w-9 items-center justify-end px-1.5 py-0.5 text-ink-muted">
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 栏目 01：注册审批名录（浅灰底 · 方式 B：分面切片 + 固定行高 7 列纯三线名录表 + 右侧档案抽屉） */}
      <section
        id="reg-ledger"
        aria-labelledby="reg-ledger-heading"
        className="scroll-mt-20 border-t border-border bg-surface-sunken"
      >
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                01
              </span>
              <h2 id="reg-ledger-heading" className="title-header text-brand-navy">
                注册审批名录
              </h2>
            </div>

            {/* L1 四档通道切换（全部 / 常规注册 / 创新审批 / 优先审批，与顶部对照表双向同步） */}
            <div role="tablist" aria-label="审批通道切换" className="flex flex-wrap items-center gap-2">
              {channelTabs.map((tabItem) => {
                const selected = activeChannel === tabItem.key;
                return (
                  <button
                    key={tabItem.key}
                    id={`reg-tab-${tabItem.key}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="reg-results-panel"
                    onClick={() => selectChannel(tabItem.key)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border px-3 body-sm font-semibold transition-colors focus-ring",
                      selected
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                    )}
                  >
                    <span>{tabItem.label}</span>
                    <span className={cn("caption tabular-nums", selected ? "text-on-brand" : "text-ink-muted")}>
                      {formatNumber(tabItem.count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id="reg-results-panel"
            role="tabpanel"
            aria-labelledby={`reg-tab-${activeChannel}`}
            className="grid gap-4"
          >
            {/* 顶部紧凑分面计数条（顶行左右锚定维度标签与切换，底行切片自然折行无错位） */}
            <div
              aria-label="分面快速切片"
              className="grid gap-2.5 border border-border border-t-2 border-t-brand-navy bg-surface px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="caption font-semibold text-ink-muted">
                  {facetDim === "region" ? "省市 / 来源筛选" : "技术领域筛选"}
                </span>

                <div role="group" aria-label="切换名录切片维度" className="flex shrink-0 items-center gap-2 caption">
                  <button
                    type="button"
                    aria-pressed={facetDim === "category"}
                    onClick={() => switchFacetDimension("category")}
                    className={cn(
                      "cursor-pointer border-b pb-0.5 transition-colors focus-ring",
                      facetDim === "category"
                        ? "border-brand-navy font-semibold text-brand-navy"
                        : "border-transparent text-ink-muted hover:text-ink",
                    )}
                  >
                    按技术领域
                  </button>
                  <span aria-hidden="true" className="text-border-strong">
                    /
                  </span>
                  <button
                    type="button"
                    aria-pressed={facetDim === "region"}
                    onClick={() => switchFacetDimension("region")}
                    className={cn(
                      "cursor-pointer border-b pb-0.5 transition-colors focus-ring",
                      facetDim === "region"
                        ? "border-brand-navy font-semibold text-brand-navy"
                        : "border-transparent text-ink-muted hover:text-ink",
                    )}
                  >
                    按省市来源
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={!activeFacetValue}
                  onClick={() => selectFacetValue("")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 caption transition-colors focus-ring",
                    !activeFacetValue
                      ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                      : "border-border bg-surface-sunken text-ink hover:border-brand-navy hover:text-brand-navy",
                  )}
                >
                  <span>全部</span>
                  <span className={cn("tabular-nums", !activeFacetValue ? "text-on-brand" : "text-ink-muted")}>
                    {formatNumber(channelSummary.total)}
                  </span>
                </button>
                {facetRows.map((row) => {
                  const selected = activeFacetValue === row.key;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectFacetValue(selected ? "" : row.key)}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 caption transition-colors focus-ring",
                        selected
                          ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                          : "border-border bg-surface-sunken text-ink hover:border-brand-navy hover:text-brand-navy",
                      )}
                    >
                      <span>{row.key}</span>
                      <span className={cn("tabular-nums", selected ? "text-on-brand" : "text-ink-muted")}>
                        {formatNumber(row.total)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 主名录表卡：紧凑工具栏 + 固定行高 7 列纯三线表（点击行滑出右侧审评档案抽屉） */}
            <div className="border border-border border-t-2 border-t-brand-navy bg-surface">
              <div
                aria-label="注册审批筛选条件"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-sunken px-4 py-3"
              >
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative flex min-w-56 flex-1 items-center sm:max-w-72">
                    <IconSearch
                      size={15}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 text-ink-muted"
                    />
                    <Input
                      type="search"
                      aria-label="按产品名称、注册人、注册证编号或受理号检索"
                      value={localQuery}
                      onCompositionStart={() => {
                        isComposingRef.current = true;
                      }}
                      onCompositionEnd={(e) => {
                        isComposingRef.current = false;
                        commitQueryImmediate(e.currentTarget.value);
                      }}
                      onChange={(e) =>
                        handleQueryInputChange(
                          e.target.value,
                          Boolean((e.nativeEvent as { isComposing?: boolean }).isComposing),
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !isComposingRef.current) {
                          commitQueryImmediate(localQuery);
                        }
                      }}
                      placeholder="检索产品名称、注册人、注册证编号或受理号…"
                      className="h-8 pl-8 body-sm md:h-8"
                    />
                  </div>

                  {!isRegularOnly && (
                    <div className="w-32">
                      <Select
                        value={stageParam || ALL_VALUE}
                        onValueChange={(val) => {
                          const next = val === ALL_VALUE ? null : val;
                          setDrawerOverrideId(null);
                          void setParams({
                            stage: next,
                            approval_year: next && next !== "approved" ? null : approvalYearParam || null,
                            id: null,
                            page: null,
                          });
                        }}
                      >
                        <SelectTrigger size="sm" aria-label="审评状态">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL_VALUE}>全部状态</SelectItem>
                          {stageFilterOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                              <span className="ml-1 tabular-nums text-ink-muted">（{o.count}）</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {!isRegularOnly && (
                    <div className="w-40">
                      <Select
                        value={applyYearParam || ALL_VALUE}
                        onValueChange={(val) => {
                          setDrawerOverrideId(null);
                          void setParams({ apply_year: val === ALL_VALUE ? null : val, id: null, page: null });
                        }}
                      >
                        <SelectTrigger size="sm" aria-label="申请或公示年度">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL_VALUE}>全部申请/公示年度</SelectItem>
                          {applyYearOptions.map((y) => (
                            <SelectItem key={y.year} value={String(y.year)}>
                              {y.year} 年
                              <span className="ml-1 tabular-nums text-ink-muted">（{y.count}）</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="w-36">
                    <Select
                      value={approvalYearParam || ALL_VALUE}
                      onValueChange={(val) => {
                        setDrawerOverrideId(null);
                        void setParams({ approval_year: val === ALL_VALUE ? null : val, id: null, page: null });
                      }}
                    >
                      <SelectTrigger size="sm" aria-label="批准年度">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>全部批准年度</SelectItem>
                        {approvalYearOptions.map((y) => (
                          <SelectItem key={y.year} value={String(y.year)}>
                            {y.year} 年
                            <span className="ml-1 tabular-nums text-ink-muted">（{y.count}）</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {!isRegularOnly && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 px-1 caption text-ink">
                      <Checkbox
                        checked={hasReportOnly}
                        onCheckedChange={(checked) => {
                          setDrawerOverrideId(null);
                          void setParams({ has_review_report: checked === true ? "1" : null, id: null, page: null });
                        }}
                      />
                      <span>仅看公开审评报告</span>
                    </label>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-3 caption text-ink-muted">
                  <span data-testid="reg-total-count">
                    共{" "}
                    <strong className="font-semibold tabular-nums text-ink">
                      {formatNumber(specialTotal)}
                    </strong>{" "}
                    条
                  </span>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                    >
                      <IconFilterOff size={14} aria-hidden="true" />
                      <span>重置条件</span>
                    </button>
                  )}
                </div>
              </div>

              {activeSpecialQuery.isError ? (
                <div className="p-4">
                  <QueryError
                    error={activeSpecialQuery.error}
                    onRetry={() => void activeSpecialQuery.refetch()}
                  />
                </div>
              ) : activeSpecialQuery.isPending && specialItems.length === 0 ? (
                <div className="grid gap-3 p-4" aria-busy="true">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : specialItems.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={`当前「${activeChannelLabel}」无匹配记录`}
                    description="可放宽阶段、领域或年度条件，或切换至全部通道查询。"
                    action={
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {hasFilters && (
                          <Button variant="secondary" size="sm" onClick={resetFilters}>
                            重置筛选
                          </Button>
                        )}
                        {activeChannel !== "all" && (
                          <Button variant="ghost" size="sm" onClick={() => selectChannel("all")}>
                            查看全部通道
                          </Button>
                        )}
                        <TextLink to="/regulation/certificates" className="px-2 caption font-semibold">
                          前往注册证书专页
                        </TextLink>
                      </div>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse body-sm">
                      <thead>
                        <tr className="border-b border-border-strong bg-surface-sunken caption text-ink-muted">
                          <th scope="col" className="w-24 px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                            状态
                          </th>
                          <th scope="col" className="px-4 py-2.5 text-left font-semibold">
                            产品名称
                          </th>
                          <th scope="col" className="w-36 px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                            技术领域
                          </th>
                          <th scope="col" className="w-40 px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                            注册人 / 申请人
                          </th>
                          <th scope="col" className="w-28 px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                            所在地 / 进口
                          </th>
                          <th scope="col" className="w-32 px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                            批准 / 公示日期
                          </th>
                          <th scope="col" className="w-20 px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                            操作
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {specialItems.map((item) => {
                          const isSelected = activeDrawerId === item.id;
                          const isHighlighted = isSelected || focusedId === item.id;
                          const stageLabel = formatRegStageName(item.review_stage);
                          const dateText =
                            item.review_stage === "approved" && item.approval_date
                              ? item.approval_date
                              : item.apply_or_publicity_date;
                          return (
                            <tr
                              key={item.id}
                              data-testid={`special-review-row-${item.id}`}
                              onClick={() => openOrToggleDrawer(item.id)}
                              className={cn(
                                "h-11 cursor-pointer transition-colors hover:bg-info-bg/60",
                                isHighlighted && "bg-info-bg",
                              )}
                            >
                              <td
                                className={cn(
                                  "px-4 py-2.5 align-middle whitespace-nowrap",
                                  isHighlighted && "border-l-2 border-l-brand-navy",
                                )}
                              >
                                <span className="inline-flex items-center gap-1.5 caption font-semibold text-ink">
                                  <span
                                    aria-hidden="true"
                                    className={cn("inline-block size-2 shrink-0", stageDotClass(item.review_stage))}
                                  />
                                  <span>{stageLabel}</span>
                                </span>
                              </td>

                              <td className="px-4 py-2.5 align-middle">
                                <div className="flex items-start gap-2">
                                  {activeChannel === "all" && (
                                    <span
                                      title={formatRegChannelName(item.channel_type)}
                                      className={cn(
                                        "mt-0.5 inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 caption font-semibold whitespace-nowrap",
                                        item.channel_type === "regular"
                                          ? "border-border-strong bg-surface-sunken text-ink-muted"
                                          : "border-border-strong bg-info-bg text-brand-navy",
                                      )}
                                    >
                                      {formatRegChannelShortTag(item.channel_type)}
                                    </span>
                                  )}
                                  <span className="min-w-0 font-semibold text-ink">
                                    <span>{formatCompactProductTitle(item)}</span>
                                    {item.review_report_summary && (
                                      <span className="ml-2 inline-flex items-center rounded-sm border border-border-strong bg-info-bg px-1.5 py-0.5 align-middle caption font-semibold whitespace-nowrap text-brand-navy">
                                        审评报告
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-2.5 align-middle whitespace-nowrap text-ink">
                                {item.product_category}
                              </td>

                              <td
                                title={item.applicant_name}
                                className="px-4 py-2.5 align-middle whitespace-nowrap text-ink-muted"
                              >
                                {formatShortEnterpriseName(item.applicant_name)}
                              </td>

                              <td className="px-4 py-2.5 align-middle whitespace-nowrap text-ink-muted">
                                {item.region || "—"}
                              </td>

                              <td className="px-4 py-2.5 align-middle whitespace-nowrap tabular-nums text-ink-muted">
                                {dateText}
                              </td>

                              <td className="px-4 py-2.5 align-middle text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  aria-expanded={isSelected}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openOrToggleDrawer(item.id);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-0.5 caption font-semibold text-link hover:underline focus-ring"
                                >
                                  <span>{isSelected ? "收起" : "详细"}</span>
                                  <IconChevronRight size={14} aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {(specialTotal > 10 || totalPages > 1) && (
                    <nav
                      aria-label="注册审批名录分页导航"
                      data-testid="special-reviews-pagination"
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-sunken px-4 py-2.5 caption text-ink-muted"
                    >
                      <span className="tabular-nums">
                        第 {formatNumber(safePage)} / {formatNumber(totalPages)} 页 · 共{" "}
                        {formatNumber(specialTotal)} 条
                      </span>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5">
                          <span>每页</span>
                          {PAGE_SIZE_OPTIONS.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                setPageSize(sz);
                                void setParams({ page: null });
                              }}
                              className={cn(
                                "inline-flex h-7 cursor-pointer items-center rounded-sm border px-2 caption tabular-nums focus-ring",
                                pageSize === sz
                                  ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                                  : "border-border-strong bg-surface text-ink hover:border-brand-navy",
                              )}
                            >
                              {sz}
                            </button>
                          ))}
                          <span>条</span>
                        </span>

                        {totalPages > 1 && (
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <button
                              type="button"
                              disabled={safePage <= 1}
                              onClick={() => goToPage(safePage - 1)}
                              className="inline-flex h-7 cursor-pointer items-center rounded-sm border border-border-strong bg-surface px-2 caption text-ink disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              上一页
                            </button>
                            <span>
                              {safePage} / {totalPages}
                            </span>
                            <button
                              type="button"
                              disabled={safePage >= totalPages}
                              onClick={() => goToPage(safePage + 1)}
                              className="inline-flex h-7 cursor-pointer items-center rounded-sm border border-border-strong bg-surface px-2 caption text-ink disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              下一页
                            </button>
                          </span>
                        )}
                      </div>
                    </nav>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 栏目 02：通道态势研判（白底 · 与 01 浅灰底自然交替） */}
      <section
        id="reg-analysis"
        aria-labelledby="reg-analysis-heading"
        className="scroll-mt-20 border-t border-border bg-surface"
      >
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                02
              </span>
              <h2 id="reg-analysis-heading" className="title-header text-brand-navy">
                注册审批统计综述
              </h2>
            </div>

            <div
              ref={briefingContainerRef}
              onKeyDown={handleBriefingKeyDown}
              onBlur={handleBriefingBlur}
              className="relative"
            >
              <button
                ref={briefingTriggerRef}
                type="button"
                aria-expanded={briefingMenuOpen}
                aria-controls={briefingPanelId}
                onClick={() => setBriefingMenuOpen((prev) => !prev)}
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
              >
                <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                <span>下载简报</span>
                <IconChevronDown
                  size={14}
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                    briefingMenuOpen && "rotate-180",
                  )}
                />
              </button>

              {briefingMenuOpen && (
                <div
                  id={briefingPanelId}
                  className="absolute right-0 top-full z-(--z-dropdown) mt-1.5 w-72 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal"
                >
                  <ul className="divide-y divide-border py-1">
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setBriefingMenuOpen(false);
                          exportRegBriefingText(regBriefing, scopeNotice);
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                      >
                        <IconFileText size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                        <span className="min-w-0 flex-1">
                          <span className="block body-sm font-semibold text-ink">下载统计综述文本稿</span>
                          <span className="mt-0.5 block caption text-ink-muted">
                            分条统计公报正文，供报告摘编（TXT 纯文本）
                          </span>
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          void handleExportChannelReport();
                        }}
                        className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                      >
                        <IconFileText size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                        <span className="min-w-0 flex-1">
                          <span className="block body-sm font-semibold text-ink">下载专题分析简报</span>
                          <span className="mt-0.5 block caption text-ink-muted">
                            含统计综述、汇总表与完整名录（可打印 HTML 简报）
                          </span>
                        </span>
                      </button>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div
            data-testid="reg-narrative-summary"
            className="grid gap-3 border border-border border-t-2 border-t-brand-navy bg-surface px-5 py-5 md:px-6"
          >
            {regBriefing.items.map((item, idx) => (
              <p key={item.key} className="body leading-7 tabular-nums text-ink">
                <span className="font-semibold text-brand-navy">
                  {CN_NUMERALS[idx] ?? idx + 1}、{item.heading}：
                </span>
                {item.spans.map((span, sIdx) =>
                  span.strong ? (
                    <strong key={sIdx} className="font-semibold text-ink">
                      {span.text}
                    </strong>
                  ) : (
                    <span key={sIdx}>{span.text}</span>
                  ),
                )}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* 右侧非阻塞审评档案抽屉（按需挂载，防 N+1；支持跨页 ?id= 独立拉取） */}
      {activeDrawerId && (
        <RegDossierDrawer
          reviewId={activeDrawerId}
          item={activeDrawerItem}
          seedFallbackDetail={activeDrawerSeedFallback}
          currentIndex={activeDrawerIndex}
          totalCount={specialItems.length}
          onPrev={stepDrawerPrev}
          onNext={stepDrawerNext}
          onClose={closeDrawer}
        />
      )}
    </div>
  );
}
