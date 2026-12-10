import { useEffect, useMemo } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { IconArrowsLeftRight, IconExternalLink } from "@tabler/icons-react";
import {
  REG_SEED_MRI_UDI,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type ClinicalActivationItem,
  type ModelParameterItem,
  type RegUdiItem,
  type UdiPackageSpec,
} from "@mdes/shared";
import {
  Breadcrumbs,
  Descriptions,
  EmptyState,
  SectionTitle,
  TextLink,
  type Crumb,
} from "@/components/itei";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCatalogDetail, useCatalogList, useRegUdi } from "@/lib/api/queries";

const PRODUCT_VISUALS: Record<string, { src: string; alt: string; caption: string }> = {
  "umr-jupiter": {
    src: "/images/products/umr-jupiter-5t.png",
    alt: "uMR Jupiter 5.0T 全身超导磁共振成像系统临床扫描室示意图",
    caption: "5.0 T 全身临床超导磁共振成像系统（uMR Jupiter）外观参考",
  },
  "umr-880": {
    src: "/images/products/umr-880-3t.png",
    alt: "uMR 880 3.0T 宽孔径超导磁共振成像系统临床扫描室示意图",
    caption: "3.0 T 宽孔径超导磁共振成像系统（uMR 880）外观参考",
  },
};

const HS_LABELS: Record<string, string> = {
  "90181310": "成套的核磁共振成像装置",
  "90181390": "核磁共振成像装置的零件",
  "90189080": "内窥镜辅助手术设备（手术机器人）",
};

function formatHeadlineSpec(value: string): string {
  return value
    .replace(/\.0\s*T/i, " T")
    .replace(/（([^）]+)）/g, " $1")
    .replace(/\s+/g, " ")
    .trim();
}

type ModelTechnologyRoute = {
  title: string;
  summary: string;
  key_components?: string[];
  clinical_scope?: string;
  source_label?: string;
  source_url?: string;
};

function extractTechnologyRoute(detail: Record<string, unknown> | undefined): ModelTechnologyRoute | null {
  const raw = detail?.technology_route;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== "string" || typeof obj.summary !== "string") return null;
  return {
    title: obj.title,
    summary: obj.summary,
    key_components: Array.isArray(obj.key_components)
      ? obj.key_components.filter((x): x is string => typeof x === "string")
      : undefined,
    clinical_scope: typeof obj.clinical_scope === "string" ? obj.clinical_scope : undefined,
    source_label: typeof obj.source_label === "string" ? obj.source_label : undefined,
    source_url: typeof obj.source_url === "string" ? obj.source_url : undefined,
  };
}

/**
 * 产品型号详情页（/products/:slug）：
 * - 对齐《MDES全站页面改造设计记录.md》第 4 节 uMR Jupiter 线框；
 * - 无实物照片时首屏直列核心场强、审评报告原文定位与系统组成，不使用占位图；
 * - 型号专属「技术路线」紧随「规格参数」之后，支持 ?section=technology 直达定位，跨型号比较走「型号对比」；
 * - UDI-DI 包装层级默认折叠，公开采购记录与实际应用严格分列，无装饰编号与多余徽章。
 */
export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const focusSection = searchParams.get("section");

  const detailQuery = useCatalogDetail("model", slug);
  const dealsQuery = useCatalogList({ kind: "market_deal" });
  const udiQuery = useRegUdi({ model_slug: slug }, Boolean(slug));

  const seedRecord = useMemo<CatalogRecord | undefined>(() => {
    if (!slug) return undefined;
    return V2_SEED_CATALOG_RECORDS.find((r) => r.kind === "model" && (r.slug === slug || r.id === slug));
  }, [slug]);

  const record = useMemo<CatalogRecord | undefined>(() => {
    if (detailQuery.data?.record) return detailQuery.data.record;
    return seedRecord;
  }, [detailQuery.data, seedRecord]);

  useEffect(() => {
    if (!record) return;
    if (focusSection !== "technology" && location.hash !== "#model-tech-section") return;
    const el = document.getElementById("model-tech-section");
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [record, focusSection, location.hash]);

  const liveUdiItems = useMemo<RegUdiItem[]>(() => {
    if (!record) return [];
    if (udiQuery.data) return udiQuery.data.items;
    return REG_SEED_MRI_UDI.filter((u) => u.model_slug === record.slug);
  }, [record, udiQuery.data]);

  const relatedDeals = useMemo<CatalogRecord[]>(() => {
    if (!record) return [];
    const fromApi = dealsQuery.data?.items ?? V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "market_deal");
    return fromApi.filter((d) => String(d.detail?.model_slug ?? "") === record.slug);
  }, [record, dealsQuery.data]);

  if (!record) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8">
        <Breadcrumbs items={[{ label: "产品", href: "/products" }, { label: slug ?? "未知型号" }]} />
        <h1 className="title-page text-ink">未找到指定的产品型号档案</h1>
        <EmptyState
          title={`未收录标识为「${slug ?? ""}」的产品型号`}
          description="请返回产品型号库检索已收录型号，或通过注册证号查找关联型号。"
          action={
            <Button asChild variant="primary">
              <Link to="/products">返回产品型号库</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const d = record.detail ?? {};
  const manufacturerSlug = typeof d.manufacturer_slug === "string" ? d.manufacturer_slug : "";
  const manufacturerName = typeof d.manufacturer_name === "string" ? d.manufacturer_name : "—";
  const comparePeerSlug = typeof d.compare_peer_slug === "string" ? d.compare_peer_slug : "";
  const comparePeerLabel = typeof d.compare_peer_label === "string" ? d.compare_peer_label : "";
  const composition = Array.isArray(d.composition) ? (d.composition as string[]) : [];
  const parameters = Array.isArray(d.parameters) ? (d.parameters as ModelParameterItem[]) : [];
  const udiPackages = Array.isArray(d.udi_packages) ? (d.udi_packages as UdiPackageSpec[]) : [];
  const activations = Array.isArray(d.clinical_activations) ? (d.clinical_activations as ClinicalActivationItem[]) : [];
  // 优先读取当前记录的结构化技术路线，兼容旧库缓存时回落至最新种子中该型号的专属核验记录（彻底杜绝 3.0 T 错配 5.0 T）
  const techRoute = extractTechnologyRoute(d) ?? extractTechnologyRoute(seedRecord?.detail);
  const certNo = typeof d.cert_no === "string" ? d.cert_no : "";
  const reviewAcceptanceNo = typeof d.review_acceptance_no === "string" ? d.review_acceptance_no : "";
  const reviewReportUrl = typeof d.review_report_url === "string" ? d.review_report_url : (record.source_url ?? "");
  const standardCode = typeof d.standard_code === "string" ? d.standard_code : "";
  const hsCodes = Array.isArray(d.hs_codes) ? (d.hs_codes as string[]) : [];

  const breadcrumbs: Crumb[] =
    record.category === "mri"
      ? [
          { label: "产品", href: "/products" },
          { label: "医学影像", href: "/products?category=mri" },
          { label: "磁共振", href: "/markets?category=mri" },
          { label: record.code ?? record.title },
        ]
      : [
          { label: "产品", href: "/products" },
          { label: "有源手术器械", href: "/products?category=surgical-robot" },
          { label: "手术机器人", href: "/markets?category=surgical-robot" },
          { label: record.code ?? record.title },
        ];

  const primaryParam = parameters[0];
  const reviewLinkLabel = record.source_page
    ? `审评报告${record.source_page}`
    : (primaryParam?.source_label ?? "技术审评依据");
  const productVisual = PRODUCT_VISUALS[record.slug];

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
      {/* 头部：面包屑 + 型号名 + 制造企业 + 顶部比较按钮 + 写实产品配图（有图型号）与首屏核心参数 */}
      <header className="grid min-w-0 gap-4 border-b border-border pb-6">
        <Breadcrumbs items={breadcrumbs} />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid min-w-0 gap-2">
            <h1 className="title-page text-ink">{record.title}</h1>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 body-sm text-ink-muted">
              {manufacturerSlug ? (
                <TextLink to={`/enterprises/${encodeURIComponent(manufacturerSlug)}`} className="font-semibold">
                  {manufacturerName} → 企业档案
                </TextLink>
              ) : (
                <span className="font-semibold text-ink">{manufacturerName}</span>
              )}
              {certNo && (
                <>
                  <span aria-hidden="true">·</span>
                  <TextLink to={`/regulation/registrations?q=${encodeURIComponent(certNo)}&tab=cert`} className="code">
                    {certNo}
                  </TextLink>
                </>
              )}
              {reviewAcceptanceNo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="code">受理号 {reviewAcceptanceNo}</span>
                </>
              )}
            </div>
          </div>

          {comparePeerSlug && comparePeerLabel && (
            <Button asChild variant="secondary">
              <Link to={`/products?compare=${encodeURIComponent(record.slug)},${encodeURIComponent(comparePeerSlug)}`}>
                <IconArrowsLeftRight aria-hidden="true" />
                与 {comparePeerLabel} 比较
              </Link>
            </Button>
          )}
        </div>

        {(primaryParam || composition.length > 0 || productVisual) && (
          <div
            className={
              productVisual
                ? "grid gap-5 border-t border-border pt-4 lg:grid-cols-12 lg:items-start"
                : "grid gap-2 border-t border-border pt-4"
            }
          >
            <div className={productVisual ? "grid min-w-0 content-start gap-3 lg:col-span-7" : "grid min-w-0 gap-2"}>
              {primaryParam && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 body">
                  <span className="font-semibold text-brand-navy">{formatHeadlineSpec(primaryParam.value)}</span>
                  {reviewReportUrl && (
                    <a
                      href={reviewReportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                    >
                      <span>{reviewLinkLabel}</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  )}
                </div>
              )}

              {composition.length > 0 && (
                <p className="body-sm text-ink">
                  <span className="font-semibold text-ink-muted">系统组成：</span>
                  <span>{composition.join(" → ")}</span>
                </p>
              )}

              {liveUdiItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2 body-sm">
                  <span>
                    <span className="text-ink-muted">国家药监局 UDI-DI：</span>
                    <strong className="code font-semibold text-brand-navy">{liveUdiItems[0]!.udi_di}</strong>
                  </span>
                  <a
                    href={liveUdiItems[0]!.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                  >
                    <span>UDID 官方详情</span>
                    <IconExternalLink size={13} aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>

            {productVisual && (
              <figure
                data-testid={`product-visual-${record.slug}`}
                className="grid min-w-0 border border-border bg-surface-sunken lg:col-span-5"
              >
                <img
                  src={productVisual.src}
                  alt={productVisual.alt}
                  width={880}
                  height={657}
                  className="block h-auto w-full object-cover"
                />
                <figcaption className="border-t border-border px-3 py-2 caption text-ink-muted">
                  {productVisual.caption}
                </figcaption>
              </figure>
            )}
          </div>
        )}
      </header>

      {/* 规格参数与默认折叠的 UDI-DI 包装层级 */}
      <section aria-labelledby="model-specs-heading" className="grid min-w-0 gap-4">
        <SectionTitle level={2} as="h2">
          <span id="model-specs-heading">规格参数</span>
        </SectionTitle>

        <Table>
          <TableCaption className="sr-only">{record.title}技术规格参数与出处表</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-48">规格参数</TableHead>
              <TableHead>核定参数值（含单位）</TableHead>
              <TableHead className="w-72">出处与页码</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {parameters.map((param) => (
              <TableRow key={param.key}>
                <TableCell className="font-semibold text-ink">{param.label}</TableCell>
                <TableCell className="font-semibold text-brand-navy">
                  {param.key === "safety_standard" ? (
                    <TextLink to={`/standards?q=${encodeURIComponent(param.value)}`} className="code font-semibold">
                      {param.value}
                    </TextLink>
                  ) : (
                    param.value
                  )}
                </TableCell>
                <TableCell>
                  {param.source_url ? (
                    <a
                      href={param.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                    >
                      <span>{param.source_label}</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  ) : (
                    <span className="body-sm text-ink-muted">{param.source_label}</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {(liveUdiItems.length > 0 || udiPackages.length > 0) && (
          <details className="min-w-0 border border-border bg-surface">
            <summary className="cursor-pointer bg-surface-sunken px-4 py-3 body font-semibold text-brand-navy focus-ring">
              UDI-DI 标识与包装层级（{liveUdiItems.length > 0 ? liveUdiItems.length : udiPackages.length} 条）
            </summary>
            <div className="min-w-0 border-t border-border p-4">
              {liveUdiItems.length > 0 ? (
                <Table dense>
                  <TableCaption className="sr-only">国家药监局 UDI-DI 包装标识明细表</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-44">产品标识（UDI-DI）</TableHead>
                      <TableHead className="w-24">发码机构</TableHead>
                      <TableHead className="w-48">关联注册证号</TableHead>
                      <TableHead>包装层级与分类</TableHead>
                      <TableHead className="w-28">发布日期</TableHead>
                      <TableHead className="w-32">官方详情</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {liveUdiItems.map((u) => (
                      <TableRow key={u.udi_di}>
                        <TableCell className="code font-semibold text-brand-navy">{u.udi_di}</TableCell>
                        <TableCell>{u.issuing_agency}</TableCell>
                        <TableCell className="code">{u.reg_no}</TableCell>
                        <TableCell className="text-ink-muted">
                          {u.package_level} · {u.category_code}
                        </TableCell>
                        <TableCell className="tabular-nums text-ink-muted">{u.publish_date ?? "—"}</TableCell>
                        <TableCell>
                          <a
                            href={u.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                          >
                            <span>UDID 官方详情</span>
                            <IconExternalLink size={12} aria-hidden="true" />
                          </a>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <Table dense>
                  <TableCaption className="sr-only">UDI-DI 包装标识层级明细表</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-48">产品标识（UDI-DI）</TableHead>
                      <TableHead className="w-60">包装层级</TableHead>
                      <TableHead className="w-24 text-right">单包数量</TableHead>
                      <TableHead>规格说明</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {udiPackages.map((u) => (
                      <TableRow key={u.udi_di}>
                        <TableCell className="code font-semibold text-brand-navy">{u.udi_di}</TableCell>
                        <TableCell>{u.package_level}</TableCell>
                        <TableCell className="text-right tabular-nums">{u.quantity_per_pack}</TableCell>
                        <TableCell className="text-ink-muted">{u.spec_note}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </details>
        )}
      </section>

      {/* 技术路线（紧随规格参数之后，按具体型号展示工作原理、核心部件、标准与出处；跨型号比较归入型号对比） */}
      <section
        id="model-tech-section"
        aria-labelledby="model-tech-heading"
        className="grid min-w-0 scroll-mt-16 gap-4 border-t border-border pt-8"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="model-tech-heading">技术路线</span>
          </SectionTitle>
          {comparePeerSlug && comparePeerLabel && (
            <TextLink
              to={`/products?compare=${encodeURIComponent(record.slug)},${encodeURIComponent(comparePeerSlug)}`}
              className="body-sm font-semibold"
            >
              型号对比（与 {comparePeerLabel} 并排比较） →
            </TextLink>
          )}
        </div>

        <Descriptions
          columns={2}
          items={[
            {
              term: "技术方案",
              value: (
                <span className="font-semibold text-brand-navy">
                  {techRoute?.title ?? "详见该型号注册技术审评依据与产品规格参数"}
                </span>
              ),
              full: true,
            },
            ...(techRoute?.summary
              ? [
                  {
                    term: "原理与架构说明",
                    value: techRoute.summary,
                    full: true,
                  },
                ]
              : []),
            ...(techRoute?.key_components && techRoute.key_components.length > 0
              ? [
                  {
                    term: "关键组成部分",
                    value: techRoute.key_components.join("；"),
                    full: true,
                  },
                ]
              : []),
            ...(techRoute?.clinical_scope
              ? [
                  {
                    term: "核准临床适用范围",
                    value: techRoute.clinical_scope,
                  },
                ]
              : []),
            {
              term: "执行专用安全标准",
              value: standardCode ? (
                <TextLink to={`/standards?q=${encodeURIComponent(standardCode)}`} className="code font-semibold">
                  {standardCode} → 标准目录
                </TextLink>
              ) : (
                <TextLink to="/standards?q=GB+9706.1-2020" className="code font-semibold">
                  GB 9706.1-2020 → 标准目录
                </TextLink>
              ),
            },
            ...(techRoute?.source_label
              ? [
                  {
                    term: "核验出处",
                    value: techRoute.source_url ? (
                      <a
                        href={techRoute.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                      >
                        <span>{techRoute.source_label}</span>
                        <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                      </a>
                    ) : (
                      <span className="body-sm text-ink-muted">{techRoute.source_label}</span>
                    ),
                    full: true,
                  },
                ]
              : []),
          ]}
        />
      </section>

      {/* 注册与准入 */}
      <section aria-labelledby="model-reg-heading" className="grid min-w-0 gap-4 border-t border-border pt-8">
        <SectionTitle level={2} as="h2">
          <span id="model-reg-heading">注册与准入</span>
        </SectionTitle>
        <Descriptions
          columns={2}
          items={[
            {
              term: "关联医疗器械注册证",
              value: certNo ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <TextLink
                    to={`/regulation/registrations?q=${encodeURIComponent(certNo)}&tab=cert`}
                    className="code font-semibold"
                  >
                    {certNo} → 证书记录
                  </TextLink>
                  <TextLink to={`/products?cert=${encodeURIComponent(certNo)}`} className="caption">
                    同证覆盖型号
                  </TextLink>
                </div>
              ) : (
                "—"
              ),
            },
            {
              term: "器审受理号",
              value: reviewAcceptanceNo ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="code font-semibold text-brand-navy">{reviewAcceptanceNo}</span>
                  {reviewReportUrl && (
                    <a
                      href={reviewReportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                    >
                      <span>{reviewLinkLabel}</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  )}
                </div>
              ) : (
                "见注册批件公开范围"
              ),
            },
          ]}
        />
      </section>

      {/* 公开采购记录 */}
      <section aria-labelledby="model-deals-heading" className="grid min-w-0 gap-4 border-t border-border pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="model-deals-heading">公开采购记录</span>
          </SectionTitle>
          {record.category === "mri" && (
            <TextLink to="/markets?category=mri&region=陕西&period=2024" className="body-sm font-semibold">
              磁共振市场样本（陕西 2024）
            </TextLink>
          )}
        </div>

        {relatedDeals.length === 0 ? (
          <p className="border border-border bg-surface-sunken px-4 py-3 body-sm text-ink-muted">
            暂无绑定的公开采购公告记录，可前往{" "}
            <TextLink to={`/markets${record.category ? `?category=${encodeURIComponent(record.category)}` : ""}`}>
              品类市场
            </TextLink>{" "}
            查阅同类公开采购记录。
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {relatedDeals.map((deal) => {
              const dd = deal.detail ?? {};
              const buyer = typeof dd.buyer === "string" ? dd.buyer : deal.title;
              const pCode = typeof dd.project_code === "string" ? dd.project_code : (deal.code ?? "");
              const annDate = typeof dd.announcement_date === "string" ? dd.announcement_date : (deal.period ?? "");
              const qty = typeof dd.quantity === "number" ? dd.quantity : 1;
              const qtyUnit = typeof dd.quantity_unit === "string" ? dd.quantity_unit : "套";
              const amt = typeof dd.total_amount_cny_wan === "number" ? dd.total_amount_cny_wan : null;
              const currency = typeof dd.currency === "string" ? dd.currency : "人民币";
              const annUrl = typeof dd.announcement_url === "string" ? dd.announcement_url : (deal.source_url ?? "");

              return (
                <li key={deal.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                  <div className="grid min-w-0 gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 body">
                      <span className="font-semibold text-ink">{buyer}</span>
                      <span className="code text-brand-navy">{pCode}</span>
                      <span className="caption tabular-nums text-ink-muted">· {annDate}</span>
                    </div>
                    <p className="body-sm text-ink">
                      <span className="font-semibold tabular-nums text-brand-navy">
                        {qty} {qtyUnit} · {amt !== null ? `${currency} ${amt.toLocaleString("zh-CN")} 万元` : "见原公告"}
                      </span>
                    </p>
                  </div>

                  {annUrl && (
                    <a
                      href={annUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 max-w-full items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                    >
                      <span>{deal.source_title}</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 实际应用（与公开采购记录严格分列） */}
      <section aria-labelledby="model-activations-heading" className="grid min-w-0 gap-4 border-t border-border pt-8">
        <SectionTitle level={2} as="h2">
          <span id="model-activations-heading">实际应用</span>
        </SectionTitle>

        {activations.length === 0 ? (
          <p className="border border-border bg-surface-sunken px-4 py-3 body-sm text-ink-muted">
            暂无公开的临床装机启用公告记录。
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {activations.map((act) => (
              <li key={`${act.hospital}-${act.activated_date}`} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 body">
                    <span className="font-semibold text-ink">{act.hospital}</span>
                    <span className="caption text-ink-muted">
                      {act.city} · {act.activated_date} 开机启用 · {act.notice_date} 公告
                    </span>
                  </div>
                  <p className="body-sm text-ink-muted">{act.summary}</p>
                </div>

                <a
                  href={act.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 max-w-full items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                >
                  <span>{act.source_title}</span>
                  <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 所属品类与进出口贸易关联 */}
      <section aria-labelledby="model-trade-heading" className="grid min-w-0 gap-4 border-t border-border pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="model-trade-heading">所属品类与进出口贸易</span>
          </SectionTitle>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 body-sm font-semibold">
            {record.category && (
              <TextLink to={`/markets?category=${encodeURIComponent(record.category)}`}>
                {record.category === "mri" ? "磁共振市场样本" : "所属品类市场"}
              </TextLink>
            )}
            {record.category === "mri" && (
              <TextLink to="/statistics/STAT-TRD-MRI-HS8">整机与零件进口统计</TextLink>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {hsCodes.map((hs) => (
            <div key={hs} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface-sunken px-4 py-3.5">
              <div className="grid min-w-0 gap-0.5">
                <span className="code font-semibold text-brand-navy">8 位海关税号 {hs}</span>
                <span className="body-sm text-ink">{HS_LABELS[hs] ?? "医疗器械相关海关税号"}</span>
              </div>
              <TextLink to={`/trade?tab=hs&q=${encodeURIComponent(hs)}#trade-query`} className="shrink-0 body-sm font-semibold">
                进出口贸易查询
              </TextLink>
            </div>
          ))}
        </div>

        <p className="caption text-ink-muted">海关税号按商品类别归集，不区分场强与单一品牌。</p>
      </section>
    </div>
  );
}
