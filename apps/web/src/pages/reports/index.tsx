import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { IconArrowRight, IconChevronDown, IconRotate, IconSearch } from "@tabler/icons-react";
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
  Tag,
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
  resolveReportPresentation,
  resolveReportTopic,
  resolveReportYear,
  resolveShortChapterTitle,
} from "./report-catalog-meta";

/**
 * MDES 旗舰研究报告出版物目录（/reports）：
 * - 首屏采用「写实封面 + 精炼导语与核心指标」5:7 画册式分栏，底部独立承接精简「本期章节」快速直达条；
 * - 全部报告提供专题领域、报告年度与关键词三维即时筛选，并以双列带封面出版物卡片呈现；
 * - 完整保留旧书签兼容（?tab=policies / guidelines / standards）。
 */
export default function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const explicitTab = searchParams.get("tab") ?? "";
  const rawQuery = searchParams.get("q") ?? "";
  const activeTopic = searchParams.get("topic") ?? "";
  const activeYear = searchParams.get("year") ?? "";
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
    const counts = new Map<string, number>();
    for (const rep of flagshipReports) {
      const topic = resolveReportTopic(rep);
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
    return [
      { value: "", label: "全部专题", count: flagshipReports.length },
      ...Array.from(counts.entries()).map(([topic, count]) => ({
        value: topic,
        label: topic,
        count,
      })),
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
      return matchesQuery(`${r.id} ${r.code ?? ""} ${r.title} ${r.subtitle} ${r.tags.join(" ")}`, trimmedQ);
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

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  function resetFilters() {
    setLocalQuery("");
    updateParams({ topic: null, year: null, q: null });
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
            <TextLink to={`/sources?q=${encodeURIComponent(row.code ?? row.slug)}`} className="font-semibold text-brand-navy">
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
          <TextLink to={`/standards?q=${encodeURIComponent(row.code ?? row.slug)}`} className="code font-semibold">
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
          <Notice tone="warning" title={`标准编号纠偏提示：现行有效版次为 ${stdAliasCorrection.canonical_code}`}>
            {stdAliasCorrection.explanation}{" "}
            <TextLink to={`/standards?q=${encodeURIComponent(stdAliasCorrection.canonical_code)}`} inline>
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

        <section aria-labelledby="legacy-standards-heading" className="grid gap-3 border-t border-border pt-6">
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
    <div className="mx-auto grid w-full max-w-content gap-10 px-4 py-8 md:px-8 md:py-10">
      <PageHead title="研究报告" />

      {/* 首屏旗舰发布：左侧写实封面 + 右侧精炼导语与核心指标；底部独立承接精简章节直达条 */}
      {latestIssue && latestPresentation && (
        <section
          aria-labelledby="latest-issue-heading"
          className="border border-border border-t-2 border-t-brand-navy bg-surface"
        >
          <div className="grid lg:grid-cols-12">
            <Link
              to={`/reports/${encodeURIComponent(latestIssue.slug)}`}
              aria-label={`阅读 ${latestIssue.title}`}
              className="block overflow-hidden border-b border-border bg-surface-sunken focus-ring lg:col-span-5 lg:border-r lg:border-b-0"
            >
              <img
                src={latestPresentation.coverSrc}
                alt={latestPresentation.coverAlt}
                width={960}
                height={720}
                loading="eager"
                decoding="async"
                className="h-60 w-full object-cover sm:h-72 lg:h-full"
              />
            </Link>

            <div className="flex flex-col justify-between gap-6 p-6 md:p-8 lg:col-span-7">
              <div className="grid gap-4">
                <Tag size="sm" tone="info" className="w-fit">
                  最新一期
                </Tag>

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
                    aria-label="核心数据概览"
                    className="grid grid-cols-3 gap-4 border-y border-border py-4"
                  >
                    {latestPresentation.highlights.map((metric) => (
                      <div key={metric.label} className="grid gap-1">
                        <dt className="caption text-ink-muted">{metric.label}</dt>
                        <dd className="title-sub text-brand-navy tabular-nums">{metric.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button asChild variant="primary">
                  <Link to={`/reports/${encodeURIComponent(latestIssue.slug)}`}>
                    阅读完整报告
                    <IconArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>

          {latestChapters.length > 0 && (
            <div className="grid gap-3 border-t border-border bg-surface-sunken px-6 py-4 md:px-8">
              <p className="label text-ink-muted">本期章节</p>
              <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {latestChapters.map((ch, idx) => (
                  <li key={ch.chapter_no}>
                    <Link
                      to={`/reports/${encodeURIComponent(latestIssue.slug)}?ch=${idx + 1}#ch-${idx + 1}`}
                      title={`${ch.chapter_no} · ${ch.title}`}
                      className="group flex h-full flex-col justify-between gap-1 border border-border bg-surface px-3 py-2.5 transition-colors duration-150 hover:border-brand-navy focus-ring"
                    >
                      <span className="caption font-semibold text-brand-navy">{ch.chapter_no}</span>
                      <span className="body-sm font-semibold text-ink transition-colors duration-150 group-hover:text-brand-navy">
                        {resolveShortChapterTitle(latestIssue, ch)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {/* 全部报告目录：专题领域 × 报告年度 × 关键词即时筛选 + 双列带封面出版物卡片 */}
      <section id="fig-reports-briefings" aria-labelledby="reports-archive-heading" className="grid gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <SectionTitle level={2} as="h2">
              <span id="reports-archive-heading">全部报告</span>
            </SectionTitle>
            <span className="caption text-ink-muted tabular-nums">
              {hasFilters
                ? `命中 ${filteredReports.length} / 共 ${flagshipReports.length} 期`
                : `共 ${flagshipReports.length} 期`}
            </span>
          </div>
        </div>

        {/* 单行浅灰筛选带：对齐 /statistics 视觉语法 */}
        <div
          role="search"
          aria-label="报告筛选"
          className="flex flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-sunken px-4 py-3"
        >
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按专题领域筛选">
            {topicOptions.map((opt) => {
              const active = validTopic === opt.value;
              return (
                <button
                  key={opt.value || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateParams({ topic: opt.value || null })}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border px-3 body-sm font-semibold transition-colors duration-150 focus-ring",
                    active
                      ? "border-brand-navy bg-brand-navy text-on-brand"
                      : "border-border-strong bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                  )}
                >
                  <span>{opt.label}</span>
                  <span
                    className={cn(
                      "caption tabular-nums",
                      active ? "text-on-brand/80" : "text-ink-muted",
                    )}
                  >
                    {opt.count}
                  </span>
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
                    "h-8 w-auto cursor-pointer appearance-none pr-8 pl-3 body-sm tabular-nums",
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
              <span className="sr-only">搜索报告标题、专题或章节关键词</span>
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
                placeholder="搜索标题、关键词或章节…"
                className={cn(controlClass, "h-8 w-56 pl-8 body-sm")}
              />
            </label>

            {hasFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <IconRotate size={14} aria-hidden="true" />
                重置
              </Button>
            )}
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <EmptyState
            title="未找到匹配的研究报告"
            description="可切换专题领域、报告年度或清空关键词后重试。"
            action={
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                清除全部筛选
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-6 md:grid-cols-2">
            {filteredReports.map((rep) => {
              const rd = rep.detail ?? {};
              const presentation = resolveReportPresentation(rep);
              const year = resolveReportYear(rep);
              const chapters = Array.isArray(rd.chapters) ? (rd.chapters as ReportChapterSpec[]) : [];

              return (
                <li key={rep.id}>
                  <article className="flex h-full flex-col border border-border bg-surface transition-colors duration-150 hover:border-brand-navy">
                    <Link
                      to={`/reports/${encodeURIComponent(rep.slug)}`}
                      aria-label={`阅读 ${rep.title}`}
                      className="block overflow-hidden border-b border-border bg-surface-sunken focus-ring"
                    >
                      <img
                        src={presentation.coverSrc}
                        alt={presentation.coverAlt}
                        width={960}
                        height={720}
                        loading="lazy"
                        decoding="async"
                        className="h-48 w-full object-cover"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="grid gap-2">
                        <div className="flex items-center gap-2 caption text-ink-muted tabular-nums">
                          <Tag size="sm" tone="neutral">
                            {presentation.topic}
                          </Tag>
                          {year && <span>{year} 年</span>}
                        </div>

                        <h3 className="title-sub text-ink">
                          <Link
                            to={`/reports/${encodeURIComponent(rep.slug)}`}
                            className="transition-colors duration-150 hover:text-brand-navy hover:underline focus-ring"
                          >
                            {rep.title}
                          </Link>
                        </h3>

                        <p className="line-clamp-2 body-sm text-ink-muted">
                          {presentation.briefSummary}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                        <span className="caption text-ink-muted tabular-nums">共 {chapters.length} 章</span>
                        <TextLink to={`/reports/${encodeURIComponent(rep.slug)}`} className="body-sm font-semibold">
                          阅读完整报告 →
                        </TextLink>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
