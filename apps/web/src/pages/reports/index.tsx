import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import {
  IconArrowRight,
  IconChevronDown,
  IconLayoutGrid,
  IconRotate,
  IconSearch,
  IconTable,
} from "@tabler/icons-react";
import {
  detectCatalogAliasCorrection,
  matchesQuery,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type ReportChapterSpec,
} from "@mdes/shared";
import {
  DataTable,
  EmptyState,
  Notice,
  SectionTitle,
  TextLink,
  type DataTableColumn,
} from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { useCatalogList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";
import {
  buildReportSearchHaystack,
  REPORT_INSTITUTE_IMPRINT,
  resolveReportPresentation,
  resolveReportPublishedDate,
  resolveReportTopic,
  resolveReportYear,
  resolveShortChapterTitle,
} from "./report-catalog-meta";
import { ReportHoverPreviewCard } from "./report-hover-preview-card";

type ArchiveViewMode = "table" | "cover";

function ReportMonographCover({
  src,
  alt,
  title,
  loading = "lazy",
}: {
  src: string;
  alt: string;
  title: string;
  loading?: "eager" | "lazy";
}) {
  return (
    <div className="overflow-hidden border border-border-strong bg-banner-bg transition-colors duration-150 group-hover:border-brand-navy">
      <div className="h-44 w-full overflow-hidden bg-surface-sunken">
        <img
          src={src}
          alt={alt}
          width={960}
          height={720}
          loading={loading}
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
      <div className="flex min-h-28 flex-col justify-between gap-4 border-t-2 border-t-brand-sky bg-banner-bg px-3 py-3.5">
        <span className="block truncate body-sm font-bold text-on-banner">{title}</span>
        <span className="block border-t border-banner-border pt-2 caption tracking-tight text-on-banner-muted whitespace-nowrap">
          {REPORT_INSTITUTE_IMPRINT}
        </span>
      </div>
    </div>
  );
}

/**
 * MDES 研究报告目录（/reports）：
 * - 对齐 `/statistics`、`/trade` 与 `/regulation/registrations` 全站通栏色带交替与无卡片部委公报范式；
 * - 顶部焦点发布采用「竖版专著书封 + 正下方阅读入口 + 精炼导语、单行细线指标条与紧凑双栏目录」；
 * - 下方「全部报告」提供专题、年度与关键词即时筛选，以及「表格（三线表含悬停预览）/ 封面（极简专著书架）」双视图切换；
 * - 完整保留旧书签兼容（?tab=policies / guidelines / standards）。
 */
export default function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const explicitTab = searchParams.get("tab") ?? "";
  const rawQuery = searchParams.get("q") ?? "";
  const activeTopic = searchParams.get("topic") ?? "";
  const activeYear = searchParams.get("year") ?? "";
  const rawView = searchParams.get("view") ?? "";
  const activeView: ArchiveViewMode = rawView === "cover" ? "cover" : "table";
  const trimmedQ = rawQuery.trim();
  const [localQuery, setLocalQuery] = useState(rawQuery);
  const isComposingRef = useRef(false);

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalQuery(rawQuery);
    }
  }, [rawQuery]);

  const isRedirectTab = explicitTab === "policies" || explicitTab === "guidelines";
  const isLegacyStandardsBookmark = explicitTab === "standards";

  const allReportsQuery = useCatalogList(
    { kind: "report" },
    !isRedirectTab && !isLegacyStandardsBookmark,
  );
  const sourcesQuery = useCatalogList(
    { kind: "source", q: trimmedQ || undefined },
    !isRedirectTab && isLegacyStandardsBookmark,
  );
  const standardsQuery = useCatalogList(
    { kind: "standard", q: trimmedQ || undefined },
    !isRedirectTab && isLegacyStandardsBookmark,
  );

  const flagshipReports = useMemo<CatalogRecord[]>(() => {
    const sourceItems =
      allReportsQuery.data && allReportsQuery.data.items.length > 0
        ? allReportsQuery.data.items
        : V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "report");
    return sourceItems.filter((record) => record.detail?.featured_in_catalog !== false);
  }, [allReportsQuery.data]);

  const latestIssue = useMemo<CatalogRecord | undefined>(
    () =>
      flagshipReports.find((r) => r.slug === "mdes-2025-medical-device-registration-report") ??
      flagshipReports[0],
    [flagshipReports],
  );

  const topicOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const rep of flagshipReports) {
      seen.add(resolveReportTopic(rep));
    }
    return [
      { value: "", label: "全部专题" },
      ...Array.from(seen).map((topic) => ({ value: topic, label: topic })),
    ];
  }, [flagshipReports]);

  const yearOptions = useMemo(() => {
    const years = new Set<string>();
    for (const rep of flagshipReports) {
      const y = resolveReportYear(rep);
      if (y) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [flagshipReports]);

  const validTopic = topicOptions.some((o) => o.value === activeTopic) ? activeTopic : "";
  const validYear = yearOptions.includes(activeYear) ? activeYear : "";
  const hasFilters = Boolean(validTopic || validYear || trimmedQ);

  const filteredReports = useMemo<CatalogRecord[]>(() => {
    return flagshipReports.filter((rep) => {
      if (validTopic && resolveReportTopic(rep) !== validTopic) return false;
      if (validYear && resolveReportYear(rep) !== validYear) return false;
      if (trimmedQ && !matchesQuery(buildReportSearchHaystack(rep), trimmedQ)) return false;
      return true;
    });
  }, [flagshipReports, validTopic, validYear, trimmedQ]);

  const legacySources = useMemo<CatalogRecord[]>(() => {
    if (sourcesQuery.data) return sourcesQuery.data.items;
    return V2_SEED_CATALOG_RECORDS.filter((r) => {
      if (r.kind !== "source") return false;
      if (!trimmedQ) return true;
      return matchesQuery(
        `${r.id} ${r.code ?? ""} ${r.title} ${r.subtitle} ${r.tags.join(" ")}`,
        trimmedQ,
      );
    });
  }, [sourcesQuery.data, trimmedQ]);

  const legacyStandards = useMemo<CatalogRecord[]>(() => {
    if (standardsQuery.data) return standardsQuery.data.items;
    const allSeedStds = V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "standard");
    if (!trimmedQ) return allSeedStds;
    return allSeedStds.filter((r) =>
      matchesQuery(
        `${r.id} ${r.code ?? ""} ${r.title} ${r.subtitle} ${r.tags.join(" ")} ${(r.legacy_aliases ?? []).join(" ")}`,
        trimmedQ,
      ),
    );
  }, [standardsQuery.data, trimmedQ]);

  const stdAliasCorrection = useMemo(
    () =>
      standardsQuery.data?.alias_correction ??
      detectCatalogAliasCorrection(
        trimmedQ,
        V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "standard"),
      ),
    [standardsQuery.data, trimmedQ],
  );

  // 三线表悬停预览状态机（复刻 `/statistics` 120ms 防误触开启 + 350ms 移出宽限 + Esc/滚动即关）
  const [hovered, setHovered] = useState<{
    record: CatalogRecord;
    left: number;
    top: number;
  } | null>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHoverTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeHoverNow = useCallback(() => {
    cancelHoverTimers();
    setHovered(null);
  }, [cancelHoverTimers]);

  const cancelCloseHover = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleCloseHover = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setHovered(null);
    }, 350);
  }, []);

  const scheduleHover = useCallback(
    (record: CatalogRecord, anchor: HTMLElement, immediate = false) => {
      cancelHoverTimers();
      const computeAndShow = () => {
        if (typeof window === "undefined") return;
        const rect = anchor.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const estW = Math.min(512, vw - 32);
        const estH = 340;
        let left = Math.min(rect.right + 16, vw - estW - 16);
        if (left < rect.left + 120 && vw > estW + 40) {
          left = Math.max(16, vw - estW - 24);
        }
        let top = rect.top - 16;
        if (top + estH > vh - 16) {
          top = Math.max(64, vh - estH - 16);
        }
        if (top < 64) top = 64;
        setHovered({ record, left: Math.round(left), top: Math.round(top) });
      };
      if (immediate) {
        computeAndShow();
      } else {
        openTimerRef.current = setTimeout(() => {
          openTimerRef.current = null;
          computeAndShow();
        }, 120);
      }
    },
    [cancelHoverTimers],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => closeHoverNow();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeHoverNow();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
      cancelHoverTimers();
    };
  }, [cancelHoverTimers, closeHoverNow]);

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  function resetFilters() {
    closeHoverNow();
    setLocalQuery("");
    updateParams({ topic: null, year: null, q: null });
  }

  function switchView(mode: ArchiveViewMode) {
    closeHoverNow();
    updateParams({ view: mode === "table" ? null : mode });
  }

  const sourceColumns = useMemo<DataTableColumn<CatalogRecord>[]>(
    () => [
      { key: "code", title: "来源编号", type: "code", colClassName: "w-40" },
      {
        key: "title",
        title: "官方年报与公报名称",
        primary: true,
        cell: (row) => (
          <div className="grid gap-0.5">
            <TextLink
              to={`/sources?q=${encodeURIComponent(row.code ?? row.slug)}`}
              className="font-semibold text-brand-navy"
            >
              {row.title}
            </TextLink>
            <span className="caption text-ink-muted">{row.subtitle}</span>
          </div>
        ),
      },
      { key: "period", title: "发布期次", type: "code", colClassName: "w-32" },
    ],
    [],
  );

  const standardColumns = useMemo<DataTableColumn<CatalogRecord>[]>(
    () => [
      {
        key: "code",
        title: "标准编号",
        type: "code",
        colClassName: "w-44",
        cell: (row) => (
          <TextLink
            to={`/standards?q=${encodeURIComponent(row.code ?? row.slug)}`}
            className="code font-semibold"
          >
            {row.code ?? row.id}
          </TextLink>
        ),
      },
      {
        key: "title",
        title: "现行标准名称与实施说明",
        primary: true,
        cell: (row) => (
          <div className="grid gap-0.5">
            <span className="font-semibold text-ink">{row.title}</span>
            <span className="caption text-ink-muted">{row.subtitle}</span>
          </div>
        ),
      },
      {
        key: "subkind",
        title: "标准性质",
        colClassName: "w-40",
        cell: (row) => <span className="text-ink-muted">{row.subkind ?? "技术标准"}</span>,
      },
    ],
    [],
  );

  if (explicitTab === "policies") {
    const next = new URLSearchParams();
    for (const [key, value] of searchParams.entries()) {
      if (key === "tab") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      next.append(key, normalized);
    }
    const qs = next.toString();
    return <Navigate to={qs ? `/policies?${qs}` : "/policies"} replace />;
  }
  if (explicitTab === "guidelines") {
    const next = new URLSearchParams();
    next.set("tab", "guideline");
    for (const [key, value] of searchParams.entries()) {
      if (key === "tab" || key === "subkind") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      next.append(key, normalized);
    }
    return <Navigate to={`/regulation/registrations?${next.toString()}`} replace />;
  }

  // 旧书签 /reports?tab=standards 专用分流与双库索引视图
  if (isLegacyStandardsBookmark) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
        <PageHead
          title="官方年报与技术标准资料查询入口"
          breadcrumbs={[
            { label: "产业总览", href: "/" },
            { label: "研究报告", href: "/reports" },
            { label: "官方年报与技术标准入口" },
          ]}
          link={{ label: "← 返回研究报告目录", to: "/reports" }}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-between gap-3 border border-border border-t-2 border-t-brand-navy bg-surface p-5">
            <div className="grid gap-1">
              <h2 className="title-sub text-ink">官方年报</h2>
              <p className="body-sm text-ink-muted">
                收录国家药监局《医疗器械注册工作报告》、工信部运行公报及上市公司年度报告原文。
              </p>
            </div>
            <Button asChild variant="primary" className="w-fit">
              <Link to={`/sources${trimmedQ ? `?q=${encodeURIComponent(trimmedQ)}` : ""}`}>
                进入官方年报库
                <IconArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <div className="grid content-between gap-3 border border-border border-t-2 border-t-brand-navy bg-surface p-5">
            <div className="grid gap-1">
              <h2 className="title-sub text-ink">技术标准</h2>
              <p className="body-sm text-ink-muted">
                按标准编号核查现行有效强制性国标与行标、实施日期、替代关系及全国标准平台登记页。
              </p>
            </div>
            <Button asChild variant="primary" className="w-fit">
              <Link to={`/standards${trimmedQ ? `?q=${encodeURIComponent(trimmedQ)}` : ""}`}>
                进入技术标准库
                <IconArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid w-72 gap-1">
            <label htmlFor="reports-local-filter" className="label text-ink-muted">
              筛选年报或标准编号
            </label>
            <input
              id="reports-local-filter"
              type="search"
              value={localQuery}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = e.currentTarget.value;
                setLocalQuery(val);
                updateParams({ q: val || null });
              }}
              onChange={(e) => {
                const val = e.target.value;
                setLocalQuery(val);
                if (!isComposingRef.current) {
                  updateParams({ q: val || null });
                }
              }}
              placeholder="如 YY 9706.233-2021、注册工作报告…"
              className={cn(controlClass, "h-10")}
            />
          </div>
        </div>

        {stdAliasCorrection && (
          <Notice
            tone="warning"
            title={`标准编号纠偏提示：现行有效版次为 ${stdAliasCorrection.canonical_code}`}
          >
            {stdAliasCorrection.explanation}{" "}
            <TextLink
              to={`/standards?q=${encodeURIComponent(stdAliasCorrection.canonical_code)}`}
              inline
            >
              打开 {stdAliasCorrection.canonical_code} 标准详情
            </TextLink>
          </Notice>
        )}

        <section aria-labelledby="legacy-sources-heading" className="grid gap-3">
          <SectionTitle level={2} as="h2">
            <span id="legacy-sources-heading">官方年报与正式来源索引</span>
          </SectionTitle>
          <DataTable
            caption="官方年报与正式来源目录"
            columns={sourceColumns}
            data={legacySources}
            getRowId={(r) => r.id}
          />
        </section>

        <section
          aria-labelledby="legacy-standards-heading"
          className="grid gap-3 border-t border-border pt-6"
        >
          <SectionTitle level={2} as="h2">
            <span id="legacy-standards-heading">技术标准现行版次索引</span>
          </SectionTitle>
          <DataTable
            caption="医疗器械技术标准目录"
            columns={standardColumns}
            data={legacyStandards}
            getRowId={(r) => r.id}
          />
        </section>
      </div>
    );
  }

  const latestChapters: ReportChapterSpec[] = Array.isArray(latestIssue?.detail?.chapters)
    ? (latestIssue.detail.chapters as ReportChapterSpec[])
    : [];
  const latestPresentation = latestIssue ? resolveReportPresentation(latestIssue) : null;

  return (
    <div className="bg-surface">
      {/* 白底单行刊头：对齐 /statistics 与 /trade 极简部委范式 */}
      <section className="bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-6 md:px-8">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h1 className="title-page-compact text-ink">研究报告</h1>
            <p className="body text-ink-muted md:border-l md:border-border-strong md:pl-3.5">
              依托平台核验数据与专题调研编制的医疗器械产业深度研究报告
            </p>
          </div>
        </div>
      </section>

      {/* 白底通栏旗舰专著展台：零卡片外框、顶 2px 深蓝线、左专著封面+直达入口、右精炼导语+单行指标+紧凑双栏目录 */}
      {latestIssue && latestPresentation && (
        <section aria-labelledby="latest-issue-heading" className="bg-surface">
          <div className="mx-auto w-full max-w-content px-4 pb-8 md:px-8">
            <div className="grid gap-8 border-t-2 border-t-brand-navy pt-6 md:grid-cols-12 md:items-start">
              <div className="flex flex-col gap-3 md:col-span-3">
                <Link
                  to={`/reports/${encodeURIComponent(latestIssue.slug)}`}
                  aria-label={`阅读 ${latestIssue.title}`}
                  className="group block focus-ring"
                >
                  <ReportMonographCover
                    src={latestPresentation.coverSrc}
                    alt={latestPresentation.coverAlt}
                    title={latestIssue.title}
                    loading="eager"
                  />
                </Link>
                <TextLink
                  to={`/reports/${encodeURIComponent(latestIssue.slug)}`}
                  className="inline-flex w-fit items-center gap-1 body-sm font-semibold"
                >
                  阅读完整报告 →
                </TextLink>
              </div>

              <div className="grid content-start gap-4 md:col-span-9">
                <h2 id="latest-issue-heading" className="title-page-compact text-ink">
                  <Link
                    to={`/reports/${encodeURIComponent(latestIssue.slug)}`}
                    className="transition-colors duration-150 hover:text-brand-navy hover:underline focus-ring"
                  >
                    {latestIssue.title}
                  </Link>
                </h2>

                <p className="body leading-7 text-ink-muted">{latestPresentation.briefSummary}</p>

                {latestPresentation.highlights.length > 0 && (
                  <dl
                    aria-label="主要数据概览"
                    className="flex flex-wrap items-baseline gap-x-5 gap-y-2 border-y border-border py-2.5 body-sm text-ink-muted"
                  >
                    {latestPresentation.highlights.map((metric, idx) => (
                      <div
                        key={metric.label}
                        className={cn(
                          "inline-flex items-baseline gap-1.5",
                          idx > 0 && "sm:border-l sm:border-border sm:pl-5",
                        )}
                      >
                        <dt>{metric.label}</dt>
                        <dd className="body font-bold text-brand-navy tabular-nums">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {latestChapters.length > 0 && (
                  <nav aria-label="本期章节目录" className="grid gap-1">
                    <ol className="grid gap-x-8 sm:grid-cols-2">
                      {latestChapters.map((ch, idx) => (
                        <li key={ch.chapter_no}>
                          <Link
                            to={`/reports/${encodeURIComponent(latestIssue.slug)}?ch=${idx + 1}#ch-${idx + 1}`}
                            title={`${ch.chapter_no} · ${ch.title}`}
                            className="group flex items-baseline gap-3 border-b border-border px-1 py-1.5 body-sm transition-colors duration-150 hover:bg-info-bg focus-ring"
                          >
                            <span className="shrink-0 caption font-semibold text-brand-navy tabular-nums">
                              {ch.chapter_no}
                            </span>
                            <span className="truncate font-medium text-ink transition-colors duration-150 group-hover:text-brand-navy">
                              {resolveShortChapterTitle(latestIssue, ch)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </nav>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 浅灰通栏筛选与视图切换带：100% 对齐 /statistics L1 控件规范 */}
      <section aria-label="报告筛选" className="border-t border-border bg-surface-sunken">
        <div className="mx-auto w-full max-w-content px-4 py-3.5 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按所属领域筛选">
              {topicOptions.map((opt) => {
                const active = validTopic === opt.value;
                return (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateParams({ topic: opt.value || null })}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm font-semibold transition-colors duration-150 focus-ring",
                      active
                        ? "border-brand-navy bg-brand-navy text-on-brand"
                        : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {yearOptions.length > 0 && (
                <div className="relative">
                  <label htmlFor="reports-year-filter" className="sr-only">
                    按报告年度筛选
                  </label>
                  <select
                    id="reports-year-filter"
                    value={validYear}
                    onChange={(e) => updateParams({ year: e.target.value || null })}
                    className={cn(
                      controlClass,
                      "h-8 w-auto cursor-pointer appearance-none rounded-sm pr-8 pl-3 body-sm tabular-nums",
                    )}
                  >
                    <option value="">全部年度</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y} 年度
                      </option>
                    ))}
                  </select>
                  <IconChevronDown
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-muted"
                  />
                </div>
              )}

              <label className="relative">
                <span className="sr-only">检索报告名称、领域或章节关键词</span>
                <IconSearch
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-muted"
                />
                <input
                  type="search"
                  value={localQuery}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingRef.current = false;
                    const val = e.currentTarget.value;
                    setLocalQuery(val);
                    updateParams({ q: val || null });
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLocalQuery(val);
                    if (!isComposingRef.current) {
                      updateParams({ q: val || null });
                    }
                  }}
                  placeholder="检索报告名称或章节…"
                  className={cn(controlClass, "h-8 w-52 rounded-sm pl-8 body-sm")}
                />
              </label>

              {hasFilters && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resetFilters}
                  className="h-8 rounded-sm"
                >
                  <IconRotate size={14} aria-hidden="true" />
                  重置
                </Button>
              )}

              <span className="px-1 caption text-ink-muted tabular-nums">
                共 {filteredReports.length} 期
              </span>

              <div
                role="group"
                aria-label="报告列表展示方式"
                className="inline-flex h-8 overflow-hidden rounded-sm border border-border-strong bg-surface"
              >
                <button
                  type="button"
                  aria-pressed={activeView === "table"}
                  onClick={() => switchView("table")}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center gap-1.5 px-2.5 body-sm font-semibold transition-colors duration-150 focus-ring-inset",
                    activeView === "table"
                      ? "bg-brand-navy text-on-brand"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  <IconTable size={14} aria-hidden="true" />
                  <span>表格</span>
                </button>
                <button
                  type="button"
                  aria-pressed={activeView === "cover"}
                  onClick={() => switchView("cover")}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center gap-1.5 border-l border-border-strong px-2.5 body-sm font-semibold transition-colors duration-150 focus-ring-inset",
                    activeView === "cover"
                      ? "bg-brand-navy text-on-brand"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  <IconLayoutGrid size={14} aria-hidden="true" />
                  <span>封面</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 白底通栏「全部报告」：默认 `/statistics` 同款三线表（含悬停预览），可切换极简专著封面书架 */}
      <section
        id="fig-reports-briefings"
        aria-labelledby="reports-archive-heading"
        className="border-t border-border bg-surface"
      >
        <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-6 md:px-8">
          <h2 id="reports-archive-heading" className="sr-only">
            全部报告
          </h2>

          {filteredReports.length === 0 ? (
            <EmptyState
              title="未找到匹配的研究报告"
              description="请尝试放宽关键词或切换所属领域与报告年度筛选条件。"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resetFilters}
                  className="h-8 rounded-sm"
                >
                  清除全部筛选
                </Button>
              }
            />
          ) : activeView === "table" ? (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full border-collapse border-t-2 border-t-brand-navy border-b border-border-strong body-sm">
                <caption className="sr-only">研究报告目录（共 {filteredReports.length} 期）</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-sunken caption font-bold text-brand-navy">
                    <th scope="col" className="px-3 py-2.5 text-left">
                      报告名称
                    </th>
                    <th scope="col" className="w-28 px-3 py-2.5 text-left whitespace-nowrap">
                      所属领域
                    </th>
                    <th scope="col" className="w-44 px-3 py-2.5 text-right whitespace-nowrap">
                      主要数据
                    </th>
                    <th scope="col" className="w-24 px-3 py-2.5 text-right whitespace-nowrap">
                      章节
                    </th>
                    <th scope="col" className="w-32 px-3 py-2.5 text-right whitespace-nowrap">
                      发布日期
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredReports.map((rep) => {
                    const presentation = resolveReportPresentation(rep);
                    const publishedDate = resolveReportPublishedDate(rep);
                    const chapters = Array.isArray(rep.detail?.chapters)
                      ? (rep.detail.chapters as ReportChapterSpec[])
                      : [];
                    const isPreviewing = hovered?.record.id === rep.id;

                    return (
                      <tr
                        key={rep.id}
                        data-testid={`report-row-${rep.id}`}
                        className={cn(
                          "transition-colors duration-150 hover:bg-info-bg",
                          isPreviewing && "bg-info-bg",
                        )}
                      >
                        <td className="px-3 py-3.5 align-middle">
                          <Link
                            to={`/reports/${encodeURIComponent(rep.slug)}`}
                            onMouseEnter={(e) => scheduleHover(rep, e.currentTarget)}
                            onMouseLeave={scheduleCloseHover}
                            onFocus={(e) => scheduleHover(rep, e.currentTarget, true)}
                            onBlur={scheduleCloseHover}
                            onClick={closeHoverNow}
                            className="inline-block body font-semibold text-ink transition-colors hover:text-brand-navy hover:underline focus-ring"
                          >
                            {rep.title}
                          </Link>
                        </td>
                        <td className="px-3 py-3.5 align-middle body-sm text-link whitespace-nowrap">
                          {presentation.topic}
                        </td>
                        <td className="px-3 py-3.5 text-right align-middle body-sm font-bold text-brand-navy tabular-nums whitespace-nowrap">
                          {presentation.primaryMetric}
                        </td>
                        <td className="px-3 py-3.5 text-right align-middle body-sm text-ink-muted tabular-nums whitespace-nowrap">
                          {chapters.length} 章
                        </td>
                        <td className="px-3 py-3.5 text-right align-middle body-sm text-ink-muted tabular-nums whitespace-nowrap">
                          {publishedDate}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <ul className="grid gap-8 border-t-2 border-t-brand-navy pt-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {filteredReports.map((rep) => {
                const presentation = resolveReportPresentation(rep);
                const publishedDate = resolveReportPublishedDate(rep);
                return (
                  <li key={rep.id}>
                    <Link
                      to={`/reports/${encodeURIComponent(rep.slug)}`}
                      className="group block focus-ring"
                    >
                      <ReportMonographCover
                        src={presentation.coverSrc}
                        alt={presentation.coverAlt}
                        title={rep.title}
                      />
                      <div className="mt-3 grid gap-1">
                        <span className="body font-semibold text-ink transition-colors duration-150 group-hover:text-brand-navy group-hover:underline">
                          {rep.title}
                        </span>
                        <span className="caption text-ink-muted tabular-nums">
                          {presentation.topic} · {publishedDate}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* 三线表悬停预览浮窗 */}
      {hovered && activeView === "table" && (
        <ReportHoverPreviewCard
          record={hovered.record}
          position={{ left: hovered.left, top: hovered.top }}
          onMouseEnter={cancelCloseHover}
          onMouseLeave={scheduleCloseHover}
          onClose={closeHoverNow}
        />
      )}
    </div>
  );
}
