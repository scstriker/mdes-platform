import { Link } from "react-router";
import { IconX } from "@tabler/icons-react";
import type { CatalogRecord, ReportChapterSpec } from "@mdes/shared";
import {
  resolveReportPresentation,
  resolveReportPublishedDate,
  resolveShortChapterTitle,
} from "./report-catalog-meta";

type ReportHoverPreviewCardProps = {
  record: CatalogRecord;
  position: { left: number; top: number };
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClose: () => void;
};

/**
 * 研究报告目录三线表悬停预览浮窗：
 * 完全复刻 `/statistics` 悬停预览壳层与防误触驻留机制（120ms 开 / 350ms 关 / Esc 与滚动即关）。
 */
export function ReportHoverPreviewCard({
  record,
  position,
  onMouseEnter,
  onMouseLeave,
  onClose,
}: ReportHoverPreviewCardProps) {
  const presentation = resolveReportPresentation(record);
  const publishedDate = resolveReportPublishedDate(record);
  const chapters = Array.isArray(record.detail?.chapters)
    ? (record.detail.chapters as ReportChapterSpec[])
    : [];
  const detailHref = `/reports/${encodeURIComponent(record.slug)}`;

  return (
    <aside
      data-testid="report-hover-preview"
      role="dialog"
      aria-label={`${record.title} 预览`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      className="fixed z-50 w-full max-w-lg border border-border-strong border-t-2 border-t-brand-navy bg-surface shadow-raised"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-sunken px-3.5 py-2.5">
        <Link
          to={detailHref}
          onClick={onClose}
          className="min-w-0 flex-1 body-sm font-bold text-ink hover:text-brand-navy hover:underline focus-ring"
        >
          {record.title}
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <span className="caption font-semibold text-brand-navy">{presentation.topic}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预览"
            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-ring"
          >
            <IconX size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-3 p-3.5">
        <div className="flex items-start gap-3">
          <img
            src={presentation.coverSrc}
            alt={presentation.coverAlt}
            width={120}
            height={90}
            className="h-20 w-28 shrink-0 border border-border object-cover"
          />
          <p className="caption leading-5 text-ink-muted">{presentation.briefSummary}</p>
        </div>

        {chapters.length > 0 && (
          <ol className="divide-y divide-border border-t border-border pt-1">
            {chapters.map((ch, idx) => (
              <li key={ch.chapter_no}>
                <Link
                  to={`${detailHref}?ch=${idx + 1}#ch-${idx + 1}`}
                  onClick={onClose}
                  className="flex items-baseline gap-2.5 py-1.5 caption transition-colors duration-150 hover:text-brand-navy hover:underline focus-ring"
                >
                  <span className="shrink-0 font-semibold text-brand-navy tabular-nums">
                    {ch.chapter_no}
                  </span>
                  <span className="truncate text-ink">{resolveShortChapterTitle(record, ch)}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-sunken px-3.5 py-2 caption text-ink-muted tabular-nums">
        <span>
          共 {chapters.length} 章 · {publishedDate}
        </span>
        <Link
          to={detailHref}
          onClick={onClose}
          className="shrink-0 font-semibold text-brand-navy hover:underline focus-ring"
        >
          阅读完整报告 →
        </Link>
      </div>
    </aside>
  );
}
