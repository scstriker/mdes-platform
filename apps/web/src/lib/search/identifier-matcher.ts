import {
  buildCatalogRecordHref,
  detectCatalogAliasCorrection,
  normalizeAliasKey,
  normalizeRegNo,
  TRADE_DICT_202601_HS8_SET,
  V2_SEED_CATALOG_RECORDS,
  type CatalogRecord,
  type RegSearchHit,
  type TradeOverviewResponse,
} from "@mdes/shared";
import { formatTradePeriodLabel } from "@/lib/trade-format";
import { ENTERPRISE_POOL_ROWS } from "@/pages/enterprises/data";
import { STANDARD_CATALOG_ROWS } from "@/pages/reports/data";
import { HIGH_CONCENTRATION_HS } from "@/pages/trade/data";
import type { PublicSearchScope } from "./search-scopes";

export type IdentifierMatchKind =
  | "hs8"
  | "udi"
  | "acceptance_no"
  | "reg_no"
  | "standard"
  | "swg26"
  | "tech_route"
  | "entity";

export type IdentifierDirectMatch = {
  kind: IdentifierMatchKind;
  canonicalCode: string;
  badge: string;
  title: string;
  subtitle: string;
  scope: Exclude<PublicSearchScope, "/search">;
  scopeLabel: string;
  href: string;
  aliasNote?: string;
};

export type MatchStrictIdentifierOptions = {
  liveTrade?: TradeOverviewResponse | null;
  regHits?: readonly RegSearchHit[] | null;
  catalogRecords?: readonly CatalogRecord[] | null;
};

const HS8_RAW_RE = /^\d{4}\.?\d{4}$/;
const UDI_14_RE = /^\d{14}$/;
const ACCEPTANCE_NO_RE = /^(?:[CJ][QS]Z|CQTS)\d{7}$/i;
const STANDARD_CODE_RE = /^(GB(?:\/T)?|YY(?:\/T)?|ISO|IEC)\s*(\d+(?:\.\d+)*-\d{4})$/i;
const EXCHANGE_SUFFIX_RE = /\.(?:SH|SZ|HK|BJ)$/i;

const SWG26_EXACT_KEYS = new Set([
  "swg26",
  "sac/swg26",
  "swg26工作组",
  "swg26标委会",
  "swg26标准化工作组",
  "全国医疗装备产业与应用标准化工作组",
  "医疗装备产业与应用标准化工作组",
]);

const MODEL_TECH_ROUTE_MATCHES: readonly {
  patterns: readonly string[];
  canonicalCode: string;
  title: string;
  subtitle: string;
  href: string;
}[] = [
  {
    patterns: [
      "5t多源并行射频发射",
      "5.0t多源并行射频发射",
      "5t多源并行射频",
      "多源并行射频发射",
      "8通道并行射频发射",
      "8通道全身体线圈多源并行发射",
    ],
    canonicalCode: "uMR Jupiter",
    title: "磁共振成像系统 · uMR Jupiter（技术路线）",
    subtitle: "5.0 T 超导磁体与 8 通道多源并行射频发射系统 · 器审报告第 4 页",
    href: "/products/umr-jupiter?section=technology",
  },
  {
    patterns: ["3t全数字光射频接收", "3.0t全数字光射频接收", "全数字光射频接收系统"],
    canonicalCode: "uMR 880",
    title: "磁共振成像系统 · uMR 880（技术路线）",
    subtitle: "3.0 T 超导磁体、高功率梯度系统与全数字光射频接收系统",
    href: "/products/umr-880?section=technology",
  },
];

const HIGH_CONCENTRATION_HS_MAP = new Map(
  HIGH_CONCENTRATION_HS.map((h) => [h.hsCode.replace(/\./g, ""), h] as const),
);

function findUdiModelInCatalog(
  udi14: string,
  records: readonly CatalogRecord[],
): CatalogRecord | undefined {
  return records.find((rec) => {
    if (rec.kind !== "model") return false;
    const pkgs = rec.detail?.udi_packages;
    if (!Array.isArray(pkgs)) return false;
    return pkgs.some(
      (pkg) =>
        typeof pkg === "object" &&
        pkg !== null &&
        "udi_di" in pkg &&
        String((pkg as { udi_di?: unknown }).udi_di) === udi14,
    );
  });
}

function matchesRegHitAcceptance(hit: RegSearchHit, upperCode: string): boolean {
  if (hit.kind !== "innovation" && hit.kind !== "priority" && hit.kind !== "regular") return false;
  if (hit.code.trim().toUpperCase() === upperCode) return true;
  const upperId = hit.id.toUpperCase();
  return upperId === upperCode || upperId.endsWith(`:${upperCode}`) || upperId.endsWith(`-${upperCode}`);
}

function resolveEntityDirectHref(record: CatalogRecord): string {
  if (record.kind === "source") return `/sources?id=${encodeURIComponent(record.id)}`;
  if (record.kind === "technology") {
    return record.slug === "ultra-high-field-5t-mri"
      ? "/products/umr-jupiter?section=technology"
      : `/products?q=${encodeURIComponent(record.title)}`;
  }
  return buildCatalogRecordHref(record);
}

function resolveEntityScope(record: CatalogRecord): {
  scope: Exclude<PublicSearchScope, "/search">;
  scopeLabel: string;
  badge: string;
} {
  switch (record.kind) {
    case "model":
      return { scope: "/products", scopeLabel: "产品与采购", badge: "型号档案" };
    case "market_deal":
      return { scope: "/products", scopeLabel: "产品与采购", badge: "采购成交" };
    case "enterprise":
      return { scope: "/enterprises", scopeLabel: "企业与机构", badge: "企业档案" };
    case "institution":
      return { scope: "/enterprises", scopeLabel: "企业与机构", badge: "研发与服务机构" };
    case "policy":
      return { scope: "/policies", scopeLabel: "政策监管", badge: "产业政策" };
    case "source":
      return { scope: "/policies", scopeLabel: "政策监管", badge: "监管年报与官方文件" };
    case "standard":
      return { scope: "/standards", scopeLabel: "知识产权", badge: "标准" };
    case "technology":
      return { scope: "/products", scopeLabel: "产品与采购", badge: "型号技术路线" };
    case "report":
      return { scope: "/reports", scopeLabel: "报告与统计", badge: "研究报告" };
    case "registration":
      if (record.subkind === "guideline") {
        return { scope: "/regulation/registrations", scopeLabel: "注册准入", badge: "注册审查指导原则" };
      }
      return { scope: "/regulation/registrations", scopeLabel: "注册准入", badge: "注册与审批" };
  }
}

/**
 * 严格标识符与精确实体识别纯函数：
 * 1. SWG26 工作组全称与简称；
 * 2. 8 位海关税号（必须命中 164 码医疗器械白名单或实时快照，严格拒绝 20261202 / 2026.12.02 / 12345678）；
 * 3. 14 位 UDI-DI（全程字符串保留前导零，优先使用 regHits 真实 href）；
 * 4. 器审受理号（覆盖 CQZ / CSZ / JSZ / JQZ / CQTS，大小写无关）；
 * 5. 医疗器械注册证号（复用 @mdes/shared 的 normalizeRegNo）；
 * 6. 标准编号及废止别名纠偏；
 * 7. 有明确资料支撑的型号技术路线精准匹配；
 * 8. 精确实体直达（仅当归一化输入精确等于权威实体的 title / slug / code / 上市简称，严格拒绝宽泛词）。
 */
export function matchStrictIdentifier(
  rawQuery: string,
  opts?: MatchStrictIdentifierOptions,
): IdentifierDirectMatch | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const catalogRecords = opts?.catalogRecords ?? V2_SEED_CATALOG_RECORDS;
  const regHits = opts?.regHits ?? [];
  const liveTrade = opts?.liveTrade ?? null;
  const normQ = normalizeAliasKey(trimmed);

  // 0. SWG26 标准化工作组全称与常用简称
  if (SWG26_EXACT_KEYS.has(normQ)) {
    return {
      kind: "swg26",
      canonicalCode: "SWG26",
      badge: "工作组首页",
      title: "全国医疗装备产业与应用标准化工作组",
      subtitle: "SAC/SWG26 · 秘书处承担单位：机械工业仪器仪表综合技术经济研究所",
      scope: "/swg26",
      scopeLabel: "SWG26 工作组",
      href: "/swg26",
    };
  }

  // 1. 8 位医疗器械海关税号（含 9022.3000 四位加点形式）
  if (HS8_RAW_RE.test(trimmed)) {
    const hs8 = trimmed.replace(/\./g, "");
    const livePublished = liveTrade?.status === "published" ? liveTrade : null;
    const liveHsItem = livePublished?.hsItems.find((item) => item.hs8 === hs8);
    if (!liveHsItem && !TRADE_DICT_202601_HS8_SET.has(hs8)) {
      return null;
    }

    const staticHs = HIGH_CONCENTRATION_HS_MAP.get(hs8);
    const periodPrefix = livePublished?.period
      ? `period=${encodeURIComponent(livePublished.period)}&`
      : "";
    const href = `/trade?${periodPrefix}tab=hs&q=${encodeURIComponent(hs8)}#trade-query`;
    const title = liveHsItem
      ? `${hs8} ${liveHsItem.itemName}`
      : staticHs
        ? `${hs8} ${staticHs.itemName}`
        : `${hs8} 医疗器械海关税号`;
    const subtitle = liveHsItem
      ? `${liveHsItem.category} · ${formatTradePeriodLabel(livePublished!.period)} 中国海关税号明细`
      : staticHs
        ? `${staticHs.category} · 直达进出口贸易税号明细`
        : "8 位医疗器械海关税号 · 直达进出口贸易查询";

    return {
      kind: "hs8",
      canonicalCode: hs8,
      badge: "8 位海关税号",
      title,
      subtitle,
      scope: "/trade",
      scopeLabel: "进出口贸易",
      href,
    };
  }

  // 2. 14 位 UDI-DI（全程字符串保留前导零）
  if (UDI_14_RE.test(trimmed)) {
    const udiHit = regHits.find(
      (h) => h.kind === "udi" && (h.id === trimmed || h.code === trimmed),
    );
    if (udiHit) {
      return {
        kind: "udi",
        canonicalCode: trimmed,
        badge: "唯一标识 UDI-DI",
        title: udiHit.title,
        subtitle: udiHit.subtitle,
        scope: "/products",
        scopeLabel: "产品与采购",
        href: udiHit.href,
      };
    }

    const modelRecord = findUdiModelInCatalog(trimmed, catalogRecords);
    if (modelRecord) {
      return {
        kind: "udi",
        canonicalCode: trimmed,
        badge: "唯一标识直达",
        title: modelRecord.title,
        subtitle: `UDI-DI ${trimmed} · ${modelRecord.subtitle}`,
        scope: "/products",
        scopeLabel: "产品与采购",
        href: buildCatalogRecordHref(modelRecord),
      };
    }

    return {
      kind: "udi",
      canonicalCode: trimmed,
      badge: "UDI-DI",
      title: `UDI-DI ${trimmed}`,
      subtitle: "国家药监局医疗器械唯一标识 · 前往产品型号与唯一标识查询",
      scope: "/products",
      scopeLabel: "产品与采购",
      href: `/products?channel=udi&q=${encodeURIComponent(trimmed)}`,
    };
  }

  // 3. 器审受理号（CQZ / CSZ / JSZ / JQZ / CQTS + 7 位数字，大小写无关）
  if (ACCEPTANCE_NO_RE.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    const reviewHit = regHits.find((h) => matchesRegHitAcceptance(h, upper));
    if (reviewHit) {
      return {
        kind: "acceptance_no",
        canonicalCode: upper,
        badge:
          reviewHit.kind === "priority"
            ? "优先审批"
            : reviewHit.kind === "regular"
              ? "常规注册"
              : "创新审批",
        title: reviewHit.title,
        subtitle: `${upper} · ${reviewHit.subtitle}`,
        scope: "/regulation/registrations",
        scopeLabel: "注册准入",
        href: reviewHit.href,
      };
    }

    return {
      kind: "acceptance_no",
      canonicalCode: upper,
      badge: "器审受理号",
      title: `受理号 ${upper}`,
      subtitle: "国家药监局器审中心审评记录查询",
      scope: "/regulation/registrations",
      scopeLabel: "注册准入",
      href: `/regulation/registrations?q=${encodeURIComponent(upper)}`,
    };
  }

  // 4. 医疗器械注册证号（复用 @mdes/shared 的 normalizeRegNo）
  const regNoRes = normalizeRegNo(trimmed);
  if (regNoRes.ok) {
    const canonical = regNoRes.normalized;
    const canonicalNorm = normalizeAliasKey(canonical);

    const reviewHit = regHits.find(
      (h) =>
        (h.kind === "innovation" || h.kind === "priority" || h.kind === "regular") &&
        normalizeAliasKey(h.code) === canonicalNorm,
    );
    if (reviewHit) {
      return {
        kind: "reg_no",
        canonicalCode: canonical,
        badge:
          reviewHit.kind === "priority"
            ? "优先审批注册证"
            : reviewHit.kind === "regular"
              ? "常规注册证"
              : "创新审批注册证",
        title: reviewHit.title,
        subtitle: `${canonical} · ${reviewHit.subtitle}`,
        scope: "/regulation/registrations",
        scopeLabel: "注册准入",
        href: reviewHit.href,
      };
    }

    const certRecord = catalogRecords.find(
      (rec) =>
        rec.kind === "registration" &&
        rec.code !== undefined &&
        normalizeAliasKey(rec.code) === canonicalNorm,
    );
    if (certRecord) {
      return {
        kind: "reg_no",
        canonicalCode: canonical,
        badge: "医疗器械注册证",
        title: certRecord.title,
        subtitle: certRecord.subtitle,
        scope: "/regulation/registrations",
        scopeLabel: "注册准入",
        href: buildCatalogRecordHref(certRecord),
      };
    }

    return {
      kind: "reg_no",
      canonicalCode: canonical,
      badge: "医疗器械注册证",
      title: canonical,
      subtitle: "直达注册与审批查询",
      scope: "/regulation/registrations",
      scopeLabel: "注册准入",
      href: `/regulation/registrations?tab=cert&q=${encodeURIComponent(canonical)}`,
    };
  }

  // 5. 标准编号及废止别名纠偏
  const aliasCorrection = detectCatalogAliasCorrection(trimmed, catalogRecords);
  if (aliasCorrection) {
    const canonicalCode = aliasCorrection.canonical_code;
    const title = aliasCorrection.canonical_title.startsWith(canonicalCode)
      ? aliasCorrection.canonical_title
      : `${canonicalCode} ${aliasCorrection.canonical_title}`;
    return {
      kind: "standard",
      canonicalCode,
      badge: "标准",
      title,
      subtitle: `现行标准为 ${canonicalCode}（已自动对应「${aliasCorrection.queried}」）`,
      scope: "/standards",
      scopeLabel: "知识产权",
      href: `/standards?q=${encodeURIComponent(canonicalCode)}`,
      aliasNote: aliasCorrection.explanation,
    };
  }

  const exactStdCatalog = catalogRecords.find(
    (rec) =>
      rec.kind === "standard" &&
      ((rec.code !== undefined && normalizeAliasKey(rec.code) === normQ) ||
        normalizeAliasKey(rec.slug) === normQ),
  );
  if (exactStdCatalog) {
    const canonicalCode = exactStdCatalog.code ?? exactStdCatalog.slug;
    return {
      kind: "standard",
      canonicalCode,
      badge: "标准",
      title: exactStdCatalog.title,
      subtitle: exactStdCatalog.subtitle,
      scope: "/standards",
      scopeLabel: "知识产权",
      href: `/standards?q=${encodeURIComponent(canonicalCode)}`,
    };
  }

  const exactStaticStd = STANDARD_CATALOG_ROWS.find(
    (row) => normalizeAliasKey(row.stdNo) === normQ,
  );
  if (exactStaticStd) {
    return {
      kind: "standard",
      canonicalCode: exactStaticStd.stdNo,
      badge: "标准",
      title: `${exactStaticStd.stdNo} ${exactStaticStd.stdName}`,
      subtitle: `${exactStaticStd.scope} · ${exactStaticStd.status}`,
      scope: "/standards",
      scopeLabel: "知识产权",
      href: `/standards?q=${encodeURIComponent(exactStaticStd.stdNo)}`,
    };
  }

  const stdCodeMatch = STANDARD_CODE_RE.exec(trimmed);
  if (stdCodeMatch) {
    const canonicalCode = `${stdCodeMatch[1]!.toUpperCase()} ${stdCodeMatch[2]!}`;
    return {
      kind: "standard",
      canonicalCode,
      badge: "标准",
      title: canonicalCode,
      subtitle: "前往标准目录查询",
      scope: "/standards",
      scopeLabel: "知识产权",
      href: `/standards?q=${encodeURIComponent(canonicalCode)}`,
    };
  }

  // 6. 有明确核验资料支撑的产品型号技术路线精准匹配
  const techRouteMatch = MODEL_TECH_ROUTE_MATCHES.find((entry) =>
    entry.patterns.some((p) => normQ === p || normQ.includes(p)),
  );
  if (techRouteMatch) {
    return {
      kind: "tech_route",
      canonicalCode: techRouteMatch.canonicalCode,
      badge: "型号技术路线",
      title: techRouteMatch.title,
      subtitle: techRouteMatch.subtitle,
      scope: "/products",
      scopeLabel: "产品与采购",
      href: techRouteMatch.href,
    };
  }

  // 7. 精确实体直达：仅当归一化输入精确等于权威实体的 title / slug / code（含上市证券简称与 6 位代码）
  const exactCatalogEntity = catalogRecords.find((rec) => {
    if (normalizeAliasKey(rec.title) === normQ) return true;
    if (normalizeAliasKey(rec.slug) === normQ) return true;
    if (rec.code && normalizeAliasKey(rec.code) === normQ) return true;
    if (rec.kind === "enterprise" && rec.code && EXCHANGE_SUFFIX_RE.test(rec.code)) {
      const baseTicker = rec.code.replace(EXCHANGE_SUFFIX_RE, "");
      if (normalizeAliasKey(baseTicker) === normQ) return true;
    }
    return false;
  });

  if (exactCatalogEntity) {
    const { scope, scopeLabel, badge } = resolveEntityScope(exactCatalogEntity);
    return {
      kind: "entity",
      canonicalCode: exactCatalogEntity.code ?? exactCatalogEntity.slug,
      badge,
      title: exactCatalogEntity.title,
      subtitle: exactCatalogEntity.subtitle,
      scope,
      scopeLabel,
      href: resolveEntityDirectHref(exactCatalogEntity),
    };
  }

  const exactEnterprisePool = ENTERPRISE_POOL_ROWS.find((row) => {
    if (normalizeAliasKey(row.shortName) === normQ) return true;
    if (normalizeAliasKey(row.entityCode) === normQ) return true;
    if (EXCHANGE_SUFFIX_RE.test(row.entityCode)) {
      const baseTicker = row.entityCode.replace(EXCHANGE_SUFFIX_RE, "");
      if (normalizeAliasKey(baseTicker) === normQ) return true;
    }
    return false;
  });

  if (exactEnterprisePool) {
    const codeNorm = normalizeAliasKey(exactEnterprisePool.entityCode);
    const linkedCatalog = catalogRecords.find(
      (rec) =>
        rec.kind === "enterprise" &&
        rec.code !== undefined &&
        normalizeAliasKey(rec.code) === codeNorm,
    );
    if (linkedCatalog) {
      return {
        kind: "entity",
        canonicalCode: linkedCatalog.code ?? exactEnterprisePool.entityCode,
        badge: "企业档案",
        title: linkedCatalog.title,
        subtitle: linkedCatalog.subtitle,
        scope: "/enterprises",
        scopeLabel: "企业与机构",
        href: buildCatalogRecordHref(linkedCatalog),
      };
    }

    return {
      kind: "entity",
      canonicalCode: exactEnterprisePool.entityCode,
      badge: exactEnterprisePool.boardLabel,
      title: `${exactEnterprisePool.shortName}（${exactEnterprisePool.entityCode}）`,
      subtitle: `${exactEnterprisePool.province} · ${exactEnterprisePool.coreBusiness}`,
      scope: "/enterprises",
      scopeLabel: "企业与机构",
      href: `/enterprises?q=${encodeURIComponent(exactEnterprisePool.shortName)}`,
    };
  }

  return null;
}
