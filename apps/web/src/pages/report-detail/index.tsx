import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { IconCheck, IconCopy, IconExternalLink, IconRefresh } from "@tabler/icons-react";
import type {
  CatalogRecord,
  ReportChapterSpec,
} from "@mdes/shared";
import {
  Breadcrumbs,
  EmptyState,
  Notice,
  SectionTitle,
  TextLink,
} from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { StatisticFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, describeError, useCatalogDetail, useStatisticDetail } from "@/lib/api";

const LEGACY_REPORT_SLUG_MAP: Record<string, string> = {
  "rep-brf-01": "mdes-2026q3-high-end-imaging-report",
  "rep-brf-02": "mdes-2026q2-customs-supply-chain-briefing",
};

function scrollToChapter(chapterId: string) {
  if (typeof document === "undefined") return;
  const target = document.getElementById(chapterId);
  if (!target) return;
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
}

function ReportPinnedStatisticBlock({
  statisticId,
  pinnedVersion,
}: {
  statisticId: string;
  pinnedVersion: string;
}) {
  const detailQuery = useStatisticDetail(statisticId, pinnedVersion);
  const pinnedHref = `/statistics/${encodeURIComponent(statisticId)}?v=${encodeURIComponent(pinnedVersion)}`;

  if (detailQuery.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label={`正在加载锁定统计快照 ${statisticId}@v${pinnedVersion}`}
        className="grid gap-3 border border-border bg-surface p-4"
      >
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const statistic = detailQuery.data?.statistic;
  if (detailQuery.isError || !statistic || statistic.version !== pinnedVersion) {
    const errText = detailQuery.isError
      ? describeError(detailQuery.error)
      : statistic && statistic.version !== pinnedVersion
        ? `服务端返回版本 v${statistic.version} 与出版锁定版本 v${pinnedVersion} 不一致，已拒绝渲染以防数据漂移。`
        : `未找到目标锁定版本 v${pinnedVersion}。`;
    return (
      <Notice
        tone="danger"
        title={`缺少或无法核验锁定的统计版本快照 ${statisticId}@v${pinnedVersion}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void detailQuery.refetch()}>
              <IconRefresh size={14} aria-hidden="true" />
              重试读取
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to={pinnedHref}>前往统计详情核查</Link>
            </Button>
          </div>
        }
      >
        为确保出版物数据不随后续修订漂移，在锁定快照加载失败或版本缺失时禁用本地未锁版种子回退。原因：{errText}
      </Notice>
    );
  }

  const isHistorical = detailQuery.data?.is_historical_version ?? false;
  const latestVersion = detailQuery.data?.latest_version ?? statistic.version;
  const hasNewerRevision = isHistorical || latestVersion !== statistic.version;
  const footnote = hasNewerRevision
    ? `锁定版本 v${statistic.version}（已有新版 v${latestVersion}）`
    : `锁定版本 v${statistic.version}`;

  return (
    <StatisticFigure
      id={`fig-report-${statisticId.toLowerCase()}`}
      variant="embedded"
      eyebrow={`研究报告锁定快照 · ${statisticId} · v${pinnedVersion}`}
      statistic={statistic}
      titleHref={pinnedHref}
      footnote={footnote}
      compareLatestHref={hasNewerRevision ? `/statistics/${encodeURIComponent(statisticId)}` : undefined}
      compareLatestLabel="对照最新版"
      height={288}
    />
  );
}

/**
 * MDES 研究出版物详情阅读页（/reports/:slug）：
 * - 按章节依次呈现「核心研判结论 → 正文分析 → 版本锁定的 StatisticFigure（通过 ?v= 精确拉取快照）→ 原文出处与延伸实体链接」；
 * - 即使后台后续针对同一 statistic_id 发布了新版修订数据，重新打开本报告仍 100% 复现出版时点版本（如联影研发占比 18.99% · v2026.06.1）。
 */
export default function ReportDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const resolvedSlug = slug ? (LEGACY_REPORT_SLUG_MAP[slug] ?? slug) : undefined;

  const detailQuery = useCatalogDetail("report", resolvedSlug);
  const [copiedReportCitation, setCopiedReportCitation] = useState(false);

  const record: CatalogRecord | undefined = detailQuery.data?.record;

  const d = record?.detail ?? {};
  const issueLabel = typeof d.issue_label === "string" ? d.issue_label : (record?.period ?? "");
  const publishedDate = typeof d.published_date === "string" ? d.published_date : "";
  const coveragePeriod = typeof d.coverage_period === "string" ? d.coverage_period : "";
  const coreConclusion = typeof d.core_conclusion === "string" ? d.core_conclusion : "";
  const chapters: ReportChapterSpec[] = Array.isArray(d.chapters) ? (d.chapters as ReportChapterSpec[]) : [];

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
          description="请返回研究报告出版物目录选择已发布的季度监测报告或专题研判。"
          action={
            <Button asChild variant="primary">
              <Link to="/reports">返回研究报告目录</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const metaLine = [
    issueLabel,
    publishedDate ? `发布于 ${publishedDate}` : "",
    coveragePeriod ? `覆盖 ${coveragePeriod}` : "",
    record.category ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
      {/* 报告刊头与出版元数据 */}
      <header className="grid gap-5 border-b border-border pb-6">
        <Breadcrumbs
          items={[
            { label: "产业总览", href: "/" },
            { label: "研究报告", href: "/reports" },
            { label: issueLabel || record.title },
          ]}
        />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid gap-2">
            {metaLine && <p className="caption text-ink-muted">{metaLine}</p>}
            <h1 className="title-page text-ink">{record.title}</h1>
            <p className="body text-ink-muted">{record.subtitle}</p>
          </div>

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
          <p className="border-l-2 border-brand-navy pl-4 body text-ink">{coreConclusion}</p>
        )}

        {chapters.length > 0 && (
          <nav aria-label="报告章节导航" className="flex flex-wrap items-center gap-2 pt-1">
            {chapters.map((ch, idx) => {
              const chapterId = `ch-${idx + 1}`;
              return (
                <button
                  key={ch.chapter_no}
                  type="button"
                  onClick={() => scrollToChapter(chapterId)}
                  className="cursor-pointer border border-border bg-surface px-3 py-1.5 body-sm font-semibold text-ink hover:border-brand-navy hover:text-brand-navy focus-ring"
                >
                  {ch.chapter_no} · {ch.title}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* 各章节正文与版本锁定的单项统计图卡 */}
      <div className="grid gap-10">
        {chapters.map((chapter, idx) => (
          <article
            key={chapter.chapter_no}
            id={`ch-${idx + 1}`}
            aria-labelledby={`ch-heading-${idx + 1}`}
            className="grid gap-5 border-b border-border pb-10 last:border-b-0 last:pb-0"
          >
            <div className="grid gap-2">
              <SectionTitle level={2} as="h2" number={chapter.chapter_no}>
                <span id={`ch-heading-${idx + 1}`}>{chapter.title}</span>
              </SectionTitle>
              <p className="title-nav text-brand-navy">{chapter.judgment}</p>
              <p className="body text-ink">{chapter.body}</p>
            </div>

            {chapter.pinned_statistics.map((pinned) => (
              <ReportPinnedStatisticBlock
                key={`${chapter.chapter_no}-${pinned.statistic_id}-${pinned.version}`}
                statisticId={pinned.statistic_id}
                pinnedVersion={pinned.version}
              />
            ))}

            {chapter.source_refs.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-3 body-sm">
                <span className="label text-ink-muted">本章原文依据与关联档案：</span>
                {chapter.source_refs.map((ref) =>
                  ref.href.startsWith("http") ? (
                    <a
                      key={ref.href}
                      href={ref.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                    >
                      <span>{ref.label}</span>
                      <IconExternalLink size={14} aria-hidden="true" />
                    </a>
                  ) : (
                    <TextLink key={ref.href} to={ref.href} className="font-semibold">
                      {ref.label} →
                    </TextLink>
                  ),
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
