#!/usr/bin/env node
/**
 * 将本地持久化 D1 中已核验通过的贸易发布态（不含 124 万行 trade_fact 明细）以幂等分块 SQL 同步到远端 Cloudflare D1。
 * 默认运行在 --dry-run 预检模式；必须显式传入 --apply-remote 才写入目标 D1。
 *
 * 原子可见性模型（Shadow Staging + Single-File Atomic Cutover）：
 * - 先将新快照与派生观测值分块写入瞬态暂存表（_trade_sync_stage_*），全程不写草稿发布头、不改线上 trade_current_snapshot 与 observation；
 * - 最后由单一原子切换文件（atomic_cutover.sql，< 15 KB）在同一次 D1 事务内一次性写入/激活 trade_release、trade_period_snapshot、trade_current_snapshot 与 observation；
 * - 切完后在清理块删除全部 _trade_sync_* 瞬态表。
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const PLATFORM_ROOT = path.resolve(here, "..");
export const API_ROOT = path.join(PLATFORM_ROOT, "apps", "api");
export const TOOL_MARKER = "mdes-trade-d1-sync";
export const MANAGED_CHUNKS_SUBDIR = ".mdes-sync-chunks";
export const DEFAULT_DICT_VERSION = "202601";
export const DEFAULT_DATABASE_NAME = "mdes";
export const DEFAULT_API_URL = "https://mdes-api.scstriker0120.workers.dev";
export const DEFAULT_MAX_STATEMENT_BYTES = 85_000;
export const MIN_STATEMENT_BYTES = 30_000;
export const MAX_ALLOWED_STATEMENT_BYTES = 95_000;
export const DEFAULT_BLOB_SLICE_BYTES = 55_000;
export const DEFAULT_INLINE_THRESHOLD_BYTES = 35_000;
export const DEFAULT_MAX_CHUNK_BYTES = 1_500_000;
export const DEFAULT_MAX_REMOTE_MB = 420;
export const DEFAULT_WRANGLER_TIMEOUT_MS = 300_000;
export const DEFAULT_HTTP_TIMEOUT_MS = 30_000;
export const STAGE_TABLE = "_trade_sync_blob_stage";
export const STAGE_PERIOD_SNAP_TABLE = "_trade_sync_stage_period_snap";
export const STAGE_CURRENT_SNAP_TABLE = "_trade_sync_stage_current_snap";
export const STAGE_OBS_TABLE = "_trade_sync_stage_obs";
export const ALL_STAGE_TABLES = [STAGE_TABLE, STAGE_PERIOD_SNAP_TABLE, STAGE_CURRENT_SNAP_TABLE, STAGE_OBS_TABLE];

function requireValue(argv, index, flag) {
  const next = argv[index + 1];
  if (next === undefined || next.startsWith("--")) {
    throw new Error(`INVALID_CLI_OPTION: 参数 ${flag} 缺少取值`);
  }
  return next;
}

function parseValidatedNumber(raw, flag, { min, max, integer = false } = {}) {
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new Error(`INVALID_CLI_OPTION: 参数 ${flag} 必须为有限数字，当前为 "${raw}"`);
  }
  if (integer && !Number.isInteger(num)) {
    throw new Error(`INVALID_CLI_OPTION: 参数 ${flag} 必须为整数，当前为 "${raw}"`);
  }
  if (min !== undefined && num < min) {
    throw new Error(`INVALID_CLI_OPTION: 参数 ${flag} 不能小于 ${min}，当前为 ${num}`);
  }
  if (max !== undefined && num > max) {
    throw new Error(`INVALID_CLI_OPTION: 参数 ${flag} 不能大于 ${max}，当前为 ${num}`);
  }
  return num;
}

export function parseArgs(argv) {
  const opts = {
    applyRemote: false,
    dictVersion: DEFAULT_DICT_VERSION,
    databaseName: DEFAULT_DATABASE_NAME,
    apiUrl: DEFAULT_API_URL,
    persistDir: path.join(API_ROOT, ".wrangler", "state"),
    localDbPath: "",
    stagingDir: "",
    releaseId: "",
    maxRemoteMb: DEFAULT_MAX_REMOTE_MB,
    allowOverLimit: false,
    allowRollback: false,
    maxChunkBytes: DEFAULT_MAX_CHUNK_BYTES,
    maxStatementBytes: DEFAULT_MAX_STATEMENT_BYTES,
    maxRetries: 2,
    pruneOldReleases: null,
    noResume: false,
    fullMetadata: false,
    skipApiVerify: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply-remote") opts.applyRemote = true;
    else if (a === "--dry-run") opts.applyRemote = false;
    else if (a === "--dict-version") opts.dictVersion = String(requireValue(argv, i++, a)).trim();
    else if (a === "--database") opts.databaseName = String(requireValue(argv, i++, a)).trim();
    else if (a === "--api-url") opts.apiUrl = String(requireValue(argv, i++, a)).trim().replace(/\/+$/, "");
    else if (a === "--persist-dir") opts.persistDir = path.resolve(requireValue(argv, i++, a));
    else if (a === "--local-db") opts.localDbPath = path.resolve(requireValue(argv, i++, a));
    else if (a === "--staging-dir") opts.stagingDir = path.resolve(requireValue(argv, i++, a));
    else if (a === "--release-id") opts.releaseId = String(requireValue(argv, i++, a)).trim();
    else if (a === "--max-remote-mb") {
      opts.maxRemoteMb = parseValidatedNumber(requireValue(argv, i++, a), a, { min: 1 });
    } else if (a === "--allow-over-limit") opts.allowOverLimit = true;
    else if (a === "--allow-rollback") opts.allowRollback = true;
    else if (a === "--max-chunk-bytes") {
      opts.maxChunkBytes = parseValidatedNumber(requireValue(argv, i++, a), a, { min: MIN_STATEMENT_BYTES, integer: true });
    } else if (a === "--max-statement-bytes") {
      opts.maxStatementBytes = parseValidatedNumber(requireValue(argv, i++, a), a, {
        min: MIN_STATEMENT_BYTES,
        max: MAX_ALLOWED_STATEMENT_BYTES,
        integer: true,
      });
    } else if (a === "--max-retries") {
      opts.maxRetries = parseValidatedNumber(requireValue(argv, i++, a), a, { min: 0, max: 10, integer: true });
    } else if (a === "--prune-old-releases") {
      opts.pruneOldReleases = parseValidatedNumber(requireValue(argv, i++, a), a, { min: 1, integer: true });
    } else if (a === "--no-resume") opts.noResume = true;
    else if (a === "--full-metadata") opts.fullMetadata = true;
    else if (a === "--skip-api-verify") opts.skipApiVerify = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else {
      throw new Error(`INVALID_CLI_OPTION: 未知参数 "${a}"，请使用 --help 查看支持的选项`);
    }
  }
  if (opts.maxChunkBytes < opts.maxStatementBytes) {
    throw new Error(
      `INVALID_CLI_OPTION: --max-chunk-bytes (${opts.maxChunkBytes}) 不能小于 --max-statement-bytes (${opts.maxStatementBytes})`,
    );
  }
  return opts;
}

export function findLocalD1SqlitePath(persistDir = path.join(API_ROOT, ".wrangler", "state")) {
  const candidates = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name.endsWith(".sqlite") && ent.name !== "metadata.sqlite") {
        candidates.push(full);
      }
    }
  };
  walk(path.join(persistDir, "v3", "d1"));
  if (candidates.length === 0) walk(persistDir);

  const valid = [];
  for (const filePath of candidates) {
    let db;
    try {
      db = new DatabaseSync(filePath, { readOnly: true });
      const tbl = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='trade_release'").get();
      if (tbl) {
        const relCount = Number((db.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() || {}).cnt || 0);
        const walPath = `${filePath}-wal`;
        const totalSize = fs.statSync(filePath).size + (fs.existsSync(walPath) ? fs.statSync(walPath).size : 0);
        valid.push({ filePath, relCount, totalSize });
      }
    } catch {
      // ignore non-MDES sqlite files
    } finally {
      try {
        db?.close();
      } catch {
        // ignore
      }
    }
  }
  if (valid.length === 0) {
    throw new Error(`LOCAL_D1_NOT_FOUND: 未在 ${persistDir} 下找到含 trade_release 表的本地 D1 SQLite 文件`);
  }
  valid.sort((a, b) => (b.relCount > 0 ? 1 : 0) - (a.relCount > 0 ? 1 : 0) || b.totalSize - a.totalSize);
  return valid[0].filePath;
}

export function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  const str = String(value);
  if (str.includes("\0")) {
    return `CAST(X'${Buffer.from(str, "utf8").toString("hex")}' AS TEXT)`;
  }
  return `'${str.replace(/'/g, "''")}'`;
}

function escapeSqlLikePattern(raw) {
  return String(raw).replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function sliceSqlEscapedUtf8(str, maxLiteralBytes = DEFAULT_BLOB_SLICE_BYTES) {
  if (maxLiteralBytes < 1024) {
    throw new Error(`INVALID_CLI_OPTION: maxLiteralBytes (${maxLiteralBytes}) 过小`);
  }
  if (str.length === 0) return [""];
  const parts = [];
  let current = "";
  let currentBytes = 0;
  let currentHasNul = false;

  const estimatedLiteralBytes = (textBytes, hasNul) => (hasNul ? textBytes * 2 + 24 : textBytes + 2);

  for (const ch of str) {
    const chHasNul = ch === "\0";
    const nextHasNul = currentHasNul || chHasNul;
    const chBytes = nextHasNul ? Buffer.byteLength(ch, "utf8") : ch === "'" ? 2 : Buffer.byteLength(ch, "utf8");
    const nextRawBytes =
      nextHasNul && !currentHasNul ? Buffer.byteLength(current, "utf8") + chBytes : currentBytes + chBytes;
    if (current.length > 0 && estimatedLiteralBytes(nextRawBytes, nextHasNul) > maxLiteralBytes) {
      parts.push(current);
      current = ch;
      currentHasNul = chHasNul;
      currentBytes = chHasNul ? Buffer.byteLength(ch, "utf8") : ch === "'" ? 2 : Buffer.byteLength(ch, "utf8");
    } else {
      current += ch;
      currentHasNul = nextHasNul;
      currentBytes = nextRawBytes;
    }
  }
  if (current.length > 0 || parts.length === 0) {
    parts.push(current);
  }
  return parts;
}

/**
 * 词法级 SQL 语句切分器（识别单引号转义 '' 与 -- 行注释），用于强校验每条 SQL 字节长度 <= D1 上限。
 */
export function splitSqlStatementsForCheck(sqlText) {
  const out = [];
  let buf = "";
  let inSingleQuote = false;
  let inLineComment = false;
  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];
    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (!inSingleQuote && ch === "-" && next === "-") {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      buf += ch;
      if (inSingleQuote && next === "'") {
        buf += next;
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (!inSingleQuote && ch === ";") {
      const trimmed = buf.trim();
      if (trimmed) out.push(`${trimmed};`);
      buf = "";
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

function assertStatementByteLimit(stmt, maxStatementBytes) {
  const bytes = Buffer.byteLength(stmt, "utf8");
  if (bytes > maxStatementBytes) {
    throw new Error(
      `SYNC_STATEMENT_TOO_LARGE: 单条 SQL 长度 ${bytes} bytes 超过安全上限 ${maxStatementBytes} bytes（Cloudflare D1 硬上限 100,000 bytes）`,
    );
  }
  return bytes;
}

function buildMultiRowUpsertStatements({
  table,
  columns,
  rows,
  conflictTarget,
  updateColumns,
  maxRowsPerStmt = 60,
  maxStatementBytes = DEFAULT_MAX_STATEMENT_BYTES,
}) {
  if (rows.length === 0) return [];
  const colList = columns.join(", ");
  const prefix = `INSERT INTO ${table} (${colList}) VALUES\n`;
  const suffix =
    conflictTarget && updateColumns.length > 0
      ? `\nON CONFLICT(${conflictTarget}) DO UPDATE SET ${updateColumns.map((c) => `${c} = excluded.${c}`).join(", ")};`
      : conflictTarget
        ? `\nON CONFLICT(${conflictTarget}) DO NOTHING;`
        : ";";
  const overheadBytes = Buffer.byteLength(prefix, "utf8") + Buffer.byteLength(suffix, "utf8") + 16;

  const stmts = [];
  let batch = [];
  let batchBytes = overheadBytes;

  const flush = () => {
    if (batch.length === 0) return;
    const stmt = `${prefix}${batch.join(",\n")}${suffix}`;
    assertStatementByteLimit(stmt, maxStatementBytes);
    stmts.push(stmt);
    batch = [];
    batchBytes = overheadBytes;
  };

  for (const row of rows) {
    const tuple = `(${columns.map((c) => sqlLiteral(row[c])).join(", ")})`;
    const tupleBytes = Buffer.byteLength(tuple, "utf8") + 2;
    if (batch.length > 0 && (batch.length >= maxRowsPerStmt || batchBytes + tupleBytes > maxStatementBytes)) {
      flush();
    }
    batch.push(tuple);
    batchBytes += tupleBytes;
  }
  flush();
  return stmts;
}

function buildStagedLargeTextStatements(stageKey, rawText, maxStatementBytes) {
  const sliceBudget = Math.min(DEFAULT_BLOB_SLICE_BYTES, Math.max(8_000, maxStatementBytes - 20_000));
  const slices = sliceSqlEscapedUtf8(rawText, sliceBudget);
  const stmts = [];
  const first = `INSERT OR REPLACE INTO ${STAGE_TABLE} (chunk_key, buf) VALUES (${sqlLiteral(stageKey)}, ${sqlLiteral(slices[0])});`;
  assertStatementByteLimit(first, maxStatementBytes);
  stmts.push(first);
  for (let i = 1; i < slices.length; i++) {
    const upd = `UPDATE ${STAGE_TABLE} SET buf = buf || ${sqlLiteral(slices[i])} WHERE chunk_key = ${sqlLiteral(stageKey)};`;
    assertStatementByteLimit(upd, maxStatementBytes);
    stmts.push(upd);
  }
  return stmts;
}

/**
 * 构造单个大行（暂存快照表）的不可拆分语句组。
 * 若直接 INSERT 超出 maxStatementBytes，则在同一不可拆分语句组内通过 _trade_sync_blob_stage 拼接重组并清理，
 * 确保任意分块失败重试时 100% 幂等、绝不跨分块残留半截暂存键。
 */
function buildIndivisibleStagedRowGroup({
  table,
  ensureTableSql,
  columns,
  row,
  conflictTarget,
  updateColumns,
  stageableColumns,
  keyPrefix,
  maxStatementBytes,
}) {
  const directValues = columns.map((c) => sqlLiteral(row[c]));
  const updateClause = updateColumns.map((c) => `${c} = excluded.${c}`).join(", ");
  const directStmt = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${directValues.join(", ")}) ON CONFLICT(${conflictTarget}) DO UPDATE SET ${updateClause};`;

  if (Buffer.byteLength(directStmt, "utf8") <= maxStatementBytes) {
    return ensureTableSql ? [ensureTableSql, directStmt] : [directStmt];
  }

  const inlineLimit = Math.min(
    DEFAULT_INLINE_THRESHOLD_BYTES,
    Math.floor((maxStatementBytes - 4_000) / Math.max(1, stageableColumns.length)),
  );
  const colLiteralBytes = new Map();
  for (const col of stageableColumns) {
    colLiteralBytes.set(col, Buffer.byteLength(sqlLiteral(row[col] ?? ""), "utf8"));
  }

  const colsToStage = new Set(stageableColumns.filter((col) => (colLiteralBytes.get(col) || 0) > inlineLimit));
  if (colsToStage.size === 0 && stageableColumns.length > 0) {
    const sorted = [...stageableColumns].sort((a, b) => (colLiteralBytes.get(b) || 0) - (colLiteralBytes.get(a) || 0));
    colsToStage.add(sorted[0]);
  }

  const buildGroupForSet = (stagedSet) => {
    const stmts = [
      ...(ensureTableSql ? [ensureTableSql] : []),
      `CREATE TABLE IF NOT EXISTS ${STAGE_TABLE} (chunk_key TEXT PRIMARY KEY, buf TEXT NOT NULL);`,
    ];
    const stageKeys = [];
    const exprs = columns.map((col) => {
      if (stagedSet.has(col)) {
        const k = `${keyPrefix}:${col}`;
        stageKeys.push(k);
        stmts.push(...buildStagedLargeTextStatements(k, String(row[col] ?? ""), maxStatementBytes));
        return `(SELECT buf FROM ${STAGE_TABLE} WHERE chunk_key = ${sqlLiteral(k)})`;
      }
      return sqlLiteral(row[col]);
    });
    const assemble = `INSERT INTO ${table} (${columns.join(", ")}) SELECT ${exprs.join(", ")} ON CONFLICT(${conflictTarget}) DO UPDATE SET ${updateClause};`;
    const cleanup = `DELETE FROM ${STAGE_TABLE} WHERE chunk_key IN (${stageKeys.map(sqlLiteral).join(", ")});`;
    return { stmts, assemble, cleanup };
  };

  let built = buildGroupForSet(colsToStage);
  if (Buffer.byteLength(built.assemble, "utf8") > maxStatementBytes) {
    for (const col of stageableColumns) colsToStage.add(col);
    built = buildGroupForSet(colsToStage);
  }
  assertStatementByteLimit(built.assemble, maxStatementBytes);
  assertStatementByteLimit(built.cleanup, maxStatementBytes);
  return [...built.stmts, built.assemble, built.cleanup];
}

const CREATE_STAGE_BLOB_SQL = `CREATE TABLE IF NOT EXISTS ${STAGE_TABLE} (chunk_key TEXT PRIMARY KEY, buf TEXT NOT NULL);`;
const CREATE_STAGE_PERIOD_SNAP_SQL = `CREATE TABLE IF NOT EXISTS ${STAGE_PERIOD_SNAP_TABLE} (sync_release_id TEXT NOT NULL, snapshot_id TEXT NOT NULL, dict_version TEXT NOT NULL, period TEXT NOT NULL, release_id TEXT NOT NULL, source_batches_json TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (sync_release_id, dict_version, period, release_id));`;
const CREATE_STAGE_CURRENT_SNAP_SQL = `CREATE TABLE IF NOT EXISTS ${STAGE_CURRENT_SNAP_TABLE} (sync_release_id TEXT NOT NULL, dict_version TEXT NOT NULL, period TEXT NOT NULL, is_latest_month INTEGER NOT NULL, release_id TEXT NOT NULL, available_periods_json TEXT NOT NULL, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL, use_period_snapshot INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (sync_release_id, dict_version, period));`;
const CREATE_STAGE_OBS_SQL = `CREATE TABLE IF NOT EXISTS ${STAGE_OBS_TABLE} (sync_release_id TEXT NOT NULL, seq INTEGER NOT NULL, indicator_id TEXT NOT NULL, period TEXT NOT NULL, geo TEXT NOT NULL, dims TEXT NOT NULL, value_num REAL, value_text TEXT, unit TEXT NOT NULL, batch_id TEXT, object_ref TEXT NOT NULL, created_at TEXT NOT NULL, value_type TEXT NOT NULL DEFAULT 'actual', forecast_as_of TEXT, revision_id TEXT, PRIMARY KEY (sync_release_id, seq));`;

function buildStagedPeriodSnapshotGroups(syncReleaseId, rows, maxStatementBytes) {
  return rows.map((row) =>
    buildIndivisibleStagedRowGroup({
      table: STAGE_PERIOD_SNAP_TABLE,
      ensureTableSql: CREATE_STAGE_PERIOD_SNAP_SQL,
      columns: [
        "sync_release_id",
        "snapshot_id",
        "dict_version",
        "period",
        "release_id",
        "source_batches_json",
        "payload_json",
        "created_at",
      ],
      row: { ...row, sync_release_id: syncReleaseId },
      conflictTarget: "sync_release_id, dict_version, period, release_id",
      updateColumns: ["snapshot_id", "source_batches_json", "payload_json", "created_at"],
      stageableColumns: ["source_batches_json", "payload_json"],
      keyPrefix: `ps:${row.release_id}:${row.period}`,
      maxStatementBytes,
    }),
  );
}

function buildStagedCurrentSnapshotGroups(syncReleaseId, currentRows, periodSnapMap, maxStatementBytes) {
  return currentRows.map((row) => {
    const matchingPeriodSnap = periodSnapMap.get(`${row.release_id}|${row.period}`);
    const canZeroCopy = Boolean(matchingPeriodSnap && matchingPeriodSnap.payload_json === row.payload_json);
    const stagedRow = {
      sync_release_id: syncReleaseId,
      dict_version: row.dict_version,
      period: row.period,
      is_latest_month: row.is_latest_month,
      release_id: row.release_id,
      available_periods_json: row.available_periods_json,
      payload_json: canZeroCopy ? "" : row.payload_json,
      updated_at: row.updated_at,
      use_period_snapshot: canZeroCopy ? 1 : 0,
    };
    return buildIndivisibleStagedRowGroup({
      table: STAGE_CURRENT_SNAP_TABLE,
      ensureTableSql: CREATE_STAGE_CURRENT_SNAP_SQL,
      columns: [
        "sync_release_id",
        "dict_version",
        "period",
        "is_latest_month",
        "release_id",
        "available_periods_json",
        "payload_json",
        "updated_at",
        "use_period_snapshot",
      ],
      row: stagedRow,
      conflictTarget: "sync_release_id, dict_version, period",
      updateColumns: [
        "is_latest_month",
        "release_id",
        "available_periods_json",
        "payload_json",
        "updated_at",
        "use_period_snapshot",
      ],
      stageableColumns: ["payload_json"],
      keyPrefix: `cs:${row.release_id}:${row.period}`,
      maxStatementBytes,
    });
  });
}

/**
 * 按不可拆分语句组（group）打包分块：同一 group 绝不拆裂到两个分块中，
 * 同时对 group 内每一条 SQL 语句强制断言字节数 <= maxStatementBytes。
 */
function packStatementGroupsIntoChunks(phase, groups, { maxChunkBytes, maxStatementBytes, singleChunk = false }) {
  const nonEmpty = groups.filter((g) => Array.isArray(g) && g.length > 0);
  if (nonEmpty.length === 0) return [];

  const chunks = [];
  let curStmts = [];
  let curBytes = 0;
  let maxStmt = 0;

  const flush = () => {
    if (curStmts.length === 0) return;
    const sqlText = `${curStmts.join("\n")}\n`;
    chunks.push({
      phase,
      statementCount: curStmts.length,
      byteLength: Buffer.byteLength(sqlText, "utf8"),
      maxStatementBytes: maxStmt,
      sqlText,
    });
    curStmts = [];
    curBytes = 0;
    maxStmt = 0;
  };

  for (const group of nonEmpty) {
    let groupBytes = 0;
    let groupMaxStmt = 0;
    for (const stmt of group) {
      const b = assertStatementByteLimit(stmt, maxStatementBytes);
      groupBytes += b + 1;
      if (b > groupMaxStmt) groupMaxStmt = b;
    }
    if (!singleChunk && curStmts.length > 0 && curBytes + groupBytes > maxChunkBytes) {
      flush();
    }
    curStmts.push(...group);
    curBytes += groupBytes;
    if (groupMaxStmt > maxStmt) maxStmt = groupMaxStmt;
  }
  flush();
  return chunks;
}

function packStatementsIntoChunks(phase, statements, opts) {
  return packStatementGroupsIntoChunks(
    phase,
    statements.map((s) => [s]),
    opts,
  );
}

function readLocalReleaseSnapshot(localDbPath, { dictVersion = DEFAULT_DICT_VERSION, releaseId = "" } = {}) {
  const db = new DatabaseSync(localDbPath, { readOnly: true });
  try {
    const migrations = db
      .prepare("SELECT name FROM d1_migrations ORDER BY id ASC")
      .all()
      .map((r) => String(r.name));

    const dictMeta = db
      .prepare("SELECT dict_version, source_sha256, hs8_count, hs6_count, category_count FROM trade_dict_meta WHERE dict_version = ?")
      .get(dictVersion);
    if (!dictMeta) {
      throw new Error(`LOCAL_DICT_MISSING: 本地 D1 未找到字典版本 ${dictVersion}`);
    }

    const latestRelease = db
      .prepare(
        "SELECT release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at FROM trade_release WHERE dict_version = ? ORDER BY COALESCE(version_seq, 0) DESC, created_at DESC, rowid DESC LIMIT 1",
      )
      .get(dictVersion);

    const release = releaseId
      ? db
          .prepare(
            "SELECT release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at FROM trade_release WHERE dict_version = ? AND release_id = ?",
          )
          .get(dictVersion, releaseId)
      : latestRelease;

    if (!release) {
      throw new Error(`LOCAL_RELEASE_MISSING: 本地 D1 未找到 dictVersion=${dictVersion} 的已发布 trade_release`);
    }

    const availPeriods = JSON.parse(release.available_periods_json);
    const pubMonths = JSON.parse(release.published_months_json);
    const isLatestTarget = latestRelease && String(latestRelease.release_id) === String(release.release_id);

    let currentSnapshots;
    if (isLatestTarget) {
      currentSnapshots = db
        .prepare(
          `SELECT dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at
           FROM trade_current_snapshot WHERE dict_version = ? ORDER BY period ASC`,
        )
        .all(dictVersion);
    } else {
      const explicitPeriodSnaps = db
        .prepare(
          `SELECT snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at
           FROM trade_period_snapshot WHERE dict_version = ? AND release_id = ? ORDER BY period ASC`,
        )
        .all(dictVersion, release.release_id);
      const latestMonth = pubMonths[pubMonths.length - 1] ?? "";
      currentSnapshots = explicitPeriodSnaps.map((s) => ({
        dict_version: s.dict_version,
        period: s.period,
        is_latest_month: String(s.period) === String(latestMonth) ? 1 : 0,
        release_id: s.release_id,
        available_periods_json: release.available_periods_json,
        payload_json: s.payload_json,
        updated_at: s.created_at,
      }));
    }

    const currentPeriodSet = new Set(currentSnapshots.map((s) => String(s.period)));
    const missingAvailPeriods = availPeriods.filter((p) => !currentPeriodSet.has(String(p)));
    const latestMonthCount = currentSnapshots.filter((s) => Number(s.is_latest_month) === 1).length;
    if (missingAvailPeriods.length > 0 || (availPeriods.length > 0 && latestMonthCount !== 1)) {
      throw new Error(
        `LOCAL_SNAPSHOT_INCOMPLETE: 本地发布 ${release.release_id} 快照不完整（缺失期间=[${missingAvailPeriods.slice(0, 10).join(",")}], is_latest_month=1 行数=${latestMonthCount}）`,
      );
    }

    const neededReleaseIds = new Set([String(release.release_id)]);
    for (const s of currentSnapshots) neededReleaseIds.add(String(s.release_id));

    const allLocalReleases = db
      .prepare(
        "SELECT release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at FROM trade_release WHERE dict_version = ? ORDER BY COALESCE(version_seq, 0) ASC, created_at ASC, rowid ASC",
      )
      .all(dictVersion)
      .filter((r) => neededReleaseIds.has(String(r.release_id)));

    const periodSnapshots = db
      .prepare(
        `SELECT snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at
         FROM trade_period_snapshot WHERE dict_version = ? ORDER BY release_id ASC, period ASC`,
      )
      .all(dictVersion)
      .filter((s) => neededReleaseIds.has(String(s.release_id)));

    const likePrefix = `${escapeSqlLikePattern(`trade_snapshot:${dictVersion}:`)}%`;
    const observations = db
      .prepare(
        `SELECT indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type, forecast_as_of, revision_id
         FROM observation WHERE object_ref LIKE ? ESCAPE '\\' ORDER BY object_ref ASC, id ASC`,
      )
      .all(likePrefix);

    const tradeImportBatches = db
      .prepare(
        `SELECT batch_id, dict_version, month, flow, currency, grouping, scope_key,
                hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json,
                filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at
         FROM trade_import_batch
         WHERE dict_version = ? AND publish_state != 'ingesting'
         ORDER BY created_at ASC, batch_id ASC`,
      )
      .all(dictVersion);

    const batchIds = new Set(tradeImportBatches.map((b) => String(b.batch_id)));
    for (const obs of observations) {
      if (obs.batch_id) batchIds.add(String(obs.batch_id));
    }
    const importBatches = db
      .prepare("SELECT id, filename, status, row_ok, row_err, errors_json, created_at FROM import_batch ORDER BY created_at ASC, id ASC")
      .all()
      .filter((b) => batchIds.has(String(b.id)));

    const batchEvidences = db
      .prepare(
        `SELECT e.id, e.batch_id, e.filename, e.sha256, e.byte_length, e.covered_hs8_json, e.created_at
         FROM trade_batch_evidence e
         JOIN trade_import_batch b ON b.batch_id = e.batch_id
         WHERE b.dict_version = ? AND b.publish_state != 'ingesting'
         ORDER BY e.created_at ASC, e.id ASC`,
      )
      .all(dictVersion);

    const activeScopes = db
      .prepare(
        `SELECT scope_key, dict_version, month, flow, grouping, batch_id, release_id, updated_at
         FROM trade_active_scope WHERE dict_version = ? ORDER BY scope_key ASC`,
      )
      .all(dictVersion);

    const hsCoverage = db
      .prepare(
        `SELECT c.batch_id, c.dict_version, c.month, c.flow, c.grouping, c.hs8, c.status, c.evidence_sha256
         FROM trade_hs_coverage c
         JOIN trade_import_batch b ON b.batch_id = c.batch_id
         WHERE c.dict_version = ? AND b.publish_state != 'ingesting'
         ORDER BY c.batch_id ASC, c.hs8 ASC`,
      )
      .all(dictVersion);

    const reconciliationLogs = db
      .prepare(
        `SELECT dict_version, month, flow, hs8, grouping, product_usd_scaled, group_usd_scaled, diff_usd_scaled, status, checked_at
         FROM trade_reconciliation_log WHERE dict_version = ? ORDER BY month ASC, flow ASC, hs8 ASC, grouping ASC`,
      )
      .all(dictVersion);

    return {
      migrations,
      dictMeta,
      release,
      referencedReleases: allLocalReleases,
      importBatches,
      tradeImportBatches,
      batchEvidences,
      activeScopes,
      hsCoverage,
      reconciliationLogs,
      periodSnapshots,
      currentSnapshots,
      observations,
    };
  } finally {
    db.close();
  }
}

export function createSqliteTarget(targetDbPath) {
  const resolved = path.resolve(targetDbPath);
  const targetId = `sqlite:${resolved}`;
  return {
    targetId,
    async getRemoteState(dictVersion = DEFAULT_DICT_VERSION) {
      const db = new DatabaseSync(resolved, { readOnly: true });
      try {
        const tables = new Set(
          db
            .prepare("SELECT name FROM sqlite_master WHERE type='table'")
            .all()
            .map((r) => String(r.name)),
        );
        const migrationNames = tables.has("d1_migrations")
          ? db
              .prepare("SELECT name FROM d1_migrations ORDER BY id ASC")
              .all()
              .map((r) => String(r.name))
          : [];
        const dictMeta = tables.has("trade_dict_meta")
          ? db
              .prepare("SELECT dict_version, source_sha256, hs8_count, hs6_count, category_count FROM trade_dict_meta WHERE dict_version = ?")
              .get(dictVersion) ?? null
          : null;
        const existingIndicatorIds = tables.has("indicator")
          ? new Set(
              db
                .prepare("SELECT id FROM indicator")
                .all()
                .map((r) => String(r.id)),
            )
          : new Set();
        const existingReleases = tables.has("trade_release")
          ? db
              .prepare(
                "SELECT release_id, version_seq, created_at FROM trade_release WHERE dict_version = ? ORDER BY COALESCE(version_seq, 0) DESC, created_at DESC",
              )
              .all(dictVersion)
          : [];
        const remotePeriodSnapshotKeys = new Set();
        if (tables.has("trade_period_snapshot")) {
          for (const r of db
            .prepare("SELECT release_id, period FROM trade_period_snapshot WHERE dict_version = ?")
            .all(dictVersion)) {
            remotePeriodSnapshotKeys.add(`${r.release_id}|${r.period}`);
          }
        }
        const remoteCurrentPeriods = new Set();
        if (tables.has("trade_current_snapshot")) {
          for (const r of db
            .prepare("SELECT period FROM trade_current_snapshot WHERE dict_version = ?")
            .all(dictVersion)) {
            remoteCurrentPeriods.add(String(r.period));
          }
        }
        const remoteCoverageCountByBatch = new Map();
        if (tables.has("trade_hs_coverage")) {
          for (const r of db
            .prepare("SELECT batch_id, COUNT(*) AS cnt FROM trade_hs_coverage WHERE dict_version = ? GROUP BY batch_id")
            .all(dictVersion)) {
            remoteCoverageCountByBatch.set(String(r.batch_id), Number(r.cnt || 0));
          }
        }
        const remoteActiveBatchIds = tables.has("trade_import_batch")
          ? db
              .prepare("SELECT batch_id FROM trade_import_batch WHERE dict_version = ? AND superseded_by IS NULL")
              .all(dictVersion)
              .map((r) => String(r.batch_id))
          : [];
        const remoteActiveScopeKeys = tables.has("trade_active_scope")
          ? db
              .prepare("SELECT scope_key FROM trade_active_scope WHERE dict_version = ?")
              .all(dictVersion)
              .map((r) => String(r.scope_key))
          : [];
        const maxVersionSeq = existingReleases.reduce((m, r) => Math.max(m, Number(r.version_seq || 0)), 0);
        const databaseSizeBytes = fs.existsSync(resolved) ? fs.statSync(resolved).size : 0;
        return {
          targetId,
          migrationNames,
          dictMeta,
          existingIndicatorIds,
          existingReleases,
          remotePeriodSnapshotKeys,
          remoteCurrentPeriods,
          remoteCoverageCountByBatch,
          remoteActiveBatchIds,
          remoteActiveScopeKeys,
          maxVersionSeq,
          databaseSizeBytes,
        };
      } finally {
        db.close();
      }
    },
    async executeSqlFile(filePath) {
      const sqlText = fs.readFileSync(filePath, "utf8");
      const db = new DatabaseSync(resolved);
      try {
        db.exec("PRAGMA foreign_keys = ON;");
        db.exec("BEGIN;");
        try {
          db.exec(sqlText);
          db.exec("COMMIT;");
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore rollback error
          }
          throw err;
        }
      } finally {
        db.close();
      }
    },
  };
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  fs.renameSync(tmpPath, filePath);
}

function computeLocalContentDigest(local) {
  const hash = crypto.createHash("sha256");
  hash.update(String(local.release.release_id));
  hash.update("|");
  hash.update(String(local.release.available_periods_json));
  hash.update("|");
  hash.update(String(local.tradeImportBatches.length));
  hash.update("|");
  hash.update(String(local.hsCoverage.length));
  hash.update("|");
  hash.update(String(local.observations.length));
  for (const s of local.currentSnapshots) {
    hash.update(`|${s.period}:${s.release_id}:${Buffer.byteLength(s.payload_json ?? "", "utf8")}`);
  }
  return hash.digest("hex");
}

function computePlanFingerprint({
  targetId,
  dictVersion,
  releaseId,
  localDigest,
  pruneOldReleases,
  fullMetadata,
  allowRollback,
  maxStatementBytes,
  maxChunkBytes,
}) {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        targetId,
        dictVersion,
        releaseId,
        localDigest,
        pruneOldReleases: pruneOldReleases ?? null,
        fullMetadata: Boolean(fullMetadata),
        allowRollback: Boolean(allowRollback),
        maxStatementBytes,
        maxChunkBytes,
      }),
    )
    .digest("hex");
}

function readExistingCheckpoint(stagingDir) {
  const cpPath = path.join(stagingDir, "checkpoint.json");
  if (!fs.existsSync(cpPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(cpPath, "utf8"));
  } catch {
    return null;
  }
}

function tryLoadResumablePlanAndCheckpoint(stagingDir, { targetId, dictVersion, releaseId, expectedFingerprint }) {
  const planPath = path.join(stagingDir, "plan.json");
  const cpPath = path.join(stagingDir, "checkpoint.json");
  if (!fs.existsSync(planPath) || !fs.existsSync(cpPath)) return null;
  try {
    const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
    const cp = JSON.parse(fs.readFileSync(cpPath, "utf8"));
    if (
      !plan ||
      !cp ||
      cp.status === "completed" ||
      plan.tool !== TOOL_MARKER ||
      plan.targetId !== targetId ||
      cp.targetId !== targetId ||
      plan.dictVersion !== dictVersion ||
      plan.releaseId !== releaseId ||
      cp.dictVersion !== dictVersion ||
      cp.releaseId !== releaseId ||
      plan.planFingerprint !== expectedFingerprint ||
      cp.planFingerprint !== expectedFingerprint ||
      !Array.isArray(plan.chunks)
    ) {
      return null;
    }
    for (const chunk of plan.chunks) {
      if (!chunk.filePath || !fs.existsSync(chunk.filePath)) return null;
      const actualSha = crypto.createHash("sha256").update(fs.readFileSync(chunk.filePath, "utf8"), "utf8").digest("hex");
      if (actualSha !== chunk.sha256) return null;
    }
    return { plan, checkpoint: cp };
  } catch {
    return null;
  }
}

/**
 * P1-5 安全清理：仅删除此前由本工具（tool === TOOL_MARKER）写入 plan.json 且严格位于受管子目录内的历史分块文件，
 * 绝不删除用户暂存目录中已有的任何手写或迁移 .sql 文件。
 */
function cleanPreviouslyGeneratedManagedChunks(stagingDir, chunksDir) {
  const planPath = path.join(stagingDir, "plan.json");
  if (!fs.existsSync(planPath)) return;
  let prevPlan;
  try {
    prevPlan = JSON.parse(fs.readFileSync(planPath, "utf8"));
  } catch {
    return;
  }
  if (!prevPlan || prevPlan.tool !== TOOL_MARKER || !Array.isArray(prevPlan.chunks)) return;
  const resolvedChunksDir = path.resolve(chunksDir);
  for (const c of prevPlan.chunks) {
    if (!c || typeof c.filePath !== "string") continue;
    const candidate = path.resolve(c.filePath);
    if (
      path.dirname(candidate) === resolvedChunksDir &&
      /^\d{4}_[a-z0-9_]+\.sql$/i.test(path.basename(candidate)) &&
      fs.existsSync(candidate)
    ) {
      fs.rmSync(candidate, { force: true });
    }
  }
}

function normalizeRemoteCountMap(val) {
  if (val instanceof Map) return val;
  if (val instanceof Set) {
    const m = new Map();
    for (const k of val) m.set(String(k), Infinity);
    return m;
  }
  return new Map();
}

export async function syncTradeReleaseToD1(options, targetAdapter) {
  const dictVersion = options.dictVersion || DEFAULT_DICT_VERSION;
  const applyRemote = options.applyRemote === true;
  const maxStatementBytes = options.maxStatementBytes ?? DEFAULT_MAX_STATEMENT_BYTES;
  const maxChunkBytes = options.maxChunkBytes ?? DEFAULT_MAX_CHUNK_BYTES;
  const maxRemoteMb = options.maxRemoteMb ?? DEFAULT_MAX_REMOTE_MB;
  const allowOverLimit = options.allowOverLimit === true;
  const allowRollback = options.allowRollback === true;
  const maxRetries = options.maxRetries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 1000;
  const noResume = options.noResume === true;
  const pruneOldReleases = options.pruneOldReleases;

  if (!Number.isFinite(maxStatementBytes) || maxStatementBytes < MIN_STATEMENT_BYTES || maxStatementBytes > MAX_ALLOWED_STATEMENT_BYTES) {
    throw new Error(`INVALID_CLI_OPTION: maxStatementBytes 必须在 [${MIN_STATEMENT_BYTES}, ${MAX_ALLOWED_STATEMENT_BYTES}] 之间`);
  }
  if (!Number.isFinite(maxChunkBytes) || maxChunkBytes < maxStatementBytes) {
    throw new Error(`INVALID_CLI_OPTION: maxChunkBytes 必须 >= maxStatementBytes (${maxStatementBytes})`);
  }
  if (!Number.isFinite(maxRemoteMb) || maxRemoteMb <= 0) {
    throw new Error(`INVALID_CLI_OPTION: maxRemoteMb 必须 > 0`);
  }
  if (!Number.isFinite(maxRetries) || maxRetries < 0 || maxRetries > 10) {
    throw new Error(`INVALID_CLI_OPTION: maxRetries 必须在 [0, 10] 之间`);
  }
  if (pruneOldReleases !== undefined && pruneOldReleases !== null) {
    if (!Number.isInteger(pruneOldReleases) || pruneOldReleases < 1) {
      throw new Error(`INVALID_PRUNE_KEEP_COUNT: --prune-old-releases 必须为 >= 1 的整数，当前为 ${pruneOldReleases}`);
    }
  }

  const local = readLocalReleaseSnapshot(options.localDbPath, {
    dictVersion,
    releaseId: options.releaseId || "",
  });
  const remote = await targetAdapter.getRemoteState(dictVersion);
  const targetId = String(options.targetId || targetAdapter.targetId || remote.targetId || "unknown-target");

  // Guard 1: 迁移版本一致性检查（远端必须至少包含本地全部已应用迁移）
  const remoteMigSet = new Set(remote.migrationNames || []);
  const missingMigrations = local.migrations.filter((m) => !remoteMigSet.has(m));
  if (missingMigrations.length > 0) {
    throw new Error(
      `PREFLIGHT_MIGRATION_MISMATCH: 目标 D1 缺少迁移 [${missingMigrations.join(", ")}]（远端共 ${remoteMigSet.size} 项，本地共 ${local.migrations.length} 项）；请先执行 npx wrangler d1 migrations apply mdes --remote`,
    );
  }

  // Guard 2: 字典元数据与 SHA-256 一致性检查
  if (
    !remote.dictMeta ||
    remote.dictMeta.source_sha256 !== local.dictMeta.source_sha256 ||
    Number(remote.dictMeta.hs8_count) !== Number(local.dictMeta.hs8_count)
  ) {
    throw new Error(
      `PREFLIGHT_DICT_MISMATCH: 目标 D1 字典 ${dictVersion} 与本地不一致（remote=${remote.dictMeta?.source_sha256 ?? "missing"}/${remote.dictMeta?.hs8_count ?? 0}, local=${local.dictMeta.source_sha256}/${local.dictMeta.hs8_count}）`,
    );
  }

  // Guard 2.5: 观测值引用的 indicator 外键种子检查
  if (remote.existingIndicatorIds instanceof Set) {
    const neededIndicators = [...new Set(local.observations.map((o) => String(o.indicator_id)))];
    const missingIndicators = neededIndicators.filter((id) => !remote.existingIndicatorIds.has(id));
    if (missingIndicators.length > 0) {
      throw new Error(
        `PREFLIGHT_INDICATOR_SEED_MISSING: 目标 D1 缺少 indicator 种子记录 [${missingIndicators.join(", ")}]；请先执行 npm run seed -- --remote`,
      );
    }
  }

  // Guard 2.6 (P1-4): 禁止默认重放旧于远端现行版本的历史 release（防止 trade_current_snapshot 回退而 /periods 仍指向新版）
  const remoteReleaseById = new Map(remote.existingReleases.map((r) => [String(r.release_id), r]));
  const remoteLiveReleases = remote.existingReleases
    .filter((r) => r.version_seq != null)
    .sort((a, b) => Number(b.version_seq) - Number(a.version_seq));
  const remoteLatestLiveRelease = remoteLiveReleases[0] ?? null;
  const existingTargetRelease = remoteReleaseById.get(String(local.release.release_id)) ?? null;
  const isStaleReleaseReplay = Boolean(
    existingTargetRelease &&
      existingTargetRelease.version_seq != null &&
      remoteLatestLiveRelease &&
      String(existingTargetRelease.release_id) !== String(remoteLatestLiveRelease.release_id),
  );
  if (isStaleReleaseReplay && !allowRollback) {
    throw new Error(
      `PREFLIGHT_STALE_RELEASE_REPLAY: 目标 release (${local.release.release_id}, version_seq=${existingTargetRelease.version_seq}) 旧于远端现行版本 (${remoteLatestLiveRelease.release_id}, version_seq=${remoteLatestLiveRelease.version_seq})；重放旧版会覆盖线上当前快照。请发布新版本，或若确需整体回滚请显式传入 --allow-rollback`,
    );
  }

  const targetShortHash = crypto.createHash("sha256").update(targetId).digest("hex").slice(0, 8);
  const baseStagingDir = path.resolve(
    options.stagingDir ||
      path.join(API_ROOT, ".wrangler", "sync-staging", `${dictVersion}-${local.release.release_id}-${targetShortHash}`),
  );
  const existingCp = readExistingCheckpoint(baseStagingDir);
  const hasActiveCp = Boolean(existingCp && existingCp.status === "in_progress");

  // P1-3: 显式共享暂存目录时，若存在属于另一目标库的未完成断点，强制拦截防止跳过未执行分块或破坏原库断点
  if (applyRemote && !noResume && hasActiveCp && existingCp.targetId && existingCp.targetId !== targetId) {
    throw new Error(
      `CHECKPOINT_TARGET_MISMATCH: 暂存目录 ${baseStagingDir} 中存在目标库 "${existingCp.targetId}" 的未完成断点，与当前目标 "${targetId}" 不一致；请更换 --staging-dir 或在确认后显式传入 --no-resume`,
    );
  }

  // P1-3(2): dry-run 绝不破坏已存在的 in_progress 断点目录
  const stagingDir = !applyRemote && hasActiveCp ? `${baseStagingDir}-dryrun-preview` : baseStagingDir;
  const chunksDir = path.join(stagingDir, MANAGED_CHUNKS_SUBDIR);

  const localDigest = computeLocalContentDigest(local);
  const planFingerprint = computePlanFingerprint({
    targetId,
    dictVersion,
    releaseId: local.release.release_id,
    localDigest,
    pruneOldReleases,
    fullMetadata: options.fullMetadata,
    allowRollback,
    maxStatementBytes,
    maxChunkBytes,
  });

  const resumable =
    applyRemote && !noResume
      ? tryLoadResumablePlanAndCheckpoint(stagingDir, {
          targetId,
          dictVersion,
          releaseId: local.release.release_id,
          expectedFingerprint: planFingerprint,
        })
      : null;

  let plan;
  let preflight;
  let effectiveVersionSeq;
  let checkpoint;

  if (resumable) {
    plan = resumable.plan;
    preflight = plan.preflight;
    effectiveVersionSeq = plan.effectiveVersionSeq;
    checkpoint = resumable.checkpoint;

    const remainingBytes = plan.chunks
      .filter((c) => checkpoint.completedChunks[c.filename] !== c.sha256)
      .reduce((sum, c) => sum + c.byteLength, 0);
    const remoteDatabaseBytes = Number(remote.databaseSizeBytes || 0);
    const estimatedRemoteBytesAfter = remoteDatabaseBytes + Math.round(remainingBytes * 1.2);
    const maxRemoteBytes = Math.round(maxRemoteMb * 1024 * 1024);
    if (estimatedRemoteBytesAfter > maxRemoteBytes && !allowOverLimit) {
      throw new Error(
        `PREFLIGHT_D1_SIZE_LIMIT_EXCEEDED: 断点续推预计远端体积 ${(estimatedRemoteBytesAfter / 1024 / 1024).toFixed(2)} MB 超过安全上限 ${maxRemoteMb} MB`,
      );
    }
  } else {
    let nextSeq = Number(remote.maxVersionSeq || 0);
    const releaseSeqPlan = new Map();
    let prevLiveId = remoteLatestLiveRelease?.release_id ?? null;

    for (const rel of local.referencedReleases) {
      const rid = String(rel.release_id);
      const existing = remoteReleaseById.get(rid) ?? null;
      const isPrimary = rid === String(local.release.release_id);
      let seq;
      let prevId;
      let needsSeqPromote = false;

      if (isPrimary && isStaleReleaseReplay && allowRollback) {
        // P1-4: 显式回滚时赋予主发布新的单调递增 version_seq，使 /periods 与 trade_current_snapshot 原子一致
        nextSeq += 1;
        seq = nextSeq;
        prevId = remoteLatestLiveRelease?.release_id ?? null;
        needsSeqPromote = true;
      } else if (existing && existing.version_seq != null) {
        seq = Number(existing.version_seq);
        prevId = null;
      } else {
        nextSeq = Math.max(nextSeq + 1, Number(rel.version_seq || 1));
        seq = nextSeq;
        prevId = prevLiveId;
        prevLiveId = rid;
      }

      releaseSeqPlan.set(rid, {
        release: rel,
        alreadyLiveRemote: Boolean(existing && existing.version_seq != null),
        needsSeqPromote,
        effectiveVersionSeq: seq,
        prevReleaseId: prevId,
      });
    }

    const primaryPlan = releaseSeqPlan.get(String(local.release.release_id));
    effectiveVersionSeq = primaryPlan.effectiveVersionSeq;
    const syncReleaseId = String(local.release.release_id);

    const phaseChunks = [];

    // Phase 1: 初始化并清空本发布专用的 4 张瞬态暂存表（绝不污染任何公开业务表）
    const initStageStmts = [
      CREATE_STAGE_BLOB_SQL,
      CREATE_STAGE_PERIOD_SNAP_SQL,
      CREATE_STAGE_CURRENT_SNAP_SQL,
      CREATE_STAGE_OBS_SQL,
      `DELETE FROM ${STAGE_PERIOD_SNAP_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)};`,
      `DELETE FROM ${STAGE_CURRENT_SNAP_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)};`,
      `DELETE FROM ${STAGE_OBS_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)};`,
    ];
    phaseChunks.push(...packStatementsIntoChunks("init_stage_tables", initStageStmts, { maxChunkBytes, maxStatementBytes }));

    // Phase 2: import_batch + trade_import_batch + trade_batch_evidence（纯追加/幂等更新；幽灵旧批次退位移入 atomic_cutover）
    const batchStmts = [
      ...buildMultiRowUpsertStatements({
        table: "import_batch",
        columns: ["id", "filename", "status", "row_ok", "row_err", "errors_json", "created_at"],
        rows: local.importBatches,
        conflictTarget: "id",
        updateColumns: ["filename", "status", "row_ok", "row_err", "errors_json", "created_at"],
        maxStatementBytes,
      }),
      ...buildMultiRowUpsertStatements({
        table: "trade_import_batch",
        columns: [
          "batch_id",
          "dict_version",
          "month",
          "flow",
          "currency",
          "grouping",
          "scope_key",
          "hs8_json",
          "empty_hs8_json",
          "received_hs8_json",
          "confirmed_empty_hs8_json",
          "missing_hs8_json",
          "filename",
          "source_sha256",
          "evidence_sha256s_json",
          "row_count",
          "publish_state",
          "superseded_by",
          "created_at",
        ],
        rows: local.tradeImportBatches,
        conflictTarget: "batch_id",
        updateColumns: ["publish_state", "superseded_by", "row_count"],
        maxStatementBytes,
      }),
      ...buildMultiRowUpsertStatements({
        table: "trade_batch_evidence",
        columns: ["id", "batch_id", "filename", "sha256", "byte_length", "covered_hs8_json", "created_at"],
        rows: local.batchEvidences,
        conflictTarget: "id",
        updateColumns: ["filename", "sha256", "byte_length", "covered_hs8_json"],
        maxStatementBytes,
      }),
    ];
    phaseChunks.push(...packStatementsIntoChunks("batches", batchStmts, { maxChunkBytes, maxStatementBytes }));

    // Phase 3: trade_active_scope（先 upsert 全部现行记录；过期 scope_key 删清理移入 atomic_cutover）
    const scopeStmts = buildMultiRowUpsertStatements({
      table: "trade_active_scope",
      columns: ["scope_key", "dict_version", "month", "flow", "grouping", "batch_id", "release_id", "updated_at"],
      rows: local.activeScopes,
      conflictTarget: "scope_key",
      updateColumns: ["batch_id", "release_id", "updated_at"],
      maxStatementBytes,
    });
    phaseChunks.push(...packStatementsIntoChunks("active_scope", scopeStmts, { maxChunkBytes, maxStatementBytes }));

    // Phase 4: trade_hs_coverage（按 batch_id 不可拆分；仅当远端已完整写入该批次全部行数时才跳过）
    const remoteCovCountMap = normalizeRemoteCountMap(remote.remoteCoverageCountByBatch ?? remote.existingCoverageBatchIds);
    const covByBatch = new Map();
    for (const r of local.hsCoverage) {
      const bid = String(r.batch_id);
      let arr = covByBatch.get(bid);
      if (!arr) {
        arr = [];
        covByBatch.set(bid, arr);
      }
      arr.push(r);
    }
    const covGroups = [];
    let hsCoverageSyncedRowCount = 0;
    let skippedExistingCoverageRows = 0;
    for (const [bid, batchRows] of covByBatch.entries()) {
      const remoteCnt = remoteCovCountMap.get(bid) ?? 0;
      if (options.fullMetadata !== true && remoteCnt >= batchRows.length) {
        skippedExistingCoverageRows += batchRows.length;
        continue;
      }
      hsCoverageSyncedRowCount += batchRows.length;
      covGroups.push(
        buildMultiRowUpsertStatements({
          table: "trade_hs_coverage",
          columns: ["batch_id", "dict_version", "month", "flow", "grouping", "hs8", "status", "evidence_sha256"],
          rows: batchRows,
          conflictTarget: "batch_id, hs8",
          updateColumns: ["status", "evidence_sha256"],
          maxRowsPerStmt: 80,
          maxStatementBytes,
        }),
      );
    }
    phaseChunks.push(...packStatementGroupsIntoChunks("hs_coverage", covGroups, { maxChunkBytes, maxStatementBytes }));

    // Phase 5: trade_reconciliation_log
    const reconStmts = buildMultiRowUpsertStatements({
      table: "trade_reconciliation_log",
      columns: [
        "dict_version",
        "month",
        "flow",
        "hs8",
        "grouping",
        "product_usd_scaled",
        "group_usd_scaled",
        "diff_usd_scaled",
        "status",
        "checked_at",
      ],
      rows: local.reconciliationLogs,
      conflictTarget: "dict_version, month, flow, hs8, grouping",
      updateColumns: ["product_usd_scaled", "group_usd_scaled", "diff_usd_scaled", "status", "checked_at"],
      maxRowsPerStmt: 80,
      maxStatementBytes,
    });
    phaseChunks.push(...packStatementsIntoChunks("reconciliation_log", reconStmts, { maxChunkBytes, maxStatementBytes }));

    // Phase 6: 暂存远端尚缺失的 trade_period_snapshot 至 _trade_sync_stage_period_snap（P2-1/P2-3: 不写草稿 release、不重复上传远端已有历史快照）
    const remotePeriodSnapKeys = remote.remotePeriodSnapshotKeys instanceof Set ? remote.remotePeriodSnapshotKeys : new Set();
    const periodSnapshotsToSync =
      options.fullMetadata === true
        ? local.periodSnapshots
        : local.periodSnapshots.filter((s) => !remotePeriodSnapKeys.has(`${s.release_id}|${s.period}`));
    const skippedExistingPeriodSnapshots = local.periodSnapshots.length - periodSnapshotsToSync.length;

    const periodSnapGroups = buildStagedPeriodSnapshotGroups(syncReleaseId, periodSnapshotsToSync, maxStatementBytes);
    phaseChunks.push(
      ...packStatementGroupsIntoChunks("stage_period_snapshots", periodSnapGroups, { maxChunkBytes, maxStatementBytes }),
    );

    // Phase 7: 暂存全部 trade_current_snapshot 映射与就地更新载荷至 _trade_sync_stage_current_snap（P1-1: 切指针前公开表纹丝不动）
    const periodSnapMap = new Map(local.periodSnapshots.map((s) => [`${s.release_id}|${s.period}`, s]));
    const currentSnapStageGroups = buildStagedCurrentSnapshotGroups(
      syncReleaseId,
      local.currentSnapshots,
      periodSnapMap,
      maxStatementBytes,
    );
    phaseChunks.push(
      ...packStatementGroupsIntoChunks("stage_current_snapshots", currentSnapStageGroups, { maxChunkBytes, maxStatementBytes }),
    );

    // Phase 8: 暂存全部贸易派生 observation 至 _trade_sync_stage_obs（P1-2: 切指针前公开 observation 表纹丝不动，按 seq 幂等重试零重复）
    const stagedObsRows = local.observations.map((o, idx) => ({ ...o, sync_release_id: syncReleaseId, seq: idx + 1 }));
    const obsStageStmts = buildMultiRowUpsertStatements({
      table: STAGE_OBS_TABLE,
      columns: [
        "sync_release_id",
        "seq",
        "indicator_id",
        "period",
        "geo",
        "dims",
        "value_num",
        "value_text",
        "unit",
        "batch_id",
        "object_ref",
        "created_at",
        "value_type",
        "forecast_as_of",
        "revision_id",
      ],
      rows: stagedObsRows,
      conflictTarget: "sync_release_id, seq",
      updateColumns: [
        "indicator_id",
        "period",
        "geo",
        "dims",
        "value_num",
        "value_text",
        "unit",
        "batch_id",
        "object_ref",
        "created_at",
        "value_type",
        "forecast_as_of",
        "revision_id",
      ],
      maxRowsPerStmt: 60,
      maxStatementBytes,
    });
    const obsStageGroups = obsStageStmts.map((s) => [CREATE_STAGE_OBS_SQL, s]);
    phaseChunks.push(...packStatementGroupsIntoChunks("stage_observations", obsStageGroups, { maxChunkBytes, maxStatementBytes }));

    // Phase 9: 单一原子切换文件 atomic_cutover.sql（P1-1 / P1-2 / P2-1 / P1-4：在同一个 D1 事务内一次性切换 release、period_snapshot、current_snapshot 与 observation）
    const cutoverStmts = [];
    // 9a. 写入或激活全部引用的 trade_release（零草稿，正式 version_seq 一次生效；回滚时提升 version_seq 且保留原 prev_release_id 避免成环）
    for (const { release, alreadyLiveRemote, needsSeqPromote, effectiveVersionSeq: seq, prevReleaseId: prevId } of releaseSeqPlan.values()) {
      let relStmt;
      if (alreadyLiveRemote && needsSeqPromote) {
        relStmt = `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLiteral(release.release_id)}, ${sqlLiteral(release.dict_version)}, ${sqlLiteral(release.prev_release_id ?? null)}, ${sqlLiteral(seq)}, ${sqlLiteral(release.published_months_json)}, ${sqlLiteral(release.available_periods_json)}, ${sqlLiteral(release.created_at)}) ON CONFLICT(release_id) DO UPDATE SET version_seq = excluded.version_seq, published_months_json = excluded.published_months_json, available_periods_json = excluded.available_periods_json, created_at = excluded.created_at;`;
      } else if (alreadyLiveRemote) {
        relStmt = `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLiteral(release.release_id)}, ${sqlLiteral(release.dict_version)}, ${sqlLiteral(prevId)}, ${sqlLiteral(seq)}, ${sqlLiteral(release.published_months_json)}, ${sqlLiteral(release.available_periods_json)}, ${sqlLiteral(release.created_at)}) ON CONFLICT(release_id) DO UPDATE SET published_months_json = excluded.published_months_json, available_periods_json = excluded.available_periods_json, created_at = excluded.created_at;`;
      } else {
        relStmt = `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (${sqlLiteral(release.release_id)}, ${sqlLiteral(release.dict_version)}, ${sqlLiteral(prevId)}, ${sqlLiteral(seq)}, ${sqlLiteral(release.published_months_json)}, ${sqlLiteral(release.available_periods_json)}, ${sqlLiteral(release.created_at)}) ON CONFLICT(release_id) DO UPDATE SET prev_release_id = excluded.prev_release_id, version_seq = excluded.version_seq, published_months_json = excluded.published_months_json, available_periods_json = excluded.available_periods_json, created_at = excluded.created_at;`;
      }
      assertStatementByteLimit(relStmt, maxStatementBytes);
      cutoverStmts.push(relStmt);
    }

    // 9b. 原子迁入已暂存的 trade_period_snapshot（单条 SQL）
    const movePeriodSnapStmt = `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) SELECT snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at FROM ${STAGE_PERIOD_SNAP_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)} AND dict_version = ${sqlLiteral(dictVersion)} ON CONFLICT(dict_version, period, release_id) DO UPDATE SET snapshot_id = excluded.snapshot_id, source_batches_json = excluded.source_batches_json, payload_json = excluded.payload_json, created_at = excluded.created_at;`;
    assertStatementByteLimit(movePeriodSnapStmt, maxStatementBytes);
    cutoverStmts.push(movePeriodSnapStmt);

    // 9c. 原子切换全部 trade_current_snapshot（删过期期间 + 迁入零拷贝/就地更新快照，仅 2 条 SQL）
    const delStaleCurStmt = `DELETE FROM trade_current_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)} AND period NOT IN (SELECT period FROM ${STAGE_CURRENT_SNAP_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)} AND dict_version = ${sqlLiteral(dictVersion)});`;
    const moveCurSnapStmt = `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) SELECT c.dict_version, c.period, c.is_latest_month, c.release_id, c.available_periods_json, CASE WHEN c.use_period_snapshot = 1 THEN p.payload_json ELSE c.payload_json END, c.updated_at FROM ${STAGE_CURRENT_SNAP_TABLE} c LEFT JOIN trade_period_snapshot p ON c.use_period_snapshot = 1 AND p.dict_version = c.dict_version AND p.period = c.period AND p.release_id = c.release_id WHERE c.sync_release_id = ${sqlLiteral(syncReleaseId)} AND c.dict_version = ${sqlLiteral(dictVersion)} ON CONFLICT(dict_version, period) DO UPDATE SET is_latest_month = excluded.is_latest_month, release_id = excluded.release_id, available_periods_json = excluded.available_periods_json, payload_json = excluded.payload_json, updated_at = excluded.updated_at;`;
    assertStatementByteLimit(delStaleCurStmt, maxStatementBytes);
    assertStatementByteLimit(moveCurSnapStmt, maxStatementBytes);
    cutoverStmts.push(delStaleCurStmt, moveCurSnapStmt);

    // 9d. 同一事务内原子切换全部贸易派生 observation（仅 2 条 SQL，绝不触动非贸易观测值，重试严格零重复）
    const likePattern = `${escapeSqlLikePattern(`trade_snapshot:${dictVersion}:`)}%`;
    const delTradeObsStmt = `DELETE FROM observation WHERE object_ref LIKE ${sqlLiteral(likePattern)} ESCAPE '\\';`;
    const moveObsStmt = `INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type, forecast_as_of, revision_id) SELECT indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type, forecast_as_of, revision_id FROM ${STAGE_OBS_TABLE} WHERE sync_release_id = ${sqlLiteral(syncReleaseId)} ORDER BY seq ASC;`;
    assertStatementByteLimit(delTradeObsStmt, maxStatementBytes);
    assertStatementByteLimit(moveObsStmt, maxStatementBytes);
    cutoverStmts.push(delTradeObsStmt, moveObsStmt);

    // 9e. 同一事务内退位幽灵旧活跃批次 & 清理过期 active_scope
    const localActiveBatchIdSet = new Set(
      local.tradeImportBatches.filter((b) => !b.superseded_by).map((b) => String(b.batch_id)),
    );
    const ghostRemoteBatchIds = (remote.remoteActiveBatchIds || []).filter((id) => !localActiveBatchIdSet.has(String(id)));
    for (let i = 0; i < ghostRemoteBatchIds.length; i += 80) {
      const slice = ghostRemoteBatchIds.slice(i, i + 80);
      const stmt = `UPDATE trade_import_batch SET superseded_by = 'replaced-by-sync' WHERE dict_version = ${sqlLiteral(dictVersion)} AND superseded_by IS NULL AND batch_id IN (${slice.map(sqlLiteral).join(", ")});`;
      assertStatementByteLimit(stmt, maxStatementBytes);
      cutoverStmts.push(stmt);
    }

    const localScopeKeySet = new Set(local.activeScopes.map((s) => String(s.scope_key)));
    const staleScopeKeys = (remote.remoteActiveScopeKeys || []).filter((k) => !localScopeKeySet.has(String(k)));
    for (let i = 0; i < staleScopeKeys.length; i += 80) {
      const slice = staleScopeKeys.slice(i, i + 80);
      const stmt = `DELETE FROM trade_active_scope WHERE dict_version = ${sqlLiteral(dictVersion)} AND scope_key IN (${slice.map(sqlLiteral).join(", ")});`;
      assertStatementByteLimit(stmt, maxStatementBytes);
      cutoverStmts.push(stmt);
    }

    // 强保证：atomic_cutover 始终打包在唯一 1 个 SQL 文件内（singleChunk: true）
    phaseChunks.push(
      ...packStatementGroupsIntoChunks("atomic_cutover", [cutoverStmts], {
        maxChunkBytes,
        maxStatementBytes,
        singleChunk: true,
      }),
    );

    // Phase 10 (Optional): Prune historical trade_period_snapshot payloads beyond keepN, strictly protecting active releases
    let prunedReleaseIds = [];
    if (pruneOldReleases !== undefined && pruneOldReleases !== null) {
      const activeIds = new Set(local.currentSnapshots.map((s) => String(s.release_id)));
      activeIds.add(String(local.release.release_id));
      const mergedMap = new Map();
      for (const r of remote.existingReleases) {
        mergedMap.set(String(r.release_id), {
          release_id: String(r.release_id),
          version_seq: Number(r.version_seq || 0),
          created_at: String(r.created_at || ""),
        });
      }
      for (const { release, effectiveVersionSeq: seq } of releaseSeqPlan.values()) {
        mergedMap.set(String(release.release_id), {
          release_id: String(release.release_id),
          version_seq: seq,
          created_at: String(release.created_at || ""),
        });
      }
      const combinedReleases = [...mergedMap.values()].sort(
        (a, b) => b.version_seq - a.version_seq || b.created_at.localeCompare(a.created_at),
      );
      prunedReleaseIds = combinedReleases
        .slice(pruneOldReleases)
        .map((r) => r.release_id)
        .filter((rid) => !activeIds.has(rid));
      if (prunedReleaseIds.length > 0) {
        const pruneStmt = `DELETE FROM trade_period_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)} AND release_id IN (${prunedReleaseIds.map(sqlLiteral).join(", ")}) AND release_id NOT IN (SELECT DISTINCT release_id FROM trade_current_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)});`;
        assertStatementByteLimit(pruneStmt, maxStatementBytes);
        phaseChunks.push(
          ...packStatementsIntoChunks("prune_old_releases", [pruneStmt], { maxChunkBytes, maxStatementBytes }),
        );
      }
    }

    // Phase 11: Drop all 4 transient staging tables (only after atomic_cutover & optional prune succeeded)
    const cleanupStmts = ALL_STAGE_TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`);
    phaseChunks.push(
      ...packStatementGroupsIntoChunks("cleanup_stage_table", [cleanupStmts], {
        maxChunkBytes,
        maxStatementBytes,
        singleChunk: true,
      }),
    );

    // Guard 3 (P2-3): 按远端实际缺失的快照、暂存峰值页与新增当前期间精确估算增量体积（绝不重复计入远端已有旧快照）
    const remoteCurrentSet = remote.remoteCurrentPeriods instanceof Set ? remote.remoteCurrentPeriods : new Set();
    const missingPeriodSnapBytes = periodSnapshotsToSync.reduce(
      (sum, r) =>
        sum + Buffer.byteLength(r.payload_json ?? "", "utf8") + Buffer.byteLength(r.source_batches_json ?? "", "utf8"),
      0,
    );
    const stagedCurrentOverrideBytes = local.currentSnapshots
      .filter((r) => {
        const p = periodSnapMap.get(`${r.release_id}|${r.period}`);
        return !(p && p.payload_json === r.payload_json);
      })
      .reduce((sum, r) => sum + Buffer.byteLength(r.payload_json ?? "", "utf8"), 0);
    const stagingPeakBytes = missingPeriodSnapBytes + stagedCurrentOverrideBytes;
    const newCurrentSnapBytes = local.currentSnapshots
      .filter((r) => !remoteCurrentSet.has(String(r.period)))
      .reduce((sum, r) => sum + Buffer.byteLength(r.payload_json ?? "", "utf8"), 0);
    const incrementalMetaBytes =
      remoteLiveReleases.length === 0
        ? phaseChunks
            .filter(
              (c) =>
                c.phase === "batches" ||
                c.phase === "active_scope" ||
                c.phase === "hs_coverage" ||
                c.phase === "reconciliation_log" ||
                c.phase === "stage_observations",
            )
            .reduce((sum, c) => sum + c.byteLength, 0)
        : phaseChunks
            .filter((c) => c.phase === "hs_coverage")
            .reduce((sum, c) => sum + c.byteLength, 0) +
          Math.round(
            phaseChunks
              .filter((c) => c.phase === "batches" || c.phase === "reconciliation_log")
              .reduce((sum, c) => sum + c.byteLength, 0) * 0.15,
          );

    const estimatedDeltaBytes = Math.round(
      (missingPeriodSnapBytes + stagingPeakBytes + newCurrentSnapBytes + incrementalMetaBytes) * 1.15,
    );
    const remoteDatabaseBytes = Number(remote.databaseSizeBytes || 0);
    const estimatedRemoteBytesAfter = remoteDatabaseBytes + estimatedDeltaBytes;
    const maxRemoteBytes = Math.round(maxRemoteMb * 1024 * 1024);
    const overLimit = estimatedRemoteBytesAfter > maxRemoteBytes;

    if (overLimit && !allowOverLimit) {
      throw new Error(
        `PREFLIGHT_D1_SIZE_LIMIT_EXCEEDED: 远端 D1 预计同步后体积 ${(estimatedRemoteBytesAfter / 1024 / 1024).toFixed(2)} MB（当前 ${(remoteDatabaseBytes / 1024 / 1024).toFixed(2)} MB + 预计新增 ${(estimatedDeltaBytes / 1024 / 1024).toFixed(2)} MB）超过安全上限 ${maxRemoteMb} MB；请先单独清理历史旧快照或确认 Paid 套餐后传入 --max-remote-mb / --allow-over-limit`,
      );
    }

    // P1-5: 仅在受管子目录 .mdes-sync-chunks 中落盘分块，且只清理此前 plan.json 记录的受管分块，绝不碰用户目录内任何手写 SQL
    fs.mkdirSync(chunksDir, { recursive: true });
    cleanPreviouslyGeneratedManagedChunks(stagingDir, chunksDir);

    let totalSqlBytes = 0;
    let maxStatementBytesObserved = 0;
    const chunks = phaseChunks.map((chunk, idx) => {
      const seq = String(idx + 1).padStart(4, "0");
      const filename = `${seq}_${chunk.phase}.sql`;
      const filePath = path.join(chunksDir, filename);
      fs.writeFileSync(filePath, chunk.sqlText, "utf8");
      const sha256 = crypto.createHash("sha256").update(chunk.sqlText, "utf8").digest("hex");
      totalSqlBytes += chunk.byteLength;
      if (chunk.maxStatementBytes > maxStatementBytesObserved) {
        maxStatementBytesObserved = chunk.maxStatementBytes;
      }
      return {
        index: idx + 1,
        phase: chunk.phase,
        filename,
        filePath,
        statementCount: chunk.statementCount,
        byteLength: chunk.byteLength,
        maxStatementBytes: chunk.maxStatementBytes,
        sha256,
      };
    });

    preflight = {
      targetId,
      localMigrationCount: local.migrations.length,
      remoteMigrationCount: remoteMigSet.size,
      dictSha256: local.dictMeta.source_sha256,
      remoteDatabaseBytes,
      estimatedDeltaBytes,
      estimatedRemoteBytesAfter,
      maxRemoteBytes,
      sizeGuardOverridden: overLimit && allowOverLimit,
      existingRemoteReleaseCount: remoteLiveReleases.length,
      alreadySyncedRelease: primaryPlan.alreadyLiveRemote,
      rollbackApproved: isStaleReleaseReplay && allowRollback,
      skippedExistingCoverageRows,
      skippedExistingPeriodSnapshots,
      supersededGhostBatchCount: ghostRemoteBatchIds.length,
      prunedReleaseIds,
      rowCounts: {
        importBatches: local.importBatches.length,
        tradeImportBatches: local.tradeImportBatches.length,
        batchEvidences: local.batchEvidences.length,
        activeScopes: local.activeScopes.length,
        hsCoverage: hsCoverageSyncedRowCount,
        reconciliationLogs: local.reconciliationLogs.length,
        periodSnapshots: periodSnapshotsToSync.length,
        currentSnapshots: local.currentSnapshots.length,
        observations: local.observations.length,
      },
    };

    plan = {
      tool: TOOL_MARKER,
      targetId,
      dictVersion,
      releaseId: local.release.release_id,
      effectiveVersionSeq,
      planFingerprint,
      stagingDir,
      chunksDir,
      totalSqlBytes,
      maxStatementBytesObserved,
      preflight,
      chunks,
    };
    writeJsonAtomic(path.join(stagingDir, "plan.json"), plan);
    checkpoint = {
      tool: TOOL_MARKER,
      targetId,
      dictVersion,
      releaseId: local.release.release_id,
      planFingerprint,
      status: "in_progress",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedChunks: {},
      lastError: null,
    };
  }

  if (!applyRemote) {
    return {
      mode: "dry-run",
      applied: false,
      targetId,
      releaseId: local.release.release_id,
      effectiveVersionSeq,
      preflight,
      plan,
      execution: null,
    };
  }

  const cpPath = path.join(stagingDir, "checkpoint.json");
  let executedChunks = 0;
  let skippedChunks = 0;

  for (const chunk of plan.chunks) {
    if (checkpoint.completedChunks[chunk.filename] === chunk.sha256) {
      skippedChunks += 1;
      continue;
    }

    let attempt = 0;
    while (true) {
      try {
        await targetAdapter.executeSqlFile(chunk.filePath, chunk);
        break;
      } catch (err) {
        attempt += 1;
        checkpoint.lastError = {
          chunk: chunk.filename,
          phase: chunk.phase,
          message: err instanceof Error ? err.message : String(err),
          at: new Date().toISOString(),
        };
        checkpoint.updatedAt = new Date().toISOString();
        writeJsonAtomic(cpPath, checkpoint);
        if (attempt > maxRetries) {
          throw err;
        }
        if (retryDelayMs > 0) {
          await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
        }
      }
    }

    checkpoint.completedChunks[chunk.filename] = chunk.sha256;
    checkpoint.lastError = null;
    checkpoint.updatedAt = new Date().toISOString();
    writeJsonAtomic(cpPath, checkpoint);
    executedChunks += 1;
  }

  checkpoint.status = "completed";
  checkpoint.completedAt = new Date().toISOString();
  checkpoint.updatedAt = checkpoint.completedAt;
  writeJsonAtomic(cpPath, checkpoint);

  return {
    mode: "apply-remote",
    applied: true,
    targetId,
    releaseId: local.release.release_id,
    effectiveVersionSeq,
    preflight,
    plan,
    execution: {
      resumedFromCheckpoint: resumable !== null,
      executedChunks,
      skippedChunks,
      checkpointPath: cpPath,
      completedAt: checkpoint.completedAt,
    },
  };
}

export function verifyPostSyncD1Counts(postSyncD1, expected) {
  const c = postSyncD1?.counts;
  if (!c) {
    throw new Error("POST_SYNC_D1_VERIFY_FAILED: 远端 D1 行数回查为空");
  }
  const failures = [];
  if (Number(c.trade_fact) !== 0) failures.push(`trade_fact 应为 0，实为 ${c.trade_fact}`);
  if (Number(c.stage_table_leftover) !== 0) failures.push(`存在未清理的 _trade_sync_* 暂存表 (${c.stage_table_leftover})`);
  if (expected.currentSnapshots !== undefined && Number(c.trade_current_snapshot) !== expected.currentSnapshots) {
    failures.push(`trade_current_snapshot 期望 ${expected.currentSnapshots}，实为 ${c.trade_current_snapshot}`);
  }
  if (expected.observations !== undefined && Number(c.trade_observations) !== expected.observations) {
    failures.push(`trade_observations 期望 ${expected.observations}，实为 ${c.trade_observations}`);
  }
  if (expected.minPeriodSnapshots !== undefined && Number(c.trade_period_snapshot) < expected.minPeriodSnapshots) {
    failures.push(`trade_period_snapshot 期望 >= ${expected.minPeriodSnapshots}，实为 ${c.trade_period_snapshot}`);
  }
  if (expected.minReleases !== undefined && Number(c.trade_release) < expected.minReleases) {
    failures.push(`trade_release 期望 >= ${expected.minReleases}，实为 ${c.trade_release}`);
  }
  if (failures.length > 0) {
    throw new Error(`POST_SYNC_D1_VERIFY_FAILED: ${failures.join("；")}`);
  }
  return { ok: true, counts: c, databaseSizeBytes: postSyncD1.databaseSizeBytes };
}

export async function verifyRemoteTradeEndpoints({
  apiUrl = DEFAULT_API_URL,
  dictVersion = DEFAULT_DICT_VERSION,
  expectedReleaseId,
  expectedLatestSnapshotReleaseId = "",
  expectedYearSnapshotReleaseId = "",
  expectedLatestPeriod = "",
  expectedAvailablePeriodsCount = 0,
  expectedYear = "2024",
  expectedPeriodForHistorical = "",
  expectZeroMissing = true,
  timeoutMs = DEFAULT_HTTP_TIMEOUT_MS,
  fetchImpl = fetch,
}) {
  const base = apiUrl.replace(/\/+$/, "");
  // P2-2: 区分发布头 releaseId（/periods、历史 ?releaseId=）与最新月/年度当前快照各自的 releaseId（历史回补场景下二者可合法不同）
  const latestSnapRelId = expectedLatestSnapshotReleaseId || expectedReleaseId || "";
  const yearSnapRelId = expectedYearSnapshotReleaseId || expectedReleaseId || "";

  const getJson = async (pathname) => {
    const res =
      fetchImpl === fetch
        ? await fetchImpl(`${base}${pathname}`, { signal: AbortSignal.timeout(timeoutMs) })
        : await fetchImpl(`${base}${pathname}`);
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!res.ok) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: GET ${pathname} 返回 HTTP ${res.status} (${JSON.stringify(json)})`);
    }
    return json;
  };

  const health = await getJson("/api/health");
  if (!health?.ok || health?.db !== "ok") {
    throw new Error(`REMOTE_API_VERIFY_FAILED: /api/health 异常: ${JSON.stringify(health)}`);
  }

  const overviewLatest = await getJson(`/api/trade/overview?dictVersion=${encodeURIComponent(dictVersion)}`);
  if (overviewLatest?.status !== "published") {
    throw new Error(`REMOTE_API_VERIFY_FAILED: /api/trade/overview 状态非 published: ${JSON.stringify(overviewLatest?.status)}`);
  }
  if (latestSnapRelId && overviewLatest.releaseId !== latestSnapRelId) {
    throw new Error(
      `REMOTE_API_VERIFY_FAILED: /api/trade/overview 最新月快照 releaseId(${overviewLatest.releaseId}) 与期望(${latestSnapRelId})不一致`,
    );
  }
  if (expectedLatestPeriod && overviewLatest.period !== expectedLatestPeriod) {
    throw new Error(
      `REMOTE_API_VERIFY_FAILED: /api/trade/overview period(${overviewLatest.period}) 与期望(${expectedLatestPeriod})不一致`,
    );
  }
  const availCount = Array.isArray(overviewLatest.availablePeriods) ? overviewLatest.availablePeriods.length : 0;
  if (expectedAvailablePeriodsCount > 0 && availCount !== expectedAvailablePeriodsCount) {
    throw new Error(
      `REMOTE_API_VERIFY_FAILED: /api/trade/overview availablePeriods 数量(${availCount}) 与期望(${expectedAvailablePeriodsCount})不一致`,
    );
  }

  let overviewYear = null;
  if (expectedYear && Array.isArray(overviewLatest.availablePeriods) && overviewLatest.availablePeriods.includes(expectedYear)) {
    overviewYear = await getJson(
      `/api/trade/overview?dictVersion=${encodeURIComponent(dictVersion)}&period=${encodeURIComponent(expectedYear)}`,
    );
    if (overviewYear?.status !== "published" || overviewYear.period !== expectedYear) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: /api/trade/overview?period=${expectedYear} 校验失败`);
    }
    if (yearSnapRelId && overviewYear.releaseId !== yearSnapRelId) {
      throw new Error(
        `REMOTE_API_VERIFY_FAILED: /api/trade/overview?period=${expectedYear} releaseId(${overviewYear.releaseId}) 与期望(${yearSnapRelId})不一致`,
      );
    }
  }

  const histPeriod = expectedPeriodForHistorical || (overviewYear ? expectedYear : overviewLatest.period);
  let overviewHistorical = null;
  if (expectedReleaseId && histPeriod) {
    overviewHistorical = await getJson(
      `/api/trade/overview?dictVersion=${encodeURIComponent(dictVersion)}&period=${encodeURIComponent(histPeriod)}&releaseId=${encodeURIComponent(expectedReleaseId)}`,
    );
    if (overviewHistorical?.status !== "published" || overviewHistorical.releaseId !== expectedReleaseId) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: 历史版本快照查询 ?period=${histPeriod}&releaseId=${expectedReleaseId} 失败`);
    }
  }

  const periods = await getJson(`/api/trade/periods?dictVersion=${encodeURIComponent(dictVersion)}`);
  if (expectedReleaseId && periods?.releaseId !== expectedReleaseId) {
    throw new Error(
      `REMOTE_API_VERIFY_FAILED: /api/trade/periods releaseId(${periods?.releaseId}) 与期望(${expectedReleaseId})不一致`,
    );
  }

  const batches = await getJson(`/api/trade/batches?dictVersion=${encodeURIComponent(dictVersion)}`);
  if (!Array.isArray(batches?.items) || batches.items.length === 0) {
    throw new Error("REMOTE_API_VERIFY_FAILED: /api/trade/batches 返回为空");
  }

  let coverage = null;
  if (expectedYear) {
    coverage = await getJson(
      `/api/trade/coverage?dictVersion=${encodeURIComponent(dictVersion)}&year=${encodeURIComponent(expectedYear)}`,
    );
    if (coverage?.dictVersion !== dictVersion || !coverage?.summary) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: /api/trade/coverage?year=${expectedYear} 响应异常`);
    }
    if (expectZeroMissing && Number(coverage.summary.missing) !== 0) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: /api/trade/coverage?year=${expectedYear} 存在缺采格 missing=${coverage.summary.missing}`);
    }
    if (Number(coverage.summary.publishedMonths || 0) <= 0) {
      throw new Error(`REMOTE_API_VERIFY_FAILED: /api/trade/coverage?year=${expectedYear} 已发布月数为 0`);
    }
  }

  // P0-1 / P2-2: V2 STAT-TRD-OVERALL-ANNUAL 适配自 is_latest_month=1 快照，版本号绑定 latestSnapRelId 短号
  const statistics = await getJson("/api/statistics?v3_seq=38&limit=50");
  const statItems = Array.isArray(statistics?.items) ? statistics.items : [];
  const overallAnnual = statItems.find((it) => it?.statistic_id === "STAT-TRD-OVERALL-ANNUAL") ?? null;
  const shortLatestRel = latestSnapRelId ? latestSnapRelId.slice(0, 8) : "";
  const matchedTradeItems = statItems.filter(
    (it) =>
      typeof it?.statistic_id === "string" &&
      it.statistic_id.startsWith("STAT-TRD-") &&
      (!shortLatestRel || (typeof it?.latest_version === "string" && it.latest_version.includes(`.${shortLatestRel}.`))),
  );
  if (!overallAnnual) {
    throw new Error("REMOTE_API_VERIFY_FAILED: V2 /api/statistics?v3_seq=38 未找到真实适配成果 STAT-TRD-OVERALL-ANNUAL");
  }
  if (
    shortLatestRel &&
    (typeof overallAnnual.latest_version !== "string" || !overallAnnual.latest_version.includes(`.${shortLatestRel}.`))
  ) {
    throw new Error(
      `REMOTE_API_VERIFY_FAILED: V2 STAT-TRD-OVERALL-ANNUAL latest_version(${overallAnnual.latest_version}) 未绑定最新月快照短号(.${shortLatestRel}.)`,
    );
  }

  const observations = await getJson("/api/observations?indicator_id=TRD-001&limit=5");
  if (!Array.isArray(observations?.items) || observations.items.length === 0 || Number(observations?.total ?? 0) <= 0) {
    throw new Error("REMOTE_API_VERIFY_FAILED: /api/observations?indicator_id=TRD-001 返回为空");
  }

  return {
    ok: true,
    apiUrl: base,
    checks: {
      health,
      overviewLatest: {
        period: overviewLatest.period,
        releaseId: overviewLatest.releaseId,
        availablePeriodsCount: availCount,
        totals: overviewLatest.totals,
      },
      overviewYear: overviewYear
        ? { period: overviewYear.period, releaseId: overviewYear.releaseId, totals: overviewYear.totals }
        : null,
      overviewHistorical: overviewHistorical
        ? { period: overviewHistorical.period, releaseId: overviewHistorical.releaseId }
        : null,
      periods: {
        releaseId: periods.releaseId,
        publishedMonthsCount: Array.isArray(periods.publishedMonths) ? periods.publishedMonths.length : 0,
        availablePeriodsCount: Array.isArray(periods.availablePeriods) ? periods.availablePeriods.length : 0,
      },
      batches: {
        returnedCount: batches.items.length,
      },
      coverage: coverage ? coverage.summary : null,
      statisticsV2: {
        totalReturned: statItems.length,
        matchedTradeCount: matchedTradeItems.length,
        overallAnnualVersion: overallAnnual.latest_version,
      },
      observations: {
        sampleCount: observations.items.length,
        total: observations.total,
      },
    },
  };
}

function resolveWranglerBin() {
  const require = createRequire(import.meta.url);
  return path.resolve(path.dirname(require.resolve("wrangler/package.json")), "bin/wrangler.js");
}

function resolveDatabaseIdFromWranglerToml(apiRoot, databaseName) {
  const tomlPath = path.join(apiRoot, "wrangler.toml");
  if (!fs.existsSync(tomlPath)) return "";
  try {
    const text = fs.readFileSync(tomlPath, "utf8");
    const blocks = text.split(/\[\[(?:env\.[^.\]]+\.)?d1_databases\]\]/);
    for (const blk of blocks.slice(1)) {
      const nameMatch = /database_name\s*=\s*"([^"]+)"/.exec(blk);
      const idMatch = /database_id\s*=\s*"([^"]+)"/.exec(blk);
      if (nameMatch && nameMatch[1] === databaseName && idMatch) {
        return idMatch[1];
      }
    }
  } catch {
    // ignore parse failures
  }
  return "";
}

function runWranglerD1Args(args, { apiRoot = API_ROOT, timeoutMs = DEFAULT_WRANGLER_TIMEOUT_MS } = {}) {
  const wranglerBin = resolveWranglerBin();
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [wranglerBin, ...args], {
      cwd: apiRoot,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill();
      reject(new Error(`wrangler ${args.join(" ")} 超时 (${timeoutMs} ms)`));
    }, timeoutMs);

    proc.stdout?.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    proc.stderr?.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) return;
      if (code !== 0) {
        reject(new Error(`wrangler ${args.join(" ")} 失败 (exit=${code}): ${(stderr || stdout).slice(-2500)}`));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

export function parseWranglerJsonPayload(stdout) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) {
    throw new Error("wrangler JSON 输出为空");
  }
  try {
    const direct = JSON.parse(trimmed);
    if (Array.isArray(direct)) return direct;
  } catch {
    // fallback: skip leading warning/banner lines (e.g. [WARN] ...)
  }
  const lines = trimmed.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trimStart().startsWith("[")) continue;
    const candidate = lines.slice(i).join("\n").trim();
    const end = candidate.lastIndexOf("]");
    if (end === -1) continue;
    try {
      const parsed = JSON.parse(candidate.slice(0, end + 1));
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "object" && parsed[0] !== null) {
        return parsed;
      }
    } catch {
      // keep scanning next '[' line
    }
  }
  throw new Error(`无法解析 wrangler JSON 输出: ${trimmed.slice(0, 500)}`);
}

export function createWranglerRemoteTarget({ databaseName = DEFAULT_DATABASE_NAME, apiRoot = API_ROOT, onProgress } = {}) {
  const dbId = resolveDatabaseIdFromWranglerToml(apiRoot, databaseName);
  const targetId = `wrangler-d1:${databaseName}:${dbId || "custom"}`;

  const execJsonQuery = async (sql, retries = 2) => {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const { stdout } = await runWranglerD1Args(
          ["d1", "execute", databaseName, "--remote", "--json", "--command", sql],
          { apiRoot },
        );
        const parsed = parseWranglerJsonPayload(stdout);
        const first = parsed[0];
        if (!first || first.success !== true) {
          throw new Error(`远端 D1 查询失败: ${JSON.stringify(parsed)}`);
        }
        return first;
      } catch (err) {
        lastErr = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        }
      }
    }
    throw lastErr;
  };

  return {
    targetId,
    async getRemoteState(dictVersion = DEFAULT_DICT_VERSION) {
      const tblRes = await execJsonQuery("SELECT name FROM sqlite_master WHERE type='table';");
      const tables = new Set((tblRes.results || []).map((r) => String(r.name)));
      const databaseSizeBytes = Number(tblRes.meta?.size_after || 0);

      const migrationNames = tables.has("d1_migrations")
        ? ((await execJsonQuery("SELECT name FROM d1_migrations ORDER BY id ASC;")).results || []).map((r) => String(r.name))
        : [];

      const dictMeta = tables.has("trade_dict_meta")
        ? ((
            await execJsonQuery(
              `SELECT dict_version, source_sha256, hs8_count, hs6_count, category_count FROM trade_dict_meta WHERE dict_version = ${sqlLiteral(dictVersion)};`,
            )
          ).results || [])[0] ?? null
        : null;

      const existingIndicatorIds = tables.has("indicator")
        ? new Set(((await execJsonQuery("SELECT id FROM indicator;")).results || []).map((r) => String(r.id)))
        : new Set();

      const existingReleases = tables.has("trade_release")
        ? (
            await execJsonQuery(
              `SELECT release_id, version_seq, created_at FROM trade_release WHERE dict_version = ${sqlLiteral(dictVersion)} ORDER BY COALESCE(version_seq, 0) DESC, created_at DESC;`,
            )
          ).results || []
        : [];
      const maxVersionSeq = existingReleases.reduce((m, r) => Math.max(m, Number(r.version_seq || 0)), 0);

      const remotePeriodSnapshotKeys = new Set();
      if (tables.has("trade_period_snapshot")) {
        const res = await execJsonQuery(
          `SELECT release_id, period FROM trade_period_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)};`,
        );
        for (const r of res.results || []) {
          remotePeriodSnapshotKeys.add(`${r.release_id}|${r.period}`);
        }
      }

      const remoteCurrentPeriods = new Set();
      if (tables.has("trade_current_snapshot")) {
        const res = await execJsonQuery(
          `SELECT period FROM trade_current_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)};`,
        );
        for (const r of res.results || []) {
          remoteCurrentPeriods.add(String(r.period));
        }
      }

      const remoteCoverageCountByBatch = new Map();
      if (tables.has("trade_hs_coverage")) {
        const res = await execJsonQuery(
          `SELECT batch_id, COUNT(*) AS cnt FROM trade_hs_coverage WHERE dict_version = ${sqlLiteral(dictVersion)} GROUP BY batch_id;`,
        );
        for (const r of res.results || []) {
          remoteCoverageCountByBatch.set(String(r.batch_id), Number(r.cnt || 0));
        }
      }

      const remoteActiveBatchIds = tables.has("trade_import_batch")
        ? (
            (
              await execJsonQuery(
                `SELECT batch_id FROM trade_import_batch WHERE dict_version = ${sqlLiteral(dictVersion)} AND superseded_by IS NULL;`,
              )
            ).results || []
          ).map((r) => String(r.batch_id))
        : [];

      const remoteActiveScopeKeys = tables.has("trade_active_scope")
        ? (
            (
              await execJsonQuery(
                `SELECT scope_key FROM trade_active_scope WHERE dict_version = ${sqlLiteral(dictVersion)};`,
              )
            ).results || []
          ).map((r) => String(r.scope_key))
        : [];

      return {
        targetId,
        migrationNames,
        dictMeta,
        existingIndicatorIds,
        existingReleases,
        remotePeriodSnapshotKeys,
        remoteCurrentPeriods,
        remoteCoverageCountByBatch,
        remoteActiveBatchIds,
        remoteActiveScopeKeys,
        maxVersionSeq,
        databaseSizeBytes,
      };
    },

    async executeSqlFile(filePath, chunk) {
      if (typeof onProgress === "function" && chunk) {
        onProgress(chunk);
      }
      await runWranglerD1Args(
        ["d1", "execute", databaseName, "--remote", "--yes", "--file", filePath],
        { apiRoot },
      );
    },

    async getPostSyncCounts(dictVersion = DEFAULT_DICT_VERSION) {
      const likePattern = `${escapeSqlLikePattern(`trade_snapshot:${dictVersion}:`)}%`;
      const countsRes = await execJsonQuery(
        `SELECT
           (SELECT COUNT(*) FROM trade_fact) AS trade_fact,
           (SELECT COUNT(*) FROM import_batch) AS import_batch,
           (SELECT COUNT(*) FROM trade_import_batch WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_import_batch,
           (SELECT COUNT(*) FROM trade_active_scope WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_active_scope,
           (SELECT COUNT(*) FROM trade_hs_coverage WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_hs_coverage,
           (SELECT COUNT(*) FROM trade_reconciliation_log WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_reconciliation_log,
           (SELECT COUNT(*) FROM trade_release WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_release,
           (SELECT COUNT(*) FROM trade_period_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_period_snapshot,
           (SELECT COUNT(*) FROM trade_current_snapshot WHERE dict_version = ${sqlLiteral(dictVersion)}) AS trade_current_snapshot,
           (SELECT COUNT(*) FROM observation WHERE object_ref LIKE ${sqlLiteral(likePattern)} ESCAPE '\\') AS trade_observations,
           (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE '_trade\\_sync\\_%' ESCAPE '\\') AS stage_table_leftover;`,
      );
      return {
        counts: (countsRes.results || [])[0] ?? null,
        databaseSizeBytes: Number(countsRes.meta?.size_after || 0),
      };
    },
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`用法: node scripts/sync-trade-release-to-d1.mjs [选项]
默认以 --dry-run 模式做预检与分块 SQL 导出，不写入远端 D1；显式传入 --apply-remote 才实际执行推送。

选项:
  --apply-remote               实际推送分块 SQL 到远端 Cloudflare D1（默认为 dry-run）
  --database <name>            目标 D1 数据库名称（默认: ${DEFAULT_DATABASE_NAME}）
  --dict-version <ver>         字典版本（默认: ${DEFAULT_DICT_VERSION}）
  --release-id <uuid>          指定同步的本地 releaseId（默认取最新）
  --persist-dir <dir>          本地 Wrangler 持久目录（默认: apps/api/.wrangler/state）
  --local-db <sqlite>          显式指定本地 D1 SQLite 文件路径
  --staging-dir <dir>          分块 SQL 与 checkpoint 存放目录
  --max-remote-mb <mb>         远端库安全容量红线 MB（默认: ${DEFAULT_MAX_REMOTE_MB}，低于免费 500MB）
  --allow-over-limit           显式放行超过安全容量红线（仅限 Paid 套餐）
  --allow-rollback             显式允许重放旧于远端现行版本的 release 并同步提升其 version_seq
  --prune-old-releases <keepN> 同步完成后清理超出最新 keepN 版的历史 trade_period_snapshot
  --no-resume                  忽略未完成 checkpoint 重新生成计划
  --full-metadata              不跳过远端已存在的 trade_hs_coverage 批次与历史快照
  --api-url <url>              同步后自动验收的线上 API 地址（默认: ${DEFAULT_API_URL}）
  --skip-api-verify            跳过同步后的线上 HTTP API 自动验收`);
    return;
  }

  const localDbPath = opts.localDbPath || findLocalD1SqlitePath(opts.persistDir);
  console.error(`[sync-d1] 本地 D1 源库: ${localDbPath}`);
  console.error(`[sync-d1] 运行模式: ${opts.applyRemote ? "APPLY-REMOTE（将写入远端 D1）" : "DRY-RUN（仅预检，不写入远端）"}`);

  let totalChunksForLog = 0;
  const target = createWranglerRemoteTarget({
    databaseName: opts.databaseName,
    apiRoot: API_ROOT,
    onProgress: (chunk) => {
      const mb = (chunk.byteLength / 1024 / 1024).toFixed(2);
      console.error(
        `[sync-d1] 执行分块 ${chunk.index}/${totalChunksForLog || "?"} ${chunk.filename} (${chunk.statementCount} stmts, ${mb} MB)...`,
      );
    },
  });

  const originalExec = target.executeSqlFile;
  let capturedPlanLen = 0;
  target.executeSqlFile = async (filePath, chunk) => {
    if (!capturedPlanLen) {
      const planFile = path.join(path.dirname(path.dirname(filePath)), "plan.json");
      if (fs.existsSync(planFile)) {
        try {
          capturedPlanLen = JSON.parse(fs.readFileSync(planFile, "utf8")).chunks?.length ?? 0;
          totalChunksForLog = capturedPlanLen;
        } catch {
          // ignore
        }
      }
    }
    return originalExec(filePath, chunk);
  };

  const result = await syncTradeReleaseToD1(
    {
      localDbPath,
      dictVersion: opts.dictVersion,
      releaseId: opts.releaseId,
      stagingDir: opts.stagingDir || undefined,
      applyRemote: opts.applyRemote,
      maxRemoteMb: opts.maxRemoteMb,
      allowOverLimit: opts.allowOverLimit,
      allowRollback: opts.allowRollback,
      maxChunkBytes: opts.maxChunkBytes,
      maxStatementBytes: opts.maxStatementBytes,
      maxRetries: opts.maxRetries,
      pruneOldReleases: opts.pruneOldReleases,
      noResume: opts.noResume,
      fullMetadata: opts.fullMetadata,
    },
    target,
  );

  let postSyncD1 = null;
  let postSyncApi = null;
  if (result.applied) {
    console.error("[sync-d1] 分块全部执行完毕，开始回查远端 D1 行数与体积...");
    const localCheck = readLocalReleaseSnapshot(localDbPath, {
      dictVersion: opts.dictVersion,
      releaseId: result.releaseId,
    });
    const rawD1 = await target.getPostSyncCounts(opts.dictVersion);
    postSyncD1 = verifyPostSyncD1Counts(rawD1, {
      currentSnapshots: localCheck.currentSnapshots.length,
      observations: localCheck.observations.length,
      minPeriodSnapshots: localCheck.periodSnapshots.filter((s) => String(s.release_id) === String(result.releaseId)).length,
      minReleases: 1,
    });

    if (!opts.skipApiVerify) {
      console.error(`[sync-d1] 开始自动验收线上只读 API (${opts.apiUrl})...`);
      const latestSnap = localCheck.currentSnapshots.find((s) => Number(s.is_latest_month) === 1);
      const availPeriods = JSON.parse(localCheck.release.available_periods_json);
      const primaryPeriodSnaps = localCheck.periodSnapshots
        .filter((s) => String(s.release_id) === String(result.releaseId))
        .map((s) => String(s.period));
      const fullYears = availPeriods.filter((p) => /^\d{4}$/.test(String(p))).sort();
      const chosenYear = fullYears.includes("2024") ? "2024" : fullYears[fullYears.length - 1] || "";
      const yearSnap = chosenYear ? localCheck.currentSnapshots.find((s) => String(s.period) === chosenYear) : null;
      const histPeriod = primaryPeriodSnaps.includes(chosenYear)
        ? chosenYear
        : primaryPeriodSnaps[primaryPeriodSnaps.length - 1] || "";

      postSyncApi = await verifyRemoteTradeEndpoints({
        apiUrl: opts.apiUrl,
        dictVersion: opts.dictVersion,
        expectedReleaseId: result.releaseId,
        expectedLatestSnapshotReleaseId: latestSnap ? String(latestSnap.release_id) : result.releaseId,
        expectedYearSnapshotReleaseId: yearSnap ? String(yearSnap.release_id) : result.releaseId,
        expectedLatestPeriod: latestSnap ? String(latestSnap.period) : "",
        expectedAvailablePeriodsCount: Array.isArray(availPeriods) ? availPeriods.length : 0,
        expectedYear: chosenYear,
        expectedPeriodForHistorical: histPeriod,
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: result.mode,
        applied: result.applied,
        targetId: result.targetId,
        databaseName: opts.databaseName,
        dictVersion: opts.dictVersion,
        releaseId: result.releaseId,
        effectiveVersionSeq: result.effectiveVersionSeq,
        preflight: result.preflight,
        planSummary: {
          stagingDir: result.plan.stagingDir,
          chunksDir: result.plan.chunksDir,
          chunkCount: result.plan.chunks.length,
          totalSqlBytes: result.plan.totalSqlBytes,
          maxStatementBytesObserved: result.plan.maxStatementBytesObserved,
          phases: result.plan.chunks.reduce((acc, c) => {
            acc[c.phase] = (acc[c.phase] || 0) + 1;
            return acc;
          }, {}),
        },
        execution: result.execution,
        postSyncD1,
        postSyncApi,
      },
      null,
      2,
    ),
  );
}

const isDirectRun =
  typeof process.argv[1] === "string" && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.stack || err.message : String(err));
    process.exit(1);
  });
}
