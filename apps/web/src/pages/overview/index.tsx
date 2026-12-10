import { useMemo } from "react";
import { Link } from "react-router";
import {
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  type RegSourceDocument,
  type RegSpecialReviewListItem,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { HeroCarousel } from "@/components/layout/hero-carousel";
import { MvpQuickStrip } from "@/components/layout/mvp-quick-strip";
import { buildHomepageInsights, ISSUE, SEED_REG_SUMMARY } from "@/content/issue";
import { useRegSpecialReviews, useRegSummary, useTradeOverview } from "@/lib/api";
import { ClusterShowcase } from "./cluster-showcase";

const SEED_DOC_MAP = new Map<string, RegSourceDocument>(
  REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]),
);

const SEED_REG_LIST_ITEMS: readonly RegSpecialReviewListItem[] = REG_SEED_SPECIAL_REVIEWS.map(
  (r) => {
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
  },
);

/**
 * 医疗器械产业数据平台首页（三段式门户结构，全页 7:5 纵轴对齐，零虚构数据与零 AI Slop KPI 卡片）：
 * 1. 首屏图文轮播（7:5 现有架构，全部接入真实海关与注册准入数据）；
 * 2. V3.0 六大指标簇联动实景橱窗（默认「六、进出口贸易」左 7 列本年度月度折线图 + 右 5 列公报话；
 *    「一、注册准入」左 7 列三通道三线表与 3 款核验获批装备实拍图 + 右 5 列公报话；其余 4 簇诚实显示「正在建设」）；
 * 3. 7:5 双栏（「ITEI 研判」5 条平实观察 ｜「权威发布」2 份专题报告，严控 2 档字号消除混排）。
 */
export default function OverviewPage() {
  const tradeOverview = useTradeOverview();
  const regSummaryQuery = useRegSummary();
  // 仅用于取样展示各通道 3 款核验获批装备实拍图卡片，绝不参与任何统计计数
  const regListQuery = useRegSpecialReviews({ limit: 50 });

  const publishedTradeSnap: TradeOverviewPublished | null =
    tradeOverview.data?.status === "published" ? tradeOverview.data : null;

  const regSummary = regSummaryQuery.data ?? SEED_REG_SUMMARY;
  const regItems = regListQuery.data?.items ?? SEED_REG_LIST_ITEMS;

  const insights = useMemo(
    () => buildHomepageInsights(publishedTradeSnap, regSummary),
    [publishedTradeSnap, regSummary],
  );

  return (
    <div className="w-full overflow-x-clip bg-surface">
      <MvpQuickStrip />
      {/* 第 1 段：首屏焦点图文轮播（2 篇权威发布 + 2 个深度专题，严格 7:5 纵轴对齐） */}
      <HeroCarousel />

      {/* 第 2 段：V3.0 六大指标簇联动实景橱窗（7:5 左图右文，零大字 KPI 卡片） */}
      <ClusterShowcase
        tradeSnap={publishedTradeSnap}
        tradeLoading={tradeOverview.isLoading}
        regSummary={regSummary}
        regItems={regItems}
      />

      {/* 第 3 段：7:5 双栏（ITEI 研判 ｜ 权威发布，严控 2 档字号去混排） */}
      <section aria-label="研判观点与权威发布" className="bg-surface py-9 md:py-11">
        <div className="mx-auto grid w-full max-w-content gap-10 px-4 md:px-8 lg:grid-cols-12 lg:gap-11">
          {/* 左 7 列：ITEI 研判 */}
          <div className="min-w-0 lg:col-span-7">
            <div className="mb-3 flex items-baseline justify-between border-b border-border pb-2.5">
              <h2 className="-mb-2.75 border-b-2 border-brand-navy pb-2.5 title-sub text-brand-navy">
                ITEI 研判
              </h2>
              <Link
                to="/statistics"
                className="body-sm text-ink-muted transition-colors duration-150 hover:text-link focus-ring"
              >
                进入统计成果库 &raquo;
              </Link>
            </div>

            <ul className="divide-y divide-border">
              {insights.map((item) => (
                <li key={item.id} className="flex min-w-0 items-baseline gap-3 py-3">
                  <span className="w-16 shrink-0 body-sm font-semibold text-brand-navy">
                    {item.domainTag}
                  </span>
                  <Link
                    to={item.href}
                    className="min-w-0 flex-1 body text-ink tabular-nums transition-colors duration-150 hover:text-link focus-ring"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 右 5 列：权威发布（去叠字封面与多色混排，仅 15px 标题 + 13px 日期与客观摘要） */}
          <div className="min-w-0 lg:col-span-5">
            <div className="mb-3 flex items-baseline justify-between border-b border-border pb-2.5">
              <h2 className="-mb-2.75 border-b-2 border-brand-navy pb-2.5 title-sub text-brand-navy">
                权威发布
              </h2>
              <Link
                to="/reports"
                className="body-sm text-ink-muted transition-colors duration-150 hover:text-link focus-ring"
              >
                进入研究报告库 &raquo;
              </Link>
            </div>

            <div className="divide-y divide-border">
              {ISSUE.homepageBriefings.map((pub) => (
                <Link
                  key={pub.id}
                  to={pub.href}
                  className="group grid gap-1 py-2.5 first:pt-1.5 last:pb-0 focus-ring"
                >
                  <h3 className="truncate body font-semibold text-ink transition-colors duration-150 group-hover:text-link">
                    {pub.title}
                  </h3>
                  <p className="line-clamp-1 body-sm text-ink-muted tabular-nums">
                    {pub.date} · {pub.takeaway}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
