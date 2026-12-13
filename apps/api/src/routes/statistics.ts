import type { Hono } from "hono";
import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeMriHs8Statistic,
  adaptTradeSnapshotToStatistics,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
  computeStatisticContentHash,
  extractProductImageFromDocs,
  formatTradeStatisticVersion,
  LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
  matchesQuery,
  normalizeTradeOverviewSnapshot,
  parseTradeStatisticVersion,
  resolveTradePublishedAt,
  scaledToUsdNumber,
  shouldPreferLiveDerivedStatistic,
  statMatchesCluster,
  tokenizeQuery,
  toStatisticListItem,
  V2_HISTORICAL_STATISTIC_VERSIONS,
  V2_RETIRED_STATISTIC_IDS,
  V2_SEED_STATISTICS,
  type RegSpecialReview,
  type Statistic,
  type StatisticCitedByReport,
  type StatisticDetailResponse,
  type StatisticListItem,
  type StatisticListPage,
  type StatisticOutputForm,
  type StatisticVersionEntry,
  type StatisticVersionsResponse,
  type TradeMriHs8PeriodRow,
  type TradeOverviewPublished,
} from "@mdes/shared";
import { parseJson } from "../db";
import type { AppEnv } from "../env";
import { AppError, intParam, textParam } from "../errors";
import { DEFAULT_DICT_VERSION } from "../trade";
import {
  ensureV2SeededOnce,
  mapStatisticDefRow,
  publishStatisticVersion,
  type StatisticDefRow,
} from "../v2-store";
import { requireTradeWriteAccess } from "./trade";

const STAT_LIMIT_DEFAULT = 50;
const STAT_LIMIT_MAX = 200;
const TRADE_RELEASE_PAGE_SIZE = 20;
const MONTHLY_PERIOD_RE = /^\d{4}-\d{2}$/;
const YTD_PERIOD_RE = /^\d{4}-YTD-\d{2}$/;

const TRADE_DERIVED_STAT_IDS = new Set<string>([
  "STAT-TRD-OVERALL-ANNUAL",
  "STAT-TRD-MONTHLY-BRIEFING",
  "STAT-TRD-PARTNER-CR3",
  "STAT-GROWTH-MEDTECH-YOY",
  "STAT-TRD-MRI-HS8",
]);

const REG_DERIVED_STAT_IDS = new Set<string>([
  "STAT-REG-CHANNELS-MATRIX",
  "STAT-REG-INNOV-GALLERY",
]);

function parseOptionalBool(raw: string | undefined): boolean | null {
  if (raw === undefined || raw.trim() === "") return null;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes") return true;
  if (v === "0" || v === "false" || v === "no") return false;
  return null;
}

const RETIRED_STAT_SET = new Set<string>(V2_RETIRED_STATISTIC_IDS);
const VALID_OUTPUT_FORMS = new Set<StatisticOutputForm>([
  "chart",
  "briefing",
  "product_gallery",
  "specification",
  "matrix_table",
  "enterprise_pool",
]);

function statisticItemMatchesFilters(
  item: StatisticListItem,
  filters: {
    tokens: string[];
    topic: string | null;
    v3Seq: string | null;
    form: StatisticOutputForm | null;
    cluster: string | null;
    entity: string | null;
    hasForecast: boolean | null;
    hasBreak: boolean | null;
  },
): boolean {
  if (filters.form && (item.output_form ?? "chart") !== filters.form) {
    return false;
  }
  if (filters.cluster && !statMatchesCluster(item.v3_seqs, filters.cluster)) {
    return false;
  }
  if (filters.topic && !item.topic_tags.some((t) => t.toLowerCase() === filters.topic!.toLowerCase())) {
    return false;
  }
  if (filters.v3Seq) {
    const padded = /^\d+$/.test(filters.v3Seq) ? filters.v3Seq.padStart(2, "0") : filters.v3Seq;
    if (
      !item.v3_seqs.some(
        (s) => s.toLowerCase() === filters.v3Seq!.toLowerCase() || s.toLowerCase() === padded.toLowerCase(),
      )
    ) {
      return false;
    }
  }
  if (filters.entity) {
    const target = filters.entity.toLowerCase();
    const allEntities = Object.values(item.entity_refs).flatMap((arr) => arr ?? []);
    if (!allEntities.some((e) => e.toLowerCase() === target)) {
      return false;
    }
  }
  if (filters.hasForecast !== null && item.has_forecast !== filters.hasForecast) {
    return false;
  }
  if (filters.hasBreak !== null && item.has_methodology_break !== filters.hasBreak) {
    return false;
  }
  if (filters.tokens.length > 0) {
    const haystack = [
      item.statistic_id,
      item.slug,
      item.title,
      item.subtitle,
      item.insight,
      item.source_org,
      item.topic_tags.join(" "),
      item.v3_seqs.join(" "),
      JSON.stringify(item.entity_refs),
    ].join(" ");
    if (!matchesQuery(haystack, filters.tokens)) {
      return false;
    }
  }
  return true;
}

type MriFactMonthRow = {
  month: string;
  hs8: string;
  sum_scaled_str: string;
};

async function loadTradeMriHs8Statistic(
  db: D1Database,
  opts: {
    dictVersion: string;
    period: string;
    releaseId: string;
    publishedAt: string;
    publishedMonths: readonly string[];
    historicalRelease?: { versionSeq: number | null; rowId: number };
  },
): Promise<Statistic | null> {
  let months = [...new Set(opts.publishedMonths.filter((m) => MONTHLY_PERIOD_RE.test(m)))].sort();
  if (months.length === 0 && !opts.historicalRelease) {
    const scopeMonthsRes = await db
      .prepare(
        `SELECT DISTINCT month
         FROM trade_active_scope
         WHERE dict_version = ?1 AND flow = 'import' AND grouping = 'product'
         ORDER BY month ASC`,
      )
      .bind(opts.dictVersion)
      .all<{ month: string }>();
    months = scopeMonthsRes.results.map((r) => r.month).filter((m) => MONTHLY_PERIOD_RE.test(m));
  }
  if (months.length === 0) return null;

  const factRows: MriFactMonthRow[] = [];

  if (!opts.historicalRelease) {
    const res = await db
      .prepare(
        `SELECT f.month, f.hs8, CAST(SUM(f.usd_scaled) AS TEXT) AS sum_scaled_str
         FROM trade_active_scope s
         JOIN trade_fact f ON f.batch_id = s.batch_id
         WHERE s.dict_version = ?1
           AND s.flow = 'import'
           AND s.grouping = 'product'
           AND s.month IN (SELECT value FROM json_each(?2))
           AND f.flow = 'import'
           AND f.grouping = 'product'
           AND f.hs8 IN ('90181310', '90181390')
         GROUP BY f.month, f.hs8`,
      )
      .bind(opts.dictVersion, JSON.stringify(months))
      .all<MriFactMonthRow>();
    factRows.push(...res.results);
  } else {
    const histSnapRes = await db
      .prepare(
        `SELECT tps.period, tps.source_batches_json
         FROM trade_period_snapshot tps
         JOIN trade_release tr ON tr.release_id = tps.release_id
         WHERE tps.dict_version = ?1
           AND tps.period IN (SELECT value FROM json_each(?2))
           AND (
             (?3 IS NOT NULL AND (tr.version_seq < ?3 OR (tr.version_seq = ?3 AND tr.rowid <= ?4)))
             OR (?3 IS NULL AND tr.rowid <= ?4)
           )
         ORDER BY tps.period ASC, tr.version_seq DESC, tr.rowid DESC`,
      )
      .bind(
        opts.dictVersion,
        JSON.stringify(months),
        opts.historicalRelease.versionSeq,
        opts.historicalRelease.rowId,
      )
      .all<{ period: string; source_batches_json: string }>();

    const seenMonths = new Set<string>();
    const resolvedBatchIds = new Set<string>();
    const resolvedMonths = new Set<string>();

    for (const row of histSnapRes.results) {
      if (seenMonths.has(row.period)) continue;
      seenMonths.add(row.period);
      const refs = parseJson<Array<{ batchId?: string; flow?: string; grouping?: string }>>(
        row.source_batches_json,
        [],
      );
      let hasImportProduct = false;
      for (const ref of refs) {
        if (ref.flow === "import" && ref.grouping === "product" && typeof ref.batchId === "string" && ref.batchId) {
          resolvedBatchIds.add(ref.batchId);
          hasImportProduct = true;
        }
      }
      if (hasImportProduct) {
        resolvedMonths.add(row.period);
      }
    }

    if (resolvedBatchIds.size > 0) {
      const byBatchRes = await db
        .prepare(
          `SELECT month, hs8, CAST(SUM(usd_scaled) AS TEXT) AS sum_scaled_str
           FROM trade_fact
           WHERE batch_id IN (SELECT value FROM json_each(?1))
             AND flow = 'import'
             AND grouping = 'product'
             AND hs8 IN ('90181310', '90181390')
           GROUP BY month, hs8`,
        )
        .bind(JSON.stringify([...resolvedBatchIds]))
        .all<MriFactMonthRow>();
      factRows.push(...byBatchRes.results);
    }

    const unresolvedMonths = months.filter((m) => !resolvedMonths.has(m));
    if (unresolvedMonths.length > 0) {
      const fallbackRes = await db
        .prepare(
          `SELECT f.month, f.hs8, CAST(SUM(f.usd_scaled) AS TEXT) AS sum_scaled_str
           FROM trade_active_scope s
           JOIN trade_fact f ON f.batch_id = s.batch_id
           WHERE s.dict_version = ?1
             AND s.flow = 'import'
             AND s.grouping = 'product'
             AND s.month IN (SELECT value FROM json_each(?2))
             AND f.flow = 'import'
             AND f.grouping = 'product'
             AND f.hs8 IN ('90181310', '90181390')
           GROUP BY f.month, f.hs8`,
        )
        .bind(opts.dictVersion, JSON.stringify(unresolvedMonths))
        .all<MriFactMonthRow>();
      factRows.push(...fallbackRes.results);
    }
  }

  // 仅当查到真实 90181310 / 90181390 进口明细行时才覆盖静态基线
  if (factRows.length === 0) return null;

  const byMonth = new Map<string, { completeScaled: bigint; partsScaled: bigint }>();
  for (const r of factRows) {
    const cur = byMonth.get(r.month) ?? { completeScaled: 0n, partsScaled: 0n };
    const val = BigInt(r.sum_scaled_str);
    if (r.hs8 === "90181310") cur.completeScaled += val;
    else if (r.hs8 === "90181390") cur.partsScaled += val;
    byMonth.set(r.month, cur);
  }

  const monthSet = new Set(months);
  const years = [...new Set(months.map((m) => Number(m.slice(0, 4))))].sort((a, b) => a - b);
  if (years.length === 0) return null;
  const latestYear = years[years.length - 1]!;
  const mriRows: TradeMriHs8PeriodRow[] = [];

  for (const yr of years) {
    const yrMonths: string[] = [];
    for (let mm = 1; mm <= 12; mm++) {
      const mStr = `${yr}-${String(mm).padStart(2, "0")}`;
      if (monthSet.has(mStr)) yrMonths.push(mStr);
    }
    if (yrMonths.length === 0) continue;
    const isFullYear = yrMonths.length === 12;
    if (!isFullYear && yr !== latestYear) continue;

    const isContiguousFromJan = yrMonths.every((m, idx) => Number(m.slice(5, 7)) === idx + 1);
    const periodLabel = isFullYear
      ? String(yr)
      : isContiguousFromJan
        ? `${yr}-YTD-${String(yrMonths.length).padStart(2, "0")}`
        : yrMonths.length === 1
          ? yrMonths[0]!
          : `${yr} (${yrMonths.length}M)`;

    let completeScaled = 0n;
    let partsScaled = 0n;
    for (const m of yrMonths) {
      const mVal = byMonth.get(m);
      if (mVal) {
        completeScaled += mVal.completeScaled;
        partsScaled += mVal.partsScaled;
      }
    }

    mriRows.push({
      period: periodLabel,
      completeUsd: scaledToUsdNumber(completeScaled),
      partsUsd: scaledToUsdNumber(partsScaled),
      isPartial: !isFullYear,
    });
  }

  if (mriRows.length === 0) return null;

  return adaptTradeMriHs8Statistic(
    mriRows,
    opts.publishedAt,
    formatTradeStatisticVersion(opts.period, opts.releaseId, LATEST_TRADE_STATISTIC_ADAPTER_REVISION),
  );
}

async function loadAdaptedTradeStatistics(
  db: D1Database,
  dictVersion = DEFAULT_DICT_VERSION,
): Promise<Statistic[]> {
  const [latestMonthRes, latestYtdRes] = await db.batch<{
    period: string;
    release_id: string;
    payload_json: string;
    available_periods_json: string;
    published_months_json: string | null;
    published_at: string | null;
  }>([
    db
      .prepare(
        `SELECT tcs.period, tcs.release_id, tcs.payload_json, tcs.available_periods_json,
                tr.published_months_json,
                COALESCE(tr.created_at, tcs.updated_at) AS published_at
         FROM trade_current_snapshot tcs
         LEFT JOIN trade_release tr ON tr.release_id = tcs.release_id
         WHERE tcs.dict_version = ?1 AND tcs.is_latest_month = 1
         LIMIT 1`,
      )
      .bind(dictVersion),
    db
      .prepare(
        `SELECT tcs.period, tcs.release_id, tcs.payload_json, tcs.available_periods_json,
                tr.published_months_json,
                COALESCE(tr.created_at, tcs.updated_at) AS published_at
         FROM trade_current_snapshot tcs
         LEFT JOIN trade_release tr ON tr.release_id = tcs.release_id
         WHERE tcs.dict_version = ?1 AND tcs.period LIKE '%-YTD-%'
         ORDER BY tcs.period DESC
         LIMIT 1`,
      )
      .bind(dictVersion),
  ]);
  const row = latestMonthRes?.results[0];
  if (!row) return [];
  const snap = JSON.parse(row.payload_json) as TradeOverviewPublished;
  snap.availablePeriods = JSON.parse(row.available_periods_json) as string[];
  const normalized = normalizeTradeOverviewSnapshot(snap);
  const adapted: Statistic[] = [
    ...adaptTradeSnapshotToStatistics(normalized, LATEST_TRADE_STATISTIC_ADAPTER_REVISION, {
      publishedAt: row.published_at,
    }),
  ];

  if (MONTHLY_PERIOD_RE.test(normalized.period)) {
    adapted.push(adaptTradeMonthlyBriefing(normalized, { publishedAt: row.published_at }));
  }

  // 若有完整年度同比序列，实时派生出口同比增速（仅当包含至少 2 个完整年度同比点时覆盖静态基线）
  if (normalized.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null).length >= 2) {
    adapted.push(adaptTradeExportYoyStatistic(normalized, { publishedAt: row.published_at }));
  }

  // 若有累计期快照且含 11 大品类，实时派生 CR3 排名
  const ytdRow = latestYtdRes?.results[0];
  if (ytdRow) {
    const ytdSnap = JSON.parse(ytdRow.payload_json) as TradeOverviewPublished;
    ytdSnap.availablePeriods = JSON.parse(ytdRow.available_periods_json) as string[];
    const normalizedYtd = normalizeTradeOverviewSnapshot(ytdSnap);
    if (normalizedYtd.categories.length > 0) {
      adapted.push(adaptTradeCategoryCr3Statistic(normalizedYtd, { publishedAt: ytdRow.published_at }));
    }
  }

  // 若 trade_fact 含真实 90181310 / 90181390 进口明细，实时派生 STAT-TRD-MRI-HS8
  const publishedMonths = row.published_months_json
    ? parseJson<string[]>(row.published_months_json, [])
    : [];
  const mriStat = await loadTradeMriHs8Statistic(db, {
    dictVersion,
    period: normalized.period,
    releaseId: normalized.releaseId,
    publishedAt: resolveTradePublishedAt(normalized, { publishedAt: row.published_at }),
    publishedMonths,
  });
  if (mriStat) {
    adapted.push(mriStat);
  }

  return adapted;
}

type LiveRegJoinedRow = Pick<
  RegSpecialReview,
  | "id"
  | "channel_type"
  | "product_name"
  | "product_category"
  | "applicant_name"
  | "region"
  | "review_stage"
  | "reg_no"
  | "apply_or_publicity_date"
  | "approval_date"
  | "primary_doc_id"
  | "review_report_doc_id"
  | "updated_at"
> & {
  primary_parsed_json: string | null;
  review_report_parsed_json: string | null;
};

type StoredStatVersionRow = {
  version: string;
  content_hash: string;
  published_at: string;
  payload_json: string;
};

async function resolveOrPersistRegDerivedSnapshot(
  db: D1Database,
  rawStat: Statistic,
  maxUpdatedAt: string,
): Promise<Statistic> {
  const { results: existingRows } = await db
    .prepare(
      `SELECT version, content_hash, published_at, payload_json
       FROM statistic_version
       WHERE statistic_id = ?1`,
    )
    .bind(rawStat.statistic_id)
    .all<StoredStatVersionRow>();

  // 1. 内容与已有任一快照完全一致 -> 直接复用已存 version 与 published_at（零版本膨胀）
  const exactRawMatch = existingRows.find((r) => r.content_hash === rawStat.content_hash);
  if (exactRawMatch) {
    if (
      exactRawMatch.version === rawStat.version &&
      exactRawMatch.published_at === rawStat.published_at
    ) {
      return rawStat;
    }
    return {
      ...rawStat,
      version: exactRawMatch.version,
      published_at: exactRawMatch.published_at,
      content_hash: exactRawMatch.content_hash,
    };
  }

  // 2. 内容发生变化 -> 生成确定性内容寻址版本号并以最新更新时间落盘不可变快照（绝不覆写 statistic_def）
  const hashToken = rawStat.content_hash.replace(/^sha256-/, "").slice(0, 8);
  const derivedVersion = `${rawStat.version}-r.${hashToken}`;
  const derivedPublishedAt =
    maxUpdatedAt && maxUpdatedAt > rawStat.published_at ? maxUpdatedAt : rawStat.published_at;

  const { content_hash: _omit, ...restDraft } = rawStat;
  void _omit;
  const candidateDraft: Omit<Statistic, "content_hash"> = {
    ...restDraft,
    version: derivedVersion,
    published_at: derivedPublishedAt,
  };
  const candidateStat: Statistic = {
    ...candidateDraft,
    content_hash: computeStatisticContentHash(candidateDraft),
  };

  const exactDerivedHashMatch = existingRows.find((r) => r.content_hash === candidateStat.content_hash);
  if (exactDerivedHashMatch) {
    return {
      ...candidateStat,
      version: exactDerivedHashMatch.version,
      published_at: exactDerivedHashMatch.published_at,
      content_hash: exactDerivedHashMatch.content_hash,
    };
  }

  const existingByVersion = existingRows.find((r) => r.version === derivedVersion);
  if (existingByVersion) {
    return parseJson<Statistic>(existingByVersion.payload_json, candidateStat);
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO statistic_version (statistic_id, version, content_hash, published_at, payload_json)
       VALUES (?1, ?2, ?3, ?4, ?5)`,
    )
    .bind(
      candidateStat.statistic_id,
      candidateStat.version,
      candidateStat.content_hash,
      candidateStat.published_at,
      JSON.stringify(candidateStat),
    )
    .run();

  return candidateStat;
}

async function loadLiveRegDerivedStatistics(db: D1Database): Promise<Statistic[]> {
  try {
    const { results } = await db
      .prepare(
        `SELECT r.id, r.channel_type, r.product_name, r.product_category, r.applicant_name, r.region,
                r.review_stage, r.reg_no, r.apply_or_publicity_date, r.approval_date,
                r.primary_doc_id, r.review_report_doc_id, r.updated_at,
                pd.parsed_json AS primary_parsed_json,
                rd.parsed_json AS review_report_parsed_json
         FROM reg_special_review r
         LEFT JOIN reg_source_document pd ON pd.doc_id = r.primary_doc_id
         LEFT JOIN reg_source_document rd ON rd.doc_id = r.review_report_doc_id
         ORDER BY r.rowid ASC`,
      )
      .all<LiveRegJoinedRow>();
    if (!results || results.length === 0) return [];

    let maxUpdatedAt = "";
    const enriched = results.map((r) => {
      if (r.updated_at && r.updated_at > maxUpdatedAt) {
        maxUpdatedAt = r.updated_at;
      }
      const primaryDoc = r.primary_parsed_json
        ? { parsed_json: parseJson<Record<string, unknown>>(r.primary_parsed_json, {}) }
        : null;
      const reviewReportDoc = r.review_report_parsed_json
        ? { parsed_json: parseJson<Record<string, unknown>>(r.review_report_parsed_json, {}) }
        : null;
      const product_image = extractProductImageFromDocs(r.id, primaryDoc, reviewReportDoc);
      return {
        ...r,
        product_image,
      };
    });

    const rawMatrix = buildRegChannelsMatrixOutput(undefined, enriched);
    const rawGallery = buildRegProductGalleryOutput(enriched);

    return await Promise.all([
      resolveOrPersistRegDerivedSnapshot(db, rawMatrix, maxUpdatedAt),
      resolveOrPersistRegDerivedSnapshot(db, rawGallery, maxUpdatedAt),
    ]);
  } catch {
    return [];
  }
}

async function findCitedByReports(db: D1Database, statisticId: string): Promise<StatisticCitedByReport[]> {
  try {
    const { results } = await db
      .prepare(`SELECT slug, title, detail_json FROM catalog_record WHERE kind = 'report' ORDER BY updated_at DESC`)
      .all<{ slug: string; title: string; detail_json: string }>();
    const cited: StatisticCitedByReport[] = [];
    for (const row of results) {
      if (
        row.slug !== "mdes-2025-medical-device-registration-report" &&
        row.slug !== "mdes-2025-medical-device-trade-report"
      ) {
        continue;
      }
      if (!row.detail_json || !row.detail_json.includes(statisticId)) continue;
      try {
        const detail = JSON.parse(row.detail_json) as {
          featured_in_catalog?: boolean;
          issue_label?: string;
          chapters?: Array<{ pinned_statistics?: Array<{ statistic_id: string; version?: string }> }>;
        };
        if (detail.featured_in_catalog === false) continue;
        let pinnedVersion: string | undefined;
        let matched = false;
        for (const ch of detail.chapters ?? []) {
          for (const pin of ch.pinned_statistics ?? []) {
            if (pin.statistic_id === statisticId) {
              matched = true;
              pinnedVersion = pin.version;
              break;
            }
          }
          if (matched) break;
        }
        if (matched) {
          cited.push({
            slug: row.slug,
            title: row.title,
            ...(detail.issue_label ? { issue_label: detail.issue_label } : {}),
            ...(pinnedVersion ? { pinned_version: pinnedVersion } : {}),
          });
        }
      } catch {
        // ignore malformed json
      }
    }
    return cited;
  } catch {
    return [];
  }
}

async function loadHistoricalAdaptedTradeStatistics(
  db: D1Database,
  requestedVersion: string,
  dictVersion = DEFAULT_DICT_VERSION,
): Promise<Statistic[]> {
  const parsed = parseTradeStatisticVersion(requestedVersion);
  if (!parsed) return [];

  const relRow = await db
    .prepare(
      `SELECT rowid AS row_id, version_seq, release_id, published_months_json, available_periods_json, created_at
       FROM trade_release
       WHERE dict_version = ?1
         AND (release_id = ?2 OR release_id LIKE ?3)
       ORDER BY version_seq DESC, rowid DESC
       LIMIT 1`,
    )
    .bind(dictVersion, parsed.releaseToken, `${parsed.releaseToken}%`)
    .first<{
      row_id: number;
      version_seq: number | null;
      release_id: string;
      published_months_json: string;
      available_periods_json: string;
      created_at: string;
    }>();

  if (!relRow) return [];

  const publishedMonths = (JSON.parse(relRow.published_months_json) as string[]).slice().sort();
  let targetPeriod = parsed.period;
  if (!targetPeriod) {
    targetPeriod = publishedMonths.at(-1) ?? null;
  }
  if (!targetPeriod) return [];

  // 走 UNIQUE(dict_version, period, release_id) 精确索引（rows_read === 1）
  const snapRow = await db
    .prepare(
      `SELECT payload_json, created_at
       FROM trade_period_snapshot
       WHERE dict_version = ?1 AND period = ?2 AND release_id = ?3`,
    )
    .bind(dictVersion, targetPeriod, relRow.release_id)
    .first<{ payload_json: string; created_at: string }>();

  if (!snapRow) return [];
  const availablePeriods = JSON.parse(relRow.available_periods_json) as string[];
  const snap = JSON.parse(snapRow.payload_json) as TradeOverviewPublished;
  snap.availablePeriods = availablePeriods;
  const normalized = normalizeTradeOverviewSnapshot(snap);
  const releasePublishedAt = relRow.created_at || snapRow.created_at;

  // r1 / r2 仅存在 STAT-TRD-OVERALL-ANNUAL（月报/CR3/YoY/MRI 在 r1/r2 不存在）
  if (parsed.revision === "r1" || parsed.revision === "r2") {
    return adaptTradeSnapshotToStatistics(normalized, parsed.revision, {
      publishedAt: releasePublishedAt,
    });
  }

  // r3：按成果类型完整重建
  const results: Statistic[] = [
    ...adaptTradeSnapshotToStatistics(normalized, "r3", { publishedAt: releasePublishedAt }),
  ];

  if (MONTHLY_PERIOD_RE.test(targetPeriod)) {
    results.push(adaptTradeMonthlyBriefing(normalized, { publishedAt: releasePublishedAt }));
  }

  if (normalized.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null).length >= 2) {
    results.push(adaptTradeExportYoyStatistic(normalized, { publishedAt: releasePublishedAt }));
  }

  if (YTD_PERIOD_RE.test(targetPeriod)) {
    if (normalized.categories.length > 0) {
      results.push(adaptTradeCategoryCr3Statistic(normalized, { publishedAt: releasePublishedAt }));
    }
  } else {
    const ytdSnapRow = await db
      .prepare(
        `SELECT payload_json, created_at
         FROM trade_period_snapshot
         WHERE dict_version = ?1 AND release_id = ?2 AND period LIKE '%-YTD-%'
         ORDER BY period DESC
         LIMIT 1`,
      )
      .bind(dictVersion, relRow.release_id)
      .first<{ payload_json: string; created_at: string }>();
    if (ytdSnapRow) {
      const ytdSnap = JSON.parse(ytdSnapRow.payload_json) as TradeOverviewPublished;
      ytdSnap.availablePeriods = availablePeriods;
      const normalizedYtd = normalizeTradeOverviewSnapshot(ytdSnap);
      if (normalizedYtd.categories.length > 0) {
        results.push(
          adaptTradeCategoryCr3Statistic(normalizedYtd, {
            publishedAt: relRow.created_at || ytdSnapRow.created_at,
          }),
        );
      }
    }
  }

  const mriStat = await loadTradeMriHs8Statistic(db, {
    dictVersion,
    period: targetPeriod,
    releaseId: relRow.release_id,
    publishedAt: resolveTradePublishedAt(normalized, { publishedAt: releasePublishedAt }),
    publishedMonths,
    historicalRelease: {
      versionSeq: relRow.version_seq ?? null,
      rowId: relRow.row_id,
    },
  });
  if (mriStat) {
    results.push(mriStat);
  }

  return results;
}

type TradeReleasePageRow = {
  row_id: number;
  version_seq: number | null;
  release_id: string;
  published_months_json: string;
  available_periods_json: string;
  created_at: string;
};

async function listAdaptedTradeStatisticVersions(
  db: D1Database,
  targetStat: Statistic,
  dictVersion = DEFAULT_DICT_VERSION,
): Promise<StatisticVersionEntry[]> {
  if (!TRADE_DERIVED_STAT_IDS.has(targetStat.statistic_id)) {
    return [];
  }

  const seen = new Set<string>();
  const entries: StatisticVersionEntry[] = [];
  let cursor: { versionSeq: number | null; rowId: number } | null = null;

  // 若枚举 STAT-TRD-MRI-HS8 且库中无任何 90181310/90181390 进口事实行，直接跳过分页扫描
  if (targetStat.statistic_id === "STAT-TRD-MRI-HS8") {
    const hasMri = await db
      .prepare(
        `SELECT 1 AS ok
         FROM trade_fact
         WHERE dict_version = ?1
           AND flow = 'import'
           AND grouping = 'product'
           AND hs8 IN ('90181310', '90181390')
         LIMIT 1`,
      )
      .bind(dictVersion)
      .first<{ ok: number }>();
    if (!hasMri) {
      return [];
    }
  }

  while (true) {
    let pageStmt: D1PreparedStatement;
    if (!cursor) {
      pageStmt = db
        .prepare(
          `SELECT rowid AS row_id, version_seq, release_id, published_months_json, available_periods_json, created_at
           FROM trade_release
           WHERE dict_version = ?1
           ORDER BY version_seq DESC, rowid DESC
           LIMIT ?2`,
        )
        .bind(dictVersion, TRADE_RELEASE_PAGE_SIZE);
    } else if (cursor.versionSeq !== null) {
      pageStmt = db
        .prepare(
          `SELECT rowid AS row_id, version_seq, release_id, published_months_json, available_periods_json, created_at
           FROM trade_release
           WHERE dict_version = ?1
             AND (
               version_seq < ?2
               OR (version_seq = ?2 AND rowid < ?3)
               OR version_seq IS NULL
             )
           ORDER BY version_seq DESC, rowid DESC
           LIMIT ?4`,
        )
        .bind(dictVersion, cursor.versionSeq, cursor.rowId, TRADE_RELEASE_PAGE_SIZE);
    } else {
      pageStmt = db
        .prepare(
          `SELECT rowid AS row_id, version_seq, release_id, published_months_json, available_periods_json, created_at
           FROM trade_release
           WHERE dict_version = ?1
             AND version_seq IS NULL
             AND rowid < ?2
           ORDER BY version_seq DESC, rowid DESC
           LIMIT ?3`,
        )
        .bind(dictVersion, cursor.rowId, TRADE_RELEASE_PAGE_SIZE);
    }

    const { results } = await pageStmt.all<TradeReleasePageRow>();
    if (results.length === 0) break;

    const resolvedReleases = results
      .map((r) => {
        const months = (JSON.parse(r.published_months_json) as string[]).slice().sort();
        const latestMonth = months.at(-1);
        if (!latestMonth) return null;
        return {
          rowId: r.row_id,
          versionSeq: r.version_seq ?? null,
          releaseId: r.release_id,
          months,
          latestMonth,
          availablePeriods: JSON.parse(r.available_periods_json) as string[],
          createdAt: r.created_at,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (targetStat.statistic_id === "STAT-TRD-PARTNER-CR3") {
      const ytdBatch =
        resolvedReleases.length > 0
          ? await db.batch<{ period: string; payload_json: string; created_at: string }>(
              resolvedReleases.map((r) =>
                db
                  .prepare(
                    `SELECT period, payload_json, created_at
                     FROM trade_period_snapshot
                     WHERE dict_version = ?1 AND release_id = ?2 AND period LIKE '%-YTD-%'
                     ORDER BY period DESC
                     LIMIT 1`,
                  )
                  .bind(dictVersion, r.releaseId),
              ),
            )
          : [];

      for (let i = 0; i < resolvedReleases.length; i++) {
        const r = resolvedReleases[i]!;
        const ytdRow = ytdBatch[i]?.results[0];
        if (!ytdRow) continue;
        const ytdSnap = JSON.parse(ytdRow.payload_json) as TradeOverviewPublished;
        ytdSnap.availablePeriods = r.availablePeriods;
        const normalizedYtd = normalizeTradeOverviewSnapshot(ytdSnap);
        if (normalizedYtd.categories.length === 0) continue;

        const v3Version = formatTradeStatisticVersion(
          normalizedYtd.period,
          r.releaseId,
          LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
        );
        if (seen.has(v3Version)) continue;
        seen.add(v3Version);
        if (v3Version === targetStat.version) {
          entries.push({
            version: v3Version,
            content_hash: targetStat.content_hash,
            published_at: targetStat.published_at,
          });
        } else {
          const adapted = adaptTradeCategoryCr3Statistic(normalizedYtd, {
            publishedAt: r.createdAt || ytdRow.created_at,
          });
          entries.push({
            version: adapted.version,
            content_hash: adapted.content_hash,
            published_at: adapted.published_at,
          });
        }
      }
    } else if (targetStat.statistic_id === "STAT-TRD-MRI-HS8") {
      for (const r of resolvedReleases) {
        const v3Version = formatTradeStatisticVersion(
          r.latestMonth,
          r.releaseId,
          LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
        );
        if (seen.has(v3Version)) continue;
        if (v3Version === targetStat.version) {
          seen.add(v3Version);
          entries.push({
            version: v3Version,
            content_hash: targetStat.content_hash,
            published_at: targetStat.published_at,
          });
          continue;
        }
        const mri = await loadTradeMriHs8Statistic(db, {
          dictVersion,
          period: r.latestMonth,
          releaseId: r.releaseId,
          publishedAt: r.createdAt,
          publishedMonths: r.months,
          historicalRelease: { versionSeq: r.versionSeq, rowId: r.rowId },
        });
        if (mri) {
          seen.add(mri.version);
          entries.push({
            version: mri.version,
            content_hash: mri.content_hash,
            published_at: mri.published_at,
          });
        }
      }
    } else {
      const snapBatch =
        resolvedReleases.length > 0
          ? await db.batch<{ payload_json: string; created_at: string }>(
              resolvedReleases.map((r) =>
                db
                  .prepare(
                    `SELECT payload_json, created_at
                     FROM trade_period_snapshot
                     WHERE dict_version = ?1 AND period = ?2 AND release_id = ?3`,
                  )
                  .bind(dictVersion, r.latestMonth, r.releaseId),
              ),
            )
          : [];

      for (let i = 0; i < resolvedReleases.length; i++) {
        const r = resolvedReleases[i]!;
        const snapRow = snapBatch[i]?.results[0];
        let normalizedSnap: TradeOverviewPublished | null = null;
        if (snapRow) {
          const snap = JSON.parse(snapRow.payload_json) as TradeOverviewPublished;
          snap.availablePeriods = r.availablePeriods;
          normalizedSnap = normalizeTradeOverviewSnapshot(snap);
        }
        const releasePublishedAt = r.createdAt || snapRow?.created_at;

        if (targetStat.statistic_id === "STAT-TRD-OVERALL-ANNUAL") {
          const v3Version = formatTradeStatisticVersion(
            r.latestMonth,
            r.releaseId,
            LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
          );
          if (!seen.has(v3Version)) {
            if (v3Version === targetStat.version) {
              seen.add(v3Version);
              entries.push({
                version: v3Version,
                content_hash: targetStat.content_hash,
                published_at: targetStat.published_at,
              });
            } else if (normalizedSnap) {
              const adaptedV3 = adaptTradeSnapshotToStatistics(normalizedSnap, "r3", {
                publishedAt: releasePublishedAt,
              }).find((s) => s.statistic_id === "STAT-TRD-OVERALL-ANNUAL");
              if (adaptedV3) {
                seen.add(v3Version);
                entries.push({
                  version: adaptedV3.version,
                  content_hash: adaptedV3.content_hash,
                  published_at: adaptedV3.published_at,
                });
              }
            }
          }

          const v2Version = formatTradeStatisticVersion(r.latestMonth, r.releaseId, "r2");
          if (!seen.has(v2Version) && normalizedSnap) {
            const adaptedV2 = adaptTradeSnapshotToStatistics(normalizedSnap, "r2", {
              publishedAt: releasePublishedAt,
            }).find((s) => s.statistic_id === "STAT-TRD-OVERALL-ANNUAL");
            if (adaptedV2) {
              seen.add(v2Version);
              entries.push({
                version: adaptedV2.version,
                content_hash: adaptedV2.content_hash,
                published_at: adaptedV2.published_at,
              });
            }
          }

          const v1Version = formatTradeStatisticVersion(
            r.latestMonth,
            r.releaseId,
            LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
          );
          if (!seen.has(v1Version) && normalizedSnap) {
            const adaptedV1 = adaptTradeSnapshotToStatistics(
              normalizedSnap,
              LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
            ).find((s) => s.statistic_id === "STAT-TRD-OVERALL-ANNUAL");
            if (adaptedV1) {
              seen.add(v1Version);
              entries.push({
                version: adaptedV1.version,
                content_hash: adaptedV1.content_hash,
                published_at: adaptedV1.published_at,
              });
            }
          }
        } else if (targetStat.statistic_id === "STAT-TRD-MONTHLY-BRIEFING") {
          if (!MONTHLY_PERIOD_RE.test(r.latestMonth) || !normalizedSnap) continue;
          const v3Version = formatTradeStatisticVersion(
            r.latestMonth,
            r.releaseId,
            LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
          );
          if (seen.has(v3Version)) continue;
          seen.add(v3Version);
          if (v3Version === targetStat.version) {
            entries.push({
              version: v3Version,
              content_hash: targetStat.content_hash,
              published_at: targetStat.published_at,
            });
          } else {
            const adapted = adaptTradeMonthlyBriefing(normalizedSnap, {
              publishedAt: releasePublishedAt,
            });
            entries.push({
              version: adapted.version,
              content_hash: adapted.content_hash,
              published_at: adapted.published_at,
            });
          }
        } else if (targetStat.statistic_id === "STAT-GROWTH-MEDTECH-YOY") {
          if (
            !normalizedSnap ||
            normalizedSnap.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null).length < 2
          ) {
            continue;
          }
          const v3Version = formatTradeStatisticVersion(
            r.latestMonth,
            r.releaseId,
            LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
          );
          if (seen.has(v3Version)) continue;
          seen.add(v3Version);
          if (v3Version === targetStat.version) {
            entries.push({
              version: v3Version,
              content_hash: targetStat.content_hash,
              published_at: targetStat.published_at,
            });
          } else {
            const adapted = adaptTradeExportYoyStatistic(normalizedSnap, {
              publishedAt: releasePublishedAt,
            });
            entries.push({
              version: adapted.version,
              content_hash: adapted.content_hash,
              published_at: adapted.published_at,
            });
          }
        }
      }
    }

    if (results.length < TRADE_RELEASE_PAGE_SIZE) break;
    const last = results[results.length - 1]!;
    cursor = {
      versionSeq: last.version_seq ?? null,
      rowId: last.row_id,
    };
  }

  if (!seen.has(targetStat.version)) {
    entries.unshift({
      version: targetStat.version,
      content_hash: targetStat.content_hash,
      published_at: targetStat.published_at,
    });
  }
  return entries;
}

function matchesIfNoneMatch(headerVal: string | undefined, etag: string): boolean {
  if (!headerVal) return false;
  return headerVal
    .split(",")
    .map((s) => s.trim())
    .some((candidate) => candidate === "*" || candidate === etag || candidate === `W/${etag}`);
}

async function fetchRelatedStatistics(
  db: D1Database,
  relatedIds: readonly string[],
): Promise<StatisticListItem[]> {
  if (relatedIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT s.*,
              json_extract(sv.payload_json, '$.output_form') AS output_form,
              json_extract(sv.payload_json, '$.provenance_tier') AS provenance_tier
       FROM statistic_def s
       LEFT JOIN statistic_version sv
         ON sv.statistic_id = s.statistic_id AND sv.version = s.latest_version
       WHERE s.statistic_id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(relatedIds))
    .all<StatisticDefRow>();
  const byId = new Map(
    results.filter((r) => !RETIRED_STAT_SET.has(r.statistic_id)).map((r) => [r.statistic_id, mapStatisticDefRow(r)]),
  );
  return relatedIds.map((rid) => byId.get(rid)).filter((x): x is StatisticListItem => Boolean(x));
}

async function buildLiveStatisticResponse(
  db: D1Database,
  stat: Statistic,
  opts: {
    latestVersion: string;
    isHistorical: boolean;
    rawMode: boolean;
    ifNoneMatch: string | undefined;
    immutableCache: boolean;
  },
): Promise<Response> {
  const etag = `"${stat.content_hash}"`;
  const cacheControl = opts.immutableCache ? "public, max-age=31536000, immutable" : "public, max-age=60";
  if (matchesIfNoneMatch(opts.ifNoneMatch, etag)) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
  }
  if (opts.rawMode) {
    return new Response(JSON.stringify(stat), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: etag,
        "Cache-Control": cacheControl,
      },
    });
  }
  const [related, citedByReports] = await Promise.all([
    fetchRelatedStatistics(db, stat.related_statistic_ids),
    findCitedByReports(db, stat.statistic_id),
  ]);
  const detail: StatisticDetailResponse = {
    statistic: stat,
    latest_version: opts.latestVersion,
    is_historical_version: opts.isHistorical,
    related,
    cited_by_reports: citedByReports,
  };
  return new Response(JSON.stringify(detail), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ETag: etag,
      "Cache-Control": cacheControl,
    },
  });
}

const SEED_BASELINE_VERSION_KEYS = new Set<string>(
  [...V2_SEED_STATISTICS, ...V2_HISTORICAL_STATISTIC_VERSIONS].map(
    (s) => `${s.statistic_id}@@${s.version}`,
  ),
);

function isSeedBaselineVersion(statisticId: string, version: string): boolean {
  return SEED_BASELINE_VERSION_KEYS.has(`${statisticId}@@${version}`);
}

function mergeVersionLists(
  primary: readonly StatisticVersionEntry[],
  secondary: readonly StatisticVersionEntry[],
  pinnedLatestVersion?: string,
): StatisticVersionEntry[] {
  const seen = new Map<string, StatisticVersionEntry>();
  for (const entry of [...primary, ...secondary]) {
    if (!seen.has(entry.version)) {
      seen.set(entry.version, entry);
    }
  }
  return [...seen.values()].sort((a, b) => {
    if (pinnedLatestVersion) {
      if (a.version === pinnedLatestVersion && b.version !== pinnedLatestVersion) return -1;
      if (b.version === pinnedLatestVersion && a.version !== pinnedLatestVersion) return 1;
    }
    return b.published_at.localeCompare(a.published_at) || b.version.localeCompare(a.version);
  });
}

export function statisticsRoutes(app: Hono<AppEnv>) {
  app.post("/api/statistics/publish", async (c) => {
    requireTradeWriteAccess(c);
    const db = c.get("db");
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      throw new AppError(400, "REQUIRED_FIELD_MISSING", { field: "body" });
    }
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      throw new AppError(400, "REQUIRED_FIELD_MISSING", { field: "statistic" });
    }
    const candidate =
      "statistic" in rawBody &&
      (rawBody as { statistic?: unknown }).statistic &&
      typeof (rawBody as { statistic?: unknown }).statistic === "object"
        ? (rawBody as { statistic: Statistic }).statistic
        : (rawBody as Statistic);

    for (const field of ["statistic_id", "slug", "version", "title", "dataset"] as const) {
      const val = (candidate as Record<string, unknown>)[field];
      if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
        throw new AppError(400, "REQUIRED_FIELD_MISSING", { field });
      }
    }

    const result = await publishStatisticVersion(db, candidate);
    return c.json({ ok: true, ...result });
  });

  app.get("/api/statistics", async (c) => {
    const db = c.get("db");
    await ensureV2SeededOnce(db);

    const rawQ = textParam(c.req.query("q"));
    const tokens = tokenizeQuery(rawQ);
    const topic = textParam(c.req.query("topic"));
    const v3Seq = textParam(c.req.query("v3_seq"));
    const rawForm = textParam(c.req.query("form"));
    const form: StatisticOutputForm | null =
      rawForm && VALID_OUTPUT_FORMS.has(rawForm as StatisticOutputForm) ? (rawForm as StatisticOutputForm) : null;
    const cluster = textParam(c.req.query("cluster"));
    const entity = textParam(c.req.query("entity"));
    const hasForecast = parseOptionalBool(c.req.query("has_forecast"));
    const hasBreak = parseOptionalBool(c.req.query("has_break"));
    const limit = intParam(c.req.query("limit"), STAT_LIMIT_DEFAULT, { min: 1, max: STAT_LIMIT_MAX });
    const offset = intParam(c.req.query("offset"), 0, { min: 0 });

    // 先计算实时派生（注册派生若内容变更会落盘不可变版本快照），再读取 statistic_def 与 statistic_version
    const [adaptedTrade, liveReg] = await Promise.all([
      loadAdaptedTradeStatistics(db),
      loadLiveRegDerivedStatistics(db),
    ]);

    const [defRes, verRes] = await Promise.all([
      db
        .prepare(
          `SELECT s.*,
                  json_extract(sv.payload_json, '$.output_form') AS output_form,
                  json_extract(sv.payload_json, '$.provenance_tier') AS provenance_tier
           FROM statistic_def s
           LEFT JOIN statistic_version sv
             ON sv.statistic_id = s.statistic_id AND sv.version = s.latest_version
           ORDER BY s.published_at DESC, s.statistic_id ASC`,
        )
        .all<StatisticDefRow>(),
      db
        .prepare(
          `SELECT statistic_id, version, content_hash, published_at
           FROM statistic_version
           ORDER BY published_at DESC, version DESC`,
        )
        .all<StatisticVersionEntry & { statistic_id: string }>(),
    ]);

    const versionsById = new Map<string, StatisticVersionEntry[]>();
    for (const row of verRes.results) {
      if (RETIRED_STAT_SET.has(row.statistic_id)) continue;
      const list = versionsById.get(row.statistic_id) ?? [];
      list.push({
        version: row.version,
        content_hash: row.content_hash,
        published_at: row.published_at,
      });
      versionsById.set(row.statistic_id, list);
    }

    const adaptedVersionEntries = await Promise.all(
      adaptedTrade.map(async (s) => [s.statistic_id, await listAdaptedTradeStatisticVersions(db, s)] as const),
    );
    const adaptedVersionsById = new Map<string, StatisticVersionEntry[]>(adaptedVersionEntries);

    const mergeVersions = (item: StatisticListItem, extra?: StatisticVersionEntry[]): StatisticVersionEntry[] => {
      return mergeVersionLists(
        [
          {
            version: item.version,
            content_hash: item.content_hash,
            published_at: item.published_at,
          },
        ],
        [...(versionsById.get(item.statistic_id) ?? []), ...(extra ?? [])],
        item.version,
      );
    };

    // 合并顺序：DB 中活跃条目（剔除已清退原型）+ 海关/注册实时派生条目（统一按 shouldPreferLiveDerivedStatistic 选版）
    const byId = new Map<string, StatisticListItem>();
    for (const row of defRes.results) {
      if (RETIRED_STAT_SET.has(row.statistic_id)) continue;
      const mapped = mapStatisticDefRow(row);
      byId.set(row.statistic_id, {
        ...mapped,
        versions: mergeVersions(mapped),
      });
    }
    for (const derived of [...liveReg, ...adaptedTrade]) {
      const existing = byId.get(derived.statistic_id);
      const extraVersions = adaptedVersionsById.get(derived.statistic_id);
      if (
        existing &&
        !shouldPreferLiveDerivedStatistic(
          {
            published_at: existing.published_at,
            version: existing.version,
            is_seed_baseline: isSeedBaselineVersion(existing.statistic_id, existing.version),
          },
          derived,
        )
      ) {
        if (extraVersions && extraVersions.length > 0) {
          byId.set(derived.statistic_id, {
            ...existing,
            versions: mergeVersions(existing, extraVersions),
          });
        }
        continue;
      }
      const mapped = toStatisticListItem(derived, derived.version);
      byId.set(derived.statistic_id, {
        ...mapped,
        versions: mergeVersions(mapped, extraVersions),
      });
    }

    const filterSpec = { tokens, topic, v3Seq, form, cluster, entity, hasForecast, hasBreak };
    const items = [...byId.values()]
      .filter((item) => statisticItemMatchesFilters(item, filterSpec))
      .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.statistic_id.localeCompare(b.statistic_id));

    const page: StatisticListPage = {
      items: items.slice(offset, offset + limit),
      total: items.length,
      limit,
      offset,
    };
    return c.json(page);
  });

  app.get("/api/statistics/:id/versions", async (c) => {
    const db = c.get("db");
    await ensureV2SeededOnce(db);
    const id = decodeURIComponent(c.req.param("id"));

    const def = await db
      .prepare(
        `SELECT statistic_id, latest_version, published_at
         FROM statistic_def
         WHERE statistic_id = ?1 OR slug = ?1
         LIMIT 1`,
      )
      .bind(id)
      .first<{ statistic_id: string; latest_version: string; published_at: string }>();

    if (!def) {
      const adapted = (await loadAdaptedTradeStatistics(db)).find((s) => s.statistic_id === id || s.slug === id);
      if (adapted) {
        const items = await listAdaptedTradeStatisticVersions(db, adapted);
        const body: StatisticVersionsResponse = {
          statistic_id: adapted.statistic_id,
          latest_version: adapted.version,
          items,
        };
        return c.json(body);
      }
      throw new AppError(404, "NOT_FOUND", { resource: "statistic", id });
    }

    let liveStat: Statistic | undefined;
    let adaptedVersions: StatisticVersionEntry[] = [];
    if (!RETIRED_STAT_SET.has(def.statistic_id)) {
      if (TRADE_DERIVED_STAT_IDS.has(def.statistic_id)) {
        liveStat = (await loadAdaptedTradeStatistics(db)).find((s) => s.statistic_id === def.statistic_id);
        if (liveStat) {
          adaptedVersions = await listAdaptedTradeStatisticVersions(db, liveStat);
        }
      } else if (REG_DERIVED_STAT_IDS.has(def.statistic_id)) {
        liveStat = (await loadLiveRegDerivedStatistics(db)).find((s) => s.statistic_id === def.statistic_id);
      }
    }

    const { results } = await db
      .prepare(
        `SELECT version, content_hash, published_at
         FROM statistic_version
         WHERE statistic_id = ?1
         ORDER BY published_at DESC, version DESC`,
      )
      .bind(def.statistic_id)
      .all<StatisticVersionEntry>();

    const preferLive = Boolean(
      liveStat &&
        shouldPreferLiveDerivedStatistic(
          {
            published_at: def.published_at,
            version: def.latest_version,
            is_seed_baseline: isSeedBaselineVersion(def.statistic_id, def.latest_version),
          },
          liveStat,
        ),
    );
    const latestVersion = preferLive ? liveStat!.version : def.latest_version;
    const items =
      adaptedVersions.length > 0
        ? mergeVersionLists(adaptedVersions, results, preferLive ? latestVersion : undefined)
        : results;

    const body: StatisticVersionsResponse = {
      statistic_id: def.statistic_id,
      latest_version: latestVersion,
      items,
    };
    return c.json(body);
  });

  app.get("/api/statistics/:id", async (c) => {
    const db = c.get("db");
    await ensureV2SeededOnce(db);
    const id = decodeURIComponent(c.req.param("id"));
    const requestedVersion = textParam(c.req.query("v")) ?? textParam(c.req.query("version"));
    const rawMode =
      c.req.query("raw") === "1" ||
      c.req.query("raw") === "true" ||
      (c.req.header("accept") ?? "").includes("application/vnd.mdes.statistic.raw+json");
    const ifNoneMatch = c.req.header("if-none-match");

    const def = await db
      .prepare(
        `SELECT statistic_id, slug, latest_version, latest_hash, published_at
         FROM statistic_def
         WHERE statistic_id = ?1 OR slug = ?1
         LIMIT 1`,
      )
      .bind(id)
      .first<{
        statistic_id: string;
        slug: string;
        latest_version: string;
        latest_hash: string;
        published_at: string;
      }>();

    if (!def) {
      const latestAdapted = (await loadAdaptedTradeStatistics(db)).find((s) => s.statistic_id === id || s.slug === id);
      let targetAdapted: Statistic | undefined =
        !requestedVersion || (latestAdapted && requestedVersion === latestAdapted.version)
          ? latestAdapted
          : undefined;

      if (requestedVersion && !targetAdapted) {
        const histList = await loadHistoricalAdaptedTradeStatistics(db, requestedVersion);
        targetAdapted = histList.find((s) => s.statistic_id === id || s.slug === id);
        if (!targetAdapted) {
          if (!latestAdapted) {
            throw new AppError(404, "NOT_FOUND", { resource: "statistic", id });
          }
          throw new AppError(404, "NOT_FOUND", {
            resource: "statistic_version",
            id,
            version: requestedVersion,
          });
        }
      }

      if (!targetAdapted) {
        throw new AppError(404, "NOT_FOUND", { resource: "statistic", id });
      }

      const latestVer = latestAdapted?.version ?? targetAdapted.version;
      return buildLiveStatisticResponse(db, targetAdapted, {
        latestVersion: latestVer,
        isHistorical: targetAdapted.version !== latestVer,
        rawMode,
        ifNoneMatch,
        immutableCache: Boolean(requestedVersion),
      });
    }

    let liveMatch: Statistic | undefined;
    if (!RETIRED_STAT_SET.has(def.statistic_id)) {
      if (TRADE_DERIVED_STAT_IDS.has(def.statistic_id)) {
        liveMatch = (await loadAdaptedTradeStatistics(db)).find((s) => s.statistic_id === def.statistic_id);
      } else if (REG_DERIVED_STAT_IDS.has(def.statistic_id)) {
        liveMatch = (await loadLiveRegDerivedStatistics(db)).find((s) => s.statistic_id === def.statistic_id);
      }
    }

    const preferLive = Boolean(
      liveMatch &&
        shouldPreferLiveDerivedStatistic(
          {
            published_at: def.published_at,
            version: def.latest_version,
            is_seed_baseline: isSeedBaselineVersion(def.statistic_id, def.latest_version),
          },
          liveMatch,
        ),
    );
    const effectiveLatestVersion = preferLive ? liveMatch!.version : def.latest_version;

    // 对未指定历史版本的活跃实时派生统计，按统一规则 shouldPreferLiveDerivedStatistic 决定是否优先返回实时对象
    if (!requestedVersion && preferLive && liveMatch) {
      return buildLiveStatisticResponse(db, liveMatch, {
        latestVersion: effectiveLatestVersion,
        isHistorical: false,
        rawMode,
        ifNoneMatch,
        immutableCache: false,
      });
    }

    const targetVersion = requestedVersion ?? def.latest_version;

    // Plane 2 精确主键命中：PRIMARY KEY (statistic_id, version)，rows_read === 1
    // 通过 SQLite json_extract 仅提取轻量 related_statistic_ids，Worker JS 层不执行 JSON.parse(payload_json)
    const verRow = await db
      .prepare(
        `SELECT version, content_hash, published_at, payload_json,
                json_extract(payload_json, '$.related_statistic_ids') AS related_ids_json
         FROM statistic_version
         WHERE statistic_id = ?1 AND version = ?2`,
      )
      .bind(def.statistic_id, targetVersion)
      .first<{
        version: string;
        content_hash: string;
        published_at: string;
        payload_json: string;
        related_ids_json: string | null;
      }>();

    if (!verRow) {
      // 兼容同时存在于 statistic_def 的贸易派生统计（CR3 / 出口 YoY / MRI）的历史 ?v= 回放
      if (requestedVersion && TRADE_DERIVED_STAT_IDS.has(def.statistic_id)) {
        let targetAdapted: Statistic | undefined =
          liveMatch && liveMatch.version === requestedVersion ? liveMatch : undefined;
        if (!targetAdapted) {
          const histList = await loadHistoricalAdaptedTradeStatistics(db, requestedVersion);
          targetAdapted = histList.find((s) => s.statistic_id === def.statistic_id);
        }
        if (targetAdapted) {
          return buildLiveStatisticResponse(db, targetAdapted, {
            latestVersion: effectiveLatestVersion,
            isHistorical: targetAdapted.version !== effectiveLatestVersion,
            rawMode,
            ifNoneMatch,
            immutableCache: true,
          });
        }
      }

      throw new AppError(404, "NOT_FOUND", {
        resource: "statistic_version",
        id,
        version: targetVersion,
      });
    }

    const etag = `"${verRow.content_hash}"`;
    const cacheControl = requestedVersion ? "public, max-age=31536000, immutable" : "public, max-age=60";

    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": cacheControl,
        },
      });
    }

    // 纯快照直出模式：直接返回底层 payload_json 原文
    if (rawMode) {
      return new Response(verRow.payload_json, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          ETag: etag,
          "Cache-Control": cacheControl,
        },
      });
    }

    const relatedIds: string[] = verRow.related_ids_json ? (JSON.parse(verRow.related_ids_json) as string[]) : [];
    const [related, citedByReports] = await Promise.all([
      fetchRelatedStatistics(db, relatedIds),
      findCitedByReports(db, def.statistic_id),
    ]);

    const isHistorical = verRow.version !== effectiveLatestVersion;
    const isRetiredArchive = RETIRED_STAT_SET.has(def.statistic_id);
    const rawEnvelope = `{"statistic":${verRow.payload_json},"latest_version":${JSON.stringify(effectiveLatestVersion)},"is_historical_version":${isHistorical},"is_retired_archive":${isRetiredArchive},"related":${JSON.stringify(related)},"cited_by_reports":${JSON.stringify(citedByReports)}}`;

    return new Response(rawEnvelope, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: etag,
        "Cache-Control": cacheControl,
      },
    });
  });
}
