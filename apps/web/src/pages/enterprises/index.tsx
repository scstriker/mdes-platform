import { useCallback, useMemo } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router";
import { IconRotate, IconX } from "@tabler/icons-react";
import {
  matchesQuery,
  V2_RETIRED_STATISTIC_SNAPSHOTS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogRecord,
} from "@mdes/shared";
import {
  DataTable,
  Notice,
  TextLink,
  type DataTableColumn,
} from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { StatisticFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { controlClass } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCatalogList, useStatisticDetail } from "@/lib/api/queries";
import { cn } from "@/lib/utils";
import { GROUP_TABS, type EnterpriseGroup } from "./data";

const VALID_GROUPS = new Set<EnterpriseGroup>(["all", "champion", "ashare", "hk"]);

const PROVINCE_FILTER_OPTIONS = ["", "上海", "广东", "北京", "江苏", "山东", "浙江", "湖南", "湖北", "四川"] as const;

function parseGroup(raw: string | null): EnterpriseGroup {
  if (raw && VALID_GROUPS.has(raw as EnterpriseGroup)) return raw as EnterpriseGroup;
  return "all";
}

function findSeedStat(id: string) {
  return (
    V2_SEED_STATISTICS.find((s) => s.statistic_id === id) ??
    V2_RETIRED_STATISTIC_SNAPSHOTS.find((s) => s.statistic_id === id)!
  );
}

/**
 * 医疗器械企业档案页（/enterprises）：
 * - 完整保留 ?group=ashare|champion|hk、?province=、?q= 筛选与旧锚点迁移；
 * - 支持真实勾选 2–5 家企业或通过 ?compare= 启动多企业横向对标。
 */
export default function EnterprisesPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const group = parseGroup(searchParams.get("group"));
  const province = searchParams.get("province") ?? "";
  const rawQuery = searchParams.get("q") ?? "";
  const trimmedQ = rawQuery.trim();
  const compareRaw = searchParams.get("compare") ?? "";

  if (location.hash === "#institutions-directory") {
    const instParams = new URLSearchParams();
    if (trimmedQ) instParams.set("q", trimmedQ);
    if (province) instParams.set("region", province);
    const qs = instParams.toString();
    return <Navigate to={`/institutions${qs ? `?${qs}` : ""}`} replace />;
  }
  if (location.hash === "#fig-enterprises-provinces") {
    return <Navigate to="/statistics/STAT-REG-PROVINCE-STOCK" replace />;
  }
  if (location.hash === "#fig-enterprises-density") {
    return <Navigate to="/statistics/STAT-REG-DENSITY-PER100" replace />;
  }

  const selectedSlugs = useMemo(
    () =>
      compareRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5),
    [compareRaw],
  );

  const listQuery = useCatalogList({
    kind: "enterprise",
    region: province || undefined,
    tag: group !== "all" ? group : undefined,
    q: trimmedQ || undefined,
  });

  const allEnterprisesQuery = useCatalogList({ kind: "enterprise" });
  const benchmarkStatQuery = useStatisticDetail("STAT-ENT-BENCHMARK-POOL");

  const benchmarkStat = benchmarkStatQuery.data?.statistic ?? findSeedStat("STAT-ENT-BENCHMARK-POOL");

  const allEnterprises = useMemo<CatalogRecord[]>(() => {
    if (allEnterprisesQuery.data && allEnterprisesQuery.data.items.length > 0) {
      return allEnterprisesQuery.data.items;
    }
    return V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "enterprise");
  }, [allEnterprisesQuery.data]);

  const filteredEnterprises = useMemo<CatalogRecord[]>(() => {
    if (listQuery.data) {
      return listQuery.data.items;
    }
    return V2_SEED_CATALOG_RECORDS.filter((r) => {
      if (r.kind !== "enterprise") return false;
      if (province && r.region !== province) return false;
      if (group !== "all" && !r.tags.some((t) => t.toLowerCase() === group.toLowerCase())) return false;
      if (trimmedQ) {
        const hay = `${r.id} ${r.slug} ${r.title} ${r.subtitle} ${r.code ?? ""} ${r.region ?? ""} ${r.tags.join(" ")} ${JSON.stringify(r.summary_fields)}`;
        if (!matchesQuery(hay, trimmedQ)) return false;
      }
      return true;
    });
  }, [listQuery.data, province, group, trimmedQ]);

  const comparedEnterprises = useMemo<CatalogRecord[]>(() => {
    return selectedSlugs
      .map((slug) => allEnterprises.find((e) => e.slug === slug))
      .filter((e): e is CatalogRecord => Boolean(e));
  }, [selectedSlugs, allEnterprises]);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(updates)) {
            if (!v || v === "all") next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const toggleCompareEnterprise = useCallback(
    (slug: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const current = (next.get("compare") ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 5);
          const exists = current.includes(slug);
          let updated: string[];
          if (exists) {
            updated = current.filter((s) => s !== slug);
          } else {
            if (current.length >= 5) return prev;
            updated = [...current, slug];
          }
          if (updated.length > 0) next.set("compare", updated.join(","));
          else next.delete("compare");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  function resetAllFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const hasActiveFilter = group !== "all" || Boolean(province) || Boolean(trimmedQ);
  const hasQuickComparePair = useMemo(
    () =>
      allEnterprises.some((e) => e.slug === "united-imaging") &&
      allEnterprises.some((e) => e.slug === "mindray"),
    [allEnterprises],
  );

  const columns = useMemo<DataTableColumn<CatalogRecord>[]>(
    () => [
      {
        key: "compare",
        title: "对标",
        colClassName: "w-16",
        cell: (row) => {
          const checked = selectedSlugs.includes(row.slug);
          const disabled = !checked && selectedSlugs.length >= 5;
          return (
            <Checkbox
              aria-label={`勾选 ${row.title} 加入多企业对标`}
              checked={checked}
              disabled={disabled}
              onCheckedChange={() => toggleCompareEnterprise(row.slug)}
            />
          );
        },
      },
      {
        key: "code",
        title: "证券代码",
        type: "code",
        colClassName: "w-28",
      },
      {
        key: "title",
        title: "企业全称与主营业务",
        primary: true,
        cell: (row) => {
          const business = row.summary_fields.find((f) => f.label.includes("主营"))?.value ?? row.subtitle;
          const metaLine = [row.tags.includes("champion") ? "制造业单项冠军" : "", business]
            .filter(Boolean)
            .join(" · ");
          return (
            <div className="grid min-w-0 gap-0.5">
              <TextLink to={`/enterprises/${encodeURIComponent(row.slug)}`} className="font-semibold text-brand-navy">
                {row.title}
              </TextLink>
              <p className="truncate caption text-ink-muted">{metaLine}</p>
            </div>
          );
        },
      },
      {
        key: "board",
        title: "上市板块",
        colClassName: "w-32",
        cell: (row) => {
          const board = typeof row.detail?.board === "string" ? row.detail.board : (row.subkind ?? "—");
          return <span className="body-sm text-ink-muted">{board}</span>;
        },
      },
      {
        key: "region",
        title: "注册省市",
        colClassName: "w-24",
      },
      {
        key: "metrics",
        title: "2025 营收与研发占比（年报口径）",
        colClassName: "w-64",
        cell: (row) => {
          const rev = typeof row.detail?.revenue_2025_cny_100m === "number" ? row.detail.revenue_2025_cny_100m : null;
          const rd = typeof row.detail?.rd_ratio_2025_pct === "number" ? row.detail.rd_ratio_2025_pct : null;
          const ovs = typeof row.detail?.overseas_ratio_2025_pct === "number" ? row.detail.overseas_ratio_2025_pct : null;
          return (
            <div className="grid gap-0.5 tabular-nums">
              <span className="body-sm font-semibold text-ink">
                {rev !== null ? `${rev.toFixed(1)} 亿元` : "—"}
                {rd !== null ? ` · 研发占比 ${rd.toFixed(2)}%` : ""}
              </span>
              <span className="caption text-ink-muted">
                {ovs !== null ? `境外收入占比 ${ovs.toFixed(2)}%` : row.period ?? "2025 年报"}
              </span>
            </div>
          );
        },
      },
    ],
    [selectedSlugs, toggleCompareEnterprise],
  );

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
      <PageHead
        title="企业档案"
        link={{
          label: "机构名录",
          to: `/institutions${trimmedQ ? `?q=${encodeURIComponent(trimmedQ)}` : ""}`,
        }}
      />

      {/* 单行筛选栏 */}
      <div
        role="region"
        aria-label="企业筛选"
        className="flex flex-col gap-3 border border-border bg-surface-sunken p-3 lg:flex-row lg:items-center"
      >
        <div role="group" aria-label="企业板块与资质筛选" className="flex flex-wrap items-center gap-1.5">
          {GROUP_TABS.map((t) => {
            const active = group === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateParams({ group: t.id === "all" ? null : t.id })}
                className={cn(
                  "h-9 cursor-pointer border px-3 body-sm font-semibold transition-colors focus-ring",
                  active
                    ? "border-brand-navy bg-brand-navy text-on-brand"
                    : "border-border bg-surface text-ink hover:border-brand-navy hover:text-brand-navy",
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="sm:w-36">
            <label htmlFor="ent-province-filter" className="sr-only">
              注册省市
            </label>
            <select
              id="ent-province-filter"
              value={province}
              onChange={(e) => updateParams({ province: e.target.value || null })}
              className={cn(controlClass, "h-9 body-sm")}
            >
              {PROVINCE_FILTER_OPTIONS.map((p) => (
                <option key={p || "all"} value={p}>
                  {p ? p : "全部省市"}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 flex-1">
            <label htmlFor="ent-local-filter" className="sr-only">
              企业名称、证券代码或主营品类检索
            </label>
            <input
              id="ent-local-filter"
              type="search"
              value={rawQuery}
              onChange={(e) => updateParams({ q: e.target.value || null })}
              placeholder="检索企业名称、证券代码或主营品类…"
              className={cn(controlClass, "h-9 body-sm")}
            />
          </div>

          {hasActiveFilter && (
            <Button variant="ghost" size="sm" onClick={resetAllFilters} className="shrink-0">
              <IconRotate size={14} aria-hidden="true" />
              重置筛选
            </Button>
          )}
        </div>
      </div>

      {/* 未选择对标企业时前置轻量多选提示与快捷入口 */}
      {comparedEnterprises.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 caption text-ink-muted">
          <span>勾选 2–5 家企业可横向对比营收、研发占比与持证规模</span>
          {hasQuickComparePair && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => updateParams({ compare: "united-imaging,mindray" })}
            >
              对比联影与迈瑞
            </Button>
          )}
        </div>
      )}

      {/* 单选 1 家企业时的待对标提示 */}
      {comparedEnterprises.length === 1 && comparedEnterprises[0] && (
        <Notice
          tone="info"
          title={`已选 1 家企业：${comparedEnterprises[0].title}`}
          action={
            <Button variant="secondary" size="sm" onClick={() => updateParams({ compare: null })}>
              取消选择
            </Button>
          }
        >
          再勾选 1–4 家企业即可对比营收、研发占比与持证规模（最多 5 家）。
        </Notice>
      )}

      {/* 2–5 家企业多维横向对标面板 */}
      {comparedEnterprises.length >= 2 && (
        <section
          id="enterprise-benchmark-panel"
          aria-labelledby="enterprise-benchmark-heading"
          className="grid gap-5 border border-border border-t-2 border-t-brand-navy bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
            <div className="grid gap-1">
              <h2 id="enterprise-benchmark-heading" className="title-sub text-ink">
                多企业横向对标（已选 {comparedEnterprises.length}/5 家）
              </h2>
              <p className="caption text-ink-muted">
                {comparedEnterprises.map((e) => e.title).join(" · ")}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => updateParams({ compare: null })}>
              <IconX size={14} aria-hidden="true" />
              清除企业对标
            </Button>
          </div>

          <Table>
            <TableCaption className="sr-only">已选企业核心财务与研发准入指标横向对比表</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>企业主体</TableHead>
                <TableHead className="w-32">证券代码</TableHead>
                <TableHead className="w-20">地区</TableHead>
                <TableHead className="w-32 text-right">2025 营收(亿元)</TableHead>
                <TableHead className="w-36 text-right">2025 研发占比(%)</TableHead>
                <TableHead className="w-36 text-right">境外收入占比(%)</TableHead>
                <TableHead className="w-32 text-right">三类有效证(件)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {comparedEnterprises.map((ent) => {
                const d = ent.detail ?? {};
                const rev = typeof d.revenue_2025_cny_100m === "number" ? d.revenue_2025_cny_100m.toFixed(1) : "—";
                const rd = typeof d.rd_ratio_2025_pct === "number" ? `${d.rd_ratio_2025_pct.toFixed(2)}%` : "—";
                const ovs = typeof d.overseas_ratio_2025_pct === "number" ? `${d.overseas_ratio_2025_pct.toFixed(2)}%` : "—";
                const certs = typeof d.class3_certs_count === "number" ? d.class3_certs_count.toLocaleString("zh-CN") : "—";
                return (
                  <TableRow key={ent.id}>
                    <TableCell className="font-semibold">
                      <TextLink to={`/enterprises/${encodeURIComponent(ent.slug)}`}>{ent.title}</TextLink>
                    </TableCell>
                    <TableCell className="code">{ent.code ?? "—"}</TableCell>
                    <TableCell>{ent.region ?? "—"}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{rev}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-brand-navy">{rd}</TableCell>
                    <TableCell className="text-right tabular-nums">{ovs}</TableCell>
                    <TableCell className="text-right tabular-nums">{certs}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <StatisticFigure
            id="fig-enterprises-benchmark"
            variant="embedded"
            statistic={benchmarkStat}
            height={272}
          />
        </section>
      )}

      {/* 企业主体名录表 */}
      <section id="enterprise-directory-heading" aria-label="医疗器械重点企业名录" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 caption text-ink-muted">
          <span className="tabular-nums">
            共 {filteredEnterprises.length} 家企业
            {province ? ` · ${province}` : ""}
            {group !== "all" ? ` · ${GROUP_TABS.find((g) => g.id === group)?.label ?? group}` : ""}
          </span>
          <TextLink to="/statistics/STAT-ENT-BENCHMARK-POOL" className="caption font-semibold">
            275 家标杆企业池画廊
          </TextLink>
        </div>

        <DataTable
          caption="医疗器械重点企业名录"
          columns={columns}
          data={filteredEnterprises}
          getRowId={(r) => r.id}
          loading={listQuery.isLoading && !listQuery.data && filteredEnterprises.length === 0}
          empty={
            <span>
              未找到匹配当前筛选条件的企业。若需查找检验院、临床试验医院或创新平台，请前往{" "}
              <TextLink to={`/institutions${trimmedQ ? `?q=${encodeURIComponent(trimmedQ)}` : ""}`} inline>
                机构名录
              </TextLink>
              。
            </span>
          }
        />
      </section>
    </div>
  );
}
