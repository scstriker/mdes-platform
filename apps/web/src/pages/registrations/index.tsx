import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQueryState } from "nuqs";
import {
  computeReviewStageStats,
  matchesQuery,
  normalizeAliasKey,
  normalizeRegNo,
  REG_SCOPE_NOTICE,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  tokenizeQuery,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type RegChannelType,
  type RegReviewStage,
  type RegSourceDocument,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
  type RegSummaryResponse,
} from "@mdes/shared";
import {
  EmptyState,
  Field,
  formatNumber,
  Tag,
  TextLink,
  type TagTone,
} from "@/components/itei";
import { FilterSelect, type FilterOption } from "@/components/layout/filter-select";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCatalogList,
  useRegSpecialReviewDetail,
  useRegSpecialReviews,
  useRegSummary,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  IconChevronDown,
  IconChevronUp,
  IconExternalLink,
  IconFileText,
  IconFilterOff,
  IconSearch,
} from "@tabler/icons-react";

type RegTabKey = "innovation" | "priority" | "cert" | "guideline";

export const SPECIAL_PAGE_SIZE = 50;

const REG_TABS: readonly { key: RegTabKey; label: string }[] = [
  { key: "innovation", label: "创新审批" },
  { key: "priority", label: "优先审批" },
  { key: "cert", label: "注册证书" },
  { key: "guideline", label: "审查指导原则" },
];

const STAGE_META: Record<RegReviewStage, { label: string; tone: TagTone }> = {
  publicized: { label: "公示中", tone: "warning" },
  under_review: { label: "审评中", tone: "info" },
  approved: { label: "已获批", tone: "success" },
  withdrawn: { label: "已撤回", tone: "neutral" },
};

const STAGE_OPTIONS: FilterOption[] = [
  { value: "publicized", label: "公示中" },
  { value: "under_review", label: "审评中" },
  { value: "approved", label: "已获批" },
  { value: "withdrawn", label: "已撤回" },
];

const CATALOG_REGION_OPTIONS: FilterOption[] = [
  { value: "上海", label: "上海" },
  { value: "北京", label: "北京" },
  { value: "广东", label: "广东" },
  { value: "江苏", label: "江苏" },
  { value: "全国", label: "全国" },
];

const SUBKIND_LABEL: Record<string, string> = {
  innov: "创新医疗器械注册证",
  reg: "常规医疗器械注册证",
  priority: "优先审批",
  guideline: "注册审查指导原则",
};

const SEED_DOC_MAP = new Map<string, RegSourceDocument>(
  REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]),
);

const SEED_SUMMARY: RegSummaryResponse = computeReviewStageStats(
  REG_SEED_SPECIAL_REVIEWS,
  REG_SEED_MRI_UDI,
);

type CoveredModelItem = { slug: string; label: string };
type BasisLinkItem = { label: string; url: string };

function buildSeedReviewListItems(params: {
  channel: RegChannelType;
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
    if (r.channel_type !== params.channel) return false;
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
  };
}

const SEED_REG_CATALOG: readonly CatalogRecord[] = V2_SEED_CATALOG_RECORDS.filter(
  (r) => r.kind === "registration",
);

function buildSeedCatalogItems(params: {
  activeTab: RegTabKey;
  channelParam: string;
  region?: string;
  q?: string;
}): CatalogRecord[] {
  const tokens = params.q ? tokenizeQuery(params.q) : [];
  const normQ = params.q ? normalizeAliasKey(params.q) : "";
  const normRegRes = params.q ? normalizeRegNo(params.q) : null;
  const exactReg = normRegRes?.ok ? normRegRes.normalized : null;

  return SEED_REG_CATALOG.filter((item) => {
    if (params.channelParam === "reg" && item.subkind !== "reg") return false;
    if (params.activeTab === "cert" && item.subkind !== "reg" && item.subkind !== "innov") return false;
    if (params.activeTab === "guideline" && item.subkind !== "guideline") return false;
    if (params.region && item.region !== params.region) return false;
    if (tokens.length > 0) {
      const normCode = item.code ? normalizeRegNo(item.code) : null;
      if (
        (exactReg && normCode?.ok && normCode.normalized === exactReg) ||
        (item.code && normalizeAliasKey(item.code) === normQ)
      ) {
        return true;
      }
      const hay = [
        item.id,
        item.slug,
        item.code ?? "",
        item.title,
        item.subtitle,
        item.region ?? "",
        item.period ?? "",
        item.source_title,
        ...item.summary_fields.map((f) => `${f.label} ${f.value}`),
        JSON.stringify(item.detail ?? {}),
      ].join(" ");
      if (!matchesQuery(hay, tokens)) return false;
    }
    return true;
  });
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

export default function RegistrationsQueryPage() {
  const [tabParam, setTabParam] = useQueryState("tab", { defaultValue: "", shallow: false });
  const [subkindParam, setSubkindParam] = useQueryState("subkind", { defaultValue: "", shallow: false });
  const [channelParam, setChannelParam] = useQueryState("channel", { defaultValue: "", shallow: false });
  const [q, setQ] = useQueryState("q", { defaultValue: "", shallow: false });
  const [stageParam, setStageParam] = useQueryState("stage", { defaultValue: "", shallow: false });
  const [categoryParam, setCategoryParam] = useQueryState("category", { defaultValue: "", shallow: false });
  const [regionParam, setRegionParam] = useQueryState("region", { defaultValue: "", shallow: false });
  const [applyYearParam, setApplyYearParam] = useQueryState("apply_year", { defaultValue: "", shallow: false });
  const [approvalYearParam, setApprovalYearParam] = useQueryState("approval_year", { defaultValue: "", shallow: false });
  const [hasReportParam, setHasReportParam] = useQueryState("has_review_report", { defaultValue: "", shallow: false });
  const [focusedId, setFocusedId] = useQueryState("id", { defaultValue: "", shallow: false });
  const [pageParam, setPageParam] = useQueryState("page", { defaultValue: "", shallow: false });

  const [expandOverrides, setExpandOverrides] = useState<Map<string, boolean>>(() => new Map());

  // 兼容新参数 ?tab=innovation|priority|cert|guideline 与旧参数 ?subkind= / ?channel= / ?id=
  // 若无显式 tab/subkind/channel/id 且 q 为有效注册证号且不在创新审批中，平滑导向「注册证书」页签
  const activeTab: RegTabKey = useMemo(() => {
    const raw = tabParam || subkindParam || channelParam;
    if (raw === "priority") return "priority";
    if (raw === "innovation" || raw === "innov") return "innovation";
    if (raw === "cert" || raw === "reg") return "cert";
    if (raw === "guideline") return "guideline";
    if (focusedId.startsWith("priority:")) return "priority";
    if (focusedId.startsWith("reg-cert-")) return "cert";
    if (focusedId.startsWith("gd-")) return "guideline";
    const trimmedQ = q.trim();
    if (trimmedQ && normalizeRegNo(trimmedQ).ok) {
      const innovMatches = buildSeedReviewListItems({ channel: "innovation", q: trimmedQ });
      if (innovMatches.length === 0) return "cert";
    }
    return "innovation";
  }, [tabParam, subkindParam, channelParam, focusedId, q]);

  const isSpecialTab = activeTab === "innovation" || activeTab === "priority";
  const activeChannel: RegChannelType = activeTab === "priority" ? "priority" : "innovation";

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

  const summaryQuery = useRegSummary(undefined, isSpecialTab);
  const summary = summaryQuery.data ?? SEED_SUMMARY;
  const channelSummary = activeChannel === "priority" ? summary.priority : summary.innovation;

  const currentPage = parsePositivePage(pageParam);
  const currentOffset = (currentPage - 1) * SPECIAL_PAGE_SIZE;

  const specialReviewsQuery = useRegSpecialReviews(
    {
      channel: activeChannel,
      stage: stageFilter,
      category: categoryParam || undefined,
      region: regionParam || undefined,
      apply_year: applyYearFilter,
      approval_year: approvalYearFilter,
      has_review_report: hasReportOnly ? true : undefined,
      q: q.trim() || undefined,
      limit: SPECIAL_PAGE_SIZE,
      offset: currentOffset,
    },
    isSpecialTab,
  );

  const seedSpecialMatches = useMemo<RegSpecialReviewListItem[]>(() => {
    if (specialReviewsQuery.data) return [];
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
    specialReviewsQuery.data,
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
    if (specialReviewsQuery.data) return specialReviewsQuery.data.items;
    return seedSpecialMatches.slice(currentOffset, currentOffset + SPECIAL_PAGE_SIZE);
  }, [specialReviewsQuery.data, seedSpecialMatches, currentOffset]);

  const specialTotal = specialReviewsQuery.data?.total ?? seedSpecialMatches.length;
  const totalPages = Math.max(1, Math.ceil(specialTotal / SPECIAL_PAGE_SIZE));

  const scopeNotice = specialReviewsQuery.data?.scope_notice ?? summary.scope_notice ?? REG_SCOPE_NOTICE;

  const serverCatalogSubkind = activeTab === "guideline" ? "guideline" : undefined;
  const catalogQuery = useCatalogList(
    {
      kind: "registration",
      q: q.trim() || undefined,
      region: regionParam || undefined,
      subkind: serverCatalogSubkind,
      limit: 100,
    },
    !isSpecialTab,
  );

  const filteredCatalogItems = useMemo(() => {
    if (!catalogQuery.data) {
      return buildSeedCatalogItems({
        activeTab,
        channelParam,
        region: regionParam || undefined,
        q: q.trim() || undefined,
      });
    }
    const rawItems = catalogQuery.data.items;
    return rawItems.filter((item) => {
      if (channelParam === "reg" && item.subkind !== "reg") return false;
      if (activeTab === "cert") {
        return item.subkind === "reg" || item.subkind === "innov";
      }
      if (activeTab === "guideline") {
        return item.subkind === "guideline";
      }
      return true;
    });
  }, [catalogQuery.data, activeTab, channelParam, regionParam, q]);

  const categoryOptions = useMemo<FilterOption[]>(
    () =>
      channelSummary.by_category.map((c) => ({
        value: c.category,
        label: c.category,
        count: c.total,
      })),
    [channelSummary.by_category],
  );

  const regionOptions = useMemo<FilterOption[]>(
    () =>
      channelSummary.by_region.map((r) => ({
        value: r.region,
        label: r.region,
        count: r.total,
      })),
    [channelSummary.by_region],
  );

  const applyYearOptions = useMemo<FilterOption[]>(
    () =>
      [...channelSummary.by_apply_year]
        .sort((a, b) => b.year - a.year)
        .map((y) => ({ value: String(y.year), label: `${y.year} 年`, count: y.count })),
    [channelSummary.by_apply_year],
  );

  const approvalYearOptions = useMemo<FilterOption[]>(
    () =>
      [...channelSummary.by_approval_year]
        .sort((a, b) => b.year - a.year)
        .map((y) => ({ value: String(y.year), label: `${y.year} 年`, count: y.count })),
    [channelSummary.by_approval_year],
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

  function selectTab(next: RegTabKey) {
    setExpandOverrides(new Map());
    void setTabParam(next);
    void setSubkindParam(null);
    void setChannelParam(null);
    void setStageParam(null);
    void setCategoryParam(null);
    void setApplyYearParam(null);
    void setApprovalYearParam(null);
    void setHasReportParam(null);
    void setFocusedId(null);
    void setPageParam(null);
  }

  function resetFilters() {
    setExpandOverrides(new Map());
    void setQ(null);
    void setStageParam(null);
    void setCategoryParam(null);
    void setRegionParam(null);
    void setApplyYearParam(null);
    void setApprovalYearParam(null);
    void setHasReportParam(null);
    void setFocusedId(null);
    void setPageParam(null);
  }

  function toggleRow(id: string, currentlyExpanded: boolean) {
    setExpandOverrides((prev) => {
      const next = new Map(prev);
      next.set(id, !currentlyExpanded);
      return next;
    });
  }

  function toggleStageQuickFilter(target: RegReviewStage) {
    void setStageParam(stageFilter === target ? null : target);
    void setPageParam(null);
    if (target !== "approved") {
      void setApprovalYearParam(null);
    }
  }

  function goToPage(nextPage: number) {
    setExpandOverrides(new Map());
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    void setPageParam(clamped <= 1 ? null : String(clamped));
  }

  const hasFocusedSpecialItem = Boolean(focusedId) && specialItems.some((item) => item.id === focusedId);
  const needsIndependentFocusDetail = isSpecialTab && Boolean(focusedId) && !hasFocusedSpecialItem;
  const autoExpandSpecial = !focusedId && specialItems.length > 0 && specialItems.length <= 2;
  const autoExpandCatalog =
    filteredCatalogItems.length > 0 && (filteredCatalogItems.length <= 3 || Boolean(q.trim()));

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-6 md:px-8 md:py-8">
      <PageHead
        title="注册与准入"
        link={{ label: "三类首次注册趋势 →", to: "/statistics/STAT-REG-CLASS3-TREND" }}
      />

      {/* 通道页签：创新审批 / 优先审批 / 注册证书 / 审查指导原则 */}
      <div
        role="tablist"
        aria-label="注册与准入记录分类"
        className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border"
      >
        {REG_TABS.map((tab) => {
          const selected = activeTab === tab.key;
          const tabCount =
            tab.key === "innovation"
              ? summary.innovation.total
              : tab.key === "priority"
                ? summary.priority.total
                : null;
          return (
            <button
              key={tab.key}
              id={`reg-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="reg-results-panel"
              onClick={() => selectTab(tab.key)}
              className={cn(
                "-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-2.5 body-sm transition-colors focus-ring",
                selected
                  ? "border-brand-navy font-semibold text-brand-navy"
                  : "border-transparent text-ink-muted hover:border-border-strong hover:text-ink",
              )}
            >
              <span>{tab.label}</span>
              {tabCount !== null && (
                <span className="caption tabular-nums text-ink-muted">({formatNumber(tabCount)})</span>
              )}
            </button>
          );
        })}
      </div>

      <div id="reg-results-panel" role="tabpanel" aria-labelledby={`reg-tab-${activeTab}`} className="grid gap-6">
        {isSpecialTab ? (
          <>
            {/* 阶段分列汇总条：严格区分公示中、审评中与已获批，绝不混加 */}
            <section aria-label="审评阶段分列统计" className="grid gap-2">
              <div className="grid grid-cols-2 border-t-2 border-t-brand-navy border-b border-border bg-surface md:grid-cols-4 md:divide-x md:divide-border">
                <StageStatButton
                  label="公示中"
                  value={channelSummary.by_stage.publicized}
                  unit="项"
                  hint="尚在公示窗口，未获批"
                  active={stageFilter === "publicized"}
                  onClick={() => toggleStageQuickFilter("publicized")}
                  className="max-md:border-r max-md:border-b max-md:border-border"
                />
                <StageStatButton
                  label="审评中"
                  value={channelSummary.by_stage.under_review}
                  unit="项"
                  hint="已进入通道，未获批"
                  active={stageFilter === "under_review"}
                  onClick={() => toggleStageQuickFilter("under_review")}
                  className="max-md:border-b max-md:border-border"
                />
                <StageStatButton
                  label="已获批"
                  value={channelSummary.by_stage.approved}
                  unit="项"
                  hint="取得正式注册证"
                  active={stageFilter === "approved"}
                  onClick={() => toggleStageQuickFilter("approved")}
                  className="max-md:border-r max-md:border-border"
                />
                <StageStatButton
                  label="附审评报告"
                  value={channelSummary.with_review_report}
                  unit="份"
                  hint="CMDE 技术审评 PDF"
                  active={hasReportOnly}
                  onClick={() => {
                    void setHasReportParam(hasReportOnly ? null : "1");
                    void setPageParam(null);
                  }}
                />
              </div>
              <p className="caption text-ink-muted" data-testid="reg-scope-notice">
                {scopeNotice}
              </p>
            </section>

            {/* 筛选栏 */}
            <section aria-label="创新与优先审批筛选条件" className="grid gap-3 border-b border-border pb-4">
              <div className="grid gap-3 md:grid-cols-12">
                <Field label="关键词（产品名 / 申报企业 / 证号 / 受理号）" className="md:col-span-4">
                  <div className="relative flex items-center">
                    <IconSearch
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 text-ink-muted"
                    />
                    <Input
                      type="search"
                      value={q}
                      onChange={(e) => {
                        void setQ(e.target.value || null);
                        void setPageParam(null);
                      }}
                      placeholder="如 磁共振、脑机接口、CQZ2200057、鑫高益…"
                      className="pl-9"
                    />
                  </div>
                </Field>

                <FilterSelect
                  label="审评阶段"
                  value={stageParam}
                  onChange={(val) => {
                    void setStageParam(val || null);
                    void setPageParam(null);
                    if (val && val !== "approved") void setApprovalYearParam(null);
                  }}
                  options={STAGE_OPTIONS}
                  allLabel="全部阶段"
                  className="md:col-span-2"
                />

                <FilterSelect
                  label="产品类别"
                  value={categoryParam}
                  onChange={(val) => {
                    void setCategoryParam(val || null);
                    void setPageParam(null);
                  }}
                  options={categoryOptions}
                  allLabel="全部类别"
                  className="md:col-span-2"
                />

                <FilterSelect
                  label="省份 / 地区"
                  value={regionParam}
                  onChange={(val) => {
                    void setRegionParam(val || null);
                    void setPageParam(null);
                  }}
                  options={regionOptions}
                  allLabel="全部地区"
                  className="md:col-span-2"
                />

                <FilterSelect
                  label="申请 / 公示年度"
                  value={applyYearParam}
                  onChange={(val) => {
                    void setApplyYearParam(val || null);
                    void setPageParam(null);
                  }}
                  options={applyYearOptions}
                  allLabel="全部年度"
                  className="md:col-span-1"
                />

                <FilterSelect
                  label="获批年度"
                  value={approvalYearParam}
                  onChange={(val) => {
                    void setApprovalYearParam(val || null);
                    void setPageParam(null);
                  }}
                  options={approvalYearOptions}
                  allLabel="全部"
                  className="md:col-span-1"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 caption text-ink-muted">
                <div className="flex flex-wrap items-center gap-4">
                  <span data-testid="special-reviews-total">
                    匹配{" "}
                    <strong className="font-semibold tabular-nums text-ink">
                      {formatNumber(specialTotal)}
                    </strong>{" "}
                    条记录
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-ink">
                    <Checkbox
                      checked={hasReportOnly}
                      onCheckedChange={(checked) => {
                        void setHasReportParam(checked === true ? "1" : null);
                        void setPageParam(null);
                      }}
                    />
                    <span>仅看附《产品技术审评报告》PDF</span>
                  </label>
                </div>

                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={resetFilters}>
                    <IconFilterOff size={15} aria-hidden="true" />
                    重置条件
                  </Button>
                )}
              </div>
            </section>

            {/* 跨页深链独立详情面板：当 ?id=... 不在当前分页中时直接按单条详情接口渲染 */}
            {needsIndependentFocusDetail && (
              <FocusedSpecialReviewCard
                reviewId={focusedId}
                onClearFocus={() => void setFocusedId(null)}
              />
            )}

            {/* 结果列表 */}
            {specialReviewsQuery.isError ? (
              <QueryError
                error={specialReviewsQuery.error}
                onRetry={() => void specialReviewsQuery.refetch()}
              />
            ) : specialReviewsQuery.isPending && specialItems.length === 0 ? (
              <div className="grid gap-3" aria-busy="true">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : specialItems.length === 0 ? (
              <EmptyState
                title={`当前「${activeChannel === "innovation" ? "创新审批" : "优先审批"}」无匹配记录`}
                description="可放宽审评阶段、类别或年份条件，或切换至「优先审批」「注册证书」页签查询。"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {hasFilters && (
                      <Button variant="secondary" size="sm" onClick={resetFilters}>
                        重置筛选
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => selectTab("cert")}>
                      转至注册证书查询
                    </Button>
                  </div>
                }
              />
            ) : (
              <>
                <ul className="divide-y divide-border border-b border-border">
                  {specialItems.map((item) => {
                    const defaultExpanded = autoExpandSpecial || focusedId === item.id;
                    const expanded = expandOverrides.get(item.id) ?? defaultExpanded;
                    return (
                      <SpecialReviewRow
                        key={item.id}
                        item={item}
                        expanded={expanded}
                        highlighted={focusedId === item.id}
                        onToggle={() => toggleRow(item.id, expanded)}
                      />
                    );
                  })}
                </ul>

                {specialTotal > SPECIAL_PAGE_SIZE && (
                  <nav
                    aria-label="审评记录分页导航"
                    data-testid="special-reviews-pagination"
                    className="flex flex-wrap items-center justify-between gap-3 pt-2"
                  >
                    <span className="caption tabular-nums text-ink-muted">
                      第 {formatNumber(currentPage)} / {formatNumber(totalPages)} 页 · 共{" "}
                      {formatNumber(specialTotal)} 条
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() => goToPage(currentPage - 1)}
                      >
                        上一页
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() => goToPage(currentPage + 1)}
                      >
                        下一页
                      </Button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </>
        ) : (
          <>
            {/* 兼容「注册证书」与「审查指导原则」页签 */}
            <section aria-label="注册证与指导原则筛选条件" className="grid gap-3 border-b border-border pb-4">
              <div className="grid gap-4 md:grid-cols-12">
                <Field label="证号 / 产品名 / 注册人 / 器审受理号" className="md:col-span-8">
                  <div className="relative flex items-center">
                    <IconSearch
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 text-ink-muted"
                    />
                    <Input
                      type="search"
                      value={q}
                      onChange={(e) => void setQ(e.target.value || null)}
                      placeholder="输入注册证号（如 国械注准20223061141）、受理号（CQZ2200057）、产品名或注册人…"
                      className="pl-9"
                    />
                  </div>
                </Field>

                <FilterSelect
                  label="所属省市"
                  value={regionParam}
                  onChange={(val) => void setRegionParam(val || null)}
                  options={CATALOG_REGION_OPTIONS}
                  allLabel="全部地区"
                  className="md:col-span-4"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
                <span>
                  匹配{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {formatNumber(filteredCatalogItems.length)}
                  </strong>{" "}
                  条记录
                </span>
                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={resetFilters}>
                    <IconFilterOff size={15} aria-hidden="true" />
                    重置条件
                  </Button>
                )}
              </div>
            </section>

            {catalogQuery.isError ? (
              <QueryError error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />
            ) : catalogQuery.isPending && filteredCatalogItems.length === 0 ? (
              <div className="grid gap-3" aria-busy="true">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : filteredCatalogItems.length === 0 ? (
              <EmptyState
                title="未找到匹配的注册证或审查指导原则"
                description="请核对注册证编号、器审受理号或切换上方记录分类。"
                action={
                  hasFilters ? (
                    <Button variant="secondary" size="sm" onClick={resetFilters}>
                      显示全部记录
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-border border-b border-border">
                {filteredCatalogItems.map((rec) => {
                  const defaultExpanded = autoExpandCatalog || focusedId === rec.id || focusedId === rec.slug;
                  const expanded = expandOverrides.get(rec.id) ?? defaultExpanded;
                  return (
                    <RegistrationRecordRow
                      key={rec.id}
                      record={rec}
                      expanded={expanded}
                      onToggle={() => toggleRow(rec.id, expanded)}
                    />
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StageStatButton({
  label,
  value,
  unit,
  hint,
  active,
  onClick,
  className,
}: {
  label: string;
  value: number;
  unit: string;
  hint: string;
  active: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "grid cursor-pointer gap-1 px-4 py-3.5 text-left transition-colors focus-ring",
        active ? "bg-info-bg" : "bg-surface hover:bg-surface-sunken",
        className,
      )}
    >
      <span className="label text-ink-muted">{label}</span>
      <span className="numeral tabular-nums text-brand-navy">
        {formatNumber(value)}
        <span className="ml-1 body-sm font-normal text-ink-muted">{unit}</span>
      </span>
      <span className="caption text-ink-muted">{hint}</span>
    </button>
  );
}

function SpecialReviewDetailBody({ detail }: { detail: RegSpecialReviewDetail }) {
  const stageMeta = STAGE_META[detail.item.review_stage];
  return (
    <>
      <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-3">
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">审评阶段</dt>
          <dd className="body-sm font-semibold text-ink">{stageMeta.label}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">受理号 / 公示批次</dt>
          <dd className="code text-ink">{detail.item.acceptance_or_batch_no}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">注册证号</dt>
          <dd className="code text-brand-navy">{detail.item.reg_no ?? "未获批 / 暂未公开"}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">申请 / 公示年度与日期</dt>
          <dd className="body-sm tabular-nums text-ink">
            {detail.item.apply_year} 年 · {detail.item.apply_or_publicity_date}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">获批年度与日期</dt>
          <dd className="body-sm tabular-nums text-ink">
            {detail.item.review_stage === "approved" && detail.item.approval_date
              ? `${detail.item.approval_year} 年 · ${detail.item.approval_date}`
              : "未获批"}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="caption text-ink-muted">产品类别与地区</dt>
          <dd className="body-sm text-ink">
            {detail.item.product_category}
            {detail.item.region ? ` · ${detail.item.region}` : ""}
          </dd>
        </div>
      </dl>

      {/* 主原件溯源 */}
      <div className="grid gap-1.5 border-t border-border pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption font-semibold text-brand-navy">
            官方原件溯源 · {detail.primary_doc.source_org}
            {detail.primary_doc.published_date ? `（${detail.primary_doc.published_date}）` : ""}
          </p>
          <a
            href={detail.primary_doc.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            查看官方原件
            <IconExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
        <p className="body-sm font-semibold text-ink">{detail.primary_doc.title}</p>
        {detail.primary_doc.excerpt_text && (
          <p className="border-l-2 border-brand-sky bg-surface-sunken px-3 py-2 body-sm text-ink">
            {detail.primary_doc.excerpt_page ? `${detail.primary_doc.excerpt_page}：` : ""}
            {detail.primary_doc.excerpt_text}
          </p>
        )}
        <p className="caption text-ink-muted">
          原件摘要校验：<span className="code">{detail.primary_doc.source_sha256.slice(0, 16)}</span>
        </p>
      </div>

      {/* CMDE 产品技术审评报告 PDF */}
      {detail.review_report_doc && (
        <div className="grid gap-1.5 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption font-semibold text-brand-navy">
              CMDE《产品技术审评报告》PDF
              {detail.review_report_doc.page_count
                ? ` · 共 ${detail.review_report_doc.page_count} 页`
                : ""}
              {detail.review_report_doc.excerpt_page
                ? ` · ${detail.review_report_doc.excerpt_page}`
                : ""}
            </p>
            <a
              href={detail.review_report_doc.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
            >
              打开审评报告 PDF
              <IconExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
          <p className="body-sm font-semibold text-ink">{detail.review_report_doc.title}</p>
          {detail.review_report_doc.excerpt_text && (
            <p className="border-l-2 border-brand-navy bg-surface-sunken px-3 py-2 body-sm text-ink">
              {detail.review_report_doc.excerpt_text}
            </p>
          )}
          <p className="caption text-ink-muted">
            PDF 摘要校验：<span className="code">{detail.review_report_doc.source_sha256.slice(0, 16)}</span>
          </p>
        </div>
      )}

      {/* 关联真实磁共振 UDI-DI */}
      {detail.linked_udi.length > 0 && (
        <div className="grid gap-2 border-t border-border pt-3">
          <p className="caption font-semibold text-brand-navy">
            关联医疗器械唯一标识（UDI-DI，{detail.linked_udi.length} 条）
          </p>
          <ul className="divide-y divide-border border border-border">
            {detail.linked_udi.map((u) => (
              <li
                key={u.udi_di}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 body-sm"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="code font-semibold text-brand-navy">{u.udi_di}</span>
                  {u.model_slug ? (
                    <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-semibold">
                      {u.model_spec}
                    </TextLink>
                  ) : (
                    <span className="font-semibold text-ink">{u.model_spec}</span>
                  )}
                  <span className="caption text-ink-muted">
                    {u.issuing_agency} · {u.package_level}
                    {u.publish_date ? ` · ${u.publish_date}` : ""}
                  </span>
                </div>
                <a
                  href={u.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                >
                  UDID 官方详情
                  <IconExternalLink size={13} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function FocusedSpecialReviewCard({
  reviewId,
  onClearFocus,
}: {
  reviewId: string;
  onClearFocus: () => void;
}) {
  const detailQuery = useRegSpecialReviewDetail(reviewId, true);
  const detail = detailQuery.data ?? buildSeedReviewDetail(reviewId);

  if (detailQuery.isError && !detail) {
    return (
      <section
        aria-label="深链定位审评详情"
        data-testid="focused-special-review-panel"
        className="grid gap-3 border border-border border-l-2 border-l-brand-navy bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tag size="sm" tone="info">
            深链定位记录
          </Tag>
          <Button type="button" variant="ghost" size="sm" onClick={onClearFocus}>
            关闭定位
          </Button>
        </div>
        <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      </section>
    );
  }

  if (detailQuery.isPending && !detail) {
    return (
      <section
        aria-label="深链定位审评详情"
        data-testid="focused-special-review-panel"
        aria-busy="true"
        className="grid gap-3 border border-border border-l-2 border-l-brand-navy bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tag size="sm" tone="info">
            深链定位记录
          </Tag>
          <Button type="button" variant="ghost" size="sm" onClick={onClearFocus}>
            关闭定位
          </Button>
        </div>
        <Skeleton className="h-28 w-full" />
      </section>
    );
  }

  if (!detail) return null;

  const { item } = detail;
  const stageMeta = STAGE_META[item.review_stage];
  const metaParts = [
    item.product_category,
    item.region || null,
    `申请/公示 ${item.apply_or_publicity_date}`,
    item.review_stage === "approved" && item.approval_date ? `获批 ${item.approval_date}` : null,
  ].filter(Boolean);

  return (
    <section
      aria-label="深链定位审评详情"
      data-testid="focused-special-review-panel"
      className="grid gap-4 border border-border border-l-2 border-l-brand-navy bg-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 caption text-ink-muted">
            <Tag size="sm" tone="info">
              深链定位记录
            </Tag>
            <Tag size="sm" tone={stageMeta.tone}>
              {stageMeta.label}
            </Tag>
            {item.reg_no && <span className="code font-semibold text-brand-navy">{item.reg_no}</span>}
            <span className="code">{item.acceptance_or_batch_no}</span>
            <span aria-hidden="true">·</span>
            <span>{metaParts.join(" · ")}</span>
          </div>

          <h2 className="title-sub text-brand-navy">{item.product_name}</h2>
          {item.reason_or_highlight && (
            <p className="body-sm text-ink-muted">{item.reason_or_highlight}</p>
          )}
        </div>

        <Button type="button" variant="ghost" size="sm" onClick={onClearFocus}>
          关闭定位
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2.5 body-sm">
        <span>
          <span className="text-ink-muted">申报企业：</span>
          {item.enterprise_slug ? (
            <TextLink
              to={`/enterprises/${encodeURIComponent(item.enterprise_slug)}`}
              className="font-semibold"
            >
              {item.applicant_name}
            </TextLink>
          ) : (
            <strong className="font-semibold text-ink">{item.applicant_name}</strong>
          )}
        </span>

        {detail.review_report_doc && (
          <a
            href={detail.review_report_doc.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
          >
            <IconFileText size={14} aria-hidden="true" />
            <span>
              审评报告 PDF
              {detail.review_report_doc.excerpt_page ? `（${detail.review_report_doc.excerpt_page}）` : ""}
              {detail.review_report_doc.page_count ? ` · ${detail.review_report_doc.page_count} 页` : ""}
            </span>
            <IconExternalLink size={13} aria-hidden="true" />
          </a>
        )}

        <a
          href={detail.primary_doc.source_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
        >
          <span>{detail.primary_doc.source_org} 原件</span>
          <IconExternalLink size={13} aria-hidden="true" />
        </a>
      </div>

      <div
        className="grid gap-4 border border-border bg-surface p-4"
        data-testid={`special-review-detail-${item.id}`}
      >
        <SpecialReviewDetailBody detail={detail} />
      </div>
    </section>
  );
}

function SpecialReviewRow({
  item,
  expanded,
  highlighted,
  onToggle,
}: {
  item: RegSpecialReviewListItem;
  expanded: boolean;
  highlighted: boolean;
  onToggle: () => void;
}) {
  const stageMeta = STAGE_META[item.review_stage];
  const detailQuery = useRegSpecialReviewDetail(item.id, expanded);
  const detail = detailQuery.data ?? (expanded ? buildSeedReviewDetail(item.id) : null);

  const metaParts = [
    item.product_category,
    item.region || null,
    `申请/公示 ${item.apply_or_publicity_date}`,
    item.review_stage === "approved" && item.approval_date ? `获批 ${item.approval_date}` : null,
  ].filter(Boolean);

  return (
    <li
      data-testid={`special-review-row-${item.id}`}
      className={cn("py-5", highlighted && "border-l-2 border-l-brand-navy bg-info-bg/30 pl-3")}
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 flex-1 gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 caption text-ink-muted">
              <Tag size="sm" tone={stageMeta.tone}>
                {stageMeta.label}
              </Tag>
              {item.reg_no && <span className="code font-semibold text-brand-navy">{item.reg_no}</span>}
              <span className="code">{item.acceptance_or_batch_no}</span>
              <span aria-hidden="true">·</span>
              <span>{metaParts.join(" · ")}</span>
            </div>

            <h2 className="title-sub text-brand-navy">{item.product_name}</h2>
            {item.reason_or_highlight && (
              <p className="body-sm text-ink-muted">{item.reason_or_highlight}</p>
            )}
          </div>

          <Button variant="ghost" size="sm" onClick={onToggle} aria-expanded={expanded}>
            {expanded ? (
              <>
                收起详情
                <IconChevronUp size={15} aria-hidden="true" />
              </>
            ) : (
              <>
                展开详情
                <IconChevronDown size={15} aria-hidden="true" />
              </>
            )}
          </Button>
        </div>

        {/* 关键信息摘要条：申报企业 + 审评报告 PDF 直链 */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2.5 body-sm">
          <span>
            <span className="text-ink-muted">申报企业：</span>
            {item.enterprise_slug ? (
              <TextLink
                to={`/enterprises/${encodeURIComponent(item.enterprise_slug)}`}
                className="font-semibold"
              >
                {item.applicant_name}
              </TextLink>
            ) : (
              <strong className="font-semibold text-ink">{item.applicant_name}</strong>
            )}
          </span>

          {item.review_report_summary && (
            <a
              href={item.review_report_summary.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
            >
              <IconFileText size={14} aria-hidden="true" />
              <span>
                审评报告 PDF
                {item.review_report_summary.excerpt_page
                  ? `（${item.review_report_summary.excerpt_page}）`
                  : ""}
                {item.review_report_summary.page_count
                  ? ` · ${item.review_report_summary.page_count} 页`
                  : ""}
              </span>
              <IconExternalLink size={13} aria-hidden="true" />
            </a>
          )}

          <a
            href={item.primary_doc_summary.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            <span>{item.primary_doc_summary.source_org} 原件</span>
            <IconExternalLink size={13} aria-hidden="true" />
          </a>
        </div>

        {/* 展开详情：解析摘要 + 原件溯源 + 审评报告 PDF 摘录 + 关联 UDI */}
        {expanded && (
          <div className="grid gap-4 border border-border bg-surface p-4" data-testid={`special-review-detail-${item.id}`}>
            {detailQuery.isError && !detail ? (
              <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
            ) : detailQuery.isPending && !detail ? (
              <Skeleton className="h-24 w-full" />
            ) : detail ? (
              <SpecialReviewDetailBody detail={detail} />
            ) : null}
          </div>
        )}
      </div>
    </li>
  );
}

function RegistrationRecordRow({
  record,
  expanded,
  onToggle,
}: {
  record: CatalogRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  const kindLabel = SUBKIND_LABEL[record.subkind ?? ""] ?? record.subkind ?? "准入记录";
  const detail = record.detail ?? {};
  const registrant = typeof detail.registrant === "string" ? detail.registrant : null;
  const registrantSlug = typeof detail.registrant_slug === "string" ? detail.registrant_slug : null;
  const acceptanceNo = typeof detail.acceptance_no === "string" ? detail.acceptance_no : null;
  const reviewReportPage = typeof detail.review_report_page === "string" ? detail.review_report_page : "第 4 页";
  const reviewReportUrl = typeof detail.review_report_url === "string" ? detail.review_report_url : null;
  const statusText = typeof detail.status === "string" ? detail.status : "现行有效";
  const coveredModels = Array.isArray(detail.covered_models) ? (detail.covered_models as CoveredModelItem[]) : [];
  const basisLinks = Array.isArray(detail.basis_links) ? (detail.basis_links as BasisLinkItem[]) : [];

  const metaParts = [kindLabel, statusText, record.region, record.period].filter(Boolean);

  return (
    <li data-testid={`reg-row-${record.id}`} className="py-5">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 caption text-ink-muted">
              {record.code && <span className="code font-semibold text-brand-navy">{record.code}</span>}
              {record.code && metaParts.length > 0 && <span aria-hidden="true">·</span>}
              <span>{metaParts.join(" · ")}</span>
            </p>

            <h2 className="title-sub text-brand-navy">{record.title}</h2>
            <p className="body-sm text-ink-muted">{record.subtitle}</p>
          </div>

          <Button variant="ghost" size="sm" onClick={onToggle} aria-expanded={expanded}>
            {expanded ? (
              <>
                收起详情
                <IconChevronUp size={15} aria-hidden="true" />
              </>
            ) : (
              <>
                展开详情
                <IconChevronDown size={15} aria-hidden="true" />
              </>
            )}
          </Button>
        </div>

        {(registrant || acceptanceNo || coveredModels.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2.5 body-sm">
            {registrant && (
              <span>
                <span className="text-ink-muted">注册人：</span>
                {registrantSlug ? (
                  <TextLink to={`/enterprises/${encodeURIComponent(registrantSlug)}`} className="font-semibold">
                    {registrant}
                  </TextLink>
                ) : (
                  <strong className="font-semibold text-ink">{registrant}</strong>
                )}
              </span>
            )}

            {acceptanceNo && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>
                  <span className="text-ink-muted">器审受理号：</span>
                  <strong className="code font-semibold text-brand-navy">{acceptanceNo}</strong>
                </span>
                {reviewReportUrl && (
                  <a
                    href={reviewReportUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                  >
                    审评报告{reviewReportPage}
                    <IconExternalLink size={13} aria-hidden="true" />
                  </a>
                )}
              </span>
            )}

            {coveredModels.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="text-ink-muted">覆盖型号（{coveredModels.length} 项）：</span>
                {coveredModels.map((mdl, idx) => (
                  <span key={mdl.slug} className="inline-flex items-center gap-1">
                    <Link
                      to={`/products/${encodeURIComponent(mdl.slug)}`}
                      className="font-semibold text-link hover:underline focus-ring"
                    >
                      {mdl.label}
                    </Link>
                    {idx < coveredModels.length - 1 && <span className="text-ink-muted">、</span>}
                  </span>
                ))}
              </span>
            )}
          </div>
        )}

        {expanded && (
          <div className="grid gap-4 border border-border bg-surface p-4">
            <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {record.summary_fields.map((f) => (
                <div key={f.label} className="grid gap-0.5">
                  <dt className="caption text-ink-muted">{f.label}</dt>
                  <dd className="body-sm text-ink">
                    {f.href ? (
                      f.href.startsWith("http") ? (
                        <a
                          href={f.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                        >
                          {f.value}
                          <IconExternalLink size={13} aria-hidden="true" />
                        </a>
                      ) : (
                        <TextLink to={f.href} className="font-semibold">
                          {f.value}
                        </TextLink>
                      )
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            {basisLinks.length > 0 && (
              <div className="grid gap-2 border-t border-border pt-3">
                <p className="caption font-semibold text-brand-navy">原文依据</p>
                <ul className="grid gap-1.5">
                  {basisLinks.map((b) => (
                    <li key={b.url} className="body-sm">
                      <a
                        href={b.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-link hover:underline focus-ring"
                      >
                        {b.label}
                        <IconExternalLink size={13} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 caption text-ink-muted">
              <span>
                来源：{record.source_title}
                {record.source_page ? `（${record.source_page}）` : ""}
              </span>
              {record.source_url && (
                <a
                  href={record.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                >
                  查看原文
                  <IconExternalLink size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
