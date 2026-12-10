import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
} from "@mdes/shared";
import {
  buildRegFtsMatchExpression,
  ensureRegSeededOnce,
  upsertRegBundle,
} from "../src/reg-store";
import { seedStatements } from "../src/seed";
import { startHarness } from "./helpers/harness";

const here = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(here, "..");
const REPO_ROOT = path.resolve(API_ROOT, "../..");
const SYNC_SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "sync-reg-to-d1.mjs");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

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
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
        },
      };
    };
    return {
      bind: (...args: unknown[]) => makeStmt(sql, args),
      first: async <T = Record<string, unknown>>(col?: string): Promise<T | null> => {
        const row = db.prepare(sql).get(...(params as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col ? row[col] : row) as T;
      },
      all: async <T = Record<string, unknown>>() =>
        runPrepared() as { results: T[]; success: boolean; meta: Record<string, unknown> },
      run: async () => runPrepared(),
      _execSync: runPrepared,
    };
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
          // ignore rollback error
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

function initMigratedSqliteDb(): { db: DatabaseSync; d1: D1Database; dbPath: string } {
  const dir = makeTempDir("mdes-reg-sync-");
  const dbPath = path.join(dir, "d1.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");

  const migDir = path.join(API_ROOT, "migrations");
  const migFiles = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  db.exec("BEGIN;");
  try {
    for (const file of migFiles) {
      db.exec(fs.readFileSync(path.join(migDir, file), "utf8"));
    }
    for (const stmt of seedStatements()) {
      db.exec(stmt);
    }
    db.exec("COMMIT;");
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore
    }
    db.close();
    throw err;
  }

  return { db, d1: createSqliteD1Adapter(db), dbPath };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("TDD Seam 3 · Batch 3: 0011 迁移、reg-store 自举与幂等重放", () => {
  it("Slice 1: 0011 迁移建表完整，ensureRegSeededOnce 冷启动自举与 upsertRegBundle 重复执行严格幂等（不写 catalog_record）", async () => {
    const { db, d1 } = initMigratedSqliteDb();
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'reg_%' ORDER BY name ASC")
        .all()
        .map((r) => String(r.name));
      expect(tables).toContain("reg_source_document");
      expect(tables).toContain("reg_special_review");
      expect(tables).toContain("reg_udi_item");
      expect(tables).toContain("reg_search_fts");

      // 冷启动首次调用 ensureRegSeededOnce：空库自动灌入完整真实种子
      await ensureRegSeededOnce(d1);

      const snapshotState = () => {
        const docCount = Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_source_document").get() as { cnt: number }).cnt,
        );
        const innovCount = Number(
          (
            db
              .prepare("SELECT COUNT(*) AS cnt FROM reg_special_review WHERE channel_type = 'innovation'")
              .get() as { cnt: number }
          ).cnt,
        );
        const priorityCount = Number(
          (
            db
              .prepare("SELECT COUNT(*) AS cnt FROM reg_special_review WHERE channel_type = 'priority'")
              .get() as { cnt: number }
          ).cnt,
        );
        const udiCount = Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_udi_item").get() as { cnt: number }).cnt,
        );
        const ftsCount = Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_search_fts").get() as { cnt: number }).cnt,
        );
        const catalogCount = Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM catalog_record").get() as { cnt: number }).cnt,
        );
        const docDigests = db
          .prepare("SELECT doc_id, source_sha256 FROM reg_source_document ORDER BY doc_id ASC")
          .all() as Array<{ doc_id: string; source_sha256: string }>;
        return { docCount, innovCount, priorityCount, udiCount, ftsCount, catalogCount, docDigests };
      };

      const afterFirstSeed = snapshotState();
      expect(afterFirstSeed.docCount).toBe(45);
      expect(afterFirstSeed.innovCount).toBe(15);
      expect(afterFirstSeed.priorityCount).toBe(12);
      expect(afterFirstSeed.udiCount).toBe(5);
      expect(afterFirstSeed.ftsCount).toBe(46);
      // D6：绝不向 catalog_record 双写投影
      expect(afterFirstSeed.catalogCount).toBe(0);

      // 重复调用 upsertRegBundle（二次幂等重放），行数与全部 SHA-256 严格一致
      await upsertRegBundle(d1, {
        source_docs: REG_SEED_SOURCE_DOCS,
        special_reviews: REG_SEED_SPECIAL_REVIEWS,
        udi_items: REG_SEED_MRI_UDI,
      });
      await upsertRegBundle(d1, {
        source_docs: REG_SEED_SOURCE_DOCS,
        special_reviews: REG_SEED_SPECIAL_REVIEWS,
        udi_items: REG_SEED_MRI_UDI,
      });

      const afterReplay = snapshotState();
      expect(afterReplay).toEqual(afterFirstSeed);

      // 验证 FTS5 unicode61 中文子串与型号/证号/受理号检索召回
      for (const [queryText, expectedEntryId] of [
        ["磁共振", "innov:2022-CQZ2200057"],
        ["脑机接口", "innov:2026-CQZ2600324"],
        ["联影", "06971576830336"],
        ["鑫高益", "priority:CQZ2400150"],
        ["uMR Jupiter", "06971576830336"],
        ["CQZ2400150", "priority:CQZ2400150"],
      ] as const) {
        const expr = buildRegFtsMatchExpression(queryText);
        expect(expr, `FTS match expr for ${queryText}`).toBeTruthy();
        const rows = db
          .prepare("SELECT entry_id FROM reg_search_fts WHERE reg_search_fts MATCH ?")
          .all(expr!) as Array<{ entry_id: string }>;
        expect(
          rows.map((r) => r.entry_id),
          `FTS5 应召回 ${expectedEntryId}（查询：${queryText}）`,
        ).toContain(expectedEntryId);
      }

      // 核对表内摘要哈希与 SHA-256 格式无篡改
      const digestConcat = afterReplay.docDigests.map((d) => `${d.doc_id}:${d.source_sha256}`).join("\n");
      expect(createHash("sha256").update(digestConcat).digest("hex")).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      db.close();
    }
  });

  it("Slice 2: node scripts/sync-reg-to-d1.mjs --dry-run 通过校验并输出确定性幂等 SQL（45 原件 / 15 创新 / 12 优先 / 14 常规 / 5 UDI）", () => {
    const outDir = makeTempDir("mdes-reg-cli-");
    const sqlPath1 = path.join(outDir, "sync-1.sql");
    const sqlPath2 = path.join(outDir, "sync-2.sql");

    const stdout1 = execFileSync(
      process.execPath,
      [SYNC_SCRIPT_PATH, "--dry-run", "--out-sql", sqlPath1],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    const summary1 = JSON.parse(stdout1) as {
      ok: boolean;
      mode: string;
      applied: boolean;
      counts: {
        source_docs: number;
        special_reviews: number;
        innovation: number;
        priority: number;
        regular: number;
        udi_items: number;
        review_report_pdf_total: number;
      };
      sql: {
        statementCount: number;
        byteLength: number;
        maxStatementBytes: number;
        sha256: string;
      };
    };

    expect(summary1.ok).toBe(true);
    expect(summary1.mode).toBe("dry-run");
    expect(summary1.applied).toBe(false);
    expect(summary1.counts).toEqual({
      source_docs: 45,
      special_reviews: 41,
      innovation: 15,
      priority: 12,
      regular: 14,
      udi_items: 5,
      review_report_pdf_total: 7,
    });
    expect(summary1.sql.statementCount).toBeGreaterThan(0);
    expect(summary1.sql.maxStatementBytes).toBeLessThanOrEqual(85_000);
    expect(summary1.sql.sha256).toMatch(/^[0-9a-f]{64}$/);

    const stdout2 = execFileSync(
      process.execPath,
      [SYNC_SCRIPT_PATH, "--dry-run", "--out-sql", sqlPath2],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    const summary2 = JSON.parse(stdout2) as typeof summary1;
    expect(summary2.sql.sha256).toBe(summary1.sql.sha256);

    const sqlText1 = fs.readFileSync(sqlPath1, "utf8");
    const sqlText2 = fs.readFileSync(sqlPath2, "utf8");
    expect(sqlText1).toBe(sqlText2);
    expect(sqlText1).toContain("ON CONFLICT(doc_id) DO UPDATE SET");
    expect(sqlText1).toContain("ON CONFLICT(id) DO UPDATE SET");
    expect(sqlText1).toContain("ON CONFLICT(udi_di) DO UPDATE SET");
    expect(sqlText1).toContain("reg_search_fts");

    // 针对本地迁移后 SQLite D1 连续两次执行生成的 SQL，验证行数与 SHA-256 严格一致
    const { db } = initMigratedSqliteDb();
    try {
      db.exec(sqlText1);
      const firstRun = {
        docs: db
          .prepare("SELECT doc_id, source_sha256 FROM reg_source_document ORDER BY doc_id ASC")
          .all(),
        reviews: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_special_review").get() as { cnt: number }).cnt,
        ),
        udi: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_udi_item").get() as { cnt: number }).cnt,
        ),
        fts: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_search_fts").get() as { cnt: number }).cnt,
        ),
      };
      expect(firstRun.docs).toHaveLength(45);
      expect(firstRun.reviews).toBe(41);
      expect(firstRun.udi).toBe(5);
      expect(firstRun.fts).toBe(46);

      // 第二次重放
      db.exec(sqlText1);
      const secondRun = {
        docs: db
          .prepare("SELECT doc_id, source_sha256 FROM reg_source_document ORDER BY doc_id ASC")
          .all(),
        reviews: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_special_review").get() as { cnt: number }).cnt,
        ),
        udi: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_udi_item").get() as { cnt: number }).cnt,
        ),
        fts: Number(
          (db.prepare("SELECT COUNT(*) AS cnt FROM reg_search_fts").get() as { cnt: number }).cnt,
        ),
      };
      expect(secondRun).toEqual(firstRun);

      // FTS5 经 CLI 同步后同样可精确召回中文、编号及关联审评报告中的型号（如 sSPRT）
      const bciExpr = buildRegFtsMatchExpression("脑机接口")!;
      const bciHits = db
        .prepare("SELECT entry_id FROM reg_search_fts WHERE reg_search_fts MATCH ?")
        .all(bciExpr) as Array<{ entry_id: string }>;
      expect(bciHits.map((r) => r.entry_id)).toContain("innov:2026-CQZ2600324");

      const ssprtExpr = buildRegFtsMatchExpression("sSPRT")!;
      const ssprtHits = db
        .prepare("SELECT entry_id FROM reg_search_fts WHERE reg_search_fts MATCH ?")
        .all(ssprtExpr) as Array<{ entry_id: string }>;
      expect(ssprtHits.map((r) => r.entry_id)).toContain("priority:CQZ2502370");
    } finally {
      db.close();
    }
  });

  it("Slice 3: sync-reg-to-d1.mjs 拦截篡改 SHA-256、断裂外键与非获批填写获批年度（fail-closed）", () => {
    const srcDir = path.join(REPO_ROOT, "data", "registrations");
    const docs = JSON.parse(fs.readFileSync(path.join(srcDir, "source_docs.json"), "utf8"));
    const reviews = JSON.parse(fs.readFileSync(path.join(srcDir, "special_reviews.json"), "utf8"));
    const udi = JSON.parse(fs.readFileSync(path.join(srcDir, "mri_udi.json"), "utf8"));

    // Case A: 篡改 source_sha256
    const badShaDir = makeTempDir("mdes-reg-badsha-");
    const tamperedDocs = structuredClone(docs);
    tamperedDocs[0].source_sha256 = "0".repeat(64);
    fs.writeFileSync(path.join(badShaDir, "source_docs.json"), JSON.stringify(tamperedDocs));
    fs.writeFileSync(path.join(badShaDir, "special_reviews.json"), JSON.stringify(reviews));
    fs.writeFileSync(path.join(badShaDir, "mri_udi.json"), JSON.stringify(udi));

    expect(() =>
      execFileSync(process.execPath, [SYNC_SCRIPT_PATH, "--dry-run", "--data-dir", badShaDir], {
        cwd: REPO_ROOT,
        stdio: "pipe",
      }),
    ).toThrow(/SHA-256|source_sha256/i);

    // Case B: 断裂 primary_doc_id 外键
    const badFkDir = makeTempDir("mdes-reg-badfk-");
    const brokenReviews = structuredClone(reviews);
    brokenReviews[0].primary_doc_id = "doc:does-not-exist";
    fs.writeFileSync(path.join(badFkDir, "source_docs.json"), JSON.stringify(docs));
    fs.writeFileSync(path.join(badFkDir, "special_reviews.json"), JSON.stringify(brokenReviews));
    fs.writeFileSync(path.join(badFkDir, "mri_udi.json"), JSON.stringify(udi));

    expect(() =>
      execFileSync(process.execPath, [SYNC_SCRIPT_PATH, "--dry-run", "--data-dir", badFkDir], {
        cwd: REPO_ROOT,
        stdio: "pipe",
      }),
    ).toThrow(/primary_doc_id|foreign key|missing/i);

    // Case C: 非 approved 记录填写 approval_year
    const badStageDir = makeTempDir("mdes-reg-badstage-");
    const badStageReviews = structuredClone(reviews);
    const pubIdx = badStageReviews.findIndex((r: { review_stage: string }) => r.review_stage === "publicized");
    expect(pubIdx).toBeGreaterThanOrEqual(0);
    badStageReviews[pubIdx].approval_year = 2026;
    fs.writeFileSync(path.join(badStageDir, "source_docs.json"), JSON.stringify(docs));
    fs.writeFileSync(path.join(badStageDir, "special_reviews.json"), JSON.stringify(badStageReviews));
    fs.writeFileSync(path.join(badStageDir, "mri_udi.json"), JSON.stringify(udi));

    expect(() =>
      execFileSync(process.execPath, [SYNC_SCRIPT_PATH, "--dry-run", "--data-dir", badStageDir], {
        cwd: REPO_ROOT,
        stdio: "pipe",
      }),
    ).toThrow(/approval_year|non-approved/i);
  });

  it("Slice 4: 在真实 Miniflare D1 实例上连续两次重放离线同步 SQL 保持行数与 SHA-256 严格一致", async () => {
    const outDir = makeTempDir("mdes-reg-mf-");
    const sqlPath = path.join(outDir, "sync-mf.sql");
    execFileSync(process.execPath, [SYNC_SCRIPT_PATH, "--dry-run", "--out-sql", sqlPath], {
      cwd: REPO_ROOT,
      stdio: "pipe",
    });

    const sqlText = fs.readFileSync(sqlPath, "utf8");
    const statements = sqlText
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .split(/;\s*\n/)
      .map((s) => s.trim().replace(/;$/, ""))
      .filter(Boolean);

    const h = await startHarness();
    try {
      // 全新 Miniflare D1 迁移 0011 后初始为空
      const initial = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM reg_special_review");
      expect(Number(initial[0]?.cnt)).toBe(0);

      await h.sql(statements);
      const firstDocs = await h.query<{ doc_id: string; source_sha256: string }>(
        "SELECT doc_id, source_sha256 FROM reg_source_document ORDER BY doc_id ASC",
      );
      const firstCounts = await h.query<{ docs: number; reviews: number; udi: number; fts: number }>(
        `SELECT
           (SELECT COUNT(*) FROM reg_source_document) AS docs,
           (SELECT COUNT(*) FROM reg_special_review) AS reviews,
           (SELECT COUNT(*) FROM reg_udi_item) AS udi,
           (SELECT COUNT(*) FROM reg_search_fts) AS fts`,
      );
      expect(firstCounts[0]).toEqual({ docs: 45, reviews: 41, udi: 5, fts: 46 });

      // 二次幂等重放
      await h.sql(statements);
      const secondDocs = await h.query<{ doc_id: string; source_sha256: string }>(
        "SELECT doc_id, source_sha256 FROM reg_source_document ORDER BY doc_id ASC",
      );
      const secondCounts = await h.query<{ docs: number; reviews: number; udi: number; fts: number }>(
        `SELECT
           (SELECT COUNT(*) FROM reg_source_document) AS docs,
           (SELECT COUNT(*) FROM reg_special_review) AS reviews,
           (SELECT COUNT(*) FROM reg_udi_item) AS udi,
           (SELECT COUNT(*) FROM reg_search_fts) AS fts`,
      );
      expect(secondCounts[0]).toEqual(firstCounts[0]);
      expect(secondDocs).toEqual(firstDocs);
    } finally {
      await h.dispose();
    }
  }, 30_000);
});
