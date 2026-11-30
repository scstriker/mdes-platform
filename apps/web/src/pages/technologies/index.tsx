import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { IconExternalLink } from "@tabler/icons-react";
import { matchesQuery, V2_SEED_CATALOG_RECORDS, type CatalogRecord } from "@mdes/shared";
import sceneMriClinical from "@/assets/visuals/scene-mri-clinical.webp";
import {
  Breadcrumbs,
  DataTable,
  Descriptions,
  EmptyState,
  SectionTitle,
  TextLink,
  type DataTableColumn,
} from "@/components/itei";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { useCatalogDetail, useCatalogList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";

type RouteComparisonItem = {
  route: string;
  field_strength: string;
  key_advantage: string;
  representative_model: string;
  model_href: string;
  evidence_label: string;
  evidence_url: string;
};

/**
 * 核心技术路线专题页（/technologies 与 /technologies/:slug）：
 * - 保留工作原理摘要（配 5T 临床磁共振场景图）→ 技术路线对比表 → 默认折叠的审评与标准原文依据；
 * - 移除 01–03 分节编号、红边说明块与重复型号卡片。
 */
export default function TechnologiesPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawQ = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "";
  const trimmedQ = rawQ.trim();

  const listQuery = useCatalogList({
    kind: "technology",
    category: category || undefined,
    q: trimmedQ || undefined,
  });

  const detailQuery = useCatalogDetail("technology", slug, Boolean(slug));

  const techList = useMemo<CatalogRecord[]>(() => {
    if (listQuery.data) {
      return listQuery.data.items;
    }
    return V2_SEED_CATALOG_RECORDS.filter((r) => {
      if (r.kind !== "technology") return false;
      if (category && r.category !== category) return false;
      if (trimmedQ) {
        const hay = `${r.id} ${r.slug} ${r.title} ${r.subtitle} ${r.code ?? ""} ${r.tags.join(" ")} ${JSON.stringify(r.summary_fields)}`;
        if (!matchesQuery(hay, trimmedQ)) return false;
      }
      return true;
    });
  }, [listQuery.data, category, trimmedQ]);

  const activeRecord = useMemo<CatalogRecord | undefined>(() => {
    if (slug) {
      if (detailQuery.data?.record) return detailQuery.data.record;
      return V2_SEED_CATALOG_RECORDS.find((r) => r.kind === "technology" && (r.slug === slug || r.id === slug));
    }
    return techList[0];
  }, [slug, detailQuery.data, techList]);

  const routeComparisons = useMemo<RouteComparisonItem[]>(() => {
    const raw = activeRecord?.detail?.route_comparisons;
    return Array.isArray(raw) ? (raw as RouteComparisonItem[]) : [];
  }, [activeRecord]);

  const workingPrinciple =
    typeof activeRecord?.detail?.working_principle === "string" ? activeRecord.detail.working_principle : "";

  const routeColumns = useMemo<DataTableColumn<RouteComparisonItem>[]>(
    () => [
      {
        key: "route",
        title: "技术路线与射频体制",
        primary: true,
        cell: (row) => <span className="font-semibold text-brand-navy">{row.route}</span>,
      },
      {
        key: "field_strength",
        title: "主磁场强度",
        type: "code",
        colClassName: "w-28",
      },
      {
        key: "key_advantage",
        title: "工程与临床适用特点",
      },
      {
        key: "representative_model",
        title: "代表型号",
        colClassName: "w-36",
        cell: (row) => (
          <TextLink to={row.model_href} className="font-semibold">
            {row.representative_model}
          </TextLink>
        ),
      },
      {
        key: "evidence_label",
        title: "审评与技术依据",
        colClassName: "w-52",
        cell: (row) => (
          <a
            href={row.evidence_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
          >
            <span>{row.evidence_label}</span>
            <IconExternalLink size={14} aria-hidden="true" />
          </a>
        ),
      },
    ],
    [],
  );

  function updateSearchParam(key: "q" | "category", value: string) {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  }

  if (slug && !activeRecord && detailQuery.isError) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-10 md:px-8">
        <Breadcrumbs items={[{ label: "技术路线", href: "/technologies" }, { label: slug }]} />
        <h1 className="title-page text-ink">未找到指定的技术路线档案</h1>
        <EmptyState
          title={`未收录标识为「${slug}」的技术路线记录`}
          description="请返回技术路线页面查看已收录的医疗装备技术路线与审评依据。"
          action={
            <Button asChild variant="primary">
              <Link to="/technologies">返回技术路线</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
      {/* 页头与轻量筛选栏 */}
      <header className="grid gap-4 border-b border-border pb-6">
        {slug && activeRecord && (
          <Breadcrumbs
            items={[
              { label: "技术路线", href: "/technologies" },
              { label: activeRecord.subkind ?? "医学影像核心技术" },
            ]}
          />
        )}

        {activeRecord ? (
          <div className="grid gap-2">
            <p className="caption text-ink-muted">
              {activeRecord.subkind ?? "核心技术路线"} · {activeRecord.period ?? "2022–2026"}
            </p>
            <h1 className="title-page text-ink">{activeRecord.title}</h1>
            <p className="body text-ink-muted">{activeRecord.subtitle}</p>
          </div>
        ) : (
          <div className="grid gap-3">
            <h1 className="title-page text-ink">医疗器械技术路线</h1>
            <EmptyState
              title="未找到匹配当前检索词的技术路线"
              description="请清除关键词或切换品类，查看 5 T 全身超导磁共振技术专题。"
              action={
                <Button variant="secondary" onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>
                  重置筛选
                </Button>
              }
            />
          </div>
        )}

        {!slug && (
          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-end gap-3">
              <div className="grid w-44 gap-1">
                <label htmlFor="tech-category-select" className="label text-ink-muted">
                  装备品类
                </label>
                <select
                  id="tech-category-select"
                  value={category}
                  onChange={(e) => updateSearchParam("category", e.target.value)}
                  className={cn(controlClass, "h-10")}
                >
                  <option value="">全部领域</option>
                  <option value="mri">磁共振成像</option>
                </select>
              </div>
              <div className="grid w-64 max-w-full gap-1">
                <label htmlFor="tech-search-input" className="label text-ink-muted">
                  技术特征或标准检索
                </label>
                <input
                  id="tech-search-input"
                  type="search"
                  value={rawQ}
                  onChange={(e) => updateSearchParam("q", e.target.value)}
                  placeholder="检索 5T、并行射频、YY 9706.233…"
                  className={cn(controlClass, "h-10")}
                />
              </div>
            </div>
            <span className="caption tabular-nums text-ink-muted">共 {techList.length} 项技术专题</span>
          </div>
        )}
      </header>

      {activeRecord && (
        <>
          {/* 工作原理摘要 + 临床使用场景图 */}
          <section aria-labelledby="tech-principle-heading" className="grid gap-5">
            <SectionTitle level={2} as="h2">
              <span id="tech-principle-heading">工作原理与临床场景</span>
            </SectionTitle>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <div className="grid min-w-0 gap-4 lg:col-span-7">
                <p className="body text-ink">{workingPrinciple}</p>

                <Descriptions
                  columns={1}
                  items={activeRecord.summary_fields.map((sf) => ({
                    term: sf.label,
                    value: sf.href ? (
                      sf.href.startsWith("http") ? (
                        <a
                          href={sf.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                        >
                          <span>{sf.value}</span>
                          <IconExternalLink size={14} aria-hidden="true" />
                        </a>
                      ) : (
                        <TextLink to={sf.href} className="font-semibold">
                          {sf.value}
                        </TextLink>
                      )
                    ) : (
                      sf.value
                    ),
                  }))}
                />
              </div>

              <figure className="grid min-w-0 gap-2 lg:col-span-5">
                <img
                  src={sceneMriClinical}
                  alt="5T 临床磁共振检查室场景"
                  width={960}
                  height={536}
                  className="block h-auto w-full border border-border object-cover"
                />
                <figcaption className="caption text-ink-muted">
                  5 T 临床磁共振检查室与操作控制间使用环境示意
                </figcaption>
              </figure>
            </div>
          </section>

          {/* 技术路线对比表 */}
          <section aria-labelledby="tech-comparison-heading" className="grid gap-4 border-t border-border pt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <SectionTitle level={2} as="h2">
                <span id="tech-comparison-heading">超导磁共振技术路线对比</span>
              </SectionTitle>
              <TextLink to="/products?compare=umr-jupiter,umr-880" className="body-sm font-semibold">
                uMR Jupiter 与 uMR 880 参数比较
              </TextLink>
            </div>

            <DataTable
              caption="超导磁共振核心技术路线对比表"
              columns={routeColumns}
              data={routeComparisons}
              getRowId={(r) => r.route}
            />
          </section>

          {/* 默认折叠的审评与标准原文依据 */}
          <section aria-labelledby="tech-evidence-heading" className="grid gap-4 border-t border-border pt-8">
            <SectionTitle level={2} as="h2">
              <span id="tech-evidence-heading">审评与标准原文依据</span>
            </SectionTitle>

            <details className="border border-border bg-surface">
              <summary className="cursor-pointer bg-surface-sunken px-4 py-3 body font-semibold text-brand-navy focus-ring">
                展开审评报告、强制性行业标准与审查指导原则原文（3 项）
              </summary>
              <div className="divide-y divide-border border-t border-border px-4 body-sm text-ink">
                <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="grid min-w-0 gap-0.5">
                    <span className="font-semibold text-ink">
                      技术审评报告 CQZ2200057 第 4 页（5 T 超导磁体与 8 通道射频结构）
                    </span>
                    <span className="caption text-ink-muted">
                      国家药品监督管理局医疗器械技术审评中心 · 关联证号 国械注准20223061141
                    </span>
                  </div>
                  <a
                    href="https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-link hover:underline focus-ring"
                  >
                    <span>审评报告第 4 页</span>
                    <IconExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="grid min-w-0 gap-0.5">
                    <span className="font-semibold text-ink">
                      YY 9706.233-2021《医用电气设备 第2-33部分：医疗诊断用磁共振设备的基本安全和基本性能专用要求》
                    </span>
                    <span className="caption text-ink-muted">
                      强制性行业标准 · 2023-05-01 实施 · 代替 YY 0319-2008
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-4">
                    <TextLink to="/standards?q=YY+9706.233-2021" className="font-semibold">
                      标准详情
                    </TextLink>
                    <a
                      href="https://std.samr.gov.cn/hb/search/stdHBDetailed?id=BFEAFC933D0A5285E05397BE0A0A7BFB"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                    >
                      <span>全国标准信息公共服务平台</span>
                      <IconExternalLink size={14} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="grid min-w-0 gap-0.5">
                    <span className="font-semibold text-ink">
                      磁共振成像系统注册审查指导原则（2024 年修订版）
                    </span>
                    <span className="caption text-ink-muted">
                      国家药监局通告 2024 年第 18 号 · 比吸收率（SAR）控制与信噪比评价要求
                    </span>
                  </div>
                  <TextLink
                    to="/regulation/registrations?subkind=guideline&q=磁共振"
                    className="shrink-0 font-semibold"
                  >
                    审查指导原则记录
                  </TextLink>
                </div>
              </div>
            </details>
          </section>
        </>
      )}
    </div>
  );
}
