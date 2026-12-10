import { useCallback, useMemo } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router";
import { IconExternalLink, IconRotate, IconX } from "@tabler/icons-react";
import {
  matchesQuery,
  normalizeAliasKey,
  normalizeRegNo,
  REG_SEED_MRI_UDI,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type ModelParameterItem,
  type RegUdiItem,
  type UdiPackageSpec,
} from "@mdes/shared";
import {
  DataTable,
  Notice,
  SectionTitle,
  TextLink,
  type DataTableColumn,
} from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { controlClass } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCatalogList, useRegUdi } from "@/lib/api/queries";
import { cn } from "@/lib/utils";

const CATEGORY_FILTER_OPTIONS = [
  { value: "", label: "全部品类" },
  { value: "mri", label: "磁共振成像" },
  { value: "surgical-robot", label: "手术机器人" },
] as const;

const ENTERPRISE_FILTER_OPTIONS = [
  { value: "", label: "全部生产企业" },
  { value: "united-imaging", label: "上海联影医疗科技股份有限公司" },
  { value: "wandong", label: "北京万东医疗科技股份有限公司" },
  { value: "microport", label: "上海微创医疗机器人（集团）股份有限公司" },
] as const;

const CATEGORY_LABEL: Record<string, string> = {
  mri: "医学影像 · 磁共振",
  "surgical-robot": "有源手术 · 手术机器人",
};

function getModelParameters(rec: CatalogRecord): ModelParameterItem[] {
  const raw = rec.detail?.parameters;
  return Array.isArray(raw) ? (raw as ModelParameterItem[]) : [];
}

function getModelUdiPackages(rec: CatalogRecord): UdiPackageSpec[] {
  const raw = rec.detail?.udi_packages;
  return Array.isArray(raw) ? (raw as UdiPackageSpec[]) : [];
}

function renderParamSource(param: ModelParameterItem | undefined) {
  if (!param) return null;
  if (param.key === "safety_standard" && param.value.includes("9706")) {
    return (
      <div className="flex flex-wrap items-center gap-2 caption text-ink-muted">
        <TextLink to={`/standards?q=${encodeURIComponent(param.value)}`} className="font-semibold">
          平台标准详情（{param.value}）
        </TextLink>
        {param.source_url && (
          <a
            href={param.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-link hover:underline focus-ring"
          >
            <span>{param.source_label}</span>
            <IconExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </div>
    );
  }
  if (param.source_url) {
    return (
      <a
        href={param.source_url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
      >
        <span>{param.source_label}</span>
        <IconExternalLink size={12} aria-hidden="true" />
      </a>
    );
  }
  return <span className="caption text-ink-muted">{param.source_label}</span>;
}

/**
 * 产品型号目录与同品类双型号对比页（/products）：
 * - 旧准入通道书签（?channel=reg|innov|priority）平滑导向 /regulation/registrations；?channel=udi 留在本页展开包装标识；
 * - 一行一个产品型号，支持勾选同品类任意 2 个型号或通过 ?compare= 打开并排参数对照。
 */
export default function ProductsPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const channel = searchParams.get("channel") ?? "";
  const rawQ = searchParams.get("q") ?? "";
  const trimmedQ = rawQ.trim();
  const category = searchParams.get("category") ?? "";
  const enterprise = searchParams.get("enterprise") ?? "";
  const cert = searchParams.get("cert")?.trim() ?? "";
  const compareRaw = searchParams.get("compare") ?? "";

  // 旧书签平滑迁移：注册、创新、优先审批转入注册与准入库；旧趋势图锚点转入对应单项统计
  const normalizedChannel = channel.trim().toLowerCase();
  const legacyChannelTab =
    normalizedChannel === "innov"
      ? "innovation"
      : normalizedChannel === "reg"
        ? "cert"
        : normalizedChannel === "priority"
          ? "priority"
          : null;
  if (legacyChannelTab) {
    const targetParams = new URLSearchParams();
    targetParams.set("tab", legacyChannelTab);
    for (const [key, value] of searchParams.entries()) {
      if (key === "channel" || key === "tab") continue;
      const normalized = key === "q" ? value.trim() : value;
      if (!normalized) continue;
      targetParams.append(key, normalized);
    }
    return <Navigate to={`/regulation/registrations?${targetParams.toString()}`} replace />;
  }
  if (location.hash === "#fig-products-trend" || trimmedQ === "第三类首次注册") {
    return <Navigate to="/statistics/STAT-REG-CLASS3-TREND" replace />;
  }
  if (location.hash === "#fig-products-tracks") {
    return <Navigate to="/statistics/STAT-REG-PROVINCE-STOCK" replace />;
  }

  const udiViewActive = channel === "udi";

  const selectedCompareSlugs = useMemo(
    () =>
      compareRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 2),
    [compareRaw],
  );

  const combinedApiQuery = [cert, trimmedQ].filter(Boolean).join(" ").trim();

  const listQuery = useCatalogList({
    kind: "model",
    category: category || undefined,
    q: combinedApiQuery || undefined,
  });

  // 全量型号池用于渲染 ?compare= 双型号对照，不受局部搜索词隐藏影响
  const allModelsQuery = useCatalogList({ kind: "model" });

  // 直连 /api/registrations/udi 获取真实磁共振 UDI-DI 列表
  const udiQuery = useRegUdi(
    {
      reg_no: cert || undefined,
      enterprise_slug: enterprise || undefined,
      q: trimmedQ || undefined,
      limit: 50,
    },
    category !== "surgical-robot",
  );

  const filteredUdiItems = useMemo<RegUdiItem[]>(() => {
    if (category === "surgical-robot") return [];
    if (udiQuery.data) return udiQuery.data.items;
    const normCert = cert
      ? (() => {
          const parsed = normalizeRegNo(cert);
          return parsed.ok ? parsed.normalized : normalizeAliasKey(cert);
        })()
      : null;
    return REG_SEED_MRI_UDI.filter((u) => {
      if (normCert && u.reg_no !== normCert && normalizeAliasKey(u.reg_no) !== normCert) return false;
      if (enterprise && u.enterprise_slug !== enterprise) return false;
      if (trimmedQ) {
        const hay = `${u.udi_di} ${u.reg_no} ${u.product_name} ${u.model_spec} ${u.enterprise_name} ${u.category_code} ${u.package_level}`;
        if (!matchesQuery(hay, trimmedQ)) return false;
      }
      return true;
    });
  }, [category, udiQuery.data, cert, enterprise, trimmedQ]);

  const udiByModelSlug = useMemo(() => {
    const map = new Map<string, RegUdiItem[]>();
    for (const u of udiQuery.data?.items ?? REG_SEED_MRI_UDI) {
      if (!u.model_slug) continue;
      const list = map.get(u.model_slug) ?? [];
      list.push(u);
      map.set(u.model_slug, list);
    }
    return map;
  }, [udiQuery.data]);

  const allModels = useMemo<CatalogRecord[]>(() => {
    if (allModelsQuery.data && allModelsQuery.data.items.length > 0) {
      return allModelsQuery.data.items;
    }
    return V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "model");
  }, [allModelsQuery.data]);

  const filteredModels = useMemo<CatalogRecord[]>(() => {
    const base = listQuery.data
      ? listQuery.data.items
      : V2_SEED_CATALOG_RECORDS.filter((r) => {
          if (r.kind !== "model") return false;
          if (category && r.category !== category) return false;
          if (combinedApiQuery) {
            const hay = `${r.id} ${r.slug} ${r.title} ${r.subtitle} ${r.code ?? ""} ${r.tags.join(" ")} ${JSON.stringify(r.summary_fields)}`;
            if (!matchesQuery(hay, combinedApiQuery)) return false;
          }
          return true;
        });

    return base.filter((r) => {
      if (enterprise && String(r.detail?.manufacturer_slug ?? "") !== enterprise) return false;
      if (cert && String(r.detail?.cert_no ?? "") !== cert) return false;
      return true;
    });
  }, [listQuery.data, category, combinedApiQuery, enterprise, cert]);

  const comparedModels = useMemo<CatalogRecord[]>(() => {
    return selectedCompareSlugs
      .map((slug) => allModels.find((m) => m.slug === slug))
      .filter((m): m is CatalogRecord => Boolean(m));
  }, [selectedCompareSlugs, allModels]);

  const lockedCompareCategory = comparedModels[0]?.category ?? "";

  const comparisonParameterRows = useMemo(() => {
    if (comparedModels.length !== 2) return [];
    const [modelA, modelB] = comparedModels as [CatalogRecord, CatalogRecord];
    const paramsA = getModelParameters(modelA);
    const paramsB = getModelParameters(modelB);
    const keys = Array.from(new Set([...paramsA.map((p) => p.key), ...paramsB.map((p) => p.key)]));

    return keys.map((key) => {
      const a = paramsA.find((p) => p.key === key);
      const b = paramsB.find((p) => p.key === key);
      return {
        key,
        label: a?.label ?? b?.label ?? key,
        a,
        b,
      };
    });
  }, [comparedModels]);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(updates)) {
            if (!v) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const toggleCompareSlug = useCallback(
    (slug: string, itemCategory: string | undefined) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const current = (next.get("compare") ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 2);
          const exists = current.includes(slug);
          let nextSlugs: string[];
          if (exists) {
            nextSlugs = current.filter((s) => s !== slug);
          } else {
            if (current.length >= 2) return prev;
            const firstCategory = allModels.find((m) => m.slug === current[0])?.category ?? "";
            if (firstCategory && itemCategory && firstCategory !== itemCategory) return prev;
            nextSlugs = [...current, slug];
          }
          if (nextSlugs.length > 0) next.set("compare", nextSlugs.join(","));
          else next.delete("compare");
          return next;
        },
        { replace: true },
      );
    },
    [allModels, setSearchParams],
  );

  function resetAllFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const hasActiveFilter = Boolean(category || enterprise || cert || trimmedQ || udiViewActive);
  const hasQuickComparePair = useMemo(
    () => allModels.some((m) => m.slug === "umr-jupiter") && allModels.some((m) => m.slug === "umr-880"),
    [allModels],
  );

  const columns = useMemo<DataTableColumn<CatalogRecord>[]>(
    () => [
      {
        key: "compare",
        title: "对比",
        colClassName: "w-16",
        hideOnCard: false,
        cell: (row) => {
          const checked = selectedCompareSlugs.includes(row.slug);
          const incompatible =
            !checked &&
            (selectedCompareSlugs.length >= 2 ||
              (Boolean(lockedCompareCategory) && Boolean(row.category) && lockedCompareCategory !== row.category));
          return (
            <Checkbox
              aria-label={`选择 ${row.code ?? row.title} 加入对比`}
              checked={checked}
              disabled={incompatible}
              onCheckedChange={() => toggleCompareSlug(row.slug, row.category)}
            />
          );
        },
      },
      {
        key: "title",
        title: "产品名称与规格型号",
        primary: true,
        cell: (row) => {
          const realUdis = udiByModelSlug.get(row.slug) ?? [];
          const udiList = getModelUdiPackages(row);
          const params = getModelParameters(row);
          const firstParam = params[0];
          const metaLine = [
            row.subkind,
            firstParam ? `${firstParam.value}（${firstParam.source_label}）` : row.subtitle,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <div className="grid min-w-0 gap-1">
              <TextLink to={`/products/${encodeURIComponent(row.slug)}`} className="font-semibold text-brand-navy">
                {row.title}
              </TextLink>
              {metaLine && <p className="truncate caption text-ink-muted">{metaLine}</p>}
              {udiViewActive && (realUdis.length > 0 || udiList.length > 0) && (
                <div className="mt-1 grid gap-1 border-l-2 border-brand-sky bg-surface-sunken px-3 py-1.5 caption text-ink">
                  <span className="font-semibold text-brand-navy">
                    UDI-DI 包装层级（{realUdis.length > 0 ? realUdis.length : udiList.length} 条）
                  </span>
                  {realUdis.length > 0
                    ? realUdis.map((u) => (
                        <span key={u.udi_di} className="inline-flex flex-wrap items-center gap-2 code">
                          <span>
                            {u.udi_di} · {u.issuing_agency} · {u.package_level}
                          </span>
                          <a
                            href={u.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-sans font-semibold text-link hover:underline focus-ring"
                          >
                            UDID 详情
                            <IconExternalLink size={11} aria-hidden="true" />
                          </a>
                        </span>
                      ))
                    : udiList.map((u) => (
                        <span key={u.udi_di} className="code">
                          {u.udi_di} · {u.package_level}（{u.spec_note}）
                        </span>
                      ))}
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: "category",
        title: "所属品类",
        colClassName: "w-44",
        cell: (row) => (
          <div className="grid gap-0.5">
            <span className="body-sm text-ink">{CATEGORY_LABEL[row.category ?? ""] ?? (row.category ?? "—")}</span>
            {row.category && (
              <TextLink to={`/markets?category=${encodeURIComponent(row.category)}`} className="caption">
                品类市场
              </TextLink>
            )}
          </div>
        ),
      },
      {
        key: "manufacturer",
        title: "制造企业",
        colClassName: "w-48",
        cell: (row) => {
          const mSlug = typeof row.detail?.manufacturer_slug === "string" ? row.detail.manufacturer_slug : "";
          const mName = typeof row.detail?.manufacturer_name === "string" ? row.detail.manufacturer_name : "—";
          return mSlug ? (
            <TextLink to={`/enterprises/${encodeURIComponent(mSlug)}`} className="body-sm font-semibold">
              {mName}
            </TextLink>
          ) : (
            <span className="body-sm text-ink">{mName}</span>
          );
        },
      },
      {
        key: "cert_no",
        title: "关联注册证",
        colClassName: "w-52",
        cell: (row) => {
          const certNo = typeof row.detail?.cert_no === "string" ? row.detail.cert_no : "";
          const udiCount = getModelUdiPackages(row).length;
          return (
            <div className="grid gap-0.5">
              {certNo ? (
                <TextLink
                  to={`/regulation/registrations?q=${encodeURIComponent(certNo)}&tab=cert`}
                  className="code font-semibold"
                >
                  {certNo}
                </TextLink>
              ) : (
                <span>—</span>
              )}
              <span className="caption text-ink-muted">{udiCount} 条 UDI-DI 包装标识</span>
            </div>
          );
        },
      },
    ],
    [selectedCompareSlugs, lockedCompareCategory, udiViewActive, toggleCompareSlug, udiByModelSlug],
  );

  const udiColumns = useMemo<DataTableColumn<RegUdiItem>[]>(
    () => [
      {
        key: "udi_di",
        title: "UDI-DI / 发码机构",
        colClassName: "w-44",
        cell: (u) => (
          <div className="grid gap-0.5">
            <span className="code font-semibold text-brand-navy">{u.udi_di}</span>
            <span className="caption text-ink-muted">{u.issuing_agency} · {u.category_code}</span>
          </div>
        ),
      },
      {
        key: "model_spec",
        title: "规格型号与产品名称",
        primary: true,
        cell: (u) => (
          <div className="grid gap-0.5">
            {u.model_slug ? (
              <TextLink to={`/products/${encodeURIComponent(u.model_slug)}`} className="font-semibold text-brand-navy">
                {u.model_spec}
              </TextLink>
            ) : (
              <span className="font-semibold text-ink">{u.model_spec}</span>
            )}
            <span className="caption text-ink-muted">
              {u.product_name} · {u.package_level}
            </span>
          </div>
        ),
      },
      {
        key: "reg_no",
        title: "关联注册证号",
        colClassName: "w-48",
        cell: (u) => (
          <TextLink
            to={`/regulation/registrations?q=${encodeURIComponent(u.reg_no)}&tab=cert`}
            className="code font-semibold"
          >
            {u.reg_no}
          </TextLink>
        ),
      },
      {
        key: "enterprise_name",
        title: "生产企业 / 注册人",
        colClassName: "w-56",
        cell: (u) =>
          u.enterprise_slug ? (
            <TextLink to={`/enterprises/${encodeURIComponent(u.enterprise_slug)}`} className="body-sm font-semibold">
              {u.enterprise_name}
            </TextLink>
          ) : (
            <span className="body-sm text-ink">{u.enterprise_name}</span>
          ),
      },
      {
        key: "publish_date",
        title: "发布与官方核验",
        colClassName: "w-36",
        cell: (u) => (
          <div className="grid gap-0.5">
            <span className="caption tabular-nums text-ink-muted">{u.publish_date ?? "—"}</span>
            <a
              href={u.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
            >
              <span>UDID 详情</span>
              <IconExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="mx-auto grid w-full max-w-content gap-6 px-4 py-8 md:px-8 md:py-10">
      <PageHead
        title="产品型号"
        titleId="products-page-title"
        link={{ label: "注册与准入查询", to: "/regulation/registrations" }}
      />

      {/* 单行筛选栏 */}
      <div
        role="region"
        aria-label="产品型号筛选"
        className="grid grid-cols-1 gap-3 border border-border bg-surface-sunken p-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="grid gap-1">
          <label htmlFor="product-category-select" className="caption font-semibold text-ink-muted">
            产品品类
          </label>
          <select
            id="product-category-select"
            value={category}
            onChange={(e) => updateParams({ category: e.target.value || null })}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {CATEGORY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1">
          <label htmlFor="product-enterprise-select" className="caption font-semibold text-ink-muted">
            生产企业
          </label>
          <select
            id="product-enterprise-select"
            value={enterprise}
            onChange={(e) => updateParams({ enterprise: e.target.value || null })}
            className={cn(controlClass, "h-9 body-sm")}
          >
            {ENTERPRISE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1">
          <label htmlFor="product-cert-input" className="caption font-semibold text-ink-muted">
            关联注册证号
          </label>
          <input
            id="product-cert-input"
            type="search"
            value={cert}
            onChange={(e) => updateParams({ cert: e.target.value || null })}
            placeholder="如 国械注准20223061141"
            className={cn(controlClass, "h-9 body-sm")}
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor="product-local-filter" className="caption font-semibold text-ink-muted">
            型号或技术特征
          </label>
          <input
            id="product-local-filter"
            type="search"
            value={rawQ}
            onChange={(e) => updateParams({ q: e.target.value || null })}
            placeholder="如 uMR Jupiter、5.0T、MT-1000"
            className={cn(controlClass, "h-9 body-sm")}
          />
        </div>
      </div>

      {/* 未选择对比型号时前置轻量多选对比提示与快捷入口 */}
      {comparedModels.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 caption text-ink-muted">
          <span>勾选 2 个同品类型号可并排对比规格参数与审评依据</span>
          {hasQuickComparePair && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => updateParams({ compare: "umr-jupiter,umr-880" })}
            >
              对比 uMR Jupiter 与 uMR 880
            </Button>
          )}
        </div>
      )}

      {/* 单选 1 个型号时的待对比提示 */}
      {comparedModels.length === 1 && comparedModels[0] && (
        <Notice
          tone="info"
          title={`已选 1/2 个对比型号：${comparedModels[0].title}`}
          action={
            <Button variant="secondary" size="sm" onClick={() => updateParams({ compare: null })}>
              取消选择
            </Button>
          }
        >
          再勾选 1 个同属「{CATEGORY_LABEL[comparedModels[0].category ?? ""] ?? comparedModels[0].category}」品类的型号即可并排比较参数。
        </Notice>
      )}

      {/* 双型号参数与出处并排比较面板（桌面分列对照、手机按参数纵排成对展示） */}
      {comparedModels.length === 2 && (
        <section
          id="product-comparison-panel"
          aria-labelledby="product-comparison-heading"
          className="grid gap-4 border border-border border-t-2 border-t-brand-navy bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <h2 id="product-comparison-heading" className="title-sub text-ink">
              {comparedModels[0]!.code ?? comparedModels[0]!.title} 与{" "}
              {comparedModels[1]!.code ?? comparedModels[1]!.title} 规格对比
            </h2>
            <Button variant="secondary" size="sm" onClick={() => updateParams({ compare: null })}>
              <IconX size={14} aria-hidden="true" />
              关闭型号对比
            </Button>
          </div>

          {/* 桌面端：三列并排比较表 */}
          <div className="hidden md:block">
            <Table>
              <TableCaption className="sr-only">双型号技术参数并排对比表</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-44">参数与依据</TableHead>
                  {comparedModels.map((m) => (
                    <TableHead key={m.slug}>
                      <div className="grid gap-0.5">
                        <TextLink to={`/products/${encodeURIComponent(m.slug)}`} className="title-nav text-brand-navy">
                          {m.title}
                        </TextLink>
                        <span className="caption font-normal text-ink-muted">{m.subtitle}</span>
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-semibold text-ink">制造企业</TableCell>
                  {comparedModels.map((m) => {
                    const mSlug = String(m.detail?.manufacturer_slug ?? "");
                    const mName = String(m.detail?.manufacturer_name ?? "—");
                    return (
                      <TableCell key={m.slug}>
                        {mSlug ? <TextLink to={`/enterprises/${encodeURIComponent(mSlug)}`}>{mName}</TextLink> : mName}
                      </TableCell>
                    );
                  })}
                </TableRow>

                {comparisonParameterRows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="font-semibold text-ink">{row.label}</TableCell>
                    <TableCell>
                      <div className="grid gap-1">
                        <span className="font-semibold text-brand-navy">{row.a?.value ?? "—"}</span>
                        {renderParamSource(row.a)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="grid gap-1">
                        <span className="font-semibold text-brand-navy">{row.b?.value ?? "—"}</span>
                        {renderParamSource(row.b)}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                <TableRow>
                  <TableCell className="font-semibold text-ink">关联注册证与受理号</TableCell>
                  {comparedModels.map((m) => {
                    const cNo = String(m.detail?.cert_no ?? "");
                    const accNo = String(m.detail?.review_acceptance_no ?? "");
                    return (
                      <TableCell key={m.slug}>
                        <div className="grid gap-1">
                          {cNo ? (
                            <TextLink
                              to={`/regulation/registrations?q=${encodeURIComponent(cNo)}&tab=cert`}
                              className="code font-semibold"
                            >
                              {cNo}
                            </TextLink>
                          ) : (
                            <span>—</span>
                          )}
                          {accNo && <span className="caption text-ink-muted">器审受理号：{accNo}</span>}
                        </div>
                      </TableCell>
                    );
                  })}
                </TableRow>

                <TableRow>
                  <TableCell className="font-semibold text-ink">UDI-DI 包装层级</TableCell>
                  {comparedModels.map((m) => {
                    const udis = getModelUdiPackages(m);
                    return (
                      <TableCell key={m.slug}>
                        <span className="body-sm text-ink">
                          共 {udis.length} 条（
                          <TextLink to={`/products/${encodeURIComponent(m.slug)}`}>查看型号详情</TextLink>）
                        </span>
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableBody>
            </Table>
          </div>

          {/* 手机端：按参数纵排成对展示 */}
          <div className="grid gap-4 md:hidden">
            {comparisonParameterRows.map((row) => (
              <div key={row.key} className="grid gap-2 border-b border-border pb-3 last:border-b-0">
                <p className="label text-brand-navy">{row.label}</p>
                <div className="grid gap-2 pl-2">
                  <div className="grid gap-0.5 border-l-2 border-brand-navy pl-3">
                    <span className="caption font-semibold text-ink-muted">
                      {comparedModels[0]!.code ?? comparedModels[0]!.title}
                    </span>
                    <span className="body font-semibold text-ink">{row.a?.value ?? "—"}</span>
                    {renderParamSource(row.a)}
                  </div>
                  <div className="grid gap-0.5 border-l-2 border-brand-sky pl-3">
                    <span className="caption font-semibold text-ink-muted">
                      {comparedModels[1]!.code ?? comparedModels[1]!.title}
                    </span>
                    <span className="body font-semibold text-ink">{row.b?.value ?? "—"}</span>
                    {renderParamSource(row.b)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 产品型号主目录表 */}
      <section id="product-explorer-heading" aria-label="医疗器械产品型号名录" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 caption text-ink-muted">
            <span className="tabular-nums">共 {filteredModels.length} 个型号</span>
            {cert && (
              <>
                <span aria-hidden="true">·</span>
                <TextLink to={`/regulation/registrations?q=${encodeURIComponent(cert)}&tab=cert`} className="caption font-semibold">
                  查看注册证 {cert}
                </TextLink>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 caption text-ink-muted">
              <Checkbox
                checked={udiViewActive}
                onCheckedChange={(checked) => updateParams({ channel: checked === true ? "udi" : null })}
              />
              <span>展开 UDI-DI 包装标识</span>
            </label>

            {hasActiveFilter && (
              <Button variant="ghost" size="sm" onClick={resetAllFilters}>
                <IconRotate size={14} aria-hidden="true" />
                重置筛选
              </Button>
            )}
          </div>
        </div>

        <DataTable
          caption="医疗器械产品型号名录"
          columns={columns}
          data={filteredModels}
          getRowId={(r) => r.id}
          loading={listQuery.isLoading && !listQuery.data && filteredModels.length === 0}
          empty="未找到符合当前筛选条件的产品型号记录。"
        />
      </section>

      {/* 磁共振 UDI-DI 规格型号库（直连 /api/registrations/udi） */}
      <section
        id="mri-udi-section"
        aria-labelledby="mri-udi-heading"
        className="grid gap-3 border-t border-border pt-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <SectionTitle level={2} as="h2">
            <span id="mri-udi-heading">磁共振 UDI-DI 标识明细</span>
          </SectionTitle>
          <span className="caption tabular-nums text-ink-muted">
            共 {filteredUdiItems.length} 条 · 国家药监局医疗器械唯一标识数据库（06-09-03）
          </span>
        </div>

        <DataTable
          caption="国家药监局磁共振 UDI-DI 规格型号明细表"
          columns={udiColumns}
          data={filteredUdiItems}
          getRowId={(u) => u.udi_di}
          loading={udiQuery.isLoading && !udiQuery.data && filteredUdiItems.length === 0}
          empty="当前筛选条件下无匹配的磁共振 UDI-DI 记录。"
          dense
        />
      </section>
    </div>
  );
}
