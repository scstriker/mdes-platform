import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { seedStatements } from "../src/seed";

function createSqliteD1Adapter(db: DatabaseSync): D1Database {
  const makeStmt = (sql: string, params: unknown[] = []) => {
    const runPrepared = () => {
      const stmt = db.prepare(sql);
      const isRead = /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)/i.test(sql);
      if (isRead) {
        const results = stmt.all(...(params as never[]));
        return { results, success: true, meta: {} };
      }
      const info = stmt.run(...(params as never[]));
      return { results: [], success: true, meta: { changes: Number(info.changes ?? 0), last_row_id: Number(info.lastInsertRowid ?? 0) } };
    };
    const obj = {
      bind: (...args: unknown[]) => makeStmt(sql, args),
      first: async <T = Record<string, unknown>>(col?: string): Promise<T | null> => {
        const row = db.prepare(sql).get(...(params as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col ? row[col] : row) as T;
      },
      all: async <T = Record<string, unknown>>() => runPrepared() as { results: T[]; success: boolean; meta: Record<string, unknown> },
      run: async () => runPrepared(),
      _execSync: runPrepared,
    };
    return obj;
  };
  return {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<{ _execSync: () => unknown }>) => {
      db.exec("BEGIN;");
      try {
        const res = stmts.map((s) => s._execSync());
        db.exec("COMMIT;");
        return res;
      } catch (err) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          // ignore
        }
        throw err;
      }
    },
    exec: async (sql: string) => {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
  } as unknown as D1Database;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(here, "..");
const SYNC_SCRIPT_HREF = pathToFileURL(path.resolve(here, "../../../scripts/sync-trade-release-to-d1.mjs")).href;

const DICT_VERSION = "202601";
const MIGRATION_FILES = fs
  .readdirSync(path.join(API_ROOT, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function initFreshD1Sqlite(dbPath: string, { migrationCount = MIGRATION_FILES.length } = {}): DatabaseSync {
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS d1_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    );
  `);

  const migDir = path.join(API_ROOT, "migrations");
  db.exec("BEGIN;");
  try {
    for (const file of MIGRATION_FILES.slice(0, migrationCount)) {
      const text = fs.readFileSync(path.join(migDir, file), "utf8");
      db.exec(text);
      db.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)").run(file);
    }
    for (const stmt of seedStatements()) {
      db.exec(stmt);
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return db;
}

function buildOversizedPayloadJson(period: string, releaseId: string, padBytes = 140_000): string {
  const filler = "医疗器械出口结构样本数据_".repeat(Math.ceil(padBytes / 33));
  return JSON.stringify({
    status: "published",
    dictVersion: DICT_VERSION,
    period,
    releaseId,
    availablePeriods: [period],
    source: { label: "中华人民共和国海关总署", note: filler },
    totals: { importUsd: 1000, exportUsd: 2000, totalUsd: 3000, balanceUsd: 1000 },
  });
}

function buildOversizedSourceBatchesJson(batchId: string, count = 3600): string {
  const ids = [batchId];
  for (let i = 1; i < count; i++) {
    ids.push(`batch-${String(i).padStart(6, "0")}-0000-0000-0000-000000000000`);
  }
  return JSON.stringify(ids);
}

function seedSampleLocalTradeRelease(
  db: DatabaseSync,
  {
    releaseId = "rel-001",
    versionSeq = 1,
    period = "2024",
    month = "2024-01",
    batchId = "batch-2024-01-imp-prod",
    oversized = true,
  } = {},
) {
  const createdAt = "2026-11-30T00:00:00.000Z";
  db.prepare(
    `INSERT OR REPLACE INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at)
     VALUES (?, ?, 'done', 10, 0, '[]', ?)`,
  ).run(batchId, `${batchId}.raw.csv`, createdAt);

  db.prepare(
    `INSERT OR REPLACE INTO trade_import_batch (
       batch_id, dict_version, month, flow, currency, grouping, scope_key,
       hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json,
       filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at
     ) VALUES (?, ?, ?, 'import', 'USD', 'product', ?, '["90181100"]', '[]', '["90181100"]', '[]', '[]', ?, ?, '[]', 1, 'published', NULL, ?)`,
  ).run(batchId, DICT_VERSION, month, `${DICT_VERSION}|${month}|import|product|90181100`, `${batchId}.raw.csv`, "a".repeat(64), createdAt);

  db.prepare(
    `INSERT OR REPLACE INTO trade_hs_coverage (batch_id, dict_version, month, flow, grouping, hs8, status, evidence_sha256)
     VALUES (?, ?, ?, 'import', 'product', '90181100', 'received', NULL)`,
  ).run(batchId, DICT_VERSION, month);

  db.prepare(
    `INSERT OR REPLACE INTO trade_fact (batch_id, dict_version, month, flow, grouping, hs8, item_name, group_code, group_name, usd_scaled, usd_raw, qty1, unit1, qty2, unit2)
     VALUES (?, ?, ?, 'import', 'product', '90181100', '心电图记录仪', 'ALL', '全国', 100000, '1000', 10, '台', NULL, NULL)`,
  ).run(batchId, DICT_VERSION, month);

  db.prepare(
    `INSERT OR REPLACE INTO trade_active_scope (scope_key, dict_version, month, flow, grouping, batch_id, release_id, updated_at)
     VALUES (?, ?, ?, 'import', 'product', ?, ?, ?)`,
  ).run(`${DICT_VERSION}|${month}|import|product|90181100`, DICT_VERSION, month, batchId, releaseId, createdAt);

  db.prepare(
    `INSERT OR REPLACE INTO trade_reconciliation_log (dict_version, month, flow, hs8, grouping, product_usd_scaled, group_usd_scaled, diff_usd_scaled, status, checked_at)
     VALUES (?, ?, 'import', '90181100', 'partner', 100000, 100000, 0, 'pass', ?)`,
  ).run(DICT_VERSION, month, createdAt);

  const monthsJson = JSON.stringify([month]);
  const availJson = JSON.stringify([month, period]);
  db.prepare(
    `INSERT OR REPLACE INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?)`,
  ).run(releaseId, DICT_VERSION, versionSeq, monthsJson, availJson, createdAt);

  const payload = oversized
    ? buildOversizedPayloadJson(period, releaseId, 140_000)
    : buildOversizedPayloadJson(period, releaseId, 200);
  const sourceBatches = oversized ? buildOversizedSourceBatchesJson(batchId, 3600) : JSON.stringify([batchId]);

  for (const p of [month, period]) {
    const pPayload = p === period ? payload : buildOversizedPayloadJson(p, releaseId, 400);
    const pSrcBatches = p === period ? sourceBatches : JSON.stringify([batchId]);
    db.prepare(
      `INSERT OR REPLACE INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(`snap-${releaseId}-${p}`, DICT_VERSION, p, releaseId, pSrcBatches, pPayload, createdAt);

    db.prepare(
      `INSERT OR REPLACE INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(DICT_VERSION, p, p === month ? 1 : 0, releaseId, availJson, pPayload, createdAt);

    db.prepare(
      `INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type, forecast_as_of, revision_id)
       VALUES ('TRD-001', ?, 'CN', '{"dictVersion":"202601","flow":"import"}', 1000, NULL, 'USD', ?, ?, ?, 'actual', NULL, NULL)`,
    ).run(p, batchId, `trade_snapshot:${DICT_VERSION}:${p}`, createdAt);
  }

  return { payload, sourceBatches, releaseId, batchId, month, period };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("sync-trade-release-to-d1 (TDD)", () => {
  it("Slice 1: 默认 dry-run 生成完整分块计划、不修改目标库，且每条 SQL 语句严格 <= 85KB（含 >120KB 大快照）", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s1-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");
    const stagingDir = path.join(tmp, "staging");

    const localDb = initFreshD1Sqlite(localDbPath);
    const seeded = seedSampleLocalTradeRelease(localDb, { oversized: true });
    localDb.close();

    const targetDb = initFreshD1Sqlite(targetDbPath);
    targetDb.close();

    const target = mod.createSqliteTarget(targetDbPath);
    const result = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir,
        dictVersion: DICT_VERSION,
        applyRemote: false,
      },
      target,
    );

    expect(result.mode).toBe("dry-run");
    expect(result.applied).toBe(false);
    expect(result.releaseId).toBe(seeded.releaseId);
    expect(result.effectiveVersionSeq).toBe(1);
    expect(result.plan.chunks.length).toBeGreaterThanOrEqual(2);
    // atomic_cutover 必须唯一且位于最后一个数据分块（清理临时表前）
    const cutoverIndex = result.plan.chunks.findIndex((c: { phase: string }) => c.phase === "atomic_cutover");
    expect(cutoverIndex).toBeGreaterThan(0);
    expect(result.plan.chunks.filter((c: { phase: string }) => c.phase === "atomic_cutover").length).toBe(1);
    expect(result.plan.chunks[result.plan.chunks.length - 1].phase).toBe("cleanup_stage_table");
    expect(result.plan.maxStatementBytesObserved).toBeLessThanOrEqual(85_000);

    // 验证所有落盘 SQL 文件存在，且每一条 SQL 语句字节数严格 <= 85,000（远低于 Cloudflare D1 的 100KB 上限）
    for (const chunk of result.plan.chunks) {
      const sqlText = fs.readFileSync(chunk.filePath, "utf8");
      const statements = mod.splitSqlStatementsForCheck(sqlText);
      expect(statements.length).toBeGreaterThan(0);
      for (const stmt of statements) {
        expect(Buffer.byteLength(stmt, "utf8")).toBeLessThanOrEqual(85_000);
      }
    }

    // dry-run 绝不修改目标库
    const checkDb = new DatabaseSync(targetDbPath, { readOnly: true });
    const releaseCnt = (checkDb.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() as { cnt: number }).cnt;
    const snapCnt = (checkDb.prepare("SELECT COUNT(*) AS cnt FROM trade_current_snapshot").get() as { cnt: number }).cnt;
    checkDb.close();
    expect(releaseCnt).toBe(0);
    expect(snapCnt).toBe(0);
  });

  it("Slice 2: 预检护栏拦截迁移版本落后、字典 SHA-256 不一致以及超出 500MB 红线阈值", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s2-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const localDb = initFreshD1Sqlite(localDbPath);
    seedSampleLocalTradeRelease(localDb, { oversized: false });
    localDb.close();

    // 2a. 目标库缺少最新迁移（仅 9 项）
    const behindDbPath = path.join(tmp, "behind.sqlite");
    const behindDb = initFreshD1Sqlite(behindDbPath, { migrationCount: MIGRATION_FILES.length - 1 });
    behindDb.close();
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: path.join(tmp, "st-behind"), dictVersion: DICT_VERSION, applyRemote: false },
        mod.createSqliteTarget(behindDbPath),
      ),
    ).rejects.toThrow(/PREFLIGHT_MIGRATION_MISMATCH/);

    // 2b. 目标库字典 SHA-256 不一致
    const badDictDbPath = path.join(tmp, "bad-dict.sqlite");
    const badDictDb = initFreshD1Sqlite(badDictDbPath);
    badDictDb
      .prepare("UPDATE trade_dict_meta SET source_sha256 = ? WHERE dict_version = ?")
      .run("f".repeat(64), DICT_VERSION);
    badDictDb.close();
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: path.join(tmp, "st-dict"), dictVersion: DICT_VERSION, applyRemote: false },
        mod.createSqliteTarget(badDictDbPath),
      ),
    ).rejects.toThrow(/PREFLIGHT_DICT_MISMATCH/);

    // 2c. 远端库预估增量触及 maxRemoteMb 红线时拒绝，显式 allowOverLimit=true 才放行
    const fullTargetPath = path.join(tmp, "full-target.sqlite");
    const fullTargetDb = initFreshD1Sqlite(fullTargetPath);
    fullTargetDb.close();
    const baseTarget = mod.createSqliteTarget(fullTargetPath);
    const nearFullTarget = {
      ...baseTarget,
      async getRemoteState(dv: string) {
        const st = await baseTarget.getRemoteState(dv);
        return { ...st, databaseSizeBytes: 419 * 1024 * 1024 };
      },
    };
    await expect(
      mod.syncTradeReleaseToD1(
        {
          localDbPath,
          stagingDir: path.join(tmp, "st-limit"),
          dictVersion: DICT_VERSION,
          applyRemote: false,
          maxRemoteMb: 418,
        },
        nearFullTarget,
      ),
    ).rejects.toThrow(/PREFLIGHT_D1_SIZE_LIMIT_EXCEEDED/);

    const overridden = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir: path.join(tmp, "st-limit-ok"),
        dictVersion: DICT_VERSION,
        applyRemote: false,
        maxRemoteMb: 418,
        allowOverLimit: true,
      },
      nearFullTarget,
    );
    expect(overridden.preflight.sizeGuardOverridden).toBe(true);
    expect(overridden.preflight.estimatedRemoteBytesAfter).toBeGreaterThan(419 * 1024 * 1024);
  });

  it("Slice 3: apply-remote 端到端写入目标库（保留非贸易 observation、不同步 trade_fact、>140KB 快照字节级一致且清理临时表）", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s3-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");
    const stagingDir = path.join(tmp, "staging");

    const localDb = initFreshD1Sqlite(localDbPath);
    // 放入含单引号与中文的复杂字符验证 SQL 转义不丢字节
    const seeded = seedSampleLocalTradeRelease(localDb, { oversized: true });
    localDb
      .prepare("INSERT INTO trade_batch_evidence (id, batch_id, filename, sha256, byte_length, covered_hs8_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("ev-001", seeded.batchId, "empty'quote.png", "b".repeat(64), 1234, '["90181100"]', "2026-11-30T00:00:00.000Z");
    localDb.close();

    // 目标库预先有一条非贸易观测值，确保同步绝不误删它
    const targetDb = initFreshD1Sqlite(targetDbPath);
    try {
      const nonTradeInd = (
        targetDb.prepare("SELECT id FROM indicator WHERE id NOT LIKE 'TRD-%' ORDER BY id ASC LIMIT 1").get() as {
          id: string;
        }
      ).id;
      targetDb
        .prepare(
          `INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type)
           VALUES (?, '2024', 'CN', '{}', 999, NULL, '件', NULL, 'manual_reg:2024', '2026-11-01T00:00:00.000Z', 'actual')`,
        )
        .run(nonTradeInd);
    } finally {
      targetDb.close();
    }

    const target = mod.createSqliteTarget(targetDbPath);
    const res = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir,
        dictVersion: DICT_VERSION,
        applyRemote: true,
      },
      target,
    );

    expect(res.mode).toBe("apply-remote");
    expect(res.applied).toBe(true);
    expect(res.execution.executedChunks).toBe(res.plan.chunks.length);
    expect(res.execution.skippedChunks).toBe(0);

    // 直接核对目标库完整状态
    const verifyDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      const countOf = (tbl: string) =>
        (verifyDb.prepare(`SELECT COUNT(*) AS cnt FROM ${tbl}`).get() as { cnt: number }).cnt;
      expect(countOf("trade_fact")).toBe(0); // 绝不同步 trade_fact
      expect(countOf("import_batch")).toBe(1);
      expect(countOf("trade_import_batch")).toBe(1);
      expect(countOf("trade_batch_evidence")).toBe(1);
      expect(countOf("trade_active_scope")).toBe(1);
      expect(countOf("trade_hs_coverage")).toBe(1);
      expect(countOf("trade_reconciliation_log")).toBe(1);
      expect(countOf("trade_release")).toBe(1);
      expect(countOf("trade_period_snapshot")).toBe(2);
      expect(countOf("trade_current_snapshot")).toBe(2);

      // 临时表必须已清理
      const stageExists = verifyDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
        .get(mod.STAGE_TABLE);
      expect(stageExists).toBeUndefined();

      // 非贸易 observation 完好无损 + 贸易派生 observation 2 条齐备
      const nonTrade = verifyDb
        .prepare("SELECT value_num FROM observation WHERE object_ref = 'manual_reg:2024'")
        .get() as { value_num: number };
      expect(nonTrade?.value_num).toBe(999);
      const tradeObsCount = (
        verifyDb
          .prepare("SELECT COUNT(*) AS cnt FROM observation WHERE object_ref LIKE 'trade_snapshot:202601:%'")
          .get() as { cnt: number }
      ).cnt;
      expect(tradeObsCount).toBe(2);

      // >140KB 超大 payload_json 与 source_batches_json 经分片重组后字节级完全一致
      const periodRow = verifyDb
        .prepare("SELECT source_batches_json, payload_json FROM trade_period_snapshot WHERE period = ? AND release_id = ?")
        .get(seeded.period, seeded.releaseId) as { source_batches_json: string; payload_json: string };
      expect(periodRow.payload_json).toBe(seeded.payload);
      expect(periodRow.source_batches_json).toBe(seeded.sourceBatches);

      const currentRow = verifyDb
        .prepare("SELECT payload_json, release_id FROM trade_current_snapshot WHERE period = ?")
        .get(seeded.period) as { payload_json: string; release_id: string };
      expect(currentRow.release_id).toBe(seeded.releaseId);
      expect(currentRow.payload_json).toBe(seeded.payload);
    } finally {
      verifyDb.close();
    }
  });

  it("Slice 4: 同版本重跑严格幂等；增量追加 Release 2 保留历史快照、安全递增 version_seq 并跳过已同步的不变 coverage 批次", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s4-");
    const local1Path = path.join(tmp, "local1.sqlite");
    const local2Path = path.join(tmp, "local2.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");

    // 1. Release 1 首次同步
    const db1 = initFreshD1Sqlite(local1Path);
    const r1 = seedSampleLocalTradeRelease(db1, {
      releaseId: "rel-001",
      versionSeq: 1,
      month: "2024-01",
      period: "2024",
      batchId: "batch-r1",
      oversized: false,
    });
    db1.close();

    const targetInit = initFreshD1Sqlite(targetDbPath);
    targetInit.close();
    const target = mod.createSqliteTarget(targetDbPath);

    await mod.syncTradeReleaseToD1(
      { localDbPath: local1Path, stagingDir: path.join(tmp, "st-r1-a"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );

    // 2. 同版本重跑（严格幂等，不产生重复 observation / release）
    const rerun = await mod.syncTradeReleaseToD1(
      { localDbPath: local1Path, stagingDir: path.join(tmp, "st-r1-b"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    expect(rerun.preflight.alreadySyncedRelease).toBe(true);
    expect(rerun.effectiveVersionSeq).toBe(1);

    // 3. 模拟本地重建后的 Release 2（本地 version_seq 仍为 1，同时包含旧 batch-r1 与新 batch-r2）
    const db2 = initFreshD1Sqlite(local2Path);
    seedSampleLocalTradeRelease(db2, {
      releaseId: "rel-002",
      versionSeq: 1,
      month: "2024-01",
      period: "2024",
      batchId: "batch-r1",
      oversized: false,
    });
    // 追加新月份 batch-r2 到 local2
    const ts2 = "2026-12-01T00:00:00.000Z";
    db2
      .prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('batch-r2', 'b2.csv', 'done', 5, 0, '[]', ?)")
      .run(ts2);
    db2
      .prepare(
        `INSERT INTO trade_import_batch (
           batch_id, dict_version, month, flow, currency, grouping, scope_key,
           hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json,
           filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at
         ) VALUES ('batch-r2', ?, '2024-02', 'import', 'USD', 'product', '202601|2024-02|import|product|90181100', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b2.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "c".repeat(64), ts2);
    db2
      .prepare("INSERT INTO trade_hs_coverage (batch_id, dict_version, month, flow, grouping, hs8, status, evidence_sha256) VALUES ('batch-r2', ?, '2024-02', 'import', 'product', '90181100', 'received', NULL)")
      .run(DICT_VERSION);
    db2.close();

    const r2Res = await mod.syncTradeReleaseToD1(
      { localDbPath: local2Path, stagingDir: path.join(tmp, "st-r2"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    expect(r2Res.effectiveVersionSeq).toBe(2);
    expect(r2Res.preflight.skippedExistingCoverageRows).toBe(1);
    expect(r2Res.preflight.rowCounts.hsCoverage).toBe(1);

    const verifyDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      const releases = verifyDb
        .prepare("SELECT release_id, prev_release_id, version_seq FROM trade_release ORDER BY version_seq ASC")
        .all() as Array<{ release_id: string; prev_release_id: string | null; version_seq: number }>;
      expect(releases).toEqual([
        { release_id: "rel-001", prev_release_id: null, version_seq: 1 },
        { release_id: "rel-002", prev_release_id: "rel-001", version_seq: 2 },
      ]);

      // 历史 Release 1 快照完整保留，且 Release 2 快照并存
      const r1Snap = verifyDb
        .prepare("SELECT payload_json FROM trade_period_snapshot WHERE period = '2024' AND release_id = 'rel-001'")
        .get() as { payload_json: string };
      expect(r1Snap.payload_json).toBe(r1.payload);
      const totalPeriodSnaps = (
        verifyDb.prepare("SELECT COUNT(*) AS cnt FROM trade_period_snapshot").get() as { cnt: number }
      ).cnt;
      expect(totalPeriodSnaps).toBe(4);

      // trade_current_snapshot 已切到 Release 2
      const curRel = verifyDb
        .prepare("SELECT release_id FROM trade_current_snapshot WHERE period = '2024'")
        .get() as { release_id: string };
      expect(curRel.release_id).toBe("rel-002");

      // trade_hs_coverage 含新旧两批次，observation 无重复
      const covCount = (verifyDb.prepare("SELECT COUNT(*) AS cnt FROM trade_hs_coverage").get() as { cnt: number }).cnt;
      expect(covCount).toBe(2);
      const obsCount = (
        verifyDb
          .prepare("SELECT COUNT(*) AS cnt FROM observation WHERE object_ref LIKE 'trade_snapshot:202601:%'")
          .get() as { cnt: number }
      ).cnt;
      expect(obsCount).toBe(2);
    } finally {
      verifyDb.close();
    }
  });

  it("Slice 5: 中途网络故障不污染 trade_current_snapshot，落盘 checkpoint.json 后重跑跳过已完成分块并断点续推成功", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s5-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");
    const stagingDir = path.join(tmp, "staging-resume");

    const localDb = initFreshD1Sqlite(localDbPath);
    const seeded = seedSampleLocalTradeRelease(localDb, { oversized: true });
    localDb.close();

    const targetDb = initFreshD1Sqlite(targetDbPath);
    targetDb.close();

    const baseTarget = mod.createSqliteTarget(targetDbPath);
    const executedFilesAttempt1: string[] = [];
    let failedOnce = false;

    const flakyTarget = {
      ...baseTarget,
      async executeSqlFile(filePath: string, chunk: { phase: string; filename: string }) {
        if (!failedOnce && chunk.phase === "stage_period_snapshots") {
          failedOnce = true;
          throw new Error("SIMULATED_NETWORK_TIMEOUT_ON_PERIOD_SNAPSHOTS");
        }
        executedFilesAttempt1.push(chunk.filename);
        return baseTarget.executeSqlFile(filePath);
      },
    };

    // 第 1 次执行在 period_snapshots 处模拟断网失败
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir, dictVersion: DICT_VERSION, applyRemote: true, maxRetries: 0 },
        flakyTarget,
      ),
    ).rejects.toThrow(/SIMULATED_NETWORK_TIMEOUT_ON_PERIOD_SNAPSHOTS/);

    // 关键不变式：失败后 trade_current_snapshot 必须仍为 0 行（绝不暴露半成品）
    const midDb = new DatabaseSync(targetDbPath, { readOnly: true });
    const midCurCnt = (midDb.prepare("SELECT COUNT(*) AS cnt FROM trade_current_snapshot").get() as { cnt: number }).cnt;
    midDb.close();
    expect(midCurCnt).toBe(0);
    expect(executedFilesAttempt1.length).toBeGreaterThan(0);

    // checkpoint.json 必须已落盘并记录已完成分块
    const cpPath = path.join(stagingDir, "checkpoint.json");
    expect(fs.existsSync(cpPath)).toBe(true);

    // 第 2 次重跑：统计实际调用 executeSqlFile 的文件列表，必须严格跳过已完成分块
    const executedFilesAttempt2: string[] = [];
    const trackingTarget = {
      ...baseTarget,
      async executeSqlFile(filePath: string, chunk: { filename: string }) {
        executedFilesAttempt2.push(chunk.filename);
        return baseTarget.executeSqlFile(filePath);
      },
    };

    const resumed = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir, dictVersion: DICT_VERSION, applyRemote: true, maxRetries: 0 },
      trackingTarget,
    );

    expect(resumed.applied).toBe(true);
    expect(resumed.execution.resumedFromCheckpoint).toBe(true);
    expect(resumed.execution.skippedChunks).toBe(executedFilesAttempt1.length);
    expect(resumed.execution.executedChunks).toBe(executedFilesAttempt2.length);
    // 第一次已跑完的分块绝不重复执行
    for (const f of executedFilesAttempt1) {
      expect(executedFilesAttempt2).not.toContain(f);
    }

    // 最终目标库完整就绪
    const finalDb = new DatabaseSync(targetDbPath, { readOnly: true });
    const curRow = finalDb
      .prepare("SELECT release_id, payload_json FROM trade_current_snapshot WHERE period = ?")
      .get(seeded.period) as { release_id: string; payload_json: string };
    finalDb.close();
    expect(curRow.release_id).toBe(seeded.releaseId);
    expect(curRow.payload_json).toBe(seeded.payload);
  });

  it("Slice 6: --prune-old-releases 裁剪超额旧版 trade_period_snapshot，同时严格保护现行活跃版本与 trade_release 审计头", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s6-");
    const targetDbPath = path.join(tmp, "target.sqlite");
    const targetInit = initFreshD1Sqlite(targetDbPath);
    targetInit.close();
    const target = mod.createSqliteTarget(targetDbPath);

    // 依次同步 rel-001 -> rel-002 -> rel-003，并在 rel-003 显式设置 pruneOldReleases: 2
    for (const [idx, relId] of ["rel-001", "rel-002", "rel-003"].entries()) {
      const lPath = path.join(tmp, `local-${relId}.sqlite`);
      const db = initFreshD1Sqlite(lPath);
      seedSampleLocalTradeRelease(db, {
        releaseId: relId,
        versionSeq: 1,
        month: "2024-01",
        period: "2024",
        batchId: `batch-${relId}`,
        oversized: false,
      });
      db.close();

      const res = await mod.syncTradeReleaseToD1(
        {
          localDbPath: lPath,
          stagingDir: path.join(tmp, `st-${relId}`),
          dictVersion: DICT_VERSION,
          applyRemote: true,
          pruneOldReleases: idx === 2 ? 2 : undefined,
        },
        target,
      );
      if (idx === 2) {
        expect(res.preflight.prunedReleaseIds).toEqual(["rel-001"]);
      }
    }

    const verifyDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      // trade_release 审计头全部保留（3 条，保证 version_seq 单调与历史可查）
      const relCount = (verifyDb.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() as { cnt: number }).cnt;
      expect(relCount).toBe(3);

      // trade_period_snapshot 仅保留最新 2 个版本（rel-002 与 rel-003），rel-001 快照已释放
      const snapReleases = verifyDb
        .prepare("SELECT DISTINCT release_id FROM trade_period_snapshot ORDER BY release_id ASC")
        .all()
        .map((r) => String((r as { release_id: string }).release_id));
      expect(snapReleases).toEqual(["rel-002", "rel-003"]);

      // 现行活跃指针 trade_current_snapshot 仍完整指向 rel-003
      const curRel = (
        verifyDb.prepare("SELECT release_id FROM trade_current_snapshot WHERE period = '2024'").get() as {
          release_id: string;
        }
      ).release_id;
      expect(curRel).toBe("rel-003");
    } finally {
      verifyDb.close();
    }
  });

  it("Slice 7: parseArgs 默认安全 dry-run、findLocalD1SqlitePath 排除 metadata.sqlite、verifyRemoteTradeEndpoints 核验全套只读接口", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);

    // 7a. parseArgs 默认值与显式参数
    const defaults = mod.parseArgs([]);
    expect(defaults.applyRemote).toBe(false);
    expect(defaults.dictVersion).toBe("202601");
    expect(defaults.databaseName).toBe("mdes");
    expect(defaults.maxRemoteMb).toBe(420);
    expect(defaults.allowOverLimit).toBe(false);
    expect(defaults.pruneOldReleases).toBeNull();

    const parsed = mod.parseArgs([
      "--apply-remote",
      "--database",
      "mdes-staging",
      "--max-remote-mb",
      "450",
      "--prune-old-releases",
      "3",
      "--allow-over-limit",
      "--no-resume",
      "--full-metadata",
    ]);
    expect(parsed.applyRemote).toBe(true);
    expect(parsed.databaseName).toBe("mdes-staging");
    expect(parsed.maxRemoteMb).toBe(450);
    expect(parsed.pruneOldReleases).toBe(3);
    expect(parsed.allowOverLimit).toBe(true);
    expect(parsed.noResume).toBe(true);
    expect(parsed.fullMetadata).toBe(true);

    // 7b. findLocalD1SqlitePath 忽略 metadata.sqlite 并精准定位含 trade_release 的库
    const tmp = makeTempDir("mdes-sync-s7-");
    const d1Dir = path.join(tmp, "v3", "d1", "miniflare-D1DatabaseObject");
    fs.mkdirSync(d1Dir, { recursive: true });
    const metaDb = new DatabaseSync(path.join(d1Dir, "metadata.sqlite"));
    metaDb.exec("CREATE TABLE dummy (id INTEGER);");
    metaDb.close();
    const realDbPath = path.join(d1Dir, "abc123.sqlite");
    const realDb = initFreshD1Sqlite(realDbPath);
    realDb.close();
    expect(path.resolve(mod.findLocalD1SqlitePath(tmp))).toBe(path.resolve(realDbPath));

    // 7c. verifyRemoteTradeEndpoints 成功与 releaseId 不匹配拦截
    const mockFetchOk = async (url: string) => {
      const u = new URL(url);
      let body: unknown = {};
      if (u.pathname === "/api/health") body = { ok: true, db: "ok" };
      else if (u.pathname === "/api/trade/overview") {
        body = {
          status: "published",
          dictVersion: "202601",
          period: u.searchParams.get("period") || "2026-10",
          releaseId: "rel-live-001",
          availablePeriods: ["2024", "2026-10"],
          totals: { importUsd: 100, exportUsd: 200, totalUsd: 300, balanceUsd: 100 },
        };
      } else if (u.pathname === "/api/trade/periods") {
        body = { dictVersion: "202601", releaseId: "rel-live-001", publishedMonths: ["2024-01", "2026-10"], availablePeriods: ["2024", "2026-10"] };
      } else if (u.pathname === "/api/trade/batches") {
        body = { items: [{ batchId: "b1" }], total: 3344 };
      } else if (u.pathname === "/api/trade/coverage") {
        body = { dictVersion: "202601", summary: { totalCells: 15744, missing: 0, publishedMonths: 12 } };
      } else if (u.pathname === "/api/statistics") {
        body = {
          items: [{ statistic_id: "STAT-TRD-OVERALL-ANNUAL", latest_version: "2026-10.rel-live.r2" }],
          total: 1,
        };
      } else if (u.pathname === "/api/observations") {
        body = { items: [{ indicator_id: "TRD-001", period: "2026-10" }], total: 3892 };
      }
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    };

    const report = await mod.verifyRemoteTradeEndpoints({
      apiUrl: "https://example.workers.dev",
      dictVersion: "202601",
      expectedReleaseId: "rel-live-001",
      expectedLatestPeriod: "2026-10",
      expectedAvailablePeriodsCount: 2,
      expectedYear: "2024",
      fetchImpl: mockFetchOk,
    });
    expect(report.ok).toBe(true);
    expect(report.checks.overviewLatest.releaseId).toBe("rel-live-001");
    expect(report.checks.statisticsV2.matchedTradeCount).toBeGreaterThanOrEqual(1);
    expect(report.checks.observations.total).toBe(3892);

    // 校验 releaseId 漂移时必须抛 REMOTE_API_VERIFY_FAILED
    await expect(
      mod.verifyRemoteTradeEndpoints({
        apiUrl: "https://example.workers.dev",
        dictVersion: "202601",
        expectedReleaseId: "rel-wrong-999",
        expectedLatestPeriod: "2026-10",
        expectedAvailablePeriodsCount: 2,
        expectedYear: "2024",
        fetchImpl: mockFetchOk,
      }),
    ).rejects.toThrow(/REMOTE_API_VERIFY_FAILED/);
  });

  it("Slice 8 [P0-1]: 真实同步后对接真实 Hono API 全套只读路由（含 V2 STAT-TRD-OVERALL-ANNUAL 适配与版本号绑定）", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s8-");
    const localDbPath = path.join(tmp, "local-v2.sqlite");
    const targetDbPath = path.join(tmp, "target-v2.sqlite");
    const relId = "11112222-3333-4444-5555-666677778888";
    const createdAt = "2026-11-30T00:00:00.000Z";
    const realSnap = JSON.stringify({
      status: "published",
      dictVersion: DICT_VERSION,
      period: "2024-01",
      releaseId: relId,
      availablePeriods: ["2024-01"],
      source: { label: "中华人民共和国海关总署", currency: "USD" },
      units: { amount: "USD", displayAmount: "100M_USD" },
      totals: { importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000, importYoyPct: null, exportYoyPct: null, totalYoyPct: null },
      annualTrend: [{ period: "2024", label: "2024", importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000, isYtd: false }],
      trend: [{ period: "2024-01", importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000 }],
      categories: [
        {
          categoryId: "cat-01",
          category: "医用诊断装备",
          importUsd: 100000,
          exportUsd: 200000,
          shareImportPct: 100,
          shareExportPct: 100,
          importConcentration: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500 },
          exportConcentration: { cr1: 30, cr3: 70, cr5: 90, hhi: 2000 },
        },
      ],
      partners: [],
      regimes: [],
      regions: [],
      hsItems: [],
      concentration: { import: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500 }, export: { cr1: 30, cr3: 70, cr5: 90, hhi: 2000 } },
      groupingTotals: { import: { product: 100000, partner: 100000, regime: 100000, region: 100000 }, export: { product: 200000, partner: 200000, regime: 200000, region: 200000 } },
      coverage: { applicableHs8: 164, receivedHs8: 164, confirmedEmptyHs8: 0, missingHs8: 0 },
      sourceBatches: ["b-real-1"],
    });

    const localDb = initFreshD1Sqlite(localDbPath);
    localDb.prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('b-real-1', 'b.csv', 'done', 1, 0, '[]', ?)").run(createdAt);
    localDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES ('b-real-1', ?, '2024-01', 'import', 'USD', 'product', 'k1', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "a".repeat(64), createdAt);
    localDb
      .prepare("INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (?, ?, NULL, 1, '[\"2024-01\"]', '[\"2024-01\"]', ?)")
      .run(relId, DICT_VERSION, createdAt);
    localDb
      .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-real-1', ?, '2024-01', ?, '[\"b-real-1\"]', ?, ?)")
      .run(DICT_VERSION, relId, realSnap, createdAt);
    localDb
      .prepare("INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (?, '2024-01', 1, ?, '[\"2024-01\"]', ?, ?)")
      .run(DICT_VERSION, relId, realSnap, createdAt);
    localDb
      .prepare("INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type) VALUES ('TRD-001', '2024-01', 'CN', '{}', 100000, NULL, 'USD', 'b-real-1', 'trade_snapshot:202601:2024-01', ?, 'actual')")
      .run(createdAt);
    localDb.close();

    const targetInit = initFreshD1Sqlite(targetDbPath);
    targetInit.close();

    // 真实跑一遍 syncTradeReleaseToD1 -> targetDbPath，再用真实 Hono createApp 挂在 targetDbPath 上验收
    const syncRes = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "st-s8"), dictVersion: DICT_VERSION, applyRemote: true },
      mod.createSqliteTarget(targetDbPath),
    );
    expect(syncRes.applied).toBe(true);

    const serveDb = new DatabaseSync(targetDbPath);
    try {
      const d1 = createSqliteD1Adapter(serveDb);
      const app = createApp(async (c, next) => {
        c.set("db", d1);
        c.set("importMaxRows", 5000);
        await next();
      });

      const report = await mod.verifyRemoteTradeEndpoints({
        apiUrl: "http://localhost",
        dictVersion: DICT_VERSION,
        expectedReleaseId: relId,
        expectedLatestPeriod: "2024-01",
        expectedAvailablePeriodsCount: 1,
        expectedPeriodForHistorical: "2024-01",
        expectedYear: "",
        fetchImpl: (url: string) => app.request(url),
      });
      expect(report.ok).toBe(true);
      expect(report.checks.statisticsV2.matchedTradeCount).toBeGreaterThanOrEqual(1);
      expect(report.checks.statisticsV2.overallAnnualVersion).toBe("2024-01.11112222.r2");
    } finally {
      serveDb.close();
    }
  });

  it("Slice 9 [P0-2]: 增量发布含未改动旧期（trade_current_snapshot 仍指 rel-001 且 payload_json 被就地更新）时，绝不擦除旧期且精准同步更新后的载荷", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s9-");
    const localDbPath = path.join(tmp, "local-inc.sqlite");
    const targetDbPath = path.join(tmp, "target-inc.sqlite");

    const localDb = initFreshD1Sqlite(localDbPath);
    // 先写入 rel-001 (2024-01, 2024)
    seedSampleLocalTradeRelease(localDb, {
      releaseId: "rel-001",
      versionSeq: 1,
      month: "2024-01",
      period: "2024",
      batchId: "batch-r1",
      oversized: false,
    });
    // 再模拟 trade.ts 增量发布 rel-002（仅新增 2025-01，未改动 2024-01/2024，但就地刷新了它们的 availablePeriods）
    const ts2 = "2026-12-01T00:00:00.000Z";
    const avail2 = JSON.stringify(["2024-01", "2024", "2025-01"]);
    const mutated2024Payload = buildOversizedPayloadJson("2024", "rel-001", 100_000).replace(
      '"availablePeriods":["2024"]',
      `"availablePeriods":${avail2}`,
    );
    const snap2025Payload = buildOversizedPayloadJson("2025-01", "rel-002", 200);
    localDb
      .prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('batch-r2', 'b2.csv', 'done', 5, 0, '[]', ?)")
      .run(ts2);
    localDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES ('batch-r2', ?, '2025-01', 'import', 'USD', 'product', '202601|2025-01|import|product|90181100', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b2.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "d".repeat(64), ts2);
    localDb
      .prepare(
        `INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at)
         VALUES ('rel-002', ?, 'rel-001', 2, '["2024-01","2025-01"]', ?, ?)`,
      )
      .run(DICT_VERSION, avail2, ts2);
    localDb
      .prepare(
        `INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at)
         VALUES ('snap-rel-002-2025-01', ?, '2025-01', 'rel-002', '["batch-r2"]', ?, ?)`,
      )
      .run(DICT_VERSION, snap2025Payload, ts2);
    // 更新本地 trade_current_snapshot：2024 仍指 rel-001 但 payload_json 已就地更新；2025-01 为新最新月
    localDb
      .prepare("UPDATE trade_current_snapshot SET is_latest_month = 0, available_periods_json = ?, payload_json = ? WHERE period = '2024'")
      .run(avail2, mutated2024Payload);
    localDb
      .prepare("UPDATE trade_current_snapshot SET is_latest_month = 0, available_periods_json = ? WHERE period = '2024-01'")
      .run(avail2);
    localDb
      .prepare(
        `INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at)
         VALUES (?, '2025-01', 1, 'rel-002', ?, ?, ?)`,
      )
      .run(DICT_VERSION, avail2, snap2025Payload, ts2);
    localDb.close();

    const targetDb = initFreshD1Sqlite(targetDbPath);
    targetDb.close();
    const target = mod.createSqliteTarget(targetDbPath);

    const res = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "st-inc"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    expect(res.applied).toBe(true);

    const verifyDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      const curPeriods = verifyDb
        .prepare("SELECT period, release_id, is_latest_month, payload_json FROM trade_current_snapshot ORDER BY period ASC")
        .all() as Array<{ period: string; release_id: string; is_latest_month: number; payload_json: string }>;
      expect(curPeriods.map((r) => r.period)).toEqual(["2024", "2024-01", "2025-01"]);
      const row2024 = curPeriods.find((r) => r.period === "2024")!;
      expect(row2024.release_id).toBe("rel-001");
      expect(row2024.payload_json).toBe(mutated2024Payload);
      const row2025 = curPeriods.find((r) => r.period === "2025-01")!;
      expect(row2025.release_id).toBe("rel-002");
      expect(row2025.is_latest_month).toBe(1);
    } finally {
      verifyDb.close();
    }
  });

  it("Slice 10 [P0-3/P0-4/P0-5/P1-1]: 小分块切分 + 提交后超时重试无重复 observation、大快照不拆裂、半写 coverage 可自愈、失败中途不暴露未就绪 trade_release", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s10-");
    const localDbPath = path.join(tmp, "local-mc.sqlite");
    const targetDbPath = path.join(tmp, "target-mc.sqlite");

    const localDb = initFreshD1Sqlite(localDbPath);
    const seeded = seedSampleLocalTradeRelease(localDb, { oversized: true });
    // 补充多条 hs_coverage 与多期 observation 强制触发多分块切分
    for (let i = 1; i <= 12; i++) {
      const hs = String(90180000 + i);
      localDb
        .prepare("INSERT OR IGNORE INTO trade_hs_coverage (batch_id, dict_version, month, flow, grouping, hs8, status, evidence_sha256) VALUES (?, ?, '2024-01', 'import', 'product', ?, 'received', NULL)")
        .run(seeded.batchId, DICT_VERSION, hs);
    }
    for (let m = 2; m <= 10; m++) {
      const p = `2024-${String(m).padStart(2, "0")}`;
      localDb
        .prepare(
          `INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type)
           VALUES ('TRD-001', ?, 'CN', '{"dictVersion":"202601","flow":"import"}', ?, NULL, 'USD', ?, ?, '2026-11-30T00:00:00.000Z', 'actual')`,
        )
        .run(p, m * 100, seeded.batchId, `trade_snapshot:${DICT_VERSION}:${p}`);
    }
    localDb.close();

    // 目标库先模拟存在部分半写的 hs_coverage（只有 1/13 行），验证 P0-5 不会误跳过剩余 12 行
    const targetDb = initFreshD1Sqlite(targetDbPath);
    targetDb
      .prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES (?, 'b.csv', 'done', 1, 0, '[]', '2026-11-30T00:00:00.000Z')")
      .run(seeded.batchId);
    targetDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES (?, ?, '2024-01', 'import', 'USD', 'product', 'k1', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b.csv', ?, '[]', 1, 'published', NULL, '2026-11-30T00:00:00.000Z')`,
      )
      .run(seeded.batchId, DICT_VERSION, "a".repeat(64));
    targetDb
      .prepare("INSERT INTO trade_hs_coverage (batch_id, dict_version, month, flow, grouping, hs8, status, evidence_sha256) VALUES (?, ?, '2024-01', 'import', 'product', '90181100', 'received', NULL)")
      .run(seeded.batchId, DICT_VERSION);
    targetDb.close();

    const baseTarget = mod.createSqliteTarget(targetDbPath);
    let postCommitTimeoutSnapOnce = false;
    let postCommitTimeoutObsOnce = false;
    let midReleaseChecked = false;

    const chaosTarget = {
      ...baseTarget,
      async executeSqlFile(filePath: string, chunk: { phase: string }) {
        await baseTarget.executeSqlFile(filePath);
        if (chunk.phase === "stage_period_snapshots" && !midReleaseChecked) {
          midReleaseChecked = true;
          // P2-1: 切指针前 trade_release 绝不写入任何草稿行
          const checkDb = new DatabaseSync(targetDbPath, { readOnly: true });
          const relCnt = (checkDb.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() as { cnt: number }).cnt;
          checkDb.close();
          expect(relCnt).toBe(0);
        }
        // 模拟：D1 已提交该分块，但 wrangler 轮询超时抛错 -> 触发 maxRetries 重试同一分块
        if (chunk.phase === "stage_period_snapshots" && !postCommitTimeoutSnapOnce) {
          postCommitTimeoutSnapOnce = true;
          throw new Error("SIMULATED_POST_COMMIT_POLL_TIMEOUT_SNAP");
        }
        if (chunk.phase === "stage_observations" && !postCommitTimeoutObsOnce) {
          postCommitTimeoutObsOnce = true;
          throw new Error("SIMULATED_POST_COMMIT_POLL_TIMEOUT_OBS");
        }
      },
    };

    const res = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir: path.join(tmp, "st-mc"),
        dictVersion: DICT_VERSION,
        applyRemote: true,
        maxChunkBytes: 90_000,
        maxRetries: 1,
        retryDelayMs: 0,
      },
      chaosTarget,
    );

    expect(res.applied).toBe(true);
    expect(midReleaseChecked).toBe(true);
    expect(postCommitTimeoutSnapOnce).toBe(true);
    expect(postCommitTimeoutObsOnce).toBe(true);
    // P0-5: 半写批次绝不能被误跳过
    expect(res.preflight.skippedExistingCoverageRows).toBe(0);

    const verifyDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      // 全部 13 条 coverage 补齐
      expect((verifyDb.prepare("SELECT COUNT(*) AS cnt FROM trade_hs_coverage").get() as { cnt: number }).cnt).toBe(13);
      // observation 重试后严格无重复（2 + 9 = 11 条）
      expect(
        (
          verifyDb
            .prepare("SELECT COUNT(*) AS cnt FROM observation WHERE object_ref LIKE 'trade_snapshot:202601:%'")
            .get() as { cnt: number }
        ).cnt,
      ).toBe(11);
      // 最终切完指针后 trade_release 已正式激活（version_seq=1, available_periods 非空）
      const finalRel = verifyDb
        .prepare("SELECT version_seq, available_periods_json FROM trade_release WHERE release_id = ?")
        .get(seeded.releaseId) as { version_seq: number; available_periods_json: string };
      expect(finalRel.version_seq).toBe(1);
      expect(JSON.parse(finalRel.available_periods_json)).toEqual(["2024-01", "2024"]);
    } finally {
      verifyDb.close();
    }
  });

  it("Slice 11 [P1-2/P1-3/P1-4/P1-5/P1-6]: 边界防护（非法 CLI 参数、未迁移库、缺 indicator 种子、Wrangler 横幅 JSON、幽灵旧批次退位、dry-run 不覆盖断点）", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s11-");

    // P1-5: 非法参数与未知选项必须报错
    expect(() => mod.parseArgs(["--max-remote-mb", "NaN"])).toThrow(/INVALID_CLI_OPTION/);
    expect(() => mod.parseArgs(["--max-statement-bytes", "15000"])).toThrow(/INVALID_CLI_OPTION/);
    expect(() => mod.parseArgs(["--max-retries", "foo"])).toThrow(/INVALID_CLI_OPTION/);
    expect(() => mod.parseArgs(["--unknown-flag"])).toThrow(/INVALID_CLI_OPTION/);

    // P1-4(1): Wrangler stdout 带警告横幅 [WARN] 时依然精确解析 JSON 数组
    const bannerOutput = `[WARN] Wrangler update available [4.999.0]\n[{"results":[{"name":"0001_init.sql"}],"success":true,"meta":{"size_after":1024}}]\n`;
    const parsedBanner = mod.parseWranglerJsonPayload(bannerOutput);
    expect(parsedBanner[0].success).toBe(true);
    expect(parsedBanner[0].meta.size_after).toBe(1024);

    // P1-4(2): 完全未迁移空库抛出 PREFLIGHT_MIGRATION_MISMATCH 而非 raw SQL no such table
    const localDbPath = path.join(tmp, "local.sqlite");
    const localDb = initFreshD1Sqlite(localDbPath);
    seedSampleLocalTradeRelease(localDb, { oversized: false });
    localDb.close();

    const emptyDbPath = path.join(tmp, "empty.sqlite");
    const emptyDb = new DatabaseSync(emptyDbPath);
    emptyDb.exec("CREATE TABLE dummy (id INTEGER);");
    emptyDb.close();
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: path.join(tmp, "st-empty"), dictVersion: DICT_VERSION, applyRemote: false },
        mod.createSqliteTarget(emptyDbPath),
      ),
    ).rejects.toThrow(/PREFLIGHT_MIGRATION_MISMATCH/);

    // P1-4(3): 目标库有全部迁移和字典但未跑 seed（缺 TRD-001 indicator）-> 必须前置拦截 PREFLIGHT_INDICATOR_SEED_MISSING
    const noSeedPath = path.join(tmp, "noseed.sqlite");
    const noSeedDb = initFreshD1Sqlite(noSeedPath);
    noSeedDb.exec("DELETE FROM indicator;");
    noSeedDb.close();
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: path.join(tmp, "st-noseed"), dictVersion: DICT_VERSION, applyRemote: false },
        mod.createSqliteTarget(noSeedPath),
      ),
    ).rejects.toThrow(/PREFLIGHT_INDICATOR_SEED_MISSING/);

    // P1-6(1): 本地重建产生全新 batch_id 同步到已有旧活跃批次的目标库时，旧幽灵批次自动标记 superseded_by='replaced-by-sync'
    const ghostTargetPath = path.join(tmp, "ghost-target.sqlite");
    const ghostDb = initFreshD1Sqlite(ghostTargetPath);
    seedSampleLocalTradeRelease(ghostDb, {
      releaseId: "rel-old",
      versionSeq: 1,
      batchId: "batch-ghost-old",
      oversized: false,
    });
    ghostDb.close();
    const ghostTarget = mod.createSqliteTarget(ghostTargetPath);
    await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "st-ghost"), dictVersion: DICT_VERSION, applyRemote: true },
      ghostTarget,
    );
    const verifyGhost = new DatabaseSync(ghostTargetPath, { readOnly: true });
    const oldBatchRow = verifyGhost
      .prepare("SELECT superseded_by FROM trade_import_batch WHERE batch_id = 'batch-ghost-old'")
      .get() as { superseded_by: string | null };
    verifyGhost.close();
    expect(oldBatchRow.superseded_by).toBe("replaced-by-sync");

    // P1-3(2): 存在 in_progress checkpoint 时跑 --dry-run 绝不破坏原 stagingDir 的 plan.json 与 .sql
    const activeStage = path.join(tmp, "st-active");
    const t2Path = path.join(tmp, "t2.sqlite");
    const t2Db = initFreshD1Sqlite(t2Path);
    t2Db.close();
    const t2Base = mod.createSqliteTarget(t2Path);
    let failOnce = true;
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: activeStage, dictVersion: DICT_VERSION, applyRemote: true, maxRetries: 0 },
        {
          ...t2Base,
          async executeSqlFile(fp: string, chunk: { phase: string }) {
            if (failOnce && chunk.phase === "stage_period_snapshots") {
              failOnce = false;
              throw new Error("FAIL_MID");
            }
            return t2Base.executeSqlFile(fp);
          },
        },
      ),
    ).rejects.toThrow(/FAIL_MID/);
    const planBeforeDryRun = fs.readFileSync(path.join(activeStage, "plan.json"), "utf8");
    const dryRes = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: activeStage, dictVersion: DICT_VERSION, applyRemote: false },
      t2Base,
    );
    expect(dryRes.mode).toBe("dry-run");
    expect(fs.readFileSync(path.join(activeStage, "plan.json"), "utf8")).toBe(planBeforeDryRun);
  });

  it("Slice 12 [P1-1/P1-2/P2-1]: 暂存表 + 单块原子切换——中断前零草稿、零观测值泄漏、零部分切换，且切换块超时重试严格幂等", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s12-");
    const localDbPath = path.join(tmp, "local-atomic.sqlite");
    const targetDbPath = path.join(tmp, "target-atomic.sqlite");
    const stagingDir = path.join(tmp, "st-atomic");

    const localDb = initFreshD1Sqlite(localDbPath);
    const seeded = seedSampleLocalTradeRelease(localDb, { oversized: true });
    for (let m = 2; m <= 6; m++) {
      const p = `2024-${String(m).padStart(2, "0")}`;
      localDb
        .prepare(
          `INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type)
           VALUES ('TRD-001', ?, 'CN', '{"dictVersion":"202601","flow":"import"}', ?, NULL, 'USD', ?, ?, '2026-11-30T00:00:00.000Z', 'actual')`,
        )
        .run(p, m * 1000, seeded.batchId, `trade_snapshot:${DICT_VERSION}:${p}`);
    }
    localDb.close();

    const targetInit = initFreshD1Sqlite(targetDbPath);
    targetInit.close();
    const baseTarget = mod.createSqliteTarget(targetDbPath);

    // 1. 模拟在 atomic_cutover 执行前中断：检查空目标库完全不可见任何草稿 release、current_snapshot 或 observation
    let interruptedBeforeCutover = false;
    await expect(
      mod.syncTradeReleaseToD1(
        {
          localDbPath,
          stagingDir,
          dictVersion: DICT_VERSION,
          applyRemote: true,
          maxChunkBytes: 90_000,
          maxRetries: 0,
        },
        {
          ...baseTarget,
          async executeSqlFile(fp: string, chunk: { phase: string }) {
            if (chunk.phase === "atomic_cutover" && !interruptedBeforeCutover) {
              interruptedBeforeCutover = true;
              const midDb = new DatabaseSync(targetDbPath, { readOnly: true });
              try {
                // P2-1: 首次发布中断前，trade_release 必须为 0（/api/trade/periods 绝不返回草稿）
                expect((midDb.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() as { cnt: number }).cnt).toBe(0);
                // P1-1: trade_current_snapshot 必须为 0（绝不部分切换）
                expect((midDb.prepare("SELECT COUNT(*) AS cnt FROM trade_current_snapshot").get() as { cnt: number }).cnt).toBe(0);
                // P1-2: observation 必须为 0（绝不在发布前对外可见）
                expect((midDb.prepare("SELECT COUNT(*) AS cnt FROM observation").get() as { cnt: number }).cnt).toBe(0);
              } finally {
                midDb.close();
              }
              throw new Error("INTERRUPT_BEFORE_ATOMIC_CUTOVER");
            }
            return baseTarget.executeSqlFile(fp);
          },
        },
      ),
    ).rejects.toThrow(/INTERRUPT_BEFORE_ATOMIC_CUTOVER/);
    expect(interruptedBeforeCutover).toBe(true);

    // 2. 续推并在 atomic_cutover 提交后模拟轮询超时重试 1 次：验证 atomic_cutover 恒为单块且重试完全幂等
    let cutoverTimeoutOnce = false;
    const resumed = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir,
        dictVersion: DICT_VERSION,
        applyRemote: true,
        maxChunkBytes: 90_000,
        maxRetries: 1,
        retryDelayMs: 0,
      },
      {
        ...baseTarget,
        async executeSqlFile(fp: string, chunk: { phase: string }) {
          await baseTarget.executeSqlFile(fp);
          if (chunk.phase === "atomic_cutover" && !cutoverTimeoutOnce) {
            cutoverTimeoutOnce = true;
            throw new Error("POST_COMMIT_TIMEOUT_ON_ATOMIC_CUTOVER");
          }
        },
      },
    );

    expect(resumed.applied).toBe(true);
    expect(cutoverTimeoutOnce).toBe(true);
    const cutoverChunks = resumed.plan.chunks.filter((c: { phase: string }) => c.phase === "atomic_cutover");
    expect(cutoverChunks.length).toBe(1);

    const finalDb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      expect((finalDb.prepare("SELECT COUNT(*) AS cnt FROM trade_release").get() as { cnt: number }).cnt).toBe(1);
      expect((finalDb.prepare("SELECT COUNT(*) AS cnt FROM trade_current_snapshot").get() as { cnt: number }).cnt).toBe(2);
      expect((finalDb.prepare("SELECT COUNT(*) AS cnt FROM observation").get() as { cnt: number }).cnt).toBe(7);
      // 全部暂存表必须已清理
      const leftStageTables = finalDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '_trade_sync_%'")
        .all();
      expect(leftStageTables).toEqual([]);
    } finally {
      finalDb.close();
    }
  });

  it("Slice 13 [P1-3]: 切换目标数据库绝不误用另一库的断点进度（共享目录抛出 CHECKPOINT_TARGET_MISMATCH，默认目录自动隔离）", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s13-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const targetAPath = path.join(tmp, "target-a.sqlite");
    const targetBPath = path.join(tmp, "target-b.sqlite");
    const sharedStaging = path.join(tmp, "shared-staging");

    const localDb = initFreshD1Sqlite(localDbPath);
    seedSampleLocalTradeRelease(localDb, { oversized: false });
    localDb.close();
    initFreshD1Sqlite(targetAPath).close();
    initFreshD1Sqlite(targetBPath).close();

    const targetA = mod.createSqliteTarget(targetAPath);
    const targetB = mod.createSqliteTarget(targetBPath);

    // 向 A 推送一半中断
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: sharedStaging, dictVersion: DICT_VERSION, applyRemote: true, maxRetries: 0 },
        {
          ...targetA,
          async executeSqlFile(fp: string, chunk: { phase: string }) {
            if (chunk.phase === "atomic_cutover") throw new Error("STOP_HALFWAY_A");
            return targetA.executeSqlFile(fp);
          },
        },
      ),
    ).rejects.toThrow(/STOP_HALFWAY_A/);

    // 使用同一 sharedStaging 改推目标库 B：必须拦截 CHECKPOINT_TARGET_MISMATCH，绝不跳过 B 未执行的分块
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath, stagingDir: sharedStaging, dictVersion: DICT_VERSION, applyRemote: true, maxRetries: 0 },
        targetB,
      ),
    ).rejects.toThrow(/CHECKPOINT_TARGET_MISMATCH/);

    // B 仍为空库，未被半截写入污染
    const bDb = new DatabaseSync(targetBPath, { readOnly: true });
    expect((bDb.prepare("SELECT COUNT(*) AS cnt FROM trade_import_batch").get() as { cnt: number }).cnt).toBe(0);
    bDb.close();

    // 使用不同 stagingDir（或默认隔离目录）推送 B：全量执行，skippedChunks === 0
    const bRes = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "staging-b"), dictVersion: DICT_VERSION, applyRemote: true },
      targetB,
    );
    expect(bRes.applied).toBe(true);
    expect(bRes.execution.skippedChunks).toBe(0);
  });

  it("Slice 14 [P1-4]: 已发布 R2 后重放旧版 R1 默认拒绝（PREFLIGHT_STALE_RELEASE_REPLAY）；显式 allowRollback 时发布头与全部指针原子一致回滚", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s14-");
    const localR1Path = path.join(tmp, "local-r1.sqlite");
    const localR2Path = path.join(tmp, "local-r2.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");

    const db1 = initFreshD1Sqlite(localR1Path);
    seedSampleLocalTradeRelease(db1, {
      releaseId: "rel-001",
      versionSeq: 1,
      month: "2024-01",
      period: "2024",
      batchId: "batch-r1",
      oversized: false,
    });
    db1.close();

    const db2 = initFreshD1Sqlite(localR2Path);
    seedSampleLocalTradeRelease(db2, {
      releaseId: "rel-002",
      versionSeq: 1,
      month: "2025-01",
      period: "2025",
      batchId: "batch-r2",
      oversized: false,
    });
    db2.close();

    initFreshD1Sqlite(targetDbPath).close();
    const target = mod.createSqliteTarget(targetDbPath);

    // 依次上线 R1 -> R2
    await mod.syncTradeReleaseToD1(
      { localDbPath: localR1Path, stagingDir: path.join(tmp, "st-r1"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    await mod.syncTradeReleaseToD1(
      { localDbPath: localR2Path, stagingDir: path.join(tmp, "st-r2"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );

    // 默认重放旧版 R1：必须在写前拒绝 PREFLIGHT_STALE_RELEASE_REPLAY，且线上仍保持 R2
    await expect(
      mod.syncTradeReleaseToD1(
        { localDbPath: localR1Path, stagingDir: path.join(tmp, "st-replay"), dictVersion: DICT_VERSION, applyRemote: true },
        target,
      ),
    ).rejects.toThrow(/PREFLIGHT_STALE_RELEASE_REPLAY/);

    const checkStillR2 = new DatabaseSync(targetDbPath, { readOnly: true });
    expect(
      (checkStillR2.prepare("SELECT release_id FROM trade_current_snapshot WHERE is_latest_month = 1").get() as { release_id: string })
        .release_id,
    ).toBe("rel-002");
    checkStillR2.close();

    // 显式 allowRollback=true：R1 提升为 version_seq=3，发布头与 trade_current_snapshot 原子一致指向 R1
    const rbRes = await mod.syncTradeReleaseToD1(
      {
        localDbPath: localR1Path,
        stagingDir: path.join(tmp, "st-rollback"),
        dictVersion: DICT_VERSION,
        applyRemote: true,
        allowRollback: true,
      },
      target,
    );
    expect(rbRes.applied).toBe(true);
    expect(rbRes.effectiveVersionSeq).toBe(3);

    const checkRb = new DatabaseSync(targetDbPath, { readOnly: true });
    try {
      const topRel = checkRb
        .prepare("SELECT release_id, version_seq FROM trade_release ORDER BY version_seq DESC LIMIT 1")
        .get() as { release_id: string; version_seq: number };
      expect(topRel).toEqual({ release_id: "rel-001", version_seq: 3 });
      const curRels = checkRb
        .prepare("SELECT DISTINCT release_id FROM trade_current_snapshot")
        .all()
        .map((r) => (r as { release_id: string }).release_id);
      expect(curRels).toEqual(["rel-001"]);
    } finally {
      checkRb.close();
    }
  });

  it("Slice 15 [P1-5]: --dry-run 与 --apply-remote 绝不删除用户暂存目录中已有的手写 SQL 文件", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s15-");
    const localDbPath = path.join(tmp, "local.sqlite");
    const targetDbPath = path.join(tmp, "target.sqlite");
    const existingSqlDir = path.join(tmp, "precious-migrations");
    fs.mkdirSync(existingSqlDir, { recursive: true });
    const migFile = path.join(existingSqlDir, "0001_init.sql");
    const customFile = path.join(existingSqlDir, "handwritten.sql");
    fs.writeFileSync(migFile, "-- precious migration\nSELECT 1;\n", "utf8");
    fs.writeFileSync(customFile, "-- user sql\nSELECT 2;\n", "utf8");

    const localDb = initFreshD1Sqlite(localDbPath);
    seedSampleLocalTradeRelease(localDb, { oversized: false });
    localDb.close();
    initFreshD1Sqlite(targetDbPath).close();
    const target = mod.createSqliteTarget(targetDbPath);

    await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: existingSqlDir, dictVersion: DICT_VERSION, applyRemote: false },
      target,
    );
    expect(fs.readFileSync(migFile, "utf8")).toContain("precious migration");
    expect(fs.readFileSync(customFile, "utf8")).toContain("user sql");

    await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: existingSqlDir, dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    expect(fs.readFileSync(migFile, "utf8")).toContain("precious migration");
    expect(fs.readFileSync(customFile, "utf8")).toContain("user sql");
  });

  it("Slice 16 [P2-2/P2-3]: 历史月份回补时，容量预检不重复计入远端已有旧快照，且 API 验收分别校验最新月快照 ID 与发布头 ID", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s16-");
    const localDbPath = path.join(tmp, "local-backfill.sqlite");
    const targetDbPath = path.join(tmp, "target-backfill.sqlite");
    const rel1 = "aaaa1111-0000-4000-8000-000000000001";
    const rel2 = "bbbb2222-0000-4000-8000-000000000002";
    const ts1 = "2026-11-01T00:00:00.000Z";
    const ts2 = "2026-12-01T00:00:00.000Z";

    const makeFullSnap = (period: string, releaseId: string, avail: string[], padBytes: number) =>
      JSON.stringify({
        status: "published",
        dictVersion: DICT_VERSION,
        period,
        releaseId,
        availablePeriods: avail,
        source: { label: "中华人民共和国海关总署", currency: "USD", pad: "x".repeat(padBytes) },
        units: { amount: "USD", displayAmount: "100M_USD" },
        totals: { importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000, importYoyPct: null, exportYoyPct: null, totalYoyPct: null },
        annualTrend: [{ period: "2024", label: "2024", importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000, isYtd: false }],
        trend: [{ period, importUsd: 100000, exportUsd: 200000, totalUsd: 300000, balanceUsd: 100000 }],
        categories: [
          {
            categoryId: "cat-01",
            category: "医用诊断装备",
            importUsd: 100000,
            exportUsd: 200000,
            shareImportPct: 100,
            shareExportPct: 100,
            importConcentration: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500 },
            exportConcentration: { cr1: 30, cr3: 70, cr5: 90, hhi: 2000 },
          },
        ],
        partners: [],
        regimes: [],
        regions: [],
        hsItems: [],
        concentration: { import: { cr1: 40, cr3: 80, cr5: 95, hhi: 2500 }, export: { cr1: 30, cr3: 70, cr5: 90, hhi: 2000 } },
        groupingTotals: { import: { product: 100000, partner: 100000, regime: 100000, region: 100000 }, export: { product: 200000, partner: 200000, regime: 200000, region: 200000 } },
        coverage: { applicableHs8: 164, receivedHs8: 164, confirmedEmptyHs8: 0, missingHs8: 0 },
        sourceBatches: ["b1"],
      });

    const avail = ["2024-01", "2024", "2026-10"];
    // 1. 先在本地和目标库写入 R1（其中 2026-10 带 2 MB 模拟大快照，确保若重复计入 R1 会超过 420 MB）
    const bigSnap2026 = makeFullSnap("2026-10", rel1, avail, 1_500_000);
    const snap2024R1 = makeFullSnap("2024", rel1, avail, 200);
    const snap202401R1 = makeFullSnap("2024-01", rel1, avail, 200);
    const snap2024R2 = makeFullSnap("2024", rel2, avail, 500);
    const snap202401R2 = makeFullSnap("2024-01", rel2, avail, 500);

    const localDb = initFreshD1Sqlite(localDbPath);
    localDb.prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('b1', 'b1.csv', 'done', 1, 0, '[]', ?)").run(ts1);
    localDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES ('b1', ?, '2024-01', 'import', 'USD', 'product', 'k1', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b1.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "a".repeat(64), ts1);
    localDb
      .prepare("INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (?, ?, NULL, 1, '[\"2024-01\",\"2026-10\"]', ?, ?)")
      .run(rel1, DICT_VERSION, JSON.stringify(avail), ts1);
    for (const [p, pl] of [
      ["2024-01", snap202401R1],
      ["2024", snap2024R1],
      ["2026-10", bigSnap2026],
    ]) {
      localDb
        .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES (?, ?, ?, ?, '[\"b1\"]', ?, ?)")
        .run(`s1-${p}`, DICT_VERSION, p, rel1, pl, ts1);
      localDb
        .prepare("INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(DICT_VERSION, p, p === "2026-10" ? 1 : 0, rel1, JSON.stringify(avail), pl, ts1);
    }
    localDb
      .prepare("INSERT INTO observation (indicator_id, period, geo, dims, value_num, value_text, unit, batch_id, object_ref, created_at, value_type) VALUES ('TRD-001', '2026-10', 'CN', '{}', 100000, NULL, 'USD', 'b1', 'trade_snapshot:202601:2026-10', ?, 'actual')")
      .run(ts1);
    localDb.close();

    initFreshD1Sqlite(targetDbPath).close();
    const baseTarget = mod.createSqliteTarget(targetDbPath);
    await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "st-bf-r1"), dictVersion: DICT_VERSION, applyRemote: true },
      baseTarget,
    );

    // 2. 本地新增 R2 仅修订历史期 2024-01 与 2024（2026-10 仍保留 rel1！）
    const localDb2 = new DatabaseSync(localDbPath);
    localDb2
      .prepare("INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (?, ?, ?, 2, '[\"2024-01\",\"2026-10\"]', ?, ?)")
      .run(rel2, DICT_VERSION, rel1, JSON.stringify(avail), ts2);
    for (const [p, pl] of [
      ["2024-01", snap202401R2],
      ["2024", snap2024R2],
    ]) {
      localDb2
        .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES (?, ?, ?, ?, '[\"b1\"]', ?, ?)")
        .run(`s2-${p}`, DICT_VERSION, p, rel2, pl, ts2);
      localDb2
        .prepare("UPDATE trade_current_snapshot SET release_id = ?, payload_json = ?, updated_at = ? WHERE period = ?")
        .run(rel2, pl, ts2, p);
    }
    localDb2.close();

    // P2-3: 模拟远端库已占 419 MB（距 420 MB 红线仅剩 1 MB）；R1 的 1.5 MB 快照已在远端，R2 仅增 ~2 KB，绝不能误报超限！
    const nearLimitTarget = {
      ...baseTarget,
      async getRemoteState(dv: string) {
        const st = await baseTarget.getRemoteState(dv);
        return { ...st, databaseSizeBytes: 419 * 1024 * 1024 };
      },
    };

    const r2Res = await mod.syncTradeReleaseToD1(
      {
        localDbPath,
        stagingDir: path.join(tmp, "st-bf-r2"),
        dictVersion: DICT_VERSION,
        applyRemote: true,
        maxRemoteMb: 420,
      },
      nearLimitTarget,
    );
    expect(r2Res.applied).toBe(true);
    expect(r2Res.preflight.skippedExistingPeriodSnapshots).toBe(3); // R1 的 3 条快照全部跳过不重复上传与计容
    expect(r2Res.preflight.rowCounts.periodSnapshots).toBe(2); // 仅同步 R2 新增的 2 条

    // P2-2: 对接真实 Hono createApp 验证历史回补态（/periods=rel2, /overview 最新月=rel1, V2 统计=rel1, /overview?period=2024=rel2）
    const serveDb = new DatabaseSync(targetDbPath);
    try {
      const d1 = createSqliteD1Adapter(serveDb);
      const app = createApp(async (c, next) => {
        c.set("db", d1);
        c.set("importMaxRows", 5000);
        await next();
      });
      const verify = await mod.verifyRemoteTradeEndpoints({
        apiUrl: "http://localhost",
        dictVersion: DICT_VERSION,
        expectedReleaseId: rel2,
        expectedLatestSnapshotReleaseId: rel1,
        expectedYearSnapshotReleaseId: rel2,
        expectedLatestPeriod: "2026-10",
        expectedAvailablePeriodsCount: 3,
        expectedYear: "2024",
        expectedPeriodForHistorical: "2024",
        expectZeroMissing: false,
        fetchImpl: (url: string) => app.request(url),
      });
      expect(verify.ok).toBe(true);
      expect(verify.checks.periods.releaseId).toBe(rel2);
      expect(verify.checks.overviewLatest.releaseId).toBe(rel1);
      expect(verify.checks.overviewYear?.releaseId).toBe(rel2);
      expect(verify.checks.statisticsV2.overallAnnualVersion).toBe(`2026-10.${rel1.slice(0, 8)}.r2`);
    } finally {
      serveDb.close();
    }
  });

  it("Slice 17 [ADR-008 §4.4]: 同步含 sameWindowTrend / trendReleaseId / trendAnchorPeriod 的就地刷新大快照严格 <= 85KB 且支持双版本重放", async () => {
    const mod = await import(SYNC_SCRIPT_HREF);
    const tmp = makeTempDir("mdes-sync-s17-");
    const localDbPath = path.join(tmp, "local-sw.sqlite");
    const targetDbPath = path.join(tmp, "target-sw.sqlite");

    const rel1 = "aaaa1111-1111-4111-8111-111111111111";
    const rel2 = "bbbb2222-2222-4222-8222-222222222222";
    const ts1 = "2026-02-01T00:00:00.000Z";
    const ts2 = "2026-11-01T00:00:00.000Z";

    const sameWindowTrend = {
      months: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
      windowLabel: "1–10月",
      anchorYear: 2026,
      points: [
        {
          period: "2025-YTD-10",
          year: 2025,
          coveredMonths: 10,
          coveredWindowMonths: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
          missingMonths: [],
          importUsd: 100_000,
          exportUsd: 200_000,
          totalUsd: 300_000,
          balanceUsd: 100_000,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
          isPartial: false,
        },
        {
          period: "2026-YTD-10",
          year: 2026,
          coveredMonths: 10,
          coveredWindowMonths: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
          missingMonths: [],
          importUsd: 120_000,
          exportUsd: 240_000,
          totalUsd: 360_000,
          balanceUsd: 120_000,
          importYoyPct: 20,
          exportYoyPct: 20,
          totalYoyPct: 20,
          isPartial: false,
        },
      ],
    };

    const makeSnapshotPayload = (opts: {
      period: string;
      releaseId: string;
      trendReleaseId: string;
      trendAnchorPeriod: string;
      availablePeriods: string[];
      sameWindowTrend: typeof sameWindowTrend | null;
      padBytes?: number;
    }) =>
      JSON.stringify({
        status: "published",
        dictVersion: DICT_VERSION,
        period: opts.period,
        source: "china_customs",
        releaseId: opts.releaseId,
        trendReleaseId: opts.trendReleaseId,
        trendAnchorPeriod: opts.trendAnchorPeriod,
        units: { amount: "USD", displayAmount: "100M_USD", share: "PCT", cr: "PCT", hhi: "0_10000" },
        availablePeriods: opts.availablePeriods,
        coverage: {
          months: [opts.period === "2025" ? "2025-01" : opts.period],
          expectedMonths: 1,
          coveredMonths: 1,
          applicableHs8Count: 1,
          coveredHs8Count: 1,
          notApplicableHs8Count: 0,
        },
        sourceBatches: [],
        totals: {
          importUsd: 100_000,
          exportUsd: 200_000,
          totalUsd: 300_000,
          balanceUsd: 100_000,
          importYoyPct: null,
          exportYoyPct: null,
          totalYoyPct: null,
        },
        groupingTotals: {
          product: { importUsd: 100_000, exportUsd: 200_000 },
          partner: { importUsd: 100_000, exportUsd: 200_000, count: 1 },
          regime: { importUsd: 100_000, exportUsd: 200_000, count: 1 },
          region: { importUsd: 100_000, exportUsd: 200_000, count: 1 },
        },
        concentration: {
          import: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
          export: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
        },
        trend: [],
        annualTrend: [
          {
            period: "2025",
            year: 2025,
            coveredMonths: 12,
            importUsd: 100_000,
            exportUsd: 200_000,
            totalUsd: 300_000,
            balanceUsd: 100_000,
            importYoyPct: null,
            exportYoyPct: null,
            totalYoyPct: null,
            isPartial: false,
          },
          ...(opts.sameWindowTrend
            ? [
                {
                  period: "2026-YTD-10",
                  year: 2026,
                  coveredMonths: 10,
                  importUsd: 120_000,
                  exportUsd: 240_000,
                  totalUsd: 360_000,
                  balanceUsd: 120_000,
                  importYoyPct: 20,
                  exportYoyPct: 20,
                  totalYoyPct: 20,
                  isPartial: true,
                },
              ]
            : []),
        ],
        sameWindowTrend: opts.sameWindowTrend,
        narrativeSummary: {
          headline: `${opts.period} 态势摘要`,
          scaleParagraph: "规模摘要",
          multiYearParagraph: opts.sameWindowTrend ? "含 2026-YTD-10 跨年趋势" : "2025 单年摘要",
          structureParagraph: "结构摘要",
          concentrationAlert: "集中度提示",
        },
        categories: [],
        partners: [],
        regimes: [],
        regions: [],
        hsItems: opts.padBytes
          ? [
              {
                hs8: "90181100",
                hs6: "901811",
                itemName: `心电图记录仪_${"甲".repeat(Math.ceil(opts.padBytes / 3))}`,
                category: "医用诊断装备",
                importUsd: 100_000,
                exportUsd: 200_000,
                balanceUsd: 100_000,
                importYoyPct: null,
                exportYoyPct: null,
                importQty1: { value: 10, unit: "台" },
                importQty2: { value: null, unit: null },
                importQty1YoyPct: null,
                exportQty1: { value: 20, unit: "台" },
                exportQty2: { value: null, unit: null },
                exportQty1YoyPct: null,
                importConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
                exportConcentration: { cr1: 100, cr3: 100, cr5: 100, hhi: 10000, partnerCount: 1 },
                topImportPartners: ["美国"],
                topExportPartners: ["美国"],
              },
            ]
          : [],
      });

    const avail1 = ["2025-12", "2025"];
    const avail2 = ["2025-12", "2025", "2026-10"];
    const snap2025FrozenR1 = makeSnapshotPayload({
      period: "2025",
      releaseId: rel1,
      trendReleaseId: rel1,
      trendAnchorPeriod: "2025-12",
      availablePeriods: avail1,
      sameWindowTrend: null,
      padBytes: 120_000,
    });
    const snap2025MutatedCurrent = makeSnapshotPayload({
      period: "2025",
      releaseId: rel1,
      trendReleaseId: rel2,
      trendAnchorPeriod: "2026-10",
      availablePeriods: avail2,
      sameWindowTrend,
      padBytes: 120_000,
    });
    const snap202512R1 = makeSnapshotPayload({
      period: "2025-12",
      releaseId: rel1,
      trendReleaseId: rel1,
      trendAnchorPeriod: "2025-12",
      availablePeriods: avail1,
      sameWindowTrend: null,
    });
    const snap202610R2 = makeSnapshotPayload({
      period: "2026-10",
      releaseId: rel2,
      trendReleaseId: rel2,
      trendAnchorPeriod: "2026-10",
      availablePeriods: avail2,
      sameWindowTrend,
      padBytes: 120_000,
    });

    const localDb = initFreshD1Sqlite(localDbPath);
    localDb
      .prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('b-sw-1', 'b1.csv', 'done', 1, 0, '[]', ?)")
      .run(ts1);
    localDb
      .prepare("INSERT INTO import_batch (id, filename, status, row_ok, row_err, errors_json, created_at) VALUES ('b-sw-2', 'b2.csv', 'done', 1, 0, '[]', ?)")
      .run(ts2);
    localDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES ('b-sw-1', ?, '2025-12', 'import', 'USD', 'product', 'k-2025-12', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b1.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "a".repeat(64), ts1);
    localDb
      .prepare(
        `INSERT INTO trade_import_batch (batch_id, dict_version, month, flow, currency, grouping, scope_key, hs8_json, empty_hs8_json, received_hs8_json, confirmed_empty_hs8_json, missing_hs8_json, filename, source_sha256, evidence_sha256s_json, row_count, publish_state, superseded_by, created_at)
         VALUES ('b-sw-2', ?, '2026-10', 'import', 'USD', 'product', 'k-2026-10', '["90181100"]', '[]', '["90181100"]', '[]', '[]', 'b2.csv', ?, '[]', 1, 'published', NULL, ?)`,
      )
      .run(DICT_VERSION, "b".repeat(64), ts2);

    localDb
      .prepare("INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (?, ?, NULL, 1, '[\"2025-12\"]', ?, ?)")
      .run(rel1, DICT_VERSION, JSON.stringify(avail1), ts1);
    localDb
      .prepare("INSERT INTO trade_release (release_id, dict_version, prev_release_id, version_seq, published_months_json, available_periods_json, created_at) VALUES (?, ?, ?, 2, '[\"2025-12\",\"2026-10\"]', ?, ?)")
      .run(rel2, DICT_VERSION, rel1, JSON.stringify(avail2), ts2);

    localDb
      .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r1-2025-12', ?, '2025-12', ?, '[\"b-sw-1\"]', ?, ?)")
      .run(DICT_VERSION, rel1, snap202512R1, ts1);
    localDb
      .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r1-2025', ?, '2025', ?, '[\"b-sw-1\"]', ?, ?)")
      .run(DICT_VERSION, rel1, snap2025FrozenR1, ts1);
    localDb
      .prepare("INSERT INTO trade_period_snapshot (snapshot_id, dict_version, period, release_id, source_batches_json, payload_json, created_at) VALUES ('s-r2-2026-10', ?, '2026-10', ?, '[\"b-sw-2\"]', ?, ?)")
      .run(DICT_VERSION, rel2, snap202610R2, ts2);

    localDb
      .prepare("INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (?, '2025-12', 0, ?, ?, ?, ?)")
      .run(DICT_VERSION, rel1, JSON.stringify(avail2), snap202512R1, ts1);
    localDb
      .prepare("INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (?, '2025', 0, ?, ?, ?, ?)")
      .run(DICT_VERSION, rel1, JSON.stringify(avail2), snap2025MutatedCurrent, ts1);
    localDb
      .prepare("INSERT INTO trade_current_snapshot (dict_version, period, is_latest_month, release_id, available_periods_json, payload_json, updated_at) VALUES (?, '2026-10', 1, ?, ?, ?, ?)")
      .run(DICT_VERSION, rel2, JSON.stringify(avail2), snap202610R2, ts2);
    localDb.close();

    initFreshD1Sqlite(targetDbPath).close();
    const target = mod.createSqliteTarget(targetDbPath);

    const syncRes = await mod.syncTradeReleaseToD1(
      { localDbPath, stagingDir: path.join(tmp, "st-s17"), dictVersion: DICT_VERSION, applyRemote: true },
      target,
    );
    expect(syncRes.applied).toBe(true);
    expect(syncRes.plan.maxStatementBytesObserved).toBeLessThanOrEqual(85_000);
    for (const chunk of syncRes.plan.chunks) {
      const sqlText = fs.readFileSync(chunk.filePath, "utf8");
      for (const stmt of mod.splitSqlStatementsForCheck(sqlText)) {
        expect(Buffer.byteLength(stmt, "utf8")).toBeLessThanOrEqual(85_000);
      }
    }

    // 经真实 Hono app 核验同步后的当前态与双版本锁版重放
    const serveDb = new DatabaseSync(targetDbPath);
    try {
      const d1 = createSqliteD1Adapter(serveDb);
      const app = createApp(async (c, next) => {
        c.set("db", d1);
        c.set("importMaxRows", 5000);
        await next();
      });

      const cur2025 = (await (await app.request(`/api/trade/overview?dictVersion=${DICT_VERSION}&period=2025`)).json()) as {
        releaseId: string;
        trendReleaseId: string;
        trendAnchorPeriod: string;
        sameWindowTrend: { windowLabel: string; points: Array<{ year: number }> } | null;
      };
      expect(cur2025.releaseId).toBe(rel1);
      expect(cur2025.trendReleaseId).toBe(rel2);
      expect(cur2025.trendAnchorPeriod).toBe("2026-10");
      expect(cur2025.sameWindowTrend?.windowLabel).toBe("1–10月");
      expect(cur2025.sameWindowTrend?.points.map((p) => p.year)).toEqual([2025, 2026]);

      const lockedR1 = (await (
        await app.request(`/api/trade/overview?dictVersion=${DICT_VERSION}&period=2025&releaseId=${rel1}`)
      ).json()) as {
        releaseId: string;
        trendReleaseId: string;
        trendAnchorPeriod: string;
        sameWindowTrend: unknown;
      };
      expect(lockedR1.releaseId).toBe(rel1);
      expect(lockedR1.trendReleaseId).toBe(rel1);
      expect(lockedR1.trendAnchorPeriod).toBe("2025-12");
      expect(lockedR1.sameWindowTrend).toBeNull();

      const lockedR2 = (await (
        await app.request(`/api/trade/overview?dictVersion=${DICT_VERSION}&period=2026-10&releaseId=${rel2}`)
      ).json()) as {
        releaseId: string;
        sameWindowTrend: { windowLabel: string } | null;
      };
      expect(lockedR2.releaseId).toBe(rel2);
      expect(lockedR2.sameWindowTrend?.windowLabel).toBe("1–10月");
    } finally {
      serveDb.close();
    }
  });
});
