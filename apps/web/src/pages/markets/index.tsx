import { useMemo } from "react";
import { useParams, useSearchParams } from "react-router";
import { IconExternalLink, IconRotate } from "@tabler/icons-react";
import {
  matchesQuery,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type ClinicalActivationItem,
} from "@mdes/shared";
import {
  DataTable,
  SectionTitle,
  TextLink,
  type DataTableColumn,
} from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/input";
import { useCatalogList } from "@/lib/api/queries";
import { cn } from "@/lib/utils";

const CATEGORY_OPTIONS = [
  { value: "", label: "全部品类" },
  { value: "mri", label: "磁共振成像" },
  { value: "surgical-robot", label: "手术机器人" },
] as const;

const REGION_OPTIONS = [
  { value: "", label: "全部地区" },
  { value: "陕西", label: "陕西" },
  { value: "河南", label: "河南" },
] as const;

const PERIOD_OPTIONS = [
  { value: "", label: "全部年份" },
  { value: "2024", label: "2024" },
  { value: "2023", label: "2023" },
] as const;

const KNOWN_CATEGORY_SLUGS = new Set(["mri", "surgical-robot"]);

type MarketDealRow = {
  id: string;
  slug: string;
  buyer: string;
  projectCode: string;
  region: string;
  announcementDate: string;
  modelName: string;
  modelSlug: string;
  quantityText: string;
  amountText: string;
  sourceTitle: string;
  announcementUrl: string;
  subkind: string;
};

function mapDealRecordToRow(rec: CatalogRecord): MarketDealRow {
  const d = rec.detail ?? {};
  const amountWan = typeof d.total_amount_cny_wan === "number" ? d.total_amount_cny_wan : null;
  const currency = typeof d.currency === "string" ? d.currency : "人民币";
  const qty = typeof d.quantity === "number" ? d.quantity : 1;
  const qtyUnit = typeof d.quantity_unit === "string" ? d.quantity_unit : "套";
  return {
    id: rec.id,
    slug: rec.slug,
    buyer: typeof d.buyer === "string" ? d.buyer : rec.title,
    projectCode: typeof d.project_code === "string" ? d.project_code : (rec.code ?? "—"),
    region: rec.region ?? "—",
    announcementDate: typeof d.announcement_date === "string" ? d.announcement_date : (rec.period ?? "—"),
    modelName: typeof d.model_name === "string" ? d.model_name : "—",
    modelSlug: typeof d.model_slug === "string" ? d.model_slug : "",
    quantityText: `${qty} ${qtyUnit}`,
    amountText: amountWan !== null ? `${currency} ${amountWan.toLocaleString("zh-CN")} 万元` : "见原公告",
    sourceTitle: rec.source_title,
    announcementUrl: typeof d.announcement_url === "string" ? d.announcement_url : (rec.source_url ?? ""),
    subkind: rec.subkind ?? "公开招采",
  };
}

/**
 * 品类市场页（/markets 与 /markets/:slug）：
 * - 首屏直达紧凑筛选栏、公开采购记录表与已核实临床启用记录；
 * - 底部提供单行参考链接直达全国市场规模统计及海关成套装置/零件贸易查询。
 */
export default function MarketsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const slugCategory = slug && KNOWN_CATEGORY_SLUGS.has(slug) ? slug : "";
  const slugDealKey = slug && !KNOWN_CATEGORY_SLUGS.has(slug) ? slug : "";

  const category = searchParams.get("category") ?? slugCategory;
  const region = searchParams.get("region") ?? "";
  const period = searchParams.get("period") ?? "";
  const rawQ = searchParams.get("q") ?? slugDealKey;
  const trimmedQ = rawQ.trim();

  const catalogQuery = useCatalogList({
    kind: "market_deal",
    category: category || undefined,
    region: region || undefined,
    period: period || undefined,
    q: trimmedQ || undefined,
  });

  const dealRecords = useMemo(() => {
    if (catalogQuery.data) {
      return catalogQuery.data.items;
    }
    return V2_SEED_CATALOG_RECORDS.filter((rec) => {
      if (rec.kind !== "market_deal") return false;
      if (category && rec.category !== category) return false;
      if (region && rec.region !== region) return false;
      if (period && !(rec.period === period || (rec.period ?? "").startsWith(period))) return false;
      if (trimmedQ) {
        const hay = `${rec.id} ${rec.slug} ${rec.title} ${rec.subtitle} ${rec.code ?? ""} ${rec.region ?? ""} ${rec.period ?? ""} ${rec.tags.join(" ")} ${JSON.stringify(rec.summary_fields)}`;
        if (!matchesQuery(hay, trimmedQ)) return false;
      }
      return true;
    });
  }, [catalogQuery.data, category, region, period, trimmedQ]);

  const dealRows = useMemo(() => dealRecords.map(mapDealRecordToRow), [dealRecords]);

  const verifiedActivations = useMemo(() => {
    const models = V2_SEED_CATALOG_RECORDS.filter(
      (r) => r.kind === "model" && (!category || r.category === category),
    );
    const items: Array<ClinicalActivationItem & { modelSlug: string; modelLabel: string }> = [];
    for (const mdl of models) {
      const acts = (mdl.detail?.clinical_activations as ClinicalActivationItem[] | undefined) ?? [];
      for (const act of acts) {
        items.push({
          ...act,
          modelSlug: mdl.slug,
          modelLabel: mdl.code ?? mdl.title,
        });
      }
    }
    return items;
  }, [category]);

  const coveredRegions = useMemo(
    () => Array.from(new Set(dealRows.map((r) => r.region).filter((r) => r && r !== "—"))),
    [dealRows],
  );

  function updateFilter(updates: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true });
  }

  function resetFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const hasFilters = Boolean(category || region || period || trimmedQ);

  const dealColumns = useMemo<DataTableColumn<MarketDealRow>[]>(
    () => [
      {
        key: "buyer",
        title: "采购医院与项目编号",
        primary: true,
        cell: (row) => (
          <div className="grid min-w-0 gap-0.5">
            <span className="font-semibold text-ink">{row.buyer}</span>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 caption text-ink-muted">
              <span className="code text-brand-navy">{row.projectCode}</span>
              <span aria-hidden="true">·</span>
              <span>{row.region}</span>
              <span aria-hidden="true">·</span>
              <span>{row.subkind}</span>
            </div>
          </div>
        ),
      },
      {
        key: "announcementDate",
        title: "公告日期",
        type: "code",
        colClassName: "w-32",
      },
      {
        key: "modelName",
        title: "中标型号",
        colClassName: "w-36",
        cell: (row) =>
          row.modelSlug ? (
            <TextLink to={`/products/${encodeURIComponent(row.modelSlug)}`} className="font-semibold">
              {row.modelName}
            </TextLink>
          ) : (
            <span>{row.modelName}</span>
          ),
      },
      {
        key: "quantityText",
        title: "数量",
        colClassName: "w-20",
        align: "right",
      },
      {
        key: "amountText",
        title: "成交金额",
        colClassName: "w-40",
        align: "right",
        cell: (row) => <span className="font-semibold tabular-nums text-brand-navy">{row.amountText}</span>,
      },
      {
        key: "announcementUrl",
        title: "官方公告原文",
        colClassName: "w-40",
        cell: (row) =>
          row.announcementUrl ? (
            <a
              href={row.announcementUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
            >
              <span>查看成交公告</span>
              <IconExternalLink size={14} aria-hidden="true" />
            </a>
          ) : (
            <span className="text-ink-muted">—</span>
          ),
      },
    ],
    [],
  );

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
      <PageHead
        title="品类市场"
        action={
          hasFilters ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <IconRotate size={14} aria-hidden="true" />
              重置筛选
            </Button>
          ) : undefined
        }
      />

      {/* 紧凑单行筛选栏 */}
      <div
        role="region"
        aria-label="品类市场筛选"
        className="grid grid-cols-1 gap-3 border border-border bg-surface-sunken p-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="grid gap-1">
          <label htmlFor="markets-category-select" className="caption font-semibold text-ink-muted">
            产品品类
          </label>
          <select
            id="markets-category-select"
            value={category}
            onChange={(e) => updateFilter({ category: e.target.value })}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1">
          <label htmlFor="markets-region-select" className="caption font-semibold text-ink-muted">
            采购地区
          </label>
          <select
            id="markets-region-select"
            value={region}
            onChange={(e) => updateFilter({ region: e.target.value })}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1">
          <label htmlFor="markets-period-select" className="caption font-semibold text-ink-muted">
            公告年份
          </label>
          <select
            id="markets-period-select"
            value={period}
            onChange={(e) => updateFilter({ period: e.target.value })}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1">
          <label htmlFor="markets-keyword-input" className="caption font-semibold text-ink-muted">
            项目编号 / 医院 / 型号
          </label>
          <input
            id="markets-keyword-input"
            type="search"
            value={rawQ}
            onChange={(e) => updateFilter({ q: e.target.value })}
            placeholder="如 西安交大、WXZB(2024)-016、uMR Jupiter"
            className={cn(controlClass, "h-9 body-sm")}
          />
        </div>
      </div>

      {/* 公开采购记录主表 */}
      <section aria-labelledby="public-procurement-heading" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <SectionTitle level={2} as="h2">
            <span id="public-procurement-heading">公开采购记录</span>
          </SectionTitle>
          <span className="caption tabular-nums text-ink-muted">
            共 {dealRows.length} 笔{coveredRegions.length > 0 ? ` · ${coveredRegions.join("、")}` : ""}
          </span>
        </div>

        <DataTable
          caption="公开采购记录"
          columns={dealColumns}
          data={dealRows}
          getRowId={(r) => r.id}
          loading={catalogQuery.isLoading && !catalogQuery.data && dealRows.length === 0}
          empty="当前筛选条件下暂无公开采购记录，请调整或重置筛选。"
        />
      </section>

      {/* 已核实医院临床启用记录（与采购中标记录分列） */}
      {verifiedActivations.length > 0 && (
        <section aria-labelledby="markets-activations-heading" className="grid gap-3 border-t border-border pt-6">
          <SectionTitle level={2} as="h2">
            <span id="markets-activations-heading">已核实临床启用记录</span>
          </SectionTitle>

          <ul className="divide-y divide-border border-y border-border">
            {verifiedActivations.map((act) => (
              <li
                key={`${act.hospital}-${act.activated_date}`}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-3.5"
              >
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-ink">{act.hospital}</span>
                    <span className="caption text-ink-muted">
                      {act.city} · {act.activated_date} 启用
                    </span>
                  </div>
                  <p className="body-sm text-ink-muted">
                    <TextLink to={`/products/${encodeURIComponent(act.modelSlug)}`} className="font-semibold">
                      {act.modelLabel}
                    </TextLink>
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    <span>{act.summary}</span>
                  </p>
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
        </section>
      )}

      {/* 底部单行参考链接：全国市场规模统计 + 海关成套装置/零件贸易查询 */}
      <nav
        aria-label="相关统计与贸易查询"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-5 body-sm"
      >
        <span className="caption font-semibold text-ink-muted">相关统计与贸易查询</span>
        <TextLink to="/statistics/STAT-MKT-MRI-PROCUREMENT" className="font-semibold">
          全国医用磁共振市场规模统计
        </TextLink>
        <span aria-hidden="true" className="text-ink-muted">
          ·
        </span>
        <TextLink to="/trade?tab=hs&q=90181310#trade-query" className="font-semibold">
          查 90181310 成套装置
        </TextLink>
        <span aria-hidden="true" className="text-ink-muted">
          ·
        </span>
        <TextLink to="/trade?tab=hs&q=90181390#trade-query" className="font-semibold">
          查 90181390 磁共振零件
        </TextLink>
      </nav>
    </div>
  );
}
