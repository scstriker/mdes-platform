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
 * 右侧非阻塞「审评档案抽屉」（复刻 GOV.UK Summary List + IBM Carbon Side Panel + 医药魔方/Insight）：
 * - 仅在挂载时按需请求当前唯一 1 条记录详情，彻底杜绝列表 N+1 并发风暴；
 * - 支持跨页深链（item 为空时直接按 reviewId 独立拉取详情并展示完整档案）；
 * - 支持键盘 ↑ / ↓ 连续步进翻阅与 Escape 关闭，不丢失主表滚动位置；
 * - 彻底隐藏工程 SHA-256 哈希串（仅静默留存导出底稿），全量翻译为自然政务表述。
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
        className="fixed inset-y-0 right-0 z-(--z-modal) flex w-full max-w-xl flex-col border-l-2 border-l-brand-navy bg-surface shadow-modal"
      >
        {/* 抽屉头部：眉标 + 产品全称 + 上一条/下一条/关闭 */}
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-surface-sunken px-5 py-4">
          <div className="min-w-0 flex-1">
            {resolvedItem ? (
              <>
                <p className="flex flex-wrap items-center gap-2 caption tabular-nums text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <span
                      aria-hidden="true"
                      className={cn("inline-block size-2 shrink-0", stageDotClass(resolvedItem.review_stage))}
                    />
                    <span>{stageLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-brand-navy">{channelLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{resolvedItem.product_category}</span>
                  {currentIndex >= 0 && totalCount > 0 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        第 {currentIndex + 1} / {totalCount} 条
                      </span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>深链定位</span>
                    </>
                  )}
                </p>
                <h3 className="mt-1 title-sub text-ink">{resolvedItem.product_name}</h3>
              </>
            ) : (
              <>
                <p className="caption text-ink-muted">审评档案深链定位</p>
                <h3 className="mt-1 title-sub text-ink">{reviewId}</h3>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              title="上一条"
              aria-label="查看上一条档案"
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IconChevronUp size={14} aria-hidden="true" />
              <span className="hidden sm:inline">上一条</span>
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              title="下一条"
              aria-label="查看下一条档案"
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2 caption font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IconChevronDown size={14} aria-hidden="true" />
              <span className="hidden sm:inline">下一条</span>
            </button>
            <button
              type="button"
              data-testid="btn-close-dossier-drawer"
              onClick={onClose}
              aria-label="关闭审评档案抽屉"
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
            >
              <IconX size={14} aria-hidden="true" />
              <span>关闭</span>
            </button>
          </div>
        </header>

        {/* 抽屉主体：GOV.UK Summary List 键值对 + 核心亮点 + 官方原件 + 审评报告 + 关联唯一标识 */}
        <div
          data-testid={`special-review-detail-${reviewId}`}
          className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5"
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
              {/* GOV.UK Summary List 键值对档案表 */}
              <dl className="divide-y divide-border border-y border-border body-sm">
                <div className="grid grid-cols-12 gap-3 py-2.5">
                  <dt className="col-span-4 text-ink-muted">审批通道 / 阶段</dt>
                  <dd className="col-span-8 font-semibold text-ink">
                    {channelLabel} · {stageLabel}
                  </dd>
                </div>
                <div className="grid grid-cols-12 gap-3 py-2.5">
                  <dt className="col-span-4 text-ink-muted">{isRegular ? "注册人全称" : "申报企业全称"}</dt>
                  <dd className="col-span-8 font-semibold text-ink">
                    {detail.item.enterprise_slug ? (
                      <TextLink
                        to={`/enterprises/${encodeURIComponent(detail.item.enterprise_slug)}`}
                        className="font-semibold"
                      >
                        {detail.item.applicant_name}
                      </TextLink>
                    ) : (
                      detail.item.applicant_name
                    )}
                  </dd>
                </div>
                <div className="grid grid-cols-12 gap-3 py-2.5">
                  <dt className="col-span-4 text-ink-muted">申报地区 / 来源</dt>
                  <dd className="col-span-8 text-ink">{detail.item.region || "—"}</dd>
                </div>
                <div className="grid grid-cols-12 gap-3 py-2.5">
                  <dt className="col-span-4 text-ink-muted">注册证号</dt>
                  <dd className="col-span-8 flex flex-wrap items-center gap-2">
                    <span className="code font-semibold text-brand-navy">
                      {detail.item.reg_no ?? "尚未取得正式注册证"}
                    </span>
                    {detail.item.reg_no && (
                      <button
                        type="button"
                        onClick={() => handleCopyRegNo(detail.item.reg_no!)}
                        className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-1.5 caption text-ink-muted transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                      >
                        {copiedRegNo ? (
                          <>
                            <IconCheck size={12} aria-hidden="true" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={12} aria-hidden="true" />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    )}
                  </dd>
                </div>
                {!isRegular && (
                  <>
                    <div className="grid grid-cols-12 gap-3 py-2.5">
                      <dt className="col-span-4 text-ink-muted">受理号 / 公示批次</dt>
                      <dd className="col-span-8 code text-ink">{detail.item.acceptance_or_batch_no}</dd>
                    </div>
                    <div className="grid grid-cols-12 gap-3 py-2.5">
                      <dt className="col-span-4 text-ink-muted">申请 / 公示日期</dt>
                      <dd className="col-span-8 tabular-nums text-ink">{detail.item.apply_or_publicity_date}</dd>
                    </div>
                  </>
                )}
                <div className="grid grid-cols-12 gap-3 py-2.5">
                  <dt className="col-span-4 text-ink-muted">正式获批日期</dt>
                  <dd className="col-span-8 tabular-nums text-ink">
                    {detail.item.review_stage === "approved" && detail.item.approval_date
                      ? detail.item.approval_date
                      : "未获批"}
                  </dd>
                </div>
              </dl>

              {/* 核心技术突破 / 优先审批纳入方向 / 临床定位 */}
              {detail.item.reason_or_highlight && (
                <div className="grid gap-1.5">
                  <p className="caption font-semibold text-brand-navy">
                    {detail.item.channel_type === "priority"
                      ? "优先审批纳入方向"
                      : isRegular
                        ? "产品定位与临床用途"
                        : "核心技术突破与临床亮点"}
                  </p>
                  <p className="border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2.5 body-sm text-ink">
                    {detail.item.reason_or_highlight}
                  </p>
                </div>
              )}

              {/* 官方发布原件溯源（去 SHA-256 哈希；栏目列表页诚实降级文案） */}
              <div className="grid gap-1.5 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="caption font-semibold text-brand-navy">
                    官方发布原件 · {formatRegSourceOrgName(detail.primary_doc.source_org)}
                    {detail.primary_doc.published_date ? `（${detail.primary_doc.published_date}）` : ""}
                  </p>
                  <a
                    href={detail.primary_doc.source_url}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="reg-primary-doc-link"
                    className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                  >
                    <span>{primaryLinkInfo?.label ?? "查看官方原件"}</span>
                    <IconExternalLink size={13} aria-hidden="true" />
                  </a>
                </div>
                <p className="body-sm font-semibold text-ink">{detail.primary_doc.title}</p>
                {detail.primary_doc.excerpt_text && (
                  <p className="border-l-2 border-brand-sky bg-surface-sunken px-3.5 py-2.5 body-sm text-ink">
                    {detail.primary_doc.excerpt_page ? `${detail.primary_doc.excerpt_page}：` : ""}
                    {detail.primary_doc.excerpt_text}
                  </p>
                )}
                {primaryLinkInfo?.isListPage && (
                  <p className="caption text-ink-muted">
                    官网单篇公示页受访问策略限制未单独收录，可在上述栏目内按批次「{detail.item.acceptance_or_batch_no}」核查原件。
                  </p>
                )}
              </div>

              {/* 国家药监局器审中心《产品技术审评报告》 */}
              {detail.review_report_doc && (
                <div className="grid gap-1.5 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="caption font-semibold text-brand-navy">
                      国家药监局器审中心《产品技术审评报告》
                      {detail.review_report_doc.page_count ? ` · 共 ${detail.review_report_doc.page_count} 页` : ""}
                      {detail.review_report_doc.excerpt_page ? ` · ${detail.review_report_doc.excerpt_page}` : ""}
                    </p>
                    <a
                      href={detail.review_report_doc.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                    >
                      <span>打开审评报告全文</span>
                      <IconExternalLink size={13} aria-hidden="true" />
                    </a>
                  </div>
                  <p className="body-sm font-semibold text-ink">{detail.review_report_doc.title}</p>
                  {detail.review_report_doc.excerpt_text && (
                    <p className="border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2.5 body-sm text-ink">
                      {detail.review_report_doc.excerpt_text}
                    </p>
                  )}
                </div>
              )}

              {/* 关联医疗器械唯一标识 */}
              {detail.linked_udi.length > 0 && (
                <div className="grid gap-2 border-t border-border pt-4">
                  <p className="caption font-semibold text-brand-navy">
                    关联医疗器械唯一标识（共 {detail.linked_udi.length} 条）
                  </p>
                  <ul className="divide-y divide-border border border-border bg-surface">
                    {detail.linked_udi.map((u) => (
                      <li
                        key={u.udi_di}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 body-sm"
                      >
                        <div className="grid gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="code font-semibold text-brand-navy">{u.udi_di}</span>
                            {u.model_slug ? (
                              <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-semibold">
                                {u.model_spec}
                              </TextLink>
                            ) : (
                              <span className="font-semibold text-ink">{u.model_spec}</span>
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
                          className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                        >
                          <span>唯一标识档案</span>
                          <IconExternalLink size={13} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 产品真实图片（分级真源本地托管；未公开外观的新品严格不渲染占位框） */}
              {productImage && (
                <div
                  data-testid="reg-dossier-product-image"
                  className="grid gap-2 border-t border-border pt-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="caption font-semibold text-brand-navy">产品实拍图</p>
                    {productImage.model_spec && (
                      <span className="caption text-ink-muted">型号：{productImage.model_spec}</span>
                    )}
                  </div>
                  <figure className="grid gap-2 border border-border bg-surface-sunken p-3">
                    <div className="flex items-center justify-center bg-surface p-2">
                      <img
                        src={productImage.url}
                        alt={productImage.caption}
                        loading="lazy"
                        className="max-h-64 w-auto max-w-full object-contain"
                      />
                    </div>
                    <figcaption className="grid gap-1 caption text-ink-muted">
                      <span className="text-ink">{productImage.caption}</span>
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span>图片来源：{productImage.source_label}</span>
                        {productImage.source_url && (
                          <a
                            href={productImage.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                          >
                            <span>来源页</span>
                            <IconExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                      </span>
                    </figcaption>
                  </figure>
                </div>
              )}
            </>
          ) : null}
        </div>
      </aside>
    </>
  );
}
