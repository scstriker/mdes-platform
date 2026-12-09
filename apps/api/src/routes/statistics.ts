import type { Hono } from "hono";
import {
  adaptTradeCategoryCr3Statistic,
  adaptTradeExportYoyStatistic,
  adaptTradeMonthlyBriefing,
  adaptTradeSnapshotToStatistics,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
  formatTradeStatisticVersion,
  LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  LEGACY_TRADE_STATISTIC_ADAPTER_REVISION,
  matchesQuery,
  normalizeTradeOverviewSnapshot,
  parseTradeStatisticVersion,
  statMatchesCluster,
  tokenizeQuery,
  toStatisticListItem,
  V2_RETIRED_STATISTIC_IDS,
  type RegSpecialReview,
  type Statistic,
  type StatisticCitedByReport,
  type StatisticDetailResponse,
  type StatisticListItem,
  type StatisticListPage,
  type StatisticOutputForm,
  type StatisticVersionEntry,
  type StatisticVersionsResponse,
  type TradeOverviewPublished,
} from "@mdes/shared";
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

async function loadAdaptedTradeStatistics(
  db: D1Database,
  dictVersion = DEFAULT_DICT_VERSION,
): Promise<Statistic[]> {
  const [latestMonthRes, latestYtdRes] = await db.batch<{
    payload_json: string;
    available_periods_json: string;
    published_at: string | null;
  }>([
    db
      .prepare(
        `SELECT tcs.payload_json, tcs.available_periods_json,
                COALESCE(tr.created_at, tcs.updated_at) AS published_at
         FROM trade_current_snapshot tcs
         LEFT JOIN trade_release tr ON tr.release_id = tcs.release_id
         WHERE tcs.dict_version = ?1 AND tcs.is_latest_month = 1
         LIMIT 1`,
      )
      .bind(dictVersion),
    db
      .prepare(
        `SELECT tcs.payload_json, tcs.available_periods_json,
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
    adaptTradeMonthlyBriefing(normalized, { publishedAt: row.published_at }),
  ];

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
  return adapted;
}

async function loadLiveRegDerivedStatistics(db: D1Database): Promise<Statistic[]> {
  try {
    const { results } = await db
      .prepare(
        `SELECT id, channel_type, product_name, product_category, applicant_name, region,
                review_stage, reg_no, apply_or_publicity_date, approval_date,
                primary_doc_id, review_report_doc_id
         FROM reg_special_review`,
      )
      .all<
        Pick<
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
        >
      >();
    if (!results || results.length === 0) return [];
    return [buildRegChannelsMatrixOutput(undefined, results), buildRegProductGalleryOutput(results)];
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
      if (!row.detail_json || !row.detail_json.includes(statisticId)) continue;
      try {
        const detail = JSON.parse(row.detail_json) as {
          issue_label?: string;
          chapters?: Array<{ pinned_statistics?: Array<{ statistic_id: string; version?: string }> }>;
        };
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
      `SELECT release_id, published_months_json, available_periods_json, created_at
       FROM trade_release
       WHERE dict_version = ?1
         AND (release_id = ?2 OR release_id LIKE ?3)
       ORDER BY version_seq DESC, rowid DESC
       LIMIT 1`,
    )
    .bind(dictVersion, parsed.releaseToken, `${parsed.releaseToken}%`)
    .first<{
      release_id: string;
      published_months_json: string;
      available_periods_json: string;
      created_at: string;
    }>();

  if (!relRow) return [];

  let targetPeriod = parsed.period;
  if (!targetPeriod) {
    const months = (JSON.parse(relRow.published_months_json) as string[]).slice().sort();
    targetPeriod = months.at(-1) ?? null;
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
  const snap = JSON.parse(snapRow.payload_json) as TradeOverviewPublished;
  snap.availablePeriods = JSON.parse(relRow.available_periods_json) as string[];
  return adaptTradeSnapshotToStatistics(
    normalizeTradeOverviewSnapshot(snap),
    parsed.revision,
    { publishedAt: relRow.created_at || snapRow.created_at },
  );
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
  latestAdapted: Statistic,
  dictVersion = DEFAULT_DICT_VERSION,
): Promise<StatisticVersionEntry[]> {
  const seen = new Set<string>();
  const entries: StatisticVersionEntry[] = [];
  let cursor: { versionSeq: number | null; rowId: number } | null = null;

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
          releaseId: r.release_id,
          latestMonth,
          availablePeriods: JSON.parse(r.available_periods_json) as string[],
          createdAt: r.created_at,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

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

      const v2Version = formatTradeStatisticVersion(r.latestMonth, r.releaseId, LATEST_TRADE_STATISTIC_ADAPTER_REVISION);
      if (!seen.has(v2Version)) {
        if (v2Version === latestAdapted.version) {
          seen.add(v2Version);
          entries.push({
            version: v2Version,
            content_hash: latestAdapted.content_hash,
            published_at: latestAdapted.published_at,
          });
        } else if (normalizedSnap) {
          const adaptedV2 = adaptTradeSnapshotToStatistics(
            normalizedSnap,
            LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
            { publishedAt: releasePublishedAt },
          ).find((s) => s.statistic_id === latestAdapted.statistic_id);
          if (adaptedV2) {
            seen.add(v2Version);
            entries.push({
              version: adaptedV2.version,
              content_hash: adaptedV2.content_hash,
              published_at: adaptedV2.published_at,
            });
          }
        }
      }

      const v1Version = formatTradeStatisticVersion(r.latestMonth, r.releaseId, LEGACY_TRADE_STATISTIC_ADAPTER_REVISION);
      if (!seen.has(v1Version)) {
        const adaptedV1 = normalizedSnap
          ? adaptTradeSnapshotToStatistics(normalizedSnap, LEGACY_TRADE_STATISTIC_ADAPTER_REVISION).find(
              (s) => s.statistic_id === latestAdapted.statistic_id,
            )
          : undefined;
        seen.add(v1Version);
        entries.push({
          version: v1Version,
          content_hash: adaptedV1?.content_hash ?? `trd-annual-${r.releaseId}`,
          published_at: adaptedV1?.published_at ?? r.createdAt,
        });
      }
    }

    if (results.length < TRADE_RELEASE_PAGE_SIZE) break;
    const last = results[results.length - 1]!;
    cursor = {
      versionSeq: last.version_seq ?? null,
      rowId: last.row_id,
    };
  }

  if (!seen.has(latestAdapted.version)) {
    entries.unshift({
      version: latestAdapted.version,
      content_hash: latestAdapted.content_hash,
      published_at: latestAdapted.published_at,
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
        ? ((rawBody as { statistic: Statistic }).statistic)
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

    const [defRes, verRes, adaptedTrade, liveReg] = await Promise.all([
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
      loadAdaptedTradeStatistics(db),
      loadLiveRegDerivedStatistics(db),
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
      const seen = new Map<string, StatisticVersionEntry>();
      seen.set(item.version, {
        version: item.version,
        content_hash: item.content_hash,
        published_at: item.published_at,
      });
      for (const entry of [...(versionsById.get(item.statistic_id) ?? []), ...(extra ?? [])]) {
        if (!seen.has(entry.version)) {
          seen.set(entry.version, entry);
        }
      }
      return [...seen.values()].sort(
        (a, b) => b.published_at.localeCompare(a.published_at) || b.version.localeCompare(a.version),
      );
    };

    // 合并顺序：DB 中活跃条目（剔除已清退原型）+ 海关/注册实时派生条目（若存在实时派生则覆盖对应基础种子）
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
      // 保留管理端显式发布的更高自定义版本，不覆盖人工发布的统计
      if (
        existing &&
        derived.statistic_id !== "STAT-TRD-OVERALL-ANNUAL" &&
        derived.statistic_id !== "STAT-TRD-MONTHLY-BRIEFING" &&
        existing.published_at > derived.published_at
      ) {
        continue;
      }
      const mapped = toStatisticListItem(derived, derived.version);
      byId.set(derived.statistic_id, {
        ...mapped,
        versions: mergeVersions(mapped, adaptedVersionsById.get(derived.statistic_id)),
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
        `SELECT statistic_id, latest_version
         FROM statistic_def
         WHERE statistic_id = ?1 OR slug = ?1
         LIMIT 1`,
      )
      .bind(id)
      .first<{ statistic_id: string; latest_version: string }>();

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

    const { results } = await db
      .prepare(
        `SELECT version, content_hash, published_at
         FROM statistic_version
         WHERE statistic_id = ?1
         ORDER BY published_at DESC, version DESC`,
      )
      .bind(def.statistic_id)
      .all<StatisticVersionEntry>();

    const body: StatisticVersionsResponse = {
      statistic_id: def.statistic_id,
      latest_version: def.latest_version,
      items: results,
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

    const def = await db
      .prepare(
        `SELECT statistic_id, slug, latest_version, latest_hash
         FROM statistic_def
         WHERE statistic_id = ?1 OR slug = ?1
         LIMIT 1`,
      )
      .bind(id)
      .first<{ statistic_id: string; slug: string; latest_version: string; latest_hash: string }>();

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
      const isHistoricalTrade = targetAdapted.version !== latestVer;
      const etag = `"${targetAdapted.content_hash}"`;
      const cacheControl = requestedVersion ? "public, max-age=31536000, immutable" : "public, max-age=60";
      if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
        return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
      }
      if (rawMode) {
        return new Response(JSON.stringify(targetAdapted), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            ETag: etag,
            "Cache-Control": cacheControl,
          },
        });
      }
      let related: StatisticListItem[] = [];
      if (targetAdapted.related_statistic_ids.length > 0) {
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
          .bind(JSON.stringify(targetAdapted.related_statistic_ids))
          .all<StatisticDefRow>();
        related = results.filter((r) => !RETIRED_STAT_SET.has(r.statistic_id)).map(mapStatisticDefRow);
      }
      const citedByReports = await findCitedByReports(db, targetAdapted.statistic_id);
      const detail: StatisticDetailResponse = {
        statistic: targetAdapted,
        latest_version: latestVer,
        is_historical_version: isHistoricalTrade,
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

    // 对未指定历史版本的活跃实时派生统计，优先返回由实时业务库重算的最新对象
    if (!requestedVersion && !RETIRED_STAT_SET.has(def.statistic_id)) {
      const liveList =
        def.statistic_id.startsWith("STAT-TRD-") || def.statistic_id === "STAT-GROWTH-MEDTECH-YOY"
          ? await loadAdaptedTradeStatistics(db)
          : def.statistic_id.startsWith("STAT-REG-")
            ? await loadLiveRegDerivedStatistics(db)
            : [];
      const liveMatch = liveList.find((s) => s.statistic_id === def.statistic_id);
      if (liveMatch) {
        const etag = `"${liveMatch.content_hash}"`;
        const cacheControl = "public, max-age=60";
        if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
          return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
        }
        if (rawMode) {
          return new Response(JSON.stringify(liveMatch), {
            status: 200,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              ETag: etag,
              "Cache-Control": cacheControl,
            },
          });
        }
        let related: StatisticListItem[] = [];
        if (liveMatch.related_statistic_ids.length > 0) {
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
            .bind(JSON.stringify(liveMatch.related_statistic_ids))
            .all<StatisticDefRow>();
          related = results.filter((r) => !RETIRED_STAT_SET.has(r.statistic_id)).map(mapStatisticDefRow);
        }
        const citedByReports = await findCitedByReports(db, liveMatch.statistic_id);
        const detail: StatisticDetailResponse = {
          statistic: liveMatch,
          latest_version: liveMatch.version,
          is_historical_version: false,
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
      throw new AppError(404, "NOT_FOUND", {
        resource: "statistic_version",
        id,
        version: targetVersion,
      });
    }

    const etag = `"${verRow.content_hash}"`;
    const cacheControl = requestedVersion ? "public, max-age=31536000, immutable" : "public, max-age=60";

    if (matchesIfNoneMatch(c.req.header("if-none-match"), etag)) {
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
    let related: StatisticListItem[] = [];
    if (relatedIds.length > 0) {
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
      related = relatedIds
        .map((rid) => byId.get(rid))
        .filter((x): x is StatisticListItem => Boolean(x));
    }

    const citedByReports = await findCitedByReports(db, def.statistic_id);
    const isHistorical = verRow.version !== def.latest_version;
    const isRetiredArchive = RETIRED_STAT_SET.has(def.statistic_id);
    const rawEnvelope = `{"statistic":${verRow.payload_json},"latest_version":${JSON.stringify(def.latest_version)},"is_historical_version":${isHistorical},"is_retired_archive":${isRetiredArchive},"related":${JSON.stringify(related)},"cited_by_reports":${JSON.stringify(citedByReports)}}`;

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
