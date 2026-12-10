import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeSnapshotToStatistics,
  buildCatalogRecordHref,
  formatDims,
  formatStatPeriodLabel,
  geoLabel,
  matchesQuery,
  STATISTIC_OUTPUT_FORM_LABEL,
  tokenizeQuery,
  V2_RETIRED_STATISTIC_IDS,
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_STATISTICS,
  type CatalogRecord,
  type ImportBatch,
  type IndicatorListItem,
  type ObservationSearchHit,
  type RegReviewStage,
  type RegSearchHit,
  type Statistic,
  type TradeOverviewPublished,
  type TradeOverviewResponse,
  type UnifiedSearchHit,
} from "@mdes/shared";
import { DATA_FORM_LABEL, formatIndicatorFrequency, SYSTEM_INDICATORS } from "@/content/system-v3";
import { formatDateTime } from "@/lib/datetime";
import { MAPPERS } from "@/lib/import-mappers";
import { IMPORT_STATUS } from "@/lib/labels";
import {
  formatBalanceYi,
  formatSharePct,
  formatTradePeriodLabel,
  formatUsdToYi,
  formatYoyPct,
} from "@/lib/trade-format";
import { PRODUCT_EXPLORER_ROWS } from "@/pages/products/data";
import {
  ENTERPRISE_POOL_ROWS,
  RD_CLINICAL_PLATFORMS,
  TESTING_GCP_INSTITUTIONS,
} from "@/pages/enterprises/data";
import {
  HIGH_CONCENTRATION_HS,
  TRADE_CATEGORIES,
  TRADE_PARTNER_ROWS,
} from "@/pages/trade/data";
import {
  ANNUAL_REPORTS_ROWS,
  BRIEFING_LEDGER,
  GUIDELINE_ROWS,
  POLICY_CLAUSE_ROWS,
  STANDARD_CATALOG_ROWS,
} from "@/pages/reports/data";
import {
  ADMIN_SCOPES,
  buildPublicSearchUrl,
  paramToPublicScope,
  parseScopeParam,
  PUBLIC_SCOPES,
  PUBLIC_SEARCH_PLACEHOLDER,
  resolveDefaultAdminScope,
  resolveDefaultPublicScope,
  scopeToParam,
  VISIBLE_PUBLIC_SCOPES,
  type AdminSearchScope,
  type PublicScopeParam,
  type PublicSearchScope,
  type ScopeMeta,
  type SearchDetailField,
  type SearchSuggestionItem,
} from "./search-scopes";

export {
  ADMIN_SCOPES,
  buildPublicSearchUrl,
  matchesQuery,
  paramToPublicScope,
  parseScopeParam,
  PUBLIC_SCOPES,
  PUBLIC_SEARCH_PLACEHOLDER,
  resolveDefaultAdminScope,
  resolveDefaultPublicScope,
  scopeToParam,
  tokenizeQuery,
  VISIBLE_PUBLIC_SCOPES,
  type AdminSearchScope,
  type PublicScopeParam,
  type PublicSearchScope,
  type ScopeMeta,
  type SearchDetailField,
  type SearchSuggestionItem,
};

const RETIRED_STAT_SET = new Set<string>(V2_RETIRED_STATISTIC_IDS);

function cleanLabel(label: string) {
  return label.replace(/\s*\(\d+(?:[–-]\d+)?\)\s*/g, "").trim();
}

function formatCompactYi(usd: number): string {
  const abs = Math.abs(usd) / 1e8;
  if (abs > 0 && abs < 0.01) return usd < 0 ? ">-0.01" : "<0.01";
  return formatUsdToYi(usd, 2);
}

const V12_TO_SYSTEM_SEQ = new Map<string, string>(
  SYSTEM_INDICATORS.flatMap((ind) => ind.v12Codes.map((code) => [code, ind.seq] as const)),
);

export function resolveV12SystemSeq(indicatorId: string): string | null {
  return V12_TO_SYSTEM_SEQ.get(indicatorId) ?? null;
}

export function resolveCatalogSearchScope(
  kind: CatalogRecord["kind"],
  subkind?: string | null,
): {
  scope: Exclude<PublicSearchScope, "/search">;
  scopeLabel: string;
  badgeFallback: string;
} {
  switch (kind) {
    case "model":
      return { scope: "/products", scopeLabel: "产品型号", badgeFallback: "型号档案" };
    case "market_deal":
      return { scope: "/products", scopeLabel: "产品与采购", badgeFallback: "采购成交" };
    case "registration":
      if (subkind?.trim().toLowerCase() === "guideline") {
        return { scope: "/regulation/registrations", scopeLabel: "注册准入", badgeFallback: "注册审查指导原则" };
      }
      return { scope: "/regulation/registrations", scopeLabel: "注册准入", badgeFallback: "注册与审批" };
    case "enterprise":
      return { scope: "/enterprises", scopeLabel: "企业与机构", badgeFallback: "企业档案" };
    case "institution":
      return { scope: "/enterprises", scopeLabel: "企业与机构", badgeFallback: "研发与服务机构" };
    case "policy":
      return { scope: "/policies", scopeLabel: "政策监管", badgeFallback: "产业政策" };
    case "source":
      return { scope: "/policies", scopeLabel: "政策监管", badgeFallback: "监管年报与官方文件" };
    case "standard":
      return { scope: "/standards", scopeLabel: "知识产权", badgeFallback: "标准" };
    case "technology":
      return { scope: "/products", scopeLabel: "产品与采购", badgeFallback: "型号技术路线" };
    case "report":
      return { scope: "/reports", scopeLabel: "报告与统计", badgeFallback: "研究报告" };
  }
}

export function resolveCatalogDirectHref(record: CatalogRecord): string {
  if (record.kind === "source") {
    return `/sources?id=${encodeURIComponent(record.id)}`;
  }
  if (record.kind === "technology") {
    return record.slug === "ultra-high-field-5t-mri"
      ? "/products/umr-jupiter?section=technology"
      : `/products?q=${encodeURIComponent(record.title)}`;
  }
  return buildCatalogRecordHref(record);
}

export function mapSeedStatisticToSuggestion(stat: Statistic): SearchSuggestionItem {
  const cleanVal = stat.summary_kpi.headline_value.replace(/,/g, "");
  const kpiText = cleanVal.endsWith("%")
    ? cleanVal
    : stat.summary_kpi.unit === "%"
      ? `${cleanVal}%`
      : stat.summary_kpi.unit
        ? `${cleanVal} ${stat.summary_kpi.unit}`
        : cleanVal;
  const periodLabel = formatStatPeriodLabel(stat.summary_kpi.period);
  const directHref = `/statistics/${encodeURIComponent(stat.statistic_id)}`;
  const sourceOrg = stat.sources.map((s) => `${s.organization} ${s.document_title}`).join(" ");
  const formLabel = stat.output_form ? STATISTIC_OUTPUT_FORM_LABEL[stat.output_form] : "统计图表";

  return {
    id: stat.statistic_id,
    scope: "/statistics",
    scopeLabel: "报告与统计",
    badge: formLabel,
    title: stat.title,
    subtitle: `统计期：${periodLabel} · ${kpiText}`,
    href: buildPublicSearchUrl({ q: stat.title.slice(0, 12), scope: "reports-stats", item: stat.statistic_id }),
    subpageHref: directHref,
    fields: [
      { label: "统计期与主要数据", value: `${periodLabel} · ${kpiText}` },
      { label: "主要结论", value: stat.insight },
      { label: "统计范围", value: `${stat.coverage.time_span} · ${stat.coverage.geographic_scope}` },
      { label: "数据来源", value: stat.sources.map((s) => `${s.organization}《${s.document_title}》`).join("；") },
    ],
    keywords: `${stat.statistic_id} ${stat.slug} ${stat.title} ${stat.subtitle} ${stat.insight} ${formLabel} ${stat.topic_tags.join(" ")} ${stat.indicator_refs.v3_seqs.join(" ")} ${(stat.entity_refs.hs_codes ?? []).join(" ")} ${(stat.entity_refs.product_models ?? []).join(" ")} ${(stat.entity_refs.enterprises ?? []).join(" ")} ${sourceOrg}`.toLowerCase(),
  };
}

export function mapCatalogRecordToSuggestion(record: CatalogRecord): SearchSuggestionItem {
  const { scope, scopeLabel, badgeFallback } = resolveCatalogSearchScope(record.kind, record.subkind);
  const directHref = resolveCatalogDirectHref(record);
  const badge =
    record.kind === "standard"
      ? "标准"
      : record.subkind
        ? record.subkind === "innov"
          ? "创新审批"
          : record.subkind === "reg"
            ? "常规注册"
            : record.subkind === "priority"
              ? "优先审批"
              : record.subkind === "guideline"
                ? "注册审查指导原则"
                : record.subkind === "ashare"
                  ? "A股上市"
                  : record.subkind === "hk"
                    ? "港股上市"
                    : record.subkind
        : badgeFallback;

  const aliasKeywords = (record.legacy_aliases ?? []).join(" ");
  const summaryKeywords = record.summary_fields.map((f) => `${f.label} ${f.value}`).join(" ");
  const extraDetailKeywords = JSON.stringify(record.detail ?? {});

  const releaseDate =
    record.kind === "report" && typeof record.detail?.published_date === "string"
      ? record.detail.published_date
      : record.period;

  const subtitle =
    record.kind === "report" && releaseDate
      ? `发布日期：${releaseDate} · ${record.subtitle}`
      : record.subtitle;

  return {
    id: record.id,
    scope,
    scopeLabel,
    badge,
    title:
      record.code && record.kind === "standard" && !record.title.startsWith(record.code)
        ? `${record.code} ${record.title}`
        : record.title,
    subtitle,
    href: buildPublicSearchUrl({ q: record.code ?? record.title.slice(0, 12), scope, item: record.id }),
    subpageHref: directHref,
    fields: [
      ...(record.code ? [{ label: "编号 / 文号", value: record.code }] : []),
      ...record.summary_fields.map((f) => ({ label: f.label, value: f.value })),
      {
        label: "数据来源",
        value: `${record.source_title}${record.source_page ? `（${record.source_page}）` : ""}`,
      },
    ],
    keywords: `${record.id} ${record.slug} ${record.title} ${record.subtitle} ${record.code ?? ""} ${record.region ?? ""} ${record.period ?? ""} ${record.category ?? ""} ${record.subkind ?? ""} ${record.tags.join(" ")} ${aliasKeywords} ${summaryKeywords} ${extraDetailKeywords}`.toLowerCase(),
  };
}

export function mapUnifiedV2HitToSuggestion(hit: UnifiedSearchHit, rawQuery: string): SearchSuggestionItem {
  const mappedScope =
    hit.group === "statistics"
      ? { scope: "/statistics" as const, scopeLabel: "报告与统计", badgeFallback: "统计成果" }
      : resolveCatalogSearchScope(hit.group, hit.subkind);
  const isStat = hit.group === "statistics";

  const resolvedHref =
    hit.group === "source" && hit.id
      ? `/sources?id=${encodeURIComponent(hit.id)}`
      : hit.group === "technology"
        ? hit.href.includes("ultra-high-field-5t-mri")
          ? "/products/umr-jupiter?section=technology"
          : `/products?q=${encodeURIComponent(hit.title)}`
        : hit.href;

  const formattedPeriod = hit.period ? formatStatPeriodLabel(hit.period) : undefined;
  const subtitle =
    isStat && formattedPeriod
      ? `统计期：${formattedPeriod} · ${hit.subtitle}`
      : hit.group === "report" && hit.period
        ? `发布日期：${hit.period} · ${hit.subtitle}`
        : hit.subtitle;

  return {
    id: hit.id,
    scope: mappedScope.scope,
    scopeLabel: mappedScope.scopeLabel,
    badge: hit.group === "standard" ? "标准" : hit.source_label || mappedScope.badgeFallback,
    title: hit.title,
    subtitle,
    href: buildPublicSearchUrl({ q: rawQuery || hit.title, scope: mappedScope.scope, item: hit.id }),
    subpageHref: resolvedHref,
    aliasNote: hit.alias_note,
    fields: [
      ...(hit.code ? [{ label: "编号 / 标识", value: hit.code }] : []),
      ...(hit.region ? [{ label: "地域范围", value: hit.region }] : []),
      ...(formattedPeriod ? [{ label: "统计期间", value: formattedPeriod }] : []),
      { label: "数据来源", value: hit.source_label },
    ],
    keywords: `${hit.id} ${hit.title} ${hit.subtitle} ${hit.code ?? ""} ${hit.region ?? ""} ${hit.period ?? ""} ${hit.subkind ?? ""}`.toLowerCase(),
  };
}

const REG_HIT_STAGE_LABEL: Record<RegReviewStage, string> = {
  publicized: "公示中",
  under_review: "审评中",
  approved: "已获批",
  withdrawn: "已撤回",
};

export function mapRegSearchHitToSuggestion(hit: RegSearchHit, rawQuery: string): SearchSuggestionItem {
  const isUdi = hit.kind === "udi";
  const scope: Exclude<PublicSearchScope, "/search"> = isUdi
    ? "/products"
    : "/regulation/registrations";
  const badge =
    hit.kind === "innovation"
      ? "创新审批"
      : hit.kind === "priority"
        ? "优先审批"
        : hit.kind === "regular"
          ? "常规注册"
          : "唯一标识 UDI";
  const scopeLabel = isUdi ? "产品与采购" : "注册准入";
  const itemId = `reg-hit-${hit.id}`;

  return {
    id: itemId,
    scope,
    scopeLabel,
    badge,
    title: hit.title,
    subtitle: hit.subtitle,
    href: buildPublicSearchUrl({ q: rawQuery || hit.title, scope, item: itemId }),
    subpageHref: hit.href,
    fields: [
      { label: isUdi ? "UDI-DI 产品标识" : "受理号 / 注册证号", value: hit.code },
      ...(hit.stage ? [{ label: "审评阶段", value: REG_HIT_STAGE_LABEL[hit.stage] }] : []),
      ...(hit.region ? [{ label: "省份 / 地区", value: hit.region }] : []),
      { label: "权威来源", value: hit.source_label },
    ],
    keywords: `${hit.id} ${hit.kind} ${hit.title} ${hit.subtitle} ${hit.code} ${hit.region ?? ""} ${hit.source_label} ${rawQuery}`.toLowerCase(),
  };
}

export function mapObservationHitToSuggestion(
  hit: ObservationSearchHit,
  rawQuery: string,
): SearchSuggestionItem {
  const sysSeq = resolveV12SystemSeq(hit.indicator_id);
  const valStr =
    hit.value_num !== null
      ? `${String(hit.value_num)}${hit.unit ? ` ${hit.unit}` : ""}`
      : (hit.value_text ?? "—");
  const dimsText = formatDims(hit.dims);
  const dimsPart = dimsText !== "—" ? ` · ${dimsText}` : "";
  const id = `live-obs-${hit.id}`;
  return {
    id,
    scope: "/system",
    scopeLabel: "指标与统计口径",
    badge: hit.indicator_id,
    title: `${hit.indicator_name}（${hit.period} · ${geoLabel(hit.geo)}：${valStr}）`,
    subtitle: `指标编码 ${hit.indicator_id}${dimsPart}`,
    href: `/admin/observations?indicator_id=${encodeURIComponent(hit.indicator_id)}&q=${encodeURIComponent(rawQuery.trim())}`,
    subpageHref: sysSeq
      ? `/system/${sysSeq}`
      : `/admin/observations?indicator_id=${encodeURIComponent(hit.indicator_id)}&q=${encodeURIComponent(rawQuery.trim())}`,
    fields: [
      { label: "工程指标编码", value: `${hit.indicator_id} ${hit.indicator_name}` },
      { label: "统计期间", value: hit.period },
      { label: "地域范围", value: `${geoLabel(hit.geo)}（${hit.geo}）` },
      { label: "观测数值/文本", value: valStr },
      { label: "切片维度", value: dimsText },
    ],
    keywords: `${hit.indicator_id} ${hit.indicator_name} ${hit.period} ${geoLabel(hit.geo)} ${dimsText} ${hit.value_text ?? ""}`.toLowerCase(),
  };
}

const SWG26_SEARCH_ITEMS: readonly SearchSuggestionItem[] = [
  {
    id: "swg26-org",
    scope: "/swg26",
    scopeLabel: "SWG26 工作组",
    badge: "标准化工作组",
    title: "全国医疗装备产业与应用标准化工作组",
    subtitle: "SAC/SWG26 · 秘书处承担单位：机械工业仪器仪表综合技术经济研究所",
    href: buildPublicSearchUrl({ q: "SWG26", scope: "/swg26", item: "swg26-org" }),
    subpageHref: "/swg26",
    fields: [
      { label: "工作组编号", value: "SAC/SWG26" },
      { label: "工作范围", value: "医疗装备领域关键材料和关键零部件、信息化和集成、先进制造和服务等方向国家标准制修订" },
      { label: "业务指导与管理", value: "国家标准化管理委员会业务指导；工业和信息化部、国家药品监督管理局日常管理" },
      { label: "秘书处承担单位", value: "机械工业仪器仪表综合技术经济研究所" },
    ],
    keywords:
      "swg26 sac/swg26 swg26工作组 swg26标委会 全国医疗装备产业与应用标准化工作组 标准化工作组 仪综所 机械工业仪器仪表综合技术经济研究所 国家标准委 20243439-t-469 医疗装备信息集成 基础模型".toLowerCase(),
  },
];

const MODEL_TECH_ROUTE_SEARCH_ITEMS: readonly SearchSuggestionItem[] = [
  {
    id: "mdl-tech-umr-jupiter",
    scope: "/products",
    scopeLabel: "产品与采购",
    badge: "型号技术路线",
    title: "uMR Jupiter 磁共振成像系统 · 技术路线",
    subtitle: "5.0 T 超导磁体与 8 通道多源并行射频发射系统（审评报告第 4 页）",
    href: buildPublicSearchUrl({ q: "5 T 多源并行射频发射", scope: "/products", item: "mdl-tech-umr-jupiter" }),
    subpageHref: "/products/umr-jupiter?section=technology",
    fields: [
      { label: "适用型号", value: "uMR Jupiter（5.0 T 全身超导磁共振成像系统）" },
      { label: "核心技术架构", value: "5.0 T 超导磁体、梯度功率放大与梯度线圈、8 通道全身体线圈多源并行射频发射系统" },
      { label: "资料出处", value: "国家药监局器审中心技术审评报告 CQZ2200057 第 4 页" },
    ],
    keywords:
      "umr jupiter 5t 5.0t 超导磁体 8通道 多源并行射频发射 并行射频 磁共振 技术路线 联影医疗 cqz2200057".toLowerCase(),
  },
  {
    id: "mdl-tech-umr-880",
    scope: "/products",
    scopeLabel: "产品与采购",
    badge: "型号技术路线",
    title: "uMR 880 磁共振成像系统 · 技术路线",
    subtitle: "3.0 T 超导磁体、高功率梯度系统与全数字光射频接收系统",
    href: buildPublicSearchUrl({ q: "uMR 880 技术路线", scope: "/products", item: "mdl-tech-umr-880" }),
    subpageHref: "/products/umr-880?section=technology",
    fields: [
      { label: "适用型号", value: "uMR 880（3.0 T 宽孔径超导磁共振成像系统）" },
      { label: "核心技术架构", value: "3.0 T 超导磁体、高功率梯度系统、双源并行射频发射与全数字光射频接收系统" },
      { label: "资料出处", value: "联影医疗磁共振产品线官方技术说明" },
    ],
    keywords:
      "umr 880 3t 3.0t 超导磁体 高功率梯度 全数字光射频接收 磁共振 技术路线 联影医疗 国械注准20213060700".toLowerCase(),
  },
];

const V2_SEED_ID_SET = new Set<string>([
  ...V2_SEED_STATISTICS.map((s) => s.statistic_id),
  ...V2_SEED_CATALOG_RECORDS.map((r) => r.id),
]);

const V2_SEED_CODES = new Set<string>(
  V2_SEED_CATALOG_RECORDS.flatMap((r) => [
    ...(r.code ? [r.code.toLowerCase()] : []),
    ...(r.legacy_aliases ?? []).map((a) => a.toLowerCase()),
  ]),
);

export const PUBLIC_SEARCH_ITEMS: readonly SearchSuggestionItem[] = [
  // 0. SWG26 工作组与型号技术路线专项入口
  ...SWG26_SEARCH_ITEMS,
  ...MODEL_TECH_ROUTE_SEARCH_ITEMS,

  // 1. 已发布统计成果与核心目录条目（过滤已退库旧原型）
  ...V2_SEED_STATISTICS.filter((s) => !RETIRED_STAT_SET.has(s.statistic_id)).map(mapSeedStatisticToSuggestion),
  ...V2_SEED_CATALOG_RECORDS.filter((r) => r.kind !== "technology").map(mapCatalogRecordToSuggestion),

  // 2. 注册准入与产品唯一标识补充代表名录
  ...PRODUCT_EXPLORER_ROWS.filter((r) => !V2_SEED_CODES.has(r.certOrCode.toLowerCase())).map(
    (r): SearchSuggestionItem => {
      const id = `prd-${r.id}`;
      const isRegCert = r.channel === "reg" || r.channel === "innov" || r.channel === "priority";
      const scope: Exclude<PublicSearchScope, "/search"> = isRegCert
        ? "/regulation/registrations"
        : "/products";
      const regTab =
        r.channel === "priority" ? "priority" : r.channel === "innov" ? "innovation" : "cert";
      return {
        id,
        scope,
        scopeLabel: isRegCert ? "注册准入" : "产品与采购",
        badge: cleanLabel(r.channelLabel),
        title: r.productName,
        subtitle: `${r.registrant} · ${r.originRegion} · ${r.certOrCode}`,
        href: buildPublicSearchUrl({ q: r.productName, scope, item: id }),
        subpageHref: isRegCert
          ? `/regulation/registrations?tab=${regTab}&q=${encodeURIComponent(r.certOrCode)}`
          : `/products?channel=udi&q=${encodeURIComponent(r.certOrCode)}`,
        fields: [
          { label: "编号 / 注册证号", value: r.certOrCode },
          { label: "审批通道", value: r.channelLabel },
          { label: "器械品类", value: r.category },
          { label: "注册人 / 备案人", value: r.registrant },
          { label: "来源与产地", value: r.originRegion },
          { label: "批准 / 公示日期", value: r.approvalDate },
          { label: "规格型号与适用范围", value: r.specAndScope },
        ],
        keywords: `${r.certOrCode} ${r.productName} ${r.specAndScope} ${r.registrant} ${r.category} ${r.origin} ${r.originRegion} ${r.channelLabel}`.toLowerCase(),
      };
    },
  ),

  // 3. 企业与机构补充名录
  ...ENTERPRISE_POOL_ROWS.filter((e) => !V2_SEED_CODES.has(e.entityCode.toLowerCase())).map(
    (e): SearchSuggestionItem => {
      const id = `ent-${e.id}`;
      return {
        id,
        scope: "/enterprises",
        scopeLabel: "企业与机构",
        badge: e.boardLabel,
        title: `${e.shortName}（${e.entityCode}）`,
        subtitle: `${e.province} · ${e.revenueAndRd} · ${e.coreBusiness}`,
        href: buildPublicSearchUrl({ q: e.shortName, scope: "/enterprises", item: id }),
        subpageHref: `/enterprises?q=${encodeURIComponent(e.shortName)}`,
        fields: [
          { label: "证券 / 主体代码", value: e.entityCode },
          { label: "资质与板块", value: e.boardLabel },
          { label: "注册省市", value: e.province },
          { label: "批次与上市形态", value: e.statusBatch },
          { label: "营收与研发投入", value: e.revenueAndRd },
          { label: "主要产品线", value: e.coreBusiness },
        ],
        keywords: `${e.shortName} ${e.entityCode} ${e.coreBusiness} ${e.boardLabel} ${e.province} ${e.statusBatch} ${e.revenueAndRd} ${e.overseasNote}`.toLowerCase(),
      };
    },
  ),
  ...RD_CLINICAL_PLATFORMS.filter(
    (inst) => !V2_SEED_CATALOG_RECORDS.some((r) => r.kind === "institution" && r.title === inst.name),
  ).map((inst): SearchSuggestionItem => {
    const id = `inst-${inst.id}`;
    return {
      id,
      scope: "/enterprises",
      scopeLabel: "企业与机构",
      badge: inst.categoryLabel,
      title: inst.name,
      subtitle: `${inst.province} · 依托：${inst.hostUnit}`,
      href: buildPublicSearchUrl({ q: inst.name, scope: "/enterprises", item: id }),
      subpageHref: `/institutions?q=${encodeURIComponent(inst.name)}`,
      fields: [
        { label: "平台类别", value: inst.categoryLabel },
        { label: "所在省市", value: inst.province },
        { label: "依托建设单位", value: inst.hostUnit },
        { label: "批复与资质说明", value: inst.qualificationNote },
        { label: "专业领域", value: inst.specialtyScope },
      ],
      keywords: `${inst.name} ${inst.hostUnit} ${inst.categoryLabel} ${inst.province} ${inst.specialtyScope} ${inst.qualificationNote}`.toLowerCase(),
    };
  }),
  ...TESTING_GCP_INSTITUTIONS.filter(
    (inst) => !V2_SEED_CATALOG_RECORDS.some((r) => r.kind === "institution" && r.title === inst.name),
  ).map((inst): SearchSuggestionItem => {
    const id = `test-${inst.id}`;
    return {
      id,
      scope: "/enterprises",
      scopeLabel: "企业与机构",
      badge: inst.categoryLabel,
      title: inst.name,
      subtitle: `${inst.province} · ${inst.specialtyScope}`,
      href: buildPublicSearchUrl({ q: inst.name, scope: "/enterprises", item: id }),
      subpageHref: `/institutions?q=${encodeURIComponent(inst.name)}`,
      fields: [
        { label: "机构类别", value: inst.categoryLabel },
        { label: "所在省市", value: inst.province },
        { label: "主管 / 依托单位", value: inst.hostUnit },
        { label: "资质备案号与能力", value: inst.qualificationNote },
        { label: "承检与临床专业范围", value: inst.specialtyScope },
      ],
      keywords: `${inst.name} ${inst.hostUnit} ${inst.categoryLabel} ${inst.province} ${inst.specialtyScope} ${inst.qualificationNote}`.toLowerCase(),
    };
  }),

  // 4. 进出口贸易空库静态兜底条目（当实时海关快照可用时由 buildLiveTradeSearchItems 整体替换）
  ...TRADE_CATEGORIES.map((c): SearchSuggestionItem => {
    const id = `trd-cat-${c.id}`;
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: "海关大类",
      title: c.category,
      subtitle: `税号 ${c.hsRange} · 出口 ${c.exportUsd.toFixed(2)} 亿美元 / 进口 ${c.importUsd.toFixed(2)} 亿美元`,
      href: buildPublicSearchUrl({ q: c.category, scope: "/trade", item: id }),
      subpageHref: `/trade?tab=hs&q=${encodeURIComponent(c.category)}#trade-query`,
      fields: [
        { label: "海关税号范围", value: c.hsRange },
        { label: "出口额", value: `${c.exportUsd.toFixed(2)} 亿美元（同比 ${c.yoy}）` },
        { label: "进口额", value: `${c.importUsd.toFixed(2)} 亿美元` },
        { label: "贸易差额", value: `${c.surplusUsd >= 0 ? "+" : ""}${c.surplusUsd.toFixed(2)} 亿美元` },
        { label: "前三位进口来源", value: c.topOrigins },
      ],
      keywords: `${c.category} ${c.hsRange} ${c.topOrigins} ${c.importCr3}`.toLowerCase(),
    };
  }),
  ...HIGH_CONCENTRATION_HS.map((h): SearchSuggestionItem => {
    const id = `trd-hs-${h.hsCode}`;
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: "8 位税号",
      title: `${h.hsCode} ${h.itemName}`,
      subtitle: `前三位进口来源：${h.topOrigins}`,
      href: buildPublicSearchUrl({ q: h.hsCode, scope: "/trade", item: id }),
      subpageHref: `/trade?tab=hs&q=${encodeURIComponent(h.hsCode)}#trade-query`,
      fields: [
        { label: "8 位海关税号", value: h.hsCode },
        { label: "所属大类", value: h.category },
        { label: "进口额", value: `${h.importUsd.toFixed(2)} 亿美元` },
        { label: "前三位进口来源", value: h.topOrigins },
        { label: "供应链结构说明", value: h.supplyNote },
      ],
      keywords: `${h.hsCode} ${h.hsCode.replace(/\./g, "")} ${h.itemName} ${h.category} ${h.topOrigins} ${h.supplyNote} ${h.cr3}`.toLowerCase(),
    };
  }),
  ...TRADE_PARTNER_ROWS.map((p): SearchSuggestionItem => {
    const id = `trd-partner-${p.iso}`;
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: "贸易伙伴",
      title: `${p.country}（进口占 ${p.importShare.toFixed(1)}% · 出口占 ${p.exportShare.toFixed(1)}%）`,
      subtitle: p.focusCategory,
      href: buildPublicSearchUrl({ q: p.country, scope: "/trade", item: id }),
      subpageHref: `/trade?tab=partners&q=${encodeURIComponent(p.country)}#trade-query`,
      fields: [
        { label: "贸易伙伴", value: p.country },
        { label: "我国自该伙伴进口额", value: `${p.importUsd.toFixed(2)} 亿美元（占进口 ${p.importShare.toFixed(1)}%）` },
        { label: "我国对该伙伴出口额", value: `${p.exportUsd.toFixed(2)} 亿美元（占出口 ${p.exportShare.toFixed(1)}%）` },
        { label: "主要贸易品类", value: p.focusCategory },
      ],
      keywords: `${p.country} ${p.iso} ${p.focusCategory}`.toLowerCase(),
    };
  }),

  // 5. 研究报告、政策与监管、注册审查指导原则（归注册准入）、标准（归知识产权）
  ...BRIEFING_LEDGER.filter((b) => !V2_SEED_ID_SET.has(`rep-brf-${b.id}`) && !V2_SEED_CODES.has(`rep-brf-${b.id}`)).map(
    (b): SearchSuggestionItem => {
      const id = `rep-brf-${b.id}`;
      return {
        id,
        scope: "/reports",
        scopeLabel: "报告与统计",
        badge: "研究报告",
        title: b.title,
        subtitle: `发布日期：${b.date} · ${b.summary}`,
        href: buildPublicSearchUrl({ q: b.title.slice(0, 10), scope: "/reports", item: id }),
        subpageHref: `/reports`,
        fields: [
          { label: "报告序列", value: b.series },
          { label: "发布日期", value: b.date },
          { label: "核心摘要", value: b.summary },
          { label: "主要结论", value: b.keyFindings.join("；") },
        ],
        keywords: `${b.title} ${b.series} ${b.summary} ${b.keyFindings.join(" ")}`.toLowerCase(),
      };
    },
  ),
  ...POLICY_CLAUSE_ROWS.filter((p) => !V2_SEED_CODES.has(p.docNo.toLowerCase())).map((p): SearchSuggestionItem => {
    const id = `rep-pol-${p.id}`;
    return {
      id,
      scope: "/policies",
      scopeLabel: "政策监管",
      badge: "产业政策",
      title: p.title,
      subtitle: `${p.docNo} · ${p.agency} · ${p.topic}`,
      href: buildPublicSearchUrl({ q: p.topic, scope: "/policies", item: id }),
      subpageHref: `/policies?q=${encodeURIComponent(p.docNo)}`,
      fields: [
        { label: "发文字号", value: p.docNo },
        { label: "发文机关与层级", value: `${p.agency}（${p.level}）` },
        { label: "发布日期", value: p.publishDate },
        { label: "政策主题", value: p.topic },
        { label: "条款摘要", value: p.clauseSummary },
      ],
      keywords: `${p.docNo} ${p.title} ${p.agency} ${p.topic} ${p.level} ${p.clauseSummary}`.toLowerCase(),
    };
  }),
  ...GUIDELINE_ROWS.filter((g) => !V2_SEED_CODES.has(g.noticeNo.toLowerCase())).map((g): SearchSuggestionItem => {
    const id = `rep-gd-${g.id}`;
    return {
      id,
      scope: "/regulation/registrations",
      scopeLabel: "注册准入",
      badge: "注册审查指导原则",
      title: g.title,
      subtitle: `${g.noticeNo} · ${g.category}（分类码 ${g.classCode}）`,
      href: buildPublicSearchUrl({ q: g.title.slice(0, 8), scope: "/regulation/registrations", item: id }),
      subpageHref: `/regulation/registrations?tab=guideline&q=${encodeURIComponent(g.title.slice(0, 8))}`,
      fields: [
        { label: "通告文号", value: g.noticeNo },
        { label: "审评类别", value: `${g.category}（分类目录 ${g.classCode}）` },
        { label: "发布年份与状态", value: `${g.year} · ${g.versionStatus}` },
        { label: "审评关注要点", value: g.reviewPoints },
      ],
      keywords: `${g.noticeNo} ${g.title} ${g.category} ${g.classCode} ${g.reviewPoints}`.toLowerCase(),
    };
  }),
  ...STANDARD_CATALOG_ROWS.filter((s) => !V2_SEED_CODES.has(s.stdNo.toLowerCase())).map((s): SearchSuggestionItem => {
    const id = `rep-std-${s.stdNo}`;
    return {
      id,
      scope: "/standards",
      scopeLabel: "知识产权",
      badge: "标准",
      title: `${s.stdNo} ${s.stdName}`,
      subtitle: `${s.scope} · ${s.status}`,
      href: buildPublicSearchUrl({ q: s.stdNo, scope: "/standards", item: id }),
      subpageHref: `/standards?q=${encodeURIComponent(s.stdNo)}`,
      fields: [
        { label: "标准编号", value: s.stdNo },
        { label: "标准性质与状态", value: `${s.nature} · ${s.status}` },
        { label: "适用器械领域", value: s.scope },
        { label: "主要技术条款", value: s.keyClause },
      ],
      keywords: `${s.stdNo} ${s.stdName} ${s.scope} ${s.nature} ${s.status} ${s.keyClause}`.toLowerCase(),
    };
  }),
  ...ANNUAL_REPORTS_ROWS.filter((a) => !V2_SEED_ID_SET.has(`rep-ann-${a.seq}`)).map((a): SearchSuggestionItem => {
    const id = `rep-ann-${a.seq}`;
    return {
      id,
      scope: "/policies",
      scopeLabel: "政策监管",
      badge: "监管年报与官方文件",
      title: a.reportTitle,
      subtitle: `${a.publisher} · ${a.latestIssue}`,
      href: buildPublicSearchUrl({ q: a.publisher, scope: "/policies", item: id }),
      subpageHref: `/sources?q=${encodeURIComponent(a.publisher)}`,
      fields: [
        { label: "发布机构", value: a.publisher },
        { label: "最新收录期次", value: a.latestIssue },
        { label: "归档形态", value: a.coverageLabel },
      ],
      keywords: `${a.reportTitle} ${a.publisher} ${a.latestIssue} ${a.reconciliationScope}`.toLowerCase(),
    };
  }),

  // 6. 指标与统计口径（归入报告与统计）
  ...SYSTEM_INDICATORS.map(
    (ind): SearchSuggestionItem => ({
      id: `sys-${ind.seq}`,
      scope: "/system",
      scopeLabel: "报告与统计",
      badge: "指标与统计口径",
      title: `${ind.seq} ${ind.name}`,
      subtitle: `${ind.level1.replace(/^[一二三四五六]、/, "")} · 来源：${ind.source} · ${formatIndicatorFrequency(ind.frequency)}`,
      href: `/system/${ind.seq}`,
      subpageHref: `/system/${ind.seq}`,
      fields: [
        { label: "所属领域", value: `${ind.level1} / ${ind.level2}` },
        { label: "数据来源", value: ind.source },
        { label: "计量单位与更新频度", value: `${ind.unit} · ${formatIndicatorFrequency(ind.frequency)}` },
        { label: "数据形态", value: ind.dataForms.map((f) => DATA_FORM_LABEL[f]).join("、") },
        { label: "记录内容", value: ind.recordWhat },
      ],
      keywords: `${ind.seq} ${ind.name} ${ind.level1} ${ind.level2} ${ind.source} ${ind.frequency} ${ind.recordWhat} ${ind.canAnswer.join(" ")} ${ind.v12Codes.join(" ")}`.toLowerCase(),
    }),
  ),
];

export const ADMIN_SEARCH_ITEMS: readonly SearchSuggestionItem[] = [
  ...MAPPERS.map(
    (m): SearchSuggestionItem => ({
      id: `adm-ovw-${m.seq}`,
      scope: "/admin",
      scopeLabel: "入库概况",
      badge: m.channel === "table" ? "表格 CSV" : m.channel === "mixed" ? "解析 JSON / CSV" : "原件+JSON",
      title: `${m.seq} ${m.name}`,
      subtitle: `入库台账核查${m.indicatorId ? ` · 映射 ${m.indicatorId}` : ""}`,
      href: `/admin?q=${encodeURIComponent(m.seq)}`,
      keywords: `${m.seq} ${m.name} ${m.indicatorId ?? ""} ${m.channel === "table" ? "表格 csv" : m.channel === "mixed" ? "表格 csv 原件 解析 json" : "原件 文件 解析 json"}`.toLowerCase(),
    }),
  ),
  ...MAPPERS.map(
    (m): SearchSuggestionItem => ({
      id: `adm-imp-${m.seq}`,
      scope: "/admin/import",
      scopeLabel: "新建导入",
      badge: m.channel === "table" ? "表格通道" : m.channel === "mixed" ? "解析 JSON / CSV" : "原件+JSON",
      title: `${m.seq} ${m.name}`,
      subtitle: `进入该指标导入向导${m.indicatorId ? `（${m.indicatorId}）` : ""}`,
      href: `/admin/import?seq=${m.seq}`,
      keywords: `${m.seq} ${m.name} ${m.indicatorId ?? ""} ${m.channel === "table" ? "表格 csv excel" : m.channel === "mixed" ? "表格 csv 原件 文件 解析 json" : "原件 文件 解析 json pdf"}`.toLowerCase(),
    }),
  ),
  ...SYSTEM_INDICATORS.flatMap((ind) =>
    ind.v12Codes.map(
      (code): SearchSuggestionItem => ({
        id: `adm-v12-${ind.seq}-${code}`,
        scope: "/admin/indicators",
        scopeLabel: "工程指标库",
        badge: "V12 工程映射",
        title: `${code}（映射自 ${ind.seq} ${ind.name}）`,
        subtitle: `数据来源：${ind.source}`,
        href: `/admin/indicators/${code}`,
        keywords: `${code} ${ind.seq} ${ind.name} ${ind.source}`.toLowerCase(),
      }),
    ),
  ),
];

/**
 * 将实时海关快照映射为干净的政务公报口径检索项（阶段 5 清债）：
 * - 中文自然期间、不加千分位、统一 2 位小数（极小正值 <0.01）；
 * - 彻底去除字典编号、发布版本 UUID、一级类别、海关原码等工程黑话；
 * - 修复原失效的 tab=categories 深链为有效的 tab=hs 税号明细过滤。
 */
export function buildLiveTradeSearchItems(snap: TradeOverviewPublished): SearchSuggestionItem[] {
  const periodParam = encodeURIComponent(snap.period);
  const periodLabel = formatTradePeriodLabel(snap.period);

  const catItems: SearchSuggestionItem[] = snap.categories.map((c) => {
    const id = `trd-live-cat-${c.categoryId}`;
    const cr3Text = formatSharePct(c.importConcentration.cr3);
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: `海关大类 · ${periodLabel}`,
      title: c.category,
      subtitle: `出口 ${formatCompactYi(c.exportUsd)} 亿美元 · 进口 ${formatCompactYi(c.importUsd)} 亿美元`,
      href: buildPublicSearchUrl({ q: c.category, scope: "/trade", item: id }),
      subpageHref: `/trade?period=${periodParam}&tab=hs&q=${encodeURIComponent(c.category)}#trade-query`,
      fields: [
        { label: "统计期间", value: periodLabel },
        { label: "涵盖税号数", value: `${c.hs8Count} 项（${c.hsRange}）` },
        { label: "出口额", value: `${formatCompactYi(c.exportUsd)} 亿美元（同比 ${formatYoyPct(c.exportYoyPct)}）` },
        { label: "进口额", value: `${formatCompactYi(c.importUsd)} 亿美元（同比 ${formatYoyPct(c.importYoyPct)}）` },
        { label: "贸易差额", value: `${formatBalanceYi(c.balanceUsd, 2)} 亿美元` },
        { label: "进口前三位集中度", value: cr3Text },
        { label: "前三位进口来源", value: c.topImportPartners.join("、") || "暂无数据" },
      ],
      keywords: `${c.category} ${c.hsRange} ${c.topImportPartners.join(" ")} ${snap.period} ${periodLabel}`.toLowerCase(),
    };
  });

  const hsItems: SearchSuggestionItem[] = snap.hsItems.map((h) => {
    const id = `trd-live-hs-${h.hs8}`;
    const cr3Text = formatSharePct(h.importConcentration.cr3);
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: `8 位税号 · ${periodLabel}`,
      title: `${h.hs8} ${h.itemName}`,
      subtitle: `${h.category} · 进口 ${formatCompactYi(h.importUsd)} 亿美元 / 出口 ${formatCompactYi(h.exportUsd)} 亿美元`,
      href: buildPublicSearchUrl({ q: h.hs8, scope: "/trade", item: id }),
      subpageHref: `/trade?period=${periodParam}&tab=hs&q=${encodeURIComponent(h.hs8)}#trade-query`,
      fields: [
        { label: "8 位海关税号", value: h.hs8 },
        { label: "所属大类", value: h.category },
        { label: "统计期间", value: periodLabel },
        { label: "进口额", value: `${formatCompactYi(h.importUsd)} 亿美元` },
        { label: "出口额", value: `${formatCompactYi(h.exportUsd)} 亿美元` },
        { label: "进口前三位集中度", value: cr3Text },
        { label: "前三位进口来源", value: h.topImportPartners.join("、") || "暂无数据" },
      ],
      keywords: `${h.hs8} ${h.hs6} ${h.itemName} ${h.category} ${h.topImportPartners.join(" ")} ${snap.period} ${periodLabel}`.toLowerCase(),
    };
  });

  const partnerItems: SearchSuggestionItem[] = snap.partners.map((p) => {
    const id = `trd-live-partner-${p.partnerCode}`;
    return {
      id,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      badge: `贸易伙伴 · ${periodLabel}`,
      title: `${p.partnerName}（进口占 ${formatSharePct(p.importSharePct)} · 出口占 ${formatSharePct(p.exportSharePct)}）`,
      subtitle: `主要品类：${p.topCategory || "—"}`,
      href: buildPublicSearchUrl({ q: p.partnerName, scope: "/trade", item: id }),
      subpageHref: `/trade?period=${periodParam}&tab=partners&q=${encodeURIComponent(p.partnerName)}#trade-query`,
      fields: [
        { label: "贸易伙伴", value: p.partnerName },
        { label: "统计期间", value: periodLabel },
        { label: "我国自该伙伴进口", value: `${formatCompactYi(p.importUsd)} 亿美元（占进口 ${formatSharePct(p.importSharePct)}）` },
        { label: "我国对该伙伴出口", value: `${formatCompactYi(p.exportUsd)} 亿美元（占出口 ${formatSharePct(p.exportSharePct)}）` },
        { label: "主要贸易品类", value: p.topCategory || "—" },
      ],
      keywords: `${p.partnerName} ${p.partnerCode} ${p.topCategory} ${snap.period} ${periodLabel}`.toLowerCase(),
    };
  });

  return [...catItems, ...hsItems, ...partnerItems];
}

function buildLiveDerivedTradeStats(snap: TradeOverviewPublished): SearchSuggestionItem[] {
  const derived: Statistic[] = [
    ...adaptTradeSnapshotToStatistics(snap),
    adaptTradeMonthlyBriefing(snap),
  ];
  if (snap.categories.length > 0) {
    derived.push(adaptTradeCategoryCr3Statistic(snap));
  }
  if (snap.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null).length >= 2) {
    derived.push(adaptTradeExportYoyStatistic(snap));
  }
  return derived
    .filter((s) => !RETIRED_STAT_SET.has(s.statistic_id))
    .map(mapSeedStatisticToSuggestion);
}

function resolvePublicPool(liveTradeOverview?: TradeOverviewResponse | null): readonly SearchSuggestionItem[] {
  if (liveTradeOverview && liveTradeOverview.status === "published") {
    const liveDerivedStats = buildLiveDerivedTradeStats(liveTradeOverview);
    const liveStatIds = new Set(liveDerivedStats.map((s) => s.id));
    const nonTradeAndUnreplaced = PUBLIC_SEARCH_ITEMS.filter(
      (i) => i.scope !== "/trade" && !liveStatIds.has(i.id),
    );
    return [...liveDerivedStats, ...nonTradeAndUnreplaced, ...buildLiveTradeSearchItems(liveTradeOverview)];
  }
  return PUBLIC_SEARCH_ITEMS;
}

export function queryPublicSuggestions(
  rawQuery: string,
  activeScope: PublicSearchScope,
  liveTradeOverview?: TradeOverviewResponse | null,
) {
  const tokens = tokenizeQuery(rawQuery);
  if (tokens.length === 0) {
    return {
      scopedMatches: [] as SearchSuggestionItem[],
      indicatorMatches: [] as SearchSuggestionItem[],
      globalTotal: 0,
    };
  }
  const pool = resolvePublicPool(liveTradeOverview);
  const allMatches = pool.filter((item) => matchesQuery(item.keywords, tokens));
  const activeParam = scopeToParam(activeScope);
  const scopedPool =
    activeParam === "all"
      ? allMatches.filter((i) => i.scope !== "/system")
      : allMatches.filter((i) => scopeToParam(i.scope as PublicSearchScope) === activeParam);
  const indicatorPool =
    activeScope === "/system" ? [] : allMatches.filter((i) => i.scope === "/system");

  return {
    scopedMatches: scopedPool.slice(0, 6),
    indicatorMatches: indicatorPool.slice(0, 3),
    globalTotal: allMatches.length,
  };
}

export function queryAdminSuggestions(
  rawQuery: string,
  activeScope: AdminSearchScope,
  liveData: {
    indicators?: readonly IndicatorListItem[];
    batches?: readonly ImportBatch[];
  } = {},
) {
  const tokens = tokenizeQuery(rawQuery);
  if (tokens.length === 0) {
    return {
      scopedMatches: [] as SearchSuggestionItem[],
      crossMatches: [] as SearchSuggestionItem[],
      globalTotal: 0,
    };
  }

  const indicators = liveData.indicators ?? [];
  const batches = liveData.batches ?? [];

  const liveIndicatorCatalogItems: SearchSuggestionItem[] = [];
  const liveObservationIndicatorItems: SearchSuggestionItem[] = [];
  const liveIndCodeSet = new Set<string>();

  for (const ind of indicators) {
    if (!matchesQuery(`${ind.id} ${ind.name} ${ind.cluster_code}`, tokens)) continue;
    liveIndCodeSet.add(ind.id);
    liveIndicatorCatalogItems.push({
      id: `adm-api-ind-${ind.id}`,
      scope: "/admin/indicators",
      scopeLabel: "工程指标库",
      badge: ind.id,
      title: `${ind.id} ${ind.name}`,
      subtitle: `观测值 ${ind.obs_count} 条 · 更新频率：${ind.update_freq || "—"}`,
      href: `/admin/indicators/${encodeURIComponent(ind.id)}`,
      keywords: `${ind.id} ${ind.name} ${ind.cluster_code}`.toLowerCase(),
    });
    liveObservationIndicatorItems.push({
      id: `adm-obs-ind-${ind.id}`,
      scope: "/admin/observations",
      scopeLabel: "观测值核查",
      badge: "按指标核查",
      title: `${ind.id} ${ind.name}`,
      subtitle: `已入库观测值 ${ind.obs_count} 条 · 最近期间：${ind.latest_period ?? "—"}`,
      href: `/admin/observations?indicator_id=${encodeURIComponent(ind.id)}`,
      keywords: `${ind.id} ${ind.name} ${ind.cluster_code}`.toLowerCase(),
    });
  }

  const liveBatchItems: SearchSuggestionItem[] = [];
  const liveObservationBatchItems: SearchSuggestionItem[] = [];
  for (const b of batches) {
    const statusLabel = IMPORT_STATUS[b.status]?.label ?? b.status;
    if (!matchesQuery(`${b.filename} ${b.id} ${statusLabel} ${b.status}`, tokens)) continue;
    const shortId = b.id.slice(0, 8);
    liveBatchItems.push({
      id: `adm-batch-${b.id}`,
      scope: "/admin/batches",
      scopeLabel: "导入记录",
      badge: statusLabel,
      title: `${b.filename}（批次 ${shortId}）`,
      subtitle: `${formatDateTime(b.created_at)} · 成功写入 ${b.row_ok} 行 / 跳过 ${b.row_err} 行`,
      href: `/admin/batches?q=${encodeURIComponent(shortId)}`,
      keywords: `${b.filename} ${b.id} ${statusLabel}`.toLowerCase(),
    });
    if (b.row_ok > 0) {
      liveObservationBatchItems.push({
        id: `adm-obs-batch-${b.id}`,
        scope: "/admin/observations",
        scopeLabel: "观测值核查",
        badge: "按批次核查",
        title: `${b.filename}（批次 ${shortId}）`,
        subtitle: `核查该批次写入的 ${b.row_ok} 条观测值`,
        href: `/admin/observations?batch_id=${encodeURIComponent(b.id)}`,
        keywords: `${b.filename} ${b.id} ${statusLabel}`.toLowerCase(),
      });
    }
  }

  const staticMatches = ADMIN_SEARCH_ITEMS.filter((item) => {
    if (!matchesQuery(item.keywords, tokens)) return false;
    if (item.scope === "/admin/indicators") {
      const code = item.href.split("/").pop() ?? "";
      if (liveIndCodeSet.has(code)) return false;
    }
    return true;
  });

  const allPool: SearchSuggestionItem[] = [
    ...liveBatchItems,
    ...liveObservationIndicatorItems,
    ...liveObservationBatchItems,
    ...liveIndicatorCatalogItems,
    ...staticMatches,
  ];

  const scopedRaw = allPool.filter((item) => item.scope === activeScope);
  const crossRaw = allPool.filter((item) => item.scope !== activeScope);

  const dedupByHref = (arr: SearchSuggestionItem[]) =>
    arr.filter((v, idx, list) => list.findIndex((x) => x.href === v.href) === idx);

  const scopedDedup = dedupByHref(scopedRaw);
  const crossDedup = dedupByHref(crossRaw);

  return {
    scopedMatches: scopedDedup.slice(0, 6),
    crossMatches: crossDedup.slice(0, 4),
    globalTotal: scopedDedup.length + crossDedup.length,
  };
}

export type PublicSearchGroup = {
  scope: Exclude<PublicSearchScope, "/search">;
  param: Exclude<PublicScopeParam, "all">;
  label: string;
  items: SearchSuggestionItem[];
};

export function queryAllPublicGrouped(
  rawQuery: string,
  liveTradeOverview?: TradeOverviewResponse | null,
  extraServerV2Hits?: readonly UnifiedSearchHit[] | null,
  extraServerRegHits?: readonly RegSearchHit[] | null,
) {
  const tokens = tokenizeQuery(rawQuery);
  const basePool = resolvePublicPool(liveTradeOverview);

  // 1. 本地目录与实时贸易/派生统计按多词项过滤
  const localMatched =
    tokens.length === 0
      ? [...basePool]
      : basePool.filter((item) => matchesQuery(item.keywords, tokens));

  // 2. 服务端已召回的 v2_hits（自动屏蔽已退库统计）直接入池按 id 去重，绝不再经客户端误杀
  const matchedById = new Map<string, SearchSuggestionItem>();
  const matched: SearchSuggestionItem[] = [];
  for (const item of localMatched) {
    if (RETIRED_STAT_SET.has(item.id)) continue;
    if (!matchedById.has(item.id)) {
      matchedById.set(item.id, item);
      matched.push(item);
    }
  }

  if (extraServerV2Hits && extraServerV2Hits.length > 0) {
    for (const hit of extraServerV2Hits) {
      if (hit.group === "statistics" && RETIRED_STAT_SET.has(hit.id)) continue;
      if (hit.group === "technology") continue;
      const existing = matchedById.get(hit.id);
      if (existing) {
        if (hit.alias_note && !existing.aliasNote) {
          const enriched: SearchSuggestionItem = { ...existing, aliasNote: hit.alias_note };
          const idx = matched.indexOf(existing);
          if (idx >= 0) matched[idx] = enriched;
          matchedById.set(hit.id, enriched);
        }
        continue;
      }
      const mapped = mapUnifiedV2HitToSuggestion(hit, rawQuery);
      matchedById.set(mapped.id, mapped);
      matched.push(mapped);
    }
  }

  // 3. 服务端 reg_hits 按领域拆域：kind === "udi" -> /products，其余 -> /regulation/registrations
  const udiRegSuggestions: SearchSuggestionItem[] = [];
  const reviewRegSuggestions: SearchSuggestionItem[] = [];
  if (extraServerRegHits && extraServerRegHits.length > 0) {
    for (const hit of extraServerRegHits) {
      const mapped = mapRegSearchHitToSuggestion(hit, rawQuery);
      if (matchedById.has(mapped.id)) continue;
      matchedById.set(mapped.id, mapped);
      if (mapped.scope === "/products") {
        udiRegSuggestions.push(mapped);
      } else {
        reviewRegSuggestions.push(mapped);
      }
    }
  }

  // 产品与采购组内顺序：权威产品型号最前 -> 真实 UDI reg_hits -> 型号技术路线 -> 采购与其余产品项
  const productMatches = matched.filter((m) => m.scope === "/products");
  const canonicalModelMatches = productMatches.filter((m) => m.scopeLabel === "产品型号");
  const techRouteMatches = productMatches.filter((m) => m.badge === "型号技术路线");
  const otherProductMatches = productMatches.filter(
    (m) => m.scopeLabel !== "产品型号" && m.badge !== "型号技术路线",
  );
  const orderedProductItems = [
    ...canonicalModelMatches,
    ...udiRegSuggestions,
    ...techRouteMatches,
    ...otherProductMatches,
  ];

  // 注册准入组内顺序：服务端解析 reg_hits 最前 -> 本地注册记录与审查指导原则
  const localRegMatches = matched.filter((m) => m.scope === "/regulation/registrations");
  const orderedRegistrationItems = [...reviewRegSuggestions, ...localRegMatches];

  // 报告与统计组内顺序：研究报告 -> 统计成果库 -> 指标与统计口径
  const reportsItems = matched.filter((m) => m.scope === "/reports");
  const statsItems = matched.filter((m) => m.scope === "/statistics");
  const systemItems = matched.filter((m) => m.scope === "/system");
  const orderedReportsStatsItems = [...reportsItems, ...statsItems, ...systemItems];

  // 知识产权组内顺序：论文 -> 专利 -> 标准
  const paperItems = matched.filter((m) => m.scope === "/papers");
  const patentItems = matched.filter((m) => m.scope === "/patents");
  const stdItems = matched.filter((m) => m.scope === "/standards");
  const orderedIpItems = [...paperItems, ...patentItems, ...stdItems];

  const swg26Items = matched.filter((m) => m.scope === "/swg26");

  // 确定性业务分组顺序：保证「磁共振」搜索时 mdl-umr-jupiter 与 mdl-umr-880 稳居全页索引 0 与 1，
  // SWG26 精确命中时 SWG26 工作组自然居首
  const isSwg26Query = tokens.some((t) => t.includes("swg26") || t.includes("标准化工作组"));

  const baseGroups: PublicSearchGroup[] = [
    { scope: "/products", param: "products", label: "产品与采购", items: orderedProductItems },
    { scope: "/regulation/registrations", param: "registrations", label: "注册准入", items: orderedRegistrationItems },
    { scope: "/reports", param: "reports-stats", label: "报告与统计", items: orderedReportsStatsItems },
    { scope: "/trade", param: "trade", label: "进出口贸易", items: matched.filter((m) => m.scope === "/trade") },
    { scope: "/enterprises", param: "enterprises", label: "企业与机构", items: matched.filter((m) => m.scope === "/enterprises") },
    { scope: "/policies", param: "policies", label: "政策监管", items: matched.filter((m) => m.scope === "/policies") },
    { scope: "/standards", param: "ip", label: "知识产权", items: orderedIpItems },
    { scope: "/swg26", param: "swg26", label: "SWG26 工作组", items: swg26Items },
  ];

  const allGroups = isSwg26Query
    ? [baseGroups[baseGroups.length - 1]!, ...baseGroups.slice(0, -1)]
    : baseGroups;

  const total = allGroups.reduce((sum, g) => sum + g.items.length, 0);

  return {
    total,
    allGroups,
    groups: allGroups.filter((g) => g.items.length > 0),
  };
}
