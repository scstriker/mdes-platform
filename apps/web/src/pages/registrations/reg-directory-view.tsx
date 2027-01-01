import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link } from "react-router";
import { parseAsString, useQueryStates } from "nuqs";
import {
  matchesQuery,
  normalizeAliasKey,
  normalizeRegNo,
  tokenizeQuery,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
} from "@mdes/shared";
import { EmptyState, formatNumber, TextLink } from "@/components/itei";
import { PageHead } from "@/components/layout/page-head";
import { QueryError } from "@/components/layout/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogList } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  IconChevronDown,
  IconChevronUp,
  IconDownload,
  IconExternalLink,
  IconFileSpreadsheet,
  IconFilterOff,
  IconSearch,
} from "@tabler/icons-react";
import { exportCatalogItemsCsv } from "./reg-export";

export type RegDirectoryMode = "cert" | "guideline";

const ALL_VALUE = "__all__";

const SUBKIND_LABEL: Record<string, string> = {
  innov: "创新医疗装备注册证",
  reg: "常规医疗装备注册证",
  priority: "优先审批",
  guideline: "注册审查指导原则",
};

const SEED_REG_CATALOG: readonly CatalogRecord[] = V2_SEED_CATALOG_RECORDS.filter(
  (r) => r.kind === "registration",
);

const DIRECTORY_QUERY_PARSERS = {
  tab: parseAsString.withDefault(""),
  subkind: parseAsString.withDefault(""),
  channel: parseAsString.withDefault(""),
  q: parseAsString.withDefault(""),
  region: parseAsString.withDefault(""),
  id: parseAsString.withDefault(""),
};

type CoveredModelItem = { slug: string; label: string };
type BasisLinkItem = { label: string; url: string };

export function buildSeedCatalogItems(params: {
  mode: RegDirectoryMode;
  restrictRegularCertOnly: boolean;
  region?: string;
  q?: string;
}): CatalogRecord[] {
  const tokens = params.q ? tokenizeQuery(params.q) : [];
  const normQ = params.q ? normalizeAliasKey(params.q) : "";
  const normRegRes = params.q ? normalizeRegNo(params.q) : null;
  const exactReg = normRegRes?.ok ? normRegRes.normalized : null;

  return SEED_REG_CATALOG.filter((item) => {
    if (params.restrictRegularCertOnly && item.subkind !== "reg") return false;
    if (params.mode === "cert" && item.subkind !== "reg" && item.subkind !== "innov") return false;
    if (params.mode === "guideline" && item.subkind !== "guideline") return false;
    if (params.region && item.region !== params.region) return false;
    if (tokens.length > 0) {
      const normCode = item.code ? normalizeRegNo(item.code) : null;
      if (
        (exactReg && normCode?.ok && normCode.normalized === exactReg) ||
        (item.code && normalizeAliasKey(item.code) === normQ)
      ) {
        return true;
      }
      const hay = [
        item.id,
        item.slug,
        item.code ?? "",
        item.title,
        item.subtitle,
        item.region ?? "",
        item.period ?? "",
        item.source_title,
        ...item.summary_fields.map((f) => `${f.label} ${f.value}`),
        JSON.stringify(item.detail ?? {}),
      ].join(" ");
      if (!matchesQuery(hay, tokens)) return false;
    }
    return true;
  });
}

export type RegistrationDirectoryViewProps = {
  mode: RegDirectoryMode;
  /** 是否经由历史 `/regulation/registrations?tab=cert|guideline` 入口渲染 */
  legacyRoute?: boolean;
};

export function RegistrationDirectoryView({
  mode,
  legacyRoute = false,
}: RegistrationDirectoryViewProps) {
  const [params, setParams] = useQueryStates(DIRECTORY_QUERY_PARSERS, {
    shallow: false,
    history: "replace",
    scroll: false,
  });

  const {
    tab: tabParam,
    subkind: subkindParam,
    channel: channelParam,
    q,
    region: regionParam,
    id: focusedId,
  } = params;

  const [catalogExpandOverrides, setCatalogExpandOverrides] = useState<Map<string, boolean>>(() => new Map());

  // 中文输入法（IME）防闪空护栏
  const [localQuery, setLocalQuery] = useState<string>(q);
  const isComposingRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalQuery(q);
    }
  }, [q]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const commitQueryImmediate = useCallback(
    (nextRaw: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const trimmed = nextRaw.trim();
      void setParams({ q: trimmed ? nextRaw : null });
    },
    [setParams],
  );

  const handleQueryInputChange = useCallback(
    (nextValue: string, nativeIsComposing: boolean) => {
      setLocalQuery(nextValue);
      if (isComposingRef.current || nativeIsComposing) return;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (!nextValue.trim()) {
        void setParams({ q: null });
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void setParams({ q: nextValue });
      }, 180);
    },
    [setParams],
  );

  // 顶部导出菜单
  const [exportOpen, setExportOpen] = useState(false);
  const exportPanelId = useId();
  const exportContainerRef = useRef<HTMLDivElement>(null);
  const exportTriggerRef = useRef<HTMLButtonElement>(null);

  const restrictRegularCertOnly =
    mode === "cert" && !tabParam && !subkindParam && channelParam.trim().toLowerCase() === "reg";

  const serverCatalogSubkind = mode === "guideline" ? "guideline" : undefined;
  const catalogQuery = useCatalogList(
    {
      kind: "registration",
      q: q.trim() || undefined,
      region: regionParam || undefined,
      subkind: serverCatalogSubkind,
      limit: 100,
    },
    true,
  );

  const filteredCatalogItems = useMemo(() => {
    if (!catalogQuery.data) {
      return buildSeedCatalogItems({
        mode,
        restrictRegularCertOnly,
        region: regionParam || undefined,
        q: q.trim() || undefined,
      });
    }
    return catalogQuery.data.items.filter((item) => {
      if (restrictRegularCertOnly && item.subkind !== "reg") return false;
      if (mode === "cert") {
        return item.subkind === "reg" || item.subkind === "innov";
      }
      return item.subkind === "guideline";
    });
  }, [catalogQuery.data, mode, restrictRegularCertOnly, regionParam, q]);

  const catalogRegionOptions = useMemo(() => {
    const base = buildSeedCatalogItems({ mode, restrictRegularCertOnly: false });
    const seen = new Set<string>();
    for (const item of base) {
      if (item.region) seen.add(item.region);
    }
    for (const item of filteredCatalogItems) {
      if (item.region) seen.add(item.region);
    }
    return [...seen];
  }, [mode, filteredCatalogItems]);

  const hasFilters = Boolean(q.trim() || regionParam || focusedId || restrictRegularCertOnly);
  const autoExpandCatalog =
    filteredCatalogItems.length > 0 && (filteredCatalogItems.length <= 3 || Boolean(q.trim()));

  function resetFilters() {
    setCatalogExpandOverrides(new Map());
    setLocalQuery("");
    if (legacyRoute) {
      const keepTab = !tabParam && (channelParam || subkindParam) ? mode : undefined;
      void setParams({
        ...(keepTab ? { tab: keepTab } : {}),
        channel: null,
        subkind: null,
        q: null,
        region: null,
        id: null,
      });
      return;
    }
    void setParams({
      tab: null,
      channel: null,
      subkind: null,
      q: null,
      region: null,
      id: null,
    });
  }

  function toggleCatalogRow(id: string, currentlyExpanded: boolean) {
    setCatalogExpandOverrides((prev) => {
      const next = new Map(prev);
      next.set(id, !currentlyExpanded);
      return next;
    });
  }

  function handleExportKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && exportOpen) {
      e.preventDefault();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }
  }

  function handleExportBlur(e: ReactFocusEvent<HTMLDivElement>) {
    if (!exportContainerRef.current?.contains(e.relatedTarget as Node | null)) {
      setExportOpen(false);
    }
  }

  const pageTitle = mode === "cert" ? "医疗装备注册证书" : "注册审查指导原则";
  const pageLead =
    mode === "cert"
      ? "国家药监局第三类医疗装备注册证编号、受理号与关联型号查询"
      : "国家药监局及医疗装备技术审评中心现行注册审查指导原则目录";
  const sectionTitle = mode === "cert" ? "第三类医疗装备注册证目录" : "注册审查指导原则目录";
  const exportLabel = mode === "cert" ? "注册证书" : "审查指导原则";

  return (
    <div className="w-full" data-testid="reg-directory-view" data-mode={mode}>
      <section className="bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-6 md:px-8">
          <PageHead
            title={pageTitle}
            lead={pageLead}
            className="border-b-0 pb-0"
            action={
              <div
                ref={exportContainerRef}
                onKeyDown={handleExportKeyDown}
                onBlur={handleExportBlur}
                className="relative"
              >
                <button
                  ref={exportTriggerRef}
                  type="button"
                  data-testid="btn-reg-export-menu"
                  aria-expanded={exportOpen}
                  aria-controls={exportPanelId}
                  onClick={() => setExportOpen((prev) => !prev)}
                  className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                >
                  <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                  <span>导出</span>
                  <IconChevronDown
                    size={14}
                    aria-hidden="true"
                    className={cn(
                      "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                      exportOpen && "rotate-180",
                    )}
                  />
                </button>

                {exportOpen && (
                  <div
                    id={exportPanelId}
                    data-slot="reg-export-menu"
                    className="absolute left-0 top-full z-(--z-dropdown) mt-1.5 w-80 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal md:left-auto md:right-0"
                  >
                    <ul className="divide-y divide-border py-1">
                      <li>
                        <button
                          type="button"
                          data-testid="btn-export-reg-catalog-csv"
                          onClick={() => {
                            setExportOpen(false);
                            exportCatalogItemsCsv(exportLabel, filteredCatalogItems, hasFilters);
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                        >
                          <IconFileSpreadsheet
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-brand-navy"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block body-sm font-semibold text-ink">下载当前目录结果表</span>
                            <span className="mt-0.5 block caption text-ink-muted">
                              当前「{exportLabel}」共 {formatNumber(filteredCatalogItems.length)} 条记录（Excel 可打开）
                            </span>
                          </span>
                        </button>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            }
          />

          <div className="border-t-2 border-t-brand-navy pt-4">
            <p className="body tabular-nums text-ink">
              {mode === "cert" ? (
                <>
                  当前收录国家药监局第三类医疗装备注册证{" "}
                  <strong className="font-semibold text-brand-navy">
                    {formatNumber(filteredCatalogItems.length)}
                  </strong>{" "}
                  条，支持按注册证编号、受理号、产品名称与注册人名称检索并查阅关联型号与官方依据。
                </>
              ) : (
                <>
                  当前收录国家药监局及医疗装备技术审评中心现行注册审查指导原则{" "}
                  <strong className="font-semibold text-brand-navy">
                    {formatNumber(filteredCatalogItems.length)}
                  </strong>{" "}
                  项，支持按通告文号与关键词查阅适用技术领域与发布依据。
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-content gap-4 px-4 py-8 md:px-8 md:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-7 shrink-0 items-center bg-brand-navy pl-2.5 pr-4.5 caption font-bold text-on-brand tabular-nums clip-slash"
              >
                01
              </span>
              <h2 className="title-header text-brand-navy">{sectionTitle}</h2>
            </div>

            <TextLink to="/regulation/registrations" className="caption font-semibold">
              前往特别审查与优先审批通道
            </TextLink>
          </div>

          <div className="border border-border border-t-2 border-t-brand-navy bg-surface">
            <div
              aria-label="注册证与指导原则筛选条件"
              className="grid gap-3 border-b border-border bg-surface-sunken p-4"
            >
              <div className="grid gap-2.5 md:grid-cols-12">
                <div className="relative flex items-center md:col-span-8">
                  <IconSearch
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 text-ink-muted"
                  />
                  <Input
                    type="search"
                    aria-label="按证号、产品名、注册人或器审受理号检索"
                    value={localQuery}
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isComposingRef.current = false;
                      commitQueryImmediate(e.currentTarget.value);
                    }}
                    onChange={(e) =>
                      handleQueryInputChange(
                        e.target.value,
                        Boolean((e.nativeEvent as { isComposing?: boolean }).isComposing),
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isComposingRef.current) {
                        commitQueryImmediate(localQuery);
                      }
                    }}
                    placeholder={
                      mode === "cert"
                        ? "输入注册证编号（如 国械注准20223061141）、受理号、产品名称或注册人名称…"
                        : "输入通告文号、指导原则名称或适用技术领域…"
                    }
                    className="h-8 pl-8 body-sm md:h-8"
                  />
                </div>

                <div className="md:col-span-4">
                  <Select
                    value={regionParam || ALL_VALUE}
                    onValueChange={(val) =>
                      void setParams({ region: val === ALL_VALUE ? null : val, id: null })
                    }
                  >
                    <SelectTrigger size="sm" aria-label="所属省市">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>全部地区</SelectItem>
                      {catalogRegionOptions.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
                <span>
                  匹配{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {formatNumber(filteredCatalogItems.length)}
                  </strong>{" "}
                  条记录
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy focus-ring"
                  >
                    <IconFilterOff size={14} aria-hidden="true" />
                    <span>重置条件</span>
                  </button>
                )}
              </div>
            </div>

            {catalogQuery.isError ? (
              <div className="p-4">
                <QueryError error={catalogQuery.error} onRetry={() => void catalogQuery.refetch()} />
              </div>
            ) : catalogQuery.isPending && filteredCatalogItems.length === 0 ? (
              <div className="grid gap-3 p-4" aria-busy="true">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : filteredCatalogItems.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={mode === "cert" ? "未找到匹配的医疗装备注册证书" : "未找到匹配的注册审查指导原则"}
                  description="请核对注册证编号、通告文号或清空筛选条件后重试。"
                  action={
                    hasFilters ? (
                      <Button variant="secondary" size="sm" onClick={resetFilters}>
                        显示全部记录
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filteredCatalogItems.map((rec) => {
                  const defaultExpanded = autoExpandCatalog || focusedId === rec.id || focusedId === rec.slug;
                  const expanded = catalogExpandOverrides.get(rec.id) ?? defaultExpanded;
                  return (
                    <RegistrationRecordRow
                      key={rec.id}
                      record={rec}
                      expanded={expanded}
                      highlighted={focusedId === rec.id || focusedId === rec.slug}
                      onToggle={() => toggleCatalogRow(rec.id, expanded)}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function RegistrationRecordRow({
  record,
  expanded,
  highlighted,
  onToggle,
}: {
  record: CatalogRecord;
  expanded: boolean;
  highlighted: boolean;
  onToggle: () => void;
}) {
  const kindLabel = SUBKIND_LABEL[record.subkind ?? ""] ?? record.subkind ?? "准入记录";
  const detail = record.detail ?? {};
  const registrant = typeof detail.registrant === "string" ? detail.registrant : null;
  const registrantSlug = typeof detail.registrant_slug === "string" ? detail.registrant_slug : null;
  const acceptanceNo = typeof detail.acceptance_no === "string" ? detail.acceptance_no : null;
  const reviewReportPage = typeof detail.review_report_page === "string" ? detail.review_report_page : "第 4 页";
  const reviewReportUrl = typeof detail.review_report_url === "string" ? detail.review_report_url : null;
  const statusText = typeof detail.status === "string" ? detail.status : "有效";
  const coveredModels = Array.isArray(detail.covered_models) ? (detail.covered_models as CoveredModelItem[]) : [];
  const basisLinks = Array.isArray(detail.basis_links) ? (detail.basis_links as BasisLinkItem[]) : [];

  const metaParts = [kindLabel, statusText, record.region, record.period].filter(Boolean);

  return (
    <li
      data-testid={`reg-row-${record.id}`}
      className={cn("px-4 py-4", highlighted && "border-l-2 border-l-brand-navy bg-info-bg/30")}
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 caption text-ink-muted">
              {record.code && <span className="tabular-nums font-medium text-brand-navy">{record.code}</span>}
              {record.code && metaParts.length > 0 && <span aria-hidden="true">·</span>}
              <span>{metaParts.join(" · ")}</span>
            </p>
            <h3 className="title-nav text-ink">{record.title}</h3>
            <p className="body-sm text-ink-muted">{record.subtitle}</p>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="inline-flex cursor-pointer items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            <span>{expanded ? "收起详情" : "展开详情"}</span>
            {expanded ? (
              <IconChevronUp size={14} aria-hidden="true" />
            ) : (
              <IconChevronDown size={14} aria-hidden="true" />
            )}
          </button>
        </div>

        {(registrant || acceptanceNo || coveredModels.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-l-2 border-brand-navy bg-surface-sunken px-3.5 py-2 body-sm">
            {registrant && (
              <span>
                <span className="text-ink-muted">注册人名称：</span>
                {registrantSlug ? (
                  <TextLink to={`/enterprises/${encodeURIComponent(registrantSlug)}`} className="font-semibold">
                    {registrant}
                  </TextLink>
                ) : (
                  <strong className="font-semibold text-ink">{registrant}</strong>
                )}
              </span>
            )}

            {acceptanceNo && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>
                  <span className="text-ink-muted">受理号：</span>
                  <strong className="tabular-nums font-semibold text-brand-navy">{acceptanceNo}</strong>
                </span>
                {reviewReportUrl && (
                  <a
                    href={reviewReportUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
                  >
                    <span>技术审评报告{reviewReportPage}</span>
                    <IconExternalLink size={13} aria-hidden="true" />
                  </a>
                )}
              </span>
            )}

            {coveredModels.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="text-ink-muted">覆盖型号（{coveredModels.length} 项）：</span>
                {coveredModels.map((mdl, idx) => (
                  <span key={mdl.slug} className="inline-flex items-center gap-1">
                    <Link
                      to={`/products/${encodeURIComponent(mdl.slug)}`}
                      className="font-semibold text-link hover:underline focus-ring"
                    >
                      {mdl.label}
                    </Link>
                    {idx < coveredModels.length - 1 && <span className="text-ink-muted">、</span>}
                  </span>
                ))}
              </span>
            )}
          </div>
        )}

        {expanded && (
          <div className="grid gap-4 border border-border bg-surface-sunken p-4">
            <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {record.summary_fields.map((f) => (
                <div key={f.label} className="grid gap-0.5">
                  <dt className="caption text-ink-muted">{f.label}</dt>
                  <dd className="body-sm text-ink">
                    {f.href ? (
                      f.href.startsWith("http") ? (
                        <a
                          href={f.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                        >
                          <span>{f.value}</span>
                          <IconExternalLink size={13} aria-hidden="true" />
                        </a>
                      ) : (
                        <TextLink to={f.href} className="font-semibold">
                          {f.value}
                        </TextLink>
                      )
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            {basisLinks.length > 0 && (
              <div className="grid gap-2 border-t border-border pt-3">
                <p className="caption font-semibold text-brand-navy">原文依据</p>
                <ul className="grid gap-1.5">
                  {basisLinks.map((b) => (
                    <li key={b.url} className="body-sm">
                      <a
                        href={b.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-link hover:underline focus-ring"
                      >
                        <span>{b.label}</span>
                        <IconExternalLink size={13} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 caption text-ink-muted">
              <span>
                来源：{record.source_title}
                {record.source_page ? `（${record.source_page}）` : ""}
              </span>
              {record.source_url && (
                <a
                  href={record.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                >
                  <span>查看原文</span>
                  <IconExternalLink size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
