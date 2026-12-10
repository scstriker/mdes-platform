import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { IconExternalLink } from "@tabler/icons-react";
import {
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogRecord,
  type RegReviewStage,
  type RegSpecialReviewListItem,
  type RegUdiItem,
} from "@mdes/shared";
import {
  Breadcrumbs,
  Descriptions,
  EmptyState,
  SectionTitle,
  Tag,
  TextLink,
  type TagTone,
} from "@/components/itei";
import { StatisticFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  useCatalogDetail,
  useCatalogList,
  useRegSpecialReviews,
  useRegUdi,
  useStatisticDetail,
} from "@/lib/api/queries";
import { cn } from "@/lib/utils";

const REG_STAGE_BADGE: Record<RegReviewStage, { label: string; tone: TagTone }> = {
  publicized: { label: "公示中", tone: "warning" },
  under_review: { label: "审评中", tone: "info" },
  approved: { label: "已获批", tone: "success" },
  withdrawn: { label: "已撤回", tone: "neutral" },
};

const SEED_REG_DOCS = new Map(REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]));

type ProductLineSpec = {
  name: string;
  models: { slug: string; label: string }[];
};

type EvidenceDocSpec = {
  title: string;
  page: string;
  url: string;
};

type EnterpriseChartTab = "rd" | "segments";

type EnterpriseHashTarget = {
  elementId: string;
  chartTab?: EnterpriseChartTab;
};

/**
 * 兼容旧版 8 模块（#mod-*）与旧图卡（#fig-ent-*）书签锚点：
 * - 将旧模块锚点映射至合并后的 4 个区块内对应位置
 * - 指向业务结构（#mod-segments / #fig-ent-uih-segments）时自动切换至「主营业务结构」图表标签
 */
export function resolveEnterpriseHashTarget(hash: string): EnterpriseHashTarget | null {
  const normalized = hash.startsWith("#") ? hash.slice(1) : hash;
  switch (normalized) {
    case "mod-profile":
    case "mod-profile-heading":
      return { elementId: "mod-profile" };
    case "mod-operations":
    case "mod-operations-heading":
      return { elementId: "mod-operations" };
    case "mod-products":
    case "mod-products-heading":
      return { elementId: "mod-products" };
    case "mod-innovation":
    case "mod-innovation-heading":
      return { elementId: "mod-innovation" };
    case "mod-segments":
    case "mod-segments-heading":
      return { elementId: "mod-segments", chartTab: "segments" };
    case "fig-ent-uih-segments":
      return { elementId: "fig-ent-uih-segments", chartTab: "segments" };
    case "mod-rd":
    case "mod-rd-heading":
    case "fig-enterprise-rd":
      return { elementId: "mod-rd", chartTab: "rd" };
    case "fig-ent-uih-rd-ratio":
      return { elementId: "fig-ent-uih-rd-ratio", chartTab: "rd" };
    case "fig-ent-peer-benchmark":
      return { elementId: "fig-ent-peer-benchmark" };
    case "mod-global":
    case "mod-global-heading":
      return { elementId: "mod-global" };
    case "mod-evidence":
    case "mod-evidence-heading":
      return { elementId: "mod-evidence" };
    default:
      return null;
  }
}

function findSeedStat(id: string) {
  return (
    V2_SEED_STATISTICS.find((s) => s.statistic_id === id) ??
    V2_RETIRED_STATISTIC_SNAPSHOTS.find((s) => s.statistic_id === id)!
  );
}

/**
 * 企业档案详情页（/enterprises/:slug）：
 * 合并为 4 个无编号区块：基本信息与核心财务、代表产品线与创新准入、经营与研发（单图卡标签切换）、财报原文与口径说明。
 */
export default function EnterpriseDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { hash } = useLocation();
  const [chartTab, setChartTab] = useState<EnterpriseChartTab>(
    () => resolveEnterpriseHashTarget(hash)?.chartTab ?? "rd",
  );

  useEffect(() => {
    const target = resolveEnterpriseHashTarget(hash);
    if (!target) return;
    if (target.chartTab) {
      setChartTab(target.chartTab);
    }
    if (typeof document === "undefined") return;
    const scrollToTarget = () => {
      const el = document.getElementById(target.elementId);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "start" });
      }
    };
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      const rafId = window.requestAnimationFrame(scrollToTarget);
      return () => window.cancelAnimationFrame(rafId);
    }
    scrollToTarget();
  }, [hash, slug]);

  const detailQuery = useCatalogDetail("enterprise", slug);
  const modelsQuery = useCatalogList({ kind: "model" });
  const specialReviewsQuery = useRegSpecialReviews({ enterprise_slug: slug, limit: 50 }, Boolean(slug));
  const udiQuery = useRegUdi({ enterprise_slug: slug, limit: 50 }, Boolean(slug));

  const isUnitedImaging = slug === "united-imaging";
  const uihSegmentsQuery = useStatisticDetail("STAT-ENT-UIH-SEGMENTS", undefined, isUnitedImaging);
  const uihRdQuery = useStatisticDetail("STAT-ENT-UIH-RD-RATIO", undefined, isUnitedImaging);
  const benchmarkQuery = useStatisticDetail("STAT-ENT-BENCHMARK-POOL");

  const record = useMemo<CatalogRecord | undefined>(() => {
    if (detailQuery.data?.record) return detailQuery.data.record;
    if (!slug) return undefined;
    return V2_SEED_CATALOG_RECORDS.find((r) => r.kind === "enterprise" && (r.slug === slug || r.id === slug));
  }, [detailQuery.data, slug]);

  const enterpriseModels = useMemo<CatalogRecord[]>(() => {
    if (!record) return [];
    const pool = modelsQuery.data?.items ?? V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "model");
    return pool.filter((m) => String(m.detail?.manufacturer_slug ?? "") === record.slug);
  }, [record, modelsQuery.data]);

  const enterpriseReviews = useMemo<RegSpecialReviewListItem[]>(() => {
    if (!record) return [];
    if (specialReviewsQuery.data) return specialReviewsQuery.data.items;
    return REG_SEED_SPECIAL_REVIEWS.filter((r) => r.enterprise_slug === record.slug).map((r) => {
      const primary = SEED_REG_DOCS.get(r.primary_doc_id);
      const report = r.review_report_doc_id ? SEED_REG_DOCS.get(r.review_report_doc_id) : undefined;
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
  }, [record, specialReviewsQuery.data]);

  const enterpriseUdiItems = useMemo<RegUdiItem[]>(() => {
    if (!record) return [];
    if (udiQuery.data) return udiQuery.data.items;
    return REG_SEED_MRI_UDI.filter((u) => u.enterprise_slug === record.slug);
  }, [record, udiQuery.data]);

  const uihSegmentsStat = uihSegmentsQuery.data?.statistic ?? findSeedStat("STAT-ENT-UIH-SEGMENTS");
  const uihRdStat = uihRdQuery.data?.statistic ?? findSeedStat("STAT-ENT-UIH-RD-RATIO");
  const benchmarkStat = benchmarkQuery.data?.statistic ?? findSeedStat("STAT-ENT-BENCHMARK-POOL");

  if (!record) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8">
        <Breadcrumbs items={[{ label: "企业", href: "/enterprises" }, { label: slug ?? "未知企业" }]} />
        <h1 className="title-page text-ink">未找到指定的企业档案</h1>
        <EmptyState
          title={`未收录标识为「${slug ?? ""}」的企业主体`}
          description="请返回企业库按证券代码、企业名称或地区检索医疗器械企业。"
          action={
            <Button asChild variant="primary">
              <Link to="/enterprises">返回企业库</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const d = record.detail ?? {};
  const uscc = typeof d.uscc === "string" ? d.uscc : "见工商及证券定期报告披露";
  const board = typeof d.board === "string" ? d.board : (record.subkind ?? "上市医疗器械企业");
  const disclosureScope =
    typeof d.disclosure_scope === "string" ? d.disclosure_scope : `${record.title}合并财务报表（2025 年度经审计）`;
  const rev2025 = typeof d.revenue_2025_cny_100m === "number" ? d.revenue_2025_cny_100m : null;
  const rd2025 = typeof d.rd_ratio_2025_pct === "number" ? d.rd_ratio_2025_pct : null;
  const rd2024 = typeof d.rd_ratio_2024_pct === "number" ? d.rd_ratio_2024_pct : null;
  const ovs2025 = typeof d.overseas_ratio_2025_pct === "number" ? d.overseas_ratio_2025_pct : null;
  const certsCount = typeof d.class3_certs_count === "number" ? d.class3_certs_count : null;
  const productLines = Array.isArray(d.product_lines) ? (d.product_lines as ProductLineSpec[]) : [];
  const evidenceDocs = Array.isArray(d.evidence_docs) ? (d.evidence_docs as EvidenceDocSpec[]) : [];

  const metaParts = [
    record.code,
    board,
    record.region,
    record.tags.includes("champion") ? "国家级制造业单项冠军" : null,
  ].filter(Boolean);

  const activeStatistic =
    record.slug === "united-imaging" ? (chartTab === "rd" ? uihRdStat : uihSegmentsStat) : benchmarkStat;

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
      {/* 精简头部：面包屑、企业名称、纯文字元信息与同业比较入口 */}
      <header className="grid gap-3 border-b border-border pb-6">
        <Breadcrumbs
          items={[
            { label: "企业", href: "/enterprises" },
            { label: board, href: record.subkind ? `/enterprises?group=${encodeURIComponent(record.subkind)}` : "/enterprises" },
            { label: record.title },
          ]}
        />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid min-w-0 gap-1.5">
            <h1 className="title-page text-ink">{record.title}</h1>
            <p className="body-sm text-ink-muted">{metaParts.join(" · ")}</p>
          </div>

          <Button asChild variant="secondary" size="sm">
            <Link to={`/enterprises?compare=${encodeURIComponent(record.slug)},mindray,sonoscape`}>
              与同业企业横向比较
            </Link>
          </Button>
        </div>
      </header>

      {/* 区块 1：基本信息与核心财务 */}
      <section id="mod-profile" aria-labelledby="ent-basics-heading" className="grid scroll-mt-20 gap-5">
        <SectionTitle level={2} as="h2">
          <span id="ent-basics-heading">基本信息与核心财务</span>
        </SectionTitle>

        <div
          id="mod-operations"
          className="grid scroll-mt-20 grid-cols-2 border-t-2 border-t-brand-navy border-b border-border bg-surface md:grid-cols-4 md:divide-x md:divide-border"
        >
          <div className="grid gap-1 border-r border-b border-border px-4 py-4 md:border-r-0 md:border-b-0">
            <span className="label text-ink-muted">2025 年营业收入</span>
            <p className="numeral tabular-nums text-brand-navy">
              {rev2025 !== null ? rev2025.toFixed(1) : "—"}
              <span className="ml-1 body-sm font-normal text-ink-muted">亿元</span>
            </p>
            <span className="caption text-ink-muted">经审计合并利润表口径</span>
          </div>

          <div className="grid gap-1 border-b border-border px-4 py-4 md:border-b-0">
            <span className="label text-ink-muted">2025 年研发投入占比</span>
            <p className="numeral tabular-nums text-brand-navy">
              {rd2025 !== null ? `${rd2025.toFixed(2)}%` : "—"}
            </p>
            <span className="caption text-ink-muted">
              {rd2024 !== null ? `2024 年为 ${rd2024.toFixed(2)}%` : "研发投入总额占营收比例"}
            </span>
          </div>

          <div className="grid gap-1 border-r border-border px-4 py-4 md:border-r-0">
            <span className="label text-ink-muted">2025 年境外营业收入占比</span>
            <p className="numeral tabular-nums text-brand-navy">
              {ovs2025 !== null ? `${ovs2025.toFixed(2)}%` : "—"}
            </p>
            <span className="caption text-ink-muted">合并报表分地区口径</span>
          </div>

          <div className="grid gap-1 px-4 py-4">
            <span className="label text-ink-muted">境内三类有效注册证</span>
            <p className="numeral tabular-nums text-brand-navy">
              {certsCount !== null ? certsCount.toLocaleString("zh-CN") : "—"}
              <span className="ml-1 body-sm font-normal text-ink-muted">件</span>
            </p>
            <span className="caption text-ink-muted">集团境内持证存量</span>
          </div>
        </div>

        <Descriptions
          columns={2}
          items={[
            { term: "法定披露主体", value: record.title },
            { term: "统一社会信用代码", value: <span className="code">{uscc}</span> },
            { term: "证券代码与上市板块", value: `${record.code ?? "—"} · ${board}` },
            { term: "总部与注册区域", value: record.region ?? "—" },
            { term: "统计基准期", value: record.period ?? "2025 年报" },
            { term: "财务合并披露范围", value: disclosureScope },
          ]}
        />
      </section>

      {/* 区块 2：代表产品线与创新准入 */}
      <section id="mod-products" aria-labelledby="ent-products-heading" className="grid scroll-mt-20 gap-5 border-t border-border pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="ent-products-heading">代表产品线与创新准入</span>
          </SectionTitle>
          <TextLink to={`/products?enterprise=${encodeURIComponent(record.slug)}`} className="body-sm font-semibold">
            筛选本企业全部型号
          </TextLink>
        </div>

        {productLines.length > 0 ? (
          <ul className="divide-y divide-border border-y border-border">
            {productLines.map((line) => (
              <li key={line.name} className="flex flex-wrap items-center justify-between gap-4 py-3">
                <span className="font-semibold text-ink">{line.name}</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 body-sm">
                  {line.models.length > 0 ? (
                    line.models.map((m) => (
                      <TextLink key={m.slug} to={`/products/${encodeURIComponent(m.slug)}`} className="font-semibold">
                        {m.label}
                      </TextLink>
                    ))
                  ) : (
                    <span className="caption text-ink-muted">在售产品线</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : enterpriseModels.length > 0 ? (
          <ul className="divide-y divide-border border-y border-border">
            {enterpriseModels.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                <div className="grid min-w-0 gap-0.5">
                  <TextLink to={`/products/${encodeURIComponent(m.slug)}`} className="font-semibold text-brand-navy">
                    {m.title}
                  </TextLink>
                  <span className="caption text-ink-muted">{m.subtitle}</span>
                </div>
                <TextLink to={`/products/${encodeURIComponent(m.slug)}`} className="shrink-0 body-sm font-semibold">
                  型号详情
                </TextLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border border-border bg-surface-sunken px-4 py-3 body-sm text-ink-muted">
            主营产品范围：{record.summary_fields.find((f) => f.label.includes("主营"))?.value ?? record.subtitle}
          </p>
        )}

        <div id="mod-innovation" className="grid scroll-mt-20 gap-5">
          {enterpriseReviews.length > 0 && (
            <div className="grid gap-2.5" data-testid="enterprise-special-reviews">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="label text-brand-navy">
                  创新与优先审批管线（{enterpriseReviews.length} 项）
                </h3>
                <TextLink to="/regulation/registrations" className="caption font-semibold">
                  进入注册与准入库 →
                </TextLink>
              </div>
              <ul className="divide-y divide-border border-y border-border">
                {enterpriseReviews.map((rev) => {
                  const stageInfo = REG_STAGE_BADGE[rev.review_stage];
                  const channelLabel = rev.channel_type === "innovation" ? "创新审批" : "优先审批";
                  return (
                    <li
                      key={rev.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3"
                    >
                      <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 caption text-ink-muted">
                          <Tag size="sm" tone={stageInfo.tone}>
                            {stageInfo.label}
                          </Tag>
                          <span>{channelLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="code text-brand-navy">
                            {rev.reg_no ?? rev.acceptance_or_batch_no}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {rev.review_stage === "approved" && rev.approval_date
                              ? `获批 ${rev.approval_date}`
                              : `公示 ${rev.apply_or_publicity_date}`}
                          </span>
                        </div>
                        <TextLink
                          to={`/regulation/registrations?tab=${rev.channel_type}&id=${encodeURIComponent(rev.id)}`}
                          className="body-sm font-semibold text-brand-navy"
                        >
                          {rev.product_name}
                        </TextLink>
                        {rev.reason_or_highlight && (
                          <p className="caption text-ink-muted">{rev.reason_or_highlight}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-3 caption">
                        {rev.review_report_summary && (
                          <a
                            href={rev.review_report_summary.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                          >
                            <span>审评报告 PDF</span>
                            <IconExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                        <a
                          href={rev.primary_doc_summary.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                        >
                          <span>{rev.primary_doc_summary.source_org} 原件</span>
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {enterpriseUdiItems.length > 0 && (
            <div className="grid gap-2.5" data-testid="enterprise-udi-items">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="label text-brand-navy">
                  磁共振 UDI-DI 标识明细（{enterpriseUdiItems.length} 条）
                </h3>
                <TextLink
                  to={`/products?enterprise=${encodeURIComponent(record.slug)}&channel=udi`}
                  className="caption font-semibold"
                >
                  查看全部产品与 UDI →
                </TextLink>
              </div>
              <Table dense>
                <TableCaption className="sr-only">{record.title}磁共振 UDI-DI 明细</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-40">UDI-DI</TableHead>
                    <TableHead>规格型号</TableHead>
                    <TableHead className="w-44">关联注册证号</TableHead>
                    <TableHead className="w-28">发布日期</TableHead>
                    <TableHead className="w-28">官方详情</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enterpriseUdiItems.map((u) => (
                    <TableRow key={u.udi_di}>
                      <TableCell className="code font-semibold text-brand-navy">{u.udi_di}</TableCell>
                      <TableCell>
                        {u.model_slug ? (
                          <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-semibold">
                            {u.model_spec}
                          </TextLink>
                        ) : (
                          <span className="font-semibold text-ink">{u.model_spec}</span>
                        )}
                      </TableCell>
                      <TableCell className="code">{u.reg_no}</TableCell>
                      <TableCell className="tabular-nums text-ink-muted">{u.publish_date ?? "—"}</TableCell>
                      <TableCell>
                        <a
                          href={u.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                        >
                          <span>UDID 详情</span>
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <Descriptions
            columns={2}
            items={[
              {
                term: "代表创新注册证",
                value:
                  record.slug === "united-imaging" ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <TextLink to="/regulation/registrations?q=国械注准20223061141&tab=cert" className="code font-semibold">
                        国械注准20223061141
                      </TextLink>
                      <span className="caption text-ink-muted">· 器审受理号 CQZ2200057</span>
                    </div>
                  ) : record.slug === "microport" ? (
                    <TextLink to="/regulation/registrations?q=国械注准20223010108&tab=cert" className="code font-semibold">
                      国械注准20223010108（图迈腹腔内窥镜手术系统）
                    </TextLink>
                  ) : (
                    <TextLink to={`/regulation/registrations?q=${encodeURIComponent(record.title)}&tab=cert`}>
                      查询注册证记录
                    </TextLink>
                  ),
              },
              {
                term: "关联技术路线",
                value:
                  record.slug === "united-imaging" ? (
                    <TextLink to="/products/umr-jupiter?section=technology" className="font-semibold">
                      uMR Jupiter · 5.0 T 超导磁体与 8 通道多源并行射频发射系统
                    </TextLink>
                  ) : record.slug === "microport" ? (
                    <TextLink to="/products/toumai-mt-1000?section=technology" className="font-semibold">
                      图迈 MT-1000 · 四臂主从遥操作微创外科技术路线
                    </TextLink>
                  ) : (
                    <TextLink to="/products">查看产品型号与技术路线</TextLink>
                  ),
              },
              {
                term: "执行专用安全标准",
                value:
                  record.slug === "united-imaging" ? (
                    <TextLink to="/standards?q=YY+9706.233-2021" className="code font-semibold">
                      YY 9706.233-2021
                    </TextLink>
                  ) : (
                    <TextLink to="/standards?q=GB+9706.1-2020" className="code font-semibold">
                      GB 9706.1-2020
                    </TextLink>
                  ),
              },
              {
                term: "海关贸易对照",
                value: (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <TextLink to="/trade" className="font-semibold">
                      进出口贸易
                    </TextLink>
                    {record.category === "mri" && (
                      <TextLink to="/trade?tab=hs&q=90181310#trade-query">8 位海关税号 90181310</TextLink>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </section>

      {/* 区块 3：经营与研发（单张嵌入统计图，通过标签在研发投入占比与主营业务结构间切换） */}
      <section id="mod-rd" aria-labelledby="ent-finance-heading" className="relative grid scroll-mt-20 gap-4 border-t border-border pt-8">
        <span id="mod-segments" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 scroll-mt-20" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="ent-finance-heading">经营与研发</span>
          </SectionTitle>

          {record.slug === "united-imaging" && (
            <div
              role="tablist"
              aria-label="经营与研发统计切换"
              className="inline-flex border border-border bg-surface-sunken p-0.5"
            >
              <button
                id="tab-ent-rd"
                type="button"
                role="tab"
                aria-selected={chartTab === "rd"}
                aria-controls="panel-ent-finance"
                onClick={() => setChartTab("rd")}
                className={cn(
                  "cursor-pointer px-3 py-1.5 body-sm font-semibold transition-colors focus-ring",
                  chartTab === "rd" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                )}
              >
                研发投入占比
              </button>
              <button
                id="tab-ent-segments"
                type="button"
                role="tab"
                aria-selected={chartTab === "segments"}
                aria-controls="panel-ent-finance"
                onClick={() => setChartTab("segments")}
                className={cn(
                  "cursor-pointer px-3 py-1.5 body-sm font-semibold transition-colors focus-ring",
                  chartTab === "segments" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                )}
              >
                主营业务结构
              </button>
            </div>
          )}
        </div>

        {record.slug === "united-imaging" ? (
          <div
            id="panel-ent-finance"
            role="tabpanel"
            aria-labelledby={chartTab === "rd" ? "tab-ent-rd" : "tab-ent-segments"}
            className="min-w-0"
          >
            <StatisticFigure
              key={activeStatistic.statistic_id}
              id={chartTab === "rd" ? "fig-ent-uih-rd-ratio" : "fig-ent-uih-segments"}
              variant="embedded"
              statistic={activeStatistic}
              height={288}
            />
          </div>
        ) : (
          <StatisticFigure
            key={activeStatistic.statistic_id}
            id="fig-ent-peer-benchmark"
            variant="embedded"
            statistic={activeStatistic}
            height={288}
          />
        )}
      </section>

      {/* 区块 4：财报原文与口径说明 */}
      <section id="mod-evidence" aria-labelledby="ent-evidence-heading" className="grid scroll-mt-20 gap-4 border-t border-border pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="ent-evidence-heading">财报原文与口径说明</span>
          </SectionTitle>
          <TextLink to="/sources" className="body-sm font-semibold">
            官方来源库
          </TextLink>
        </div>

        <ul className="divide-y divide-border border-y border-border">
          {evidenceDocs.length > 0 ? (
            evidenceDocs.map((doc) => (
              <li key={doc.title} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                <div className="grid min-w-0 gap-0.5">
                  <span className="font-semibold text-ink">{doc.title}</span>
                  <span className="caption text-ink-muted">{doc.page}</span>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-4 body-sm">
                  <TextLink to="/sources?q=688271-AR-2025" className="font-semibold">
                    来源档案
                  </TextLink>
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                  >
                    <span>{doc.page.includes("第 87 页") ? "年报原文第 87 页" : "查看原文"}</span>
                    <IconExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              </li>
            ))
          ) : (
            <li className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div className="grid min-w-0 gap-0.5">
                <span className="font-semibold text-ink">{record.source_title}</span>
                <span className="caption text-ink-muted">证券交易所年度报告公开披露文件</span>
              </div>
              <TextLink to="/statistics/STAT-ENT-BENCHMARK-POOL" className="shrink-0 body-sm font-semibold">
                标杆企业池画廊
              </TextLink>
            </li>
          )}

          {record.slug === "united-imaging" && (
            <li className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div className="grid min-w-0 gap-0.5">
                <span className="font-semibold text-ink">
                  中国高端医学影像装备运行监测与磁共振产业链专题报告（2026 年第 3 期）
                </span>
                <span className="caption text-ink-muted">第一章引用本企业 2025 年研发投入占比（18.99%）锁定快照</span>
              </div>
              <TextLink to="/reports/mdes-2026q3-high-end-imaging-report" className="shrink-0 body-sm font-semibold">
                阅读专题报告
              </TextLink>
            </li>
          )}
        </ul>

        <p id="mod-global" className="scroll-mt-20 caption text-ink-muted">
          口径说明：企业年报中的境外营业收入按客户归属地合并核算，包含境外子公司本地销售与服务收入，与海关进出口报关出口金额口径不同，不可直接混用。
        </p>
      </section>
    </div>
  );
}
