import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigationType, useParams, useSearchParams } from "react-router";
import { IconCheck, IconCopy, IconExternalLink, IconRefresh } from "@tabler/icons-react";
import type {
  CatalogRecord,
  ReportChapterSpec,
  ReportCitationRef,
} from "@mdes/shared";
import {
  Breadcrumbs,
  EmptyState,
  Notice,
  SectionTitle,
} from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { StatisticFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, describeError, useCatalogDetail, useStatisticDetail } from "@/lib/api";
import {
  BriefingRenderer,
  MatrixTableRenderer,
  SpecificationRenderer,
} from "@/pages/statistic-detail/output-renderers";

const LEGACY_REPORT_SLUG_MAP: Record<string, string> = {
  "rep-brf-01": "mdes-2026q3-high-end-imaging-report",
  "rep-brf-02": "mdes-2026q2-customs-supply-chain-briefing",
};

/** 记录已完成首次章节锚点定位的 history location.key，避免浏览器返回（POP）覆盖 ScrollRestoration 阅读位置 */
const handledAnchorLocations = new Set<string>();

const HASH_DERIVED_VERSION_RE = /(?:\.[0-9a-f]{8}\.r\d+|-r\.[0-9a-f]{8})$/i;

function resolveDataSourcesSummary(slug: string): string {
  if (slug === "mdes-2025-medical-device-registration-report") {
    return "国家药品监督管理局历年《医疗器械注册工作报告》、医疗器械技术审评中心公开审评信息、各省级药监部门公开统计及证券研究机构行业深度报告";
  }
  if (slug === "mdes-2025-medical-device-trade-report") {
    return "中国海关总署货物报关公开统计数据（平台 164 项 8 位核心税号口径）、中国医药保健品进出口商会行业分析文献、相关部委公开经贸政策及证券研究机构行业深度报告";
  }
  if (slug === "mdes-topic-equipment-renewal-policy") {
    return "国务院、国家发展改革委、财政部、工业和信息化部、国家卫生健康委、国家药品监督管理局及中国海关总署公开发布的政策与统计资料";
  }
  return "中国海关总署、国家药品监督管理局、医疗器械技术审评中心及上市公司公开发布的年度报告";
}

const ABSTRACT_METRIC_RE =
  /(\d+(?:\.\d+)?\s*(?:亿美元|百万美元|万元|亿元|家|项|个|款)|[+-]?\d+(?:\.\d+)?%)/g;

/**
 * 将摘要正文中的关键数字按语义分类做行内加粗与分色突出（无冗余卡片/边框）：
 * - 规模与主体数量（亿美元/家/项/个等）：深蓝加粗；
 * - 增速与研发强度（增长/下降/同比/研发上下文的百分比）：明蓝加粗；
 * - 结构占比与集中度（占比/CR3/超过等百分比）：琥珀棕加粗。
 */
function renderAbstractWithHighlightedNumbers(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  ABSTRACT_METRIC_RE.lastIndex = 0;

  while ((match = ABSTRACT_METRIC_RE.exec(text)) !== null) {
    const token = match[0];
    const idx = match.index;
    if (idx > lastIndex) {
      parts.push(text.slice(lastIndex, idx));
    }

    let cls = "font-semibold text-brand-navy tabular-nums";
    if (token.endsWith("%")) {
      const lookbehind = text.slice(Math.max(0, idx - 16), idx);
      const isGrowthOrRd = /(?:增长|下降|同比|研发|投入|回落|恢复|增速)/.test(lookbehind);
      cls = isGrowthOrRd
        ? "font-semibold text-link tabular-nums"
        : "font-semibold text-warning tabular-nums";
    }

    parts.push(
      <strong key={`${idx}-${token}`} className={cls}>
        {token}
      </strong>,
    );
    lastIndex = idx + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : text;
}

function scrollToElement(elementId: string) {
  if (typeof document === "undefined") return;
  const target = document.getElementById(elementId);
  if (!target) return;
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
}

type ReportBibliography = {
  references: ReportCitationRef[];
  resolveRefId: (chapterIndex: number, rawId: string) => string;
};

/**
 * 冲突安全的参考文献汇总器：按 href 去重，若不同章节出现同编号但不同链接的引文，自动分配确定性顺延编号。
 */
function buildReportBibliography(chapters: readonly ReportChapterSpec[]): ReportBibliography {
  const byHref = new Map<string, ReportCitationRef>();
  const usedIds = new Set<string>();
  const chapterMap = new Map<string, string>();
  let nextAutoId = 1;

  const allocId = (preferred?: string): string => {
    if (preferred && !usedIds.has(preferred)) {
      usedIds.add(preferred);
      return preferred;
    }
    while (usedIds.has(String(nextAutoId))) {
      nextAutoId += 1;
    }
    const id = String(nextAutoId);
    usedIds.add(id);
    nextAutoId += 1;
    return id;
  };

  chapters.forEach((ch, chIdx) => {
    if (ch.citations && ch.citations.length > 0) {
      for (const cit of ch.citations) {
        const existing = byHref.get(cit.href);
        if (existing) {
          chapterMap.set(`${chIdx}:${cit.id}`, existing.id);
        } else {
          const assignedId = allocId(cit.id);
          const entry: ReportCitationRef = { ...cit, id: assignedId };
          byHref.set(cit.href, entry);
          chapterMap.set(`${chIdx}:${cit.id}`, assignedId);
        }
      }
    }
  });

  chapters.forEach((ch) => {
    for (const ref of ch.source_refs) {
      if (byHref.has(ref.href)) continue;
      const assignedId = allocId();
      byHref.set(ref.href, {
        id: assignedId,
        label: ref.label,
        href: ref.href,
        kind: ref.href.startsWith("http") ? "official" : "platform",
      });
    }
  });

  const references = Array.from(byHref.values()).sort((a, b) => Number(a.id) - Number(b.id));
  const resolveRefId = (chapterIndex: number, rawId: string) =>
    chapterMap.get(`${chapterIndex}:${rawId}`) ?? rawId;

  return { references, resolveRefId };
}

function renderParagraphWithCitations(
  paragraph: string,
  chapterIndex: number,
  resolveRefId: (chapterIndex: number, rawId: string) => string,
): ReactNode {
  const tokens = paragraph.split(/(\[\d+\])/g);
  if (tokens.length === 1) return paragraph;
  return tokens.map((token, idx) => {
    const match = /^\[(\d+)\]$/.exec(token);
    if (!match) return token;
    const resolvedId = resolveRefId(chapterIndex, match[1]!);
    return (
      <button
        key={`${idx}-${resolvedId}`}
        type="button"
        onClick={() => scrollToElement(`ref-${resolvedId}`)}
        aria-label={`跳转至参考文献 [${resolvedId}]`}
        className="ml-0.5 inline cursor-pointer align-super caption font-semibold text-link hover:underline focus-ring"
      >
        [{resolvedId}]
      </button>
    );
  });
}

function ReportPinnedStatisticBlock({
  statisticId,
  pinnedVersion,
  figureNo,
  caption,
  figureIndex,
}: {
  statisticId: string;
  pinnedVersion: string;
  figureNo?: string;
  caption?: string;
  figureIndex: number;
}) {
  const isLiveLatest = pinnedVersion === "latest";
  const detailQuery = useStatisticDetail(statisticId, isLiveLatest ? undefined : pinnedVersion);
  const targetHref = isLiveLatest
    ? `/statistics/${encodeURIComponent(statisticId)}`
    : `/statistics/${encodeURIComponent(statisticId)}?v=${encodeURIComponent(pinnedVersion)}`;

  if (detailQuery.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label={
          isLiveLatest
            ? `正在加载实时联动统计快照 ${statisticId}`
            : `正在加载锁定统计快照 ${statisticId}@v${pinnedVersion}`
        }
        className="grid gap-3 border border-border bg-surface p-4"
      >
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (
    detailQuery.isError &&
    isLiveLatest &&
    detailQuery.error instanceof ApiError &&
    detailQuery.error.status === 404
  ) {
    return (
      <Notice
        tone="info"
        title="当前环境尚未发布最新实时统计快照"
        action={
          <Button asChild variant="ghost" size="sm">
            <Link to="/statistics" target="_blank" rel="noopener noreferrer">
              前往统计成果库查看
            </Link>
          </Button>
        }
      >
        本图卡与平台实时监测数据联动，待导入并发布最新当期数据后自动呈现。
      </Notice>
    );
  }

  const statistic = detailQuery.data?.statistic;
  const idMatches = Boolean(
    statistic && (statistic.statistic_id === statisticId || statistic.slug === statisticId),
  );
  if (
    detailQuery.isError ||
    !statistic ||
    !idMatches ||
    (!isLiveLatest && statistic.version !== pinnedVersion)
  ) {
    const errText = detailQuery.isError
      ? describeError(detailQuery.error)
      : statistic && !idMatches
        ? `服务端返回统计标识 ${statistic.statistic_id} 与目标 ${statisticId} 不一致，已拒绝渲染。`
        : statistic && !isLiveLatest && statistic.version !== pinnedVersion
          ? `服务端返回版本 v${statistic.version} 与出版锁定版本 v${pinnedVersion} 不一致，已拒绝渲染以防数据漂移。`
          : isLiveLatest
            ? `未找到目标实时统计 ${statisticId}。`
            : `未找到目标锁定版本 v${pinnedVersion}。`;
    return (
      <Notice
        tone="danger"
        title={
          isLiveLatest
            ? `无法加载实时联动统计快照 ${statisticId}`
            : `缺少或无法核验锁定的统计版本快照 ${statisticId}@v${pinnedVersion}`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void detailQuery.refetch()}>
              <IconRefresh size={14} aria-hidden="true" />
              重试读取
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to={targetHref} target="_blank" rel="noopener noreferrer">
                前往统计详情核查
              </Link>
            </Button>
          </div>
        }
      >
        {isLiveLatest
          ? `当前实时统计数据暂时不可用。原因：${errText}`
          : `为确保出版物数据不随后续修订漂移，在锁定快照加载失败或版本缺失时禁用本地未锁版种子回退。原因：${errText}`}
      </Notice>
    );
  }

  const isHistorical = detailQuery.data?.is_historical_version ?? false;
  const latestVersion = detailQuery.data?.latest_version ?? statistic.version;
  const hasNewerRevision = !isLiveLatest && (isHistorical || latestVersion !== statistic.version);
  const isHashDerivedLatest = HASH_DERIVED_VERSION_RE.test(latestVersion);
  const showNewerNotice = hasNewerRevision && !isHashDerivedLatest;
  const figureTitle = caption || statistic.title;
  const figureDomId = `fig-report-${figureIndex}-${statisticId.toLowerCase()}`;
  const firstSource = statistic.sources[0];

  const renderStructuredFigure = (content: ReactNode, detailLabel: string) => (
    <div
      id={figureDomId}
      data-statistic-id={statistic.statistic_id}
      className="grid gap-5 border border-border border-t-2 border-t-brand-navy bg-surface p-4 md:p-5"
    >
      {content}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3 caption text-ink-muted">
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-ink">数据来源：</span>
          {firstSource ? (
            <span>
              {firstSource.organization}《{firstSource.document_title}》
              {firstSource.page_or_section ? `（${firstSource.page_or_section}）` : ""}
            </span>
          ) : (
            <span>MDES 医疗器械产业数据平台</span>
          )}
        </div>
        <Link
          to={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 caption font-semibold text-link hover:underline focus-ring"
        >
          {detailLabel} →
        </Link>
      </div>
    </div>
  );

  let figureBody: ReactNode;
  if (statistic.output_form === "specification" && statistic.artifact_payload?.kind === "specification") {
    figureBody = renderStructuredFigure(
      <SpecificationRenderer statistic={statistic} openLinksInNewTab />,
      "查看完整规格与出处",
    );
  } else if (statistic.output_form === "briefing" && statistic.artifact_payload?.kind === "briefing") {
    figureBody = renderStructuredFigure(
      <BriefingRenderer statistic={statistic} openLinksInNewTab />,
      "查看完整月度简报",
    );
  } else if (statistic.output_form === "matrix_table" && statistic.artifact_payload?.kind === "matrix_table") {
    figureBody = renderStructuredFigure(
      <MatrixTableRenderer statistic={statistic} openLinksInNewTab />,
      "查看完整统计报表",
    );
  } else {
    figureBody = (
      <StatisticFigure
        id={figureDomId}
        variant="embedded"
        eyebrow={figureNo ? `${figureNo} · ${figureTitle}` : figureTitle}
        statistic={statistic}
        titleHref={targetHref}
        compareLatestHref={showNewerNotice ? `/statistics/${encodeURIComponent(statisticId)}` : undefined}
        compareLatestLabel="对照最新版"
        openLinksInNewTab
        height={288}
      />
    );
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline gap-2">
        {figureNo && <span className="label text-brand-navy tabular-nums">{figureNo}</span>}
        <span className="body-sm font-semibold text-ink">{figureTitle}</span>
      </div>
      {figureBody}
    </div>
  );
}

/**
 * MDES 研究出版物详情阅读页（/reports/:slug）：
 * - 采用智库年度专题双栏排版：左侧 3 列粘性目录与出版溯源说明，右侧 9 列舒适正文阅读栏；
 * - 支持分段长文、HashRouter 安全的文内上标引文按钮 [1][2]、按 output_form 原生分流多形态统计成果与完整参考文献清单。
 */
export default function ReportDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigationType = useNavigationType();
  const [searchParams] = useSearchParams();
  const resolvedSlug = slug ? (LEGACY_REPORT_SLUG_MAP[slug] ?? slug) : undefined;

  const detailQuery = useCatalogDetail("report", resolvedSlug);
  const [copiedReportCitation, setCopiedReportCitation] = useState(false);

  const record: CatalogRecord | undefined = detailQuery.data?.record;

  useEffect(() => {
    if (!record) return;
    const chParam = searchParams.get("ch");
    const hashId = location.hash.replace(/^#/, "");
    const targetId =
      chParam && /^\d+$/.test(chParam)
        ? `ch-${chParam}`
        : /^(?:ch-\d+|report-references|ref-\d+)$/.test(hashId)
          ? hashId
          : "";
    if (!targetId) return;
    const visitKey = `${location.key}:${targetId}`;
    if (
      handledAnchorLocations.has(visitKey) ||
      (navigationType === "POP" && window.scrollY > 0)
    ) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      if (navigationType === "POP" && window.scrollY > 0) {
        handledAnchorLocations.add(visitKey);
        return;
      }
      handledAnchorLocations.add(visitKey);
      scrollToElement(targetId);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [record, location.hash, location.key, navigationType, searchParams]);

  const d = record?.detail ?? {};
  const issueLabel = typeof d.issue_label === "string" ? d.issue_label : (record?.period ?? "");
  const publishedDate = typeof d.published_date === "string" ? d.published_date : "";
  const coveragePeriod = typeof d.coverage_period === "string" ? d.coverage_period : "";
  const authorUnit = typeof d.author_unit === "string" ? d.author_unit : (record?.source_title ?? "");
  const coreConclusion = typeof d.core_conclusion === "string" ? d.core_conclusion : "";
  const chapters: ReportChapterSpec[] = Array.isArray(d.chapters) ? (d.chapters as ReportChapterSpec[]) : [];

  const bibliography = useMemo(() => buildReportBibliography(chapters), [chapters]);

  const reportCitationText = useMemo(() => {
    if (!record) return "";
    const origin = typeof window !== "undefined" ? window.location.origin : "https://mdes-web.pages.dev";
    return `机械工业仪器仪表综合技术经济研究所（ITEI）. ${record.title} [R/OL]. 医疗器械产业数据平台（MDES）, ${publishedDate || "2026"}. ${origin}/reports/${record.slug}.`;
  }, [record, publishedDate]);

  const handleCopyReportCitation = useCallback(async () => {
    if (!reportCitationText) return;
    try {
      await navigator.clipboard.writeText(reportCitationText);
      setCopiedReportCitation(true);
      window.setTimeout(() => setCopiedReportCitation(false), 2000);
    } catch {
      // 忽略受限剪贴板异常
    }
  }, [reportCitationText]);

  if (detailQuery.isPending) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8" aria-busy="true">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (detailQuery.isError && !(detailQuery.error instanceof ApiError && detailQuery.error.status === 404)) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8">
        <Breadcrumbs items={[{ label: "研究报告", href: "/reports" }, { label: slug ?? "报告加载异常" }]} />
        <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      </div>
    );
  }

  if (!record) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8">
        <Breadcrumbs items={[{ label: "研究报告", href: "/reports" }, { label: slug ?? "未知报告" }]} />
        <h1 className="title-page text-ink">未找到指定的研究报告期次</h1>
        <EmptyState
          title={`未收录标识为「${slug ?? ""}」的研究报告`}
          description="请返回研究报告出版物目录选择已发布的专题研究报告。"
          action={
            <Button asChild variant="primary">
              <Link to="/reports">返回研究报告目录</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const provenanceParagraph = `本报告由${authorUnit || "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室"}完成${coveragePeriod ? `，统计数据覆盖 ${coveragePeriod}` : ""}，主要数据来源于${resolveDataSourcesSummary(record.slug)}。`;

  let runningFigureIndex = 0;

  return (
    <div className="mx-auto grid w-full max-w-content gap-10 px-4 py-8 md:px-8 md:py-10">
      {/* 报告刊头与精简摘要 */}
      <header className="grid gap-5 border-b border-border pb-6">
        <Breadcrumbs
          items={[
            { label: "产业总览", href: "/" },
            { label: "研究报告", href: "/reports" },
            { label: issueLabel || record.title },
          ]}
        />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="max-w-4xl title-page text-ink">{record.title}</h1>

          <Button variant="secondary" size="sm" onClick={() => void handleCopyReportCitation()}>
            {copiedReportCitation ? (
              <>
                <IconCheck size={15} aria-hidden="true" />
                已复制引用
              </>
            ) : (
              <>
                <IconCopy size={15} aria-hidden="true" />
                复制报告引用
              </>
            )}
          </Button>
        </div>

        {coreConclusion && (
          <p className="max-w-4xl body leading-7 text-ink">
            <span className="font-semibold text-ink">摘要：</span>
            {renderAbstractWithHighlightedNumbers(coreConclusion)}
          </p>
        )}
      </header>

      {/* 智库年报双栏阅读区：左侧粘性目录与弱化溯源说明 + 右侧正文与统计图卡 */}
      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <aside className="grid gap-6 lg:col-span-3 lg:sticky lg:top-20">
          {chapters.length > 0 && (
            <div className="grid gap-2.5">
              <p className="label text-ink-muted">报告目录</p>
              <nav aria-label="报告章节导航" className="grid border-l border-border">
                {chapters.map((ch, idx) => {
                  const chapterId = `ch-${idx + 1}`;
                  return (
                    <button
                      key={ch.chapter_no}
                      type="button"
                      onClick={() => scrollToElement(chapterId)}
                      className="grid cursor-pointer gap-0.5 border-l-2 border-transparent py-2 pl-3 text-left transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                    >
                      <span className="caption font-semibold text-brand-navy">{ch.chapter_no}</span>
                      <span className="body-sm text-ink">{ch.title}</span>
                    </button>
                  );
                })}
                {bibliography.references.length > 0 && (
                  <button
                    type="button"
                    onClick={() => scrollToElement("report-references")}
                    className="cursor-pointer border-l-2 border-transparent py-2 pl-3 text-left body-sm font-semibold text-ink-muted transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                  >
                    参考文献与数据溯源
                  </button>
                )}
              </nav>
            </div>
          )}

          <p className="border-t border-border pt-4 caption leading-6 text-ink-muted tabular-nums">
            {provenanceParagraph}
          </p>
        </aside>

        <div className="grid min-w-0 gap-12 lg:col-span-9">
          {chapters.map((chapter, idx) => {
            const bodyParagraphs =
              chapter.paragraphs && chapter.paragraphs.length > 0 ? chapter.paragraphs : [chapter.body];

            return (
              <article
                key={chapter.chapter_no}
                id={`ch-${idx + 1}`}
                aria-labelledby={`ch-heading-${idx + 1}`}
                className="grid gap-6 border-b border-border pb-10"
              >
                <div className="grid max-w-3xl gap-3.5">
                  <SectionTitle level={2} as="h2" number={chapter.chapter_no}>
                    <span id={`ch-heading-${idx + 1}`}>{chapter.title}</span>
                  </SectionTitle>
                  <p className="title-nav text-brand-navy">{chapter.judgment}</p>
                  <div className="grid gap-3.5">
                    {bodyParagraphs.map((paragraph, pIdx) => (
                      <p key={pIdx} className="body leading-7 text-ink">
                        {renderParagraphWithCitations(paragraph, idx, bibliography.resolveRefId)}
                      </p>
                    ))}
                  </div>
                </div>

                {chapter.pinned_statistics.length > 0 && (
                  <div className="grid gap-6">
                    {chapter.pinned_statistics.map((pinned) => {
                      runningFigureIndex += 1;
                      const currentFigIdx = runningFigureIndex;
                      return (
                        <ReportPinnedStatisticBlock
                          key={`${chapter.chapter_no}-${currentFigIdx}-${pinned.statistic_id}-${pinned.version}`}
                          statisticId={pinned.statistic_id}
                          pinnedVersion={pinned.version}
                          figureNo={pinned.figure_no}
                          caption={pinned.caption}
                          figureIndex={currentFigIdx}
                        />
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}

          {bibliography.references.length > 0 && (
            <section
              id="report-references"
              aria-labelledby="report-references-heading"
              className="grid max-w-3xl gap-4"
            >
              <SectionTitle level={2} as="h2">
                <span id="report-references-heading">参考文献与数据溯源</span>
              </SectionTitle>
              <ol className="grid gap-2.5">
                {bibliography.references.map((ref) => {
                  const isExternal = ref.href.startsWith("http");
                  return (
                    <li
                      key={ref.id}
                      id={`ref-${ref.id}`}
                      className="flex items-baseline gap-2.5 body-sm text-ink"
                    >
                      <span className="w-7 shrink-0 caption font-semibold text-brand-navy tabular-nums">
                        [{ref.id}]
                      </span>
                      <div className="min-w-0 flex-1">
                        {isExternal ? (
                          <a
                            href={ref.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-link hover:underline focus-ring"
                          >
                            <span>{ref.label}</span>
                            <IconExternalLink size={13} aria-hidden="true" />
                          </a>
                        ) : (
                          <Link
                            to={ref.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-link hover:underline focus-ring"
                          >
                            <span>{ref.label}</span>
                            <IconExternalLink size={13} aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
