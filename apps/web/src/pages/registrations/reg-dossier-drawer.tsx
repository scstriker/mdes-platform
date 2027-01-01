import { useEffect, useState } from "react";
import {
  extractProductImageFromDocs,
  type RegReviewStage,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListItem,
} from "@mdes/shared";
import { TextLink } from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useRegSpecialReviewDetail } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconExternalLink,
  IconX,
} from "@tabler/icons-react";
import {
  formatRegChannelName,
  formatRegDocLinkLabel,
  formatRegSourceOrgName,
  formatRegStageName,
} from "./reg-briefing";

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

export type RegDossierDrawerProps = {
  reviewId: string;
  item: RegSpecialReviewListItem | null;
  seedFallbackDetail: RegSpecialReviewDetail | null;
  currentIndex: number;
  totalCount: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
};

/**
 * 右侧非阻塞「审评档案抽屉」：
 * - 统一使用无衬线字体 + 等宽数字（tabular-nums），杜绝中英文混排等宽字体割裂；
 * - 克制层级与留白，减少嵌套底框与重复文案，聚焦核心证照字段、产品实拍图与官方出处直链；
 * - 支持键盘 ↑ / ↓ 连续翻阅与 Escape 关闭，不丢失主表滚动位置。
 */
export function RegDossierDrawer({
  reviewId,
  item,
  seedFallbackDetail,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onClose,
}: RegDossierDrawerProps) {
  const detailQuery = useRegSpecialReviewDetail(reviewId, true);
  const detail = detailQuery.data ?? seedFallbackDetail;
  const resolvedItem = detail?.item ?? item;
  const [copiedRegNo, setCopiedRegNo] = useState(false);

  useEffect(() => {
    setCopiedRegNo(false);
  }, [reviewId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowUp" && currentIndex > 0) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowDown" && currentIndex >= 0 && currentIndex < totalCount - 1) {
        e.preventDefault();
        onNext();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, totalCount, onPrev, onNext, onClose]);

  const stageLabel = resolvedItem ? formatRegStageName(resolvedItem.review_stage) : null;
  const channelLabel = resolvedItem ? formatRegChannelName(resolvedItem.channel_type) : null;
  const isRegular = resolvedItem?.channel_type === "regular";
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < totalCount - 1;

  const productImage = detail
    ? (detail.product_image ??
      extractProductImageFromDocs(detail.item.id, detail.primary_doc, detail.review_report_doc))
    : null;
  const primaryLinkInfo = detail
    ? formatRegDocLinkLabel(detail.primary_doc.source_org, detail.primary_doc.source_url)
    : null;
  const parsedPrimary =
    detail && detail.primary_doc.parsed_json && typeof detail.primary_doc.parsed_json === "object"
      ? (detail.primary_doc.parsed_json as Record<string, unknown>)
      : {};
  const certStatus =
    typeof parsedPrimary.cert_status === "string" && parsedPrimary.cert_status.trim()
      ? parsedPrimary.cert_status.trim()
      : null;
  const modelSpec =
    typeof parsedPrimary.model_spec === "string" && parsedPrimary.model_spec.trim()
      ? parsedPrimary.model_spec.trim()
      : null;
  const acceptanceNo =
    typeof parsedPrimary.acceptance_no === "string" && parsedPrimary.acceptance_no.trim()
      ? parsedPrimary.acceptance_no.trim()
      : null;
  const validUntil =
    typeof parsedPrimary.valid_until === "string" && parsedPrimary.valid_until.trim()
      ? parsedPrimary.valid_until.trim()
      : null;
  const renewalDate =
    typeof parsedPrimary.renewal_date === "string" && parsedPrimary.renewal_date.trim()
      ? parsedPrimary.renewal_date.trim()
      : null;
  const extraOfficialLinks = Array.isArray(parsedPrimary.extra_official_links)
    ? (parsedPrimary.extra_official_links as Array<{ label?: unknown; url?: unknown }>).filter(
        (lnk): lnk is { label: string; url: string } =>
          Boolean(lnk && typeof lnk.label === "string" && typeof lnk.url === "string" && lnk.url.startsWith("https://")),
      )
    : [];

  // 常规注册的 highlight 已包含完整摘要时，不重复展示几乎相同的原件摘录段落，降低阅读冗余
  const showPrimaryExcerpt = Boolean(
    detail?.primary_doc.excerpt_text && (!isRegular || !detail.item.reason_or_highlight),
  );

  function handleCopyRegNo(regNo: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(regNo);
      setCopiedRegNo(true);
      setTimeout(() => setCopiedRegNo(false), 1800);
    }
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-(--z-modal) bg-ink/25 transition-opacity duration-150"
      />
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={`${resolvedItem?.product_name ?? reviewId} 审评档案`}
        data-testid="reg-dossier-drawer"
        className="fixed inset-y-0 right-0 z-(--z-modal) flex w-full max-w-xl flex-col border-l border-border-strong bg-surface shadow-modal"
      >
        {/* 抽屉头部：克制眉标 + 产品全称 + 轻量翻页/关闭 */}
        <header className="flex items-start justify-between gap-4 border-b border-border bg-surface px-6 py-5">
          <div className="min-w-0 flex-1">
            {resolvedItem ? (
              <>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 caption tabular-nums text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 text-ink">
                    <span
                      aria-hidden="true"
                      className={cn("inline-block size-1.5 shrink-0", stageDotClass(resolvedItem.review_stage))}
                    />
                    <span>{channelLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{resolvedItem.product_category}</span>
                  {currentIndex >= 0 && totalCount > 0 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {currentIndex + 1} / {totalCount}
                      </span>
                    </>
                  ) : null}
                </p>
                <h3 className="mt-1.5 title-sub text-ink">{resolvedItem.product_name}</h3>
              </>
            ) : (
              <>
                <p className="caption text-ink-muted">审评档案</p>
                <h3 className="mt-1.5 title-sub text-ink">{reviewId}</h3>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              title="上一条"
              aria-label="查看上一条档案"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm border border-border bg-surface text-ink-muted transition-colors hover:border-border-strong hover:text-ink focus-ring disabled:cursor-not-allowed disabled:opacity-35"
            >
              <IconChevronUp size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              title="下一条"
              aria-label="查看下一条档案"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm border border-border bg-surface text-ink-muted transition-colors hover:border-border-strong hover:text-ink focus-ring disabled:cursor-not-allowed disabled:opacity-35"
            >
              <IconChevronDown size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="btn-close-dossier-drawer"
              onClick={onClose}
              aria-label="关闭审评档案抽屉"
              className="ml-1 inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border bg-surface px-2.5 caption text-ink-muted transition-colors hover:border-border-strong hover:text-ink focus-ring"
            >
              <IconX size={14} aria-hidden="true" />
              <span>关闭</span>
            </button>
          </div>
        </header>

        {/* 抽屉主体：宽裕留白、单一字族、低噪点信息层次 */}
        <div
          data-testid={`special-review-detail-${reviewId}`}
          className="grid flex-1 content-start gap-7 overflow-y-auto px-6 py-6"
        >
          {detailQuery.isError && !detail ? (
            <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
          ) : detailQuery.isPending && !detail ? (
            <div className="grid gap-3" aria-busy="true">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : detail ? (
            <>
              {/* 核心证照与审评要素（严格采用国家药监局注册证标准字段） */}
              <dl className="divide-y divide-border border-b border-border body-sm">
                <div className="grid grid-cols-12 items-baseline gap-3 py-3 first:pt-0">
                  <dt className="col-span-3 text-ink-muted">注册证编号</dt>
                  <dd className="col-span-9 flex flex-wrap items-center gap-2.5 tabular-nums">
                    <span className="font-medium text-ink">
                      {detail.item.reg_no ?? "尚未取得正式注册证"}
                    </span>
                    {detail.item.reg_no && (
                      <button
                        type="button"
                        onClick={() => handleCopyRegNo(detail.item.reg_no!)}
                        className="inline-flex cursor-pointer items-center gap-1 caption text-ink-muted transition-colors hover:text-brand-navy focus-ring"
                      >
                        {copiedRegNo ? (
                          <>
                            <IconCheck size={13} aria-hidden="true" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={13} aria-hidden="true" />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    )}
                  </dd>
                </div>

                <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                  <dt className="col-span-3 text-ink-muted">
                    {certStatus ? "注册证状态" : "审评状态"}
                  </dt>
                  <dd className="col-span-9 text-ink">
                    {certStatus ? (
                      <span
                        className={cn(
                          certStatus === "有效"
                            ? "text-ink"
                            : certStatus === "过期"
                              ? "text-warning"
                              : "text-danger",
                        )}
                      >
                        {certStatus}
                      </span>
                    ) : (
                      <span>{stageLabel}</span>
                    )}
                  </dd>
                </div>

                <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                  <dt className="col-span-3 text-ink-muted">{isRegular ? "注册人名称" : "申请人名称"}</dt>
                  <dd className="col-span-9 text-ink">
                    {detail.item.enterprise_slug ? (
                      <TextLink
                        to={`/enterprises/${encodeURIComponent(detail.item.enterprise_slug)}`}
                        className="font-normal"
                      >
                        {detail.item.applicant_name}
                      </TextLink>
                    ) : (
                      <span>{detail.item.applicant_name}</span>
                    )}
                    {detail.item.region && (
                      <span className="ml-2 caption text-ink-muted">{detail.item.region}</span>
                    )}
                  </dd>
                </div>

                {modelSpec && (
                  <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                    <dt className="col-span-3 text-ink-muted">型号规格</dt>
                    <dd className="col-span-9 tabular-nums text-ink">{modelSpec}</dd>
                  </div>
                )}

                {!isRegular ? (
                  <>
                    <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                      <dt className="col-span-3 text-ink-muted">受理号 / 公示批次</dt>
                      <dd className="col-span-9 tabular-nums text-ink">{detail.item.acceptance_or_batch_no}</dd>
                    </div>
                    <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                      <dt className="col-span-3 text-ink-muted">申请 / 公示日期</dt>
                      <dd className="col-span-9 tabular-nums text-ink">{detail.item.apply_or_publicity_date}</dd>
                    </div>
                  </>
                ) : (
                  acceptanceNo && (
                    <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                      <dt className="col-span-3 text-ink-muted">受理号</dt>
                      <dd className="col-span-9 tabular-nums text-ink">{acceptanceNo}</dd>
                    </div>
                  )
                )}

                <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                  <dt className="col-span-3 text-ink-muted">批准日期</dt>
                  <dd className="col-span-9 tabular-nums text-ink">
                    {detail.item.review_stage === "approved" && detail.item.approval_date
                      ? detail.item.approval_date
                      : "未获批"}
                  </dd>
                </div>

                {validUntil && (
                  <div className="grid grid-cols-12 items-baseline gap-3 py-3">
                    <dt className="col-span-3 text-ink-muted">有效期至</dt>
                    <dd className="col-span-9 tabular-nums text-ink">
                      {validUntil}
                      {renewalDate && (
                        <span className="ml-2 caption text-ink-muted">（{renewalDate} 延续注册）</span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              {/* 产品图片（仅已公开真源机型展示；无嵌套双框） */}
              {productImage && (
                <section data-testid="reg-dossier-product-image" className="grid gap-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="caption font-medium text-ink-muted">产品图片</h4>
                    {productImage.model_spec && (
                      <span className="caption tabular-nums text-ink-muted">{productImage.model_spec}</span>
                    )}
                  </div>
                  <figure className="grid gap-2">
                    <div className="flex min-h-44 items-center justify-center border border-border bg-surface p-4">
                      <img
                        src={productImage.url}
                        alt={productImage.caption}
                        className="block max-h-56 w-auto max-w-full object-contain"
                      />
                    </div>
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
                      <span>{productImage.source_label}</span>
                      {productImage.source_url && (
                        <a
                          href={productImage.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-ink-muted transition-colors hover:text-link hover:underline focus-ring"
                        >
                          <span>来源页</span>
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                    </figcaption>
                  </figure>
                </section>
              )}

              {/* 产品说明 / 优先审批理由 / 创新审查要点（纯文本自然排版，无厚重底框） */}
              {detail.item.reason_or_highlight && (
                <section className="grid gap-2">
                  <h4 className="caption font-medium text-ink-muted">
                    {detail.item.channel_type === "priority"
                      ? "优先审批理由"
                      : isRegular
                        ? "产品说明"
                        : "创新审查要点"}
                  </h4>
                  <p className="body-sm leading-relaxed text-ink">
                    {detail.item.reason_or_highlight.replace(/[，,]\s*证照状态：[^。]+。?$/, "。")}
                  </p>
                </section>
              )}

              {/* 官方出处（统一简洁列表：主公告 + UDID / 变更公告，去重去嵌套） */}
              <section className="grid gap-2.5 border-t border-border pt-5">
                <h4 className="caption font-medium text-ink-muted">官方出处</h4>

                <ul className="divide-y divide-border border-y border-border">
                  <li className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0 flex-1 grid gap-0.5">
                      <p className="body-sm text-ink">{detail.primary_doc.title}</p>
                      <p className="caption tabular-nums text-ink-muted">
                        {formatRegSourceOrgName(detail.primary_doc.source_org)}
                        {detail.primary_doc.published_date ? ` · ${detail.primary_doc.published_date}` : ""}
                      </p>
                      {showPrimaryExcerpt && (
                        <p className="mt-1.5 caption leading-relaxed text-ink-muted">
                          {detail.primary_doc.excerpt_page ? `${detail.primary_doc.excerpt_page}：` : ""}
                          {detail.primary_doc.excerpt_text}
                        </p>
                      )}
                      {primaryLinkInfo?.isListPage && (
                        <p className="mt-1 caption text-ink-muted">
                          可在上述栏目内按批次「{detail.item.acceptance_or_batch_no}」核查原件。
                        </p>
                      )}
                    </div>
                    <a
                      href={detail.primary_doc.source_url}
                      target="_blank"
                      rel="noreferrer"
                      data-testid="reg-primary-doc-link"
                      className="inline-flex shrink-0 items-center gap-1 pt-0.5 caption text-link hover:underline focus-ring"
                    >
                      <span>{primaryLinkInfo?.label ?? "查看官方原件"}</span>
                      <IconExternalLink size={12} aria-hidden="true" />
                    </a>
                  </li>

                  {extraOfficialLinks.map((lnk) => (
                    <li
                      key={lnk.url}
                      data-testid="reg-extra-official-links"
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <span className="min-w-0 flex-1 body-sm text-ink">{lnk.label}</span>
                      <a
                        href={lnk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 caption text-link hover:underline focus-ring"
                      >
                        <span>查看详情</span>
                        <IconExternalLink size={12} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>

              {/* 国家药监局器审中心《产品技术审评报告》 */}
              {detail.review_report_doc && (
                <section className="grid gap-2 border-t border-border pt-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="caption font-medium text-ink-muted">
                      国家药监局器审中心《产品技术审评报告》
                      {detail.review_report_doc.page_count ? ` · ${detail.review_report_doc.page_count} 页` : ""}
                      {detail.review_report_doc.excerpt_page ? ` · ${detail.review_report_doc.excerpt_page}` : ""}
                    </h4>
                    <a
                      href={detail.review_report_doc.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 caption text-link hover:underline focus-ring"
                    >
                      <span>打开审评报告全文</span>
                      <IconExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                  <p className="body-sm text-ink">{detail.review_report_doc.title}</p>
                  {detail.review_report_doc.excerpt_text && (
                    <p className="caption leading-relaxed text-ink-muted">
                      {detail.review_report_doc.excerpt_text}
                    </p>
                  )}
                </section>
              )}

              {/* 关联医疗装备唯一标识 */}
              {detail.linked_udi.length > 0 && (
                <section className="grid gap-2 border-t border-border pt-5">
                  <h4 className="caption font-medium text-ink-muted">
                    关联医疗装备唯一标识（{detail.linked_udi.length} 条）
                  </h4>
                  <ul className="divide-y divide-border border-y border-border">
                    {detail.linked_udi.map((u) => (
                      <li
                        key={u.udi_di}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 body-sm"
                      >
                        <div className="grid gap-0.5 tabular-nums">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-ink">{u.udi_di}</span>
                            {u.model_slug ? (
                              <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-normal">
                                {u.model_spec}
                              </TextLink>
                            ) : (
                              <span className="text-ink">{u.model_spec}</span>
                            )}
                          </div>
                          <span className="caption text-ink-muted">
                            {u.package_level}
                            {u.publish_date ? ` · ${u.publish_date}` : ""}
                          </span>
                        </div>
                        <a
                          href={u.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 caption text-link hover:underline focus-ring"
                        >
                          <span>唯一标识档案</span>
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : null}
        </div>
      </aside>
    </>
  );
}
