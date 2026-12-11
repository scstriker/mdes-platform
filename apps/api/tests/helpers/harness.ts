import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { seedStatements, seedTradeDictStatements } from "../../src/seed";

/**
 * 在 Miniflare（workerd + 本地 D1，与线上同一套 SQLite 行为）里跑真实的 Worker。
 * 每个 harness 一个全新的库；请求经 dispatchFetch 发给 Worker。
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(here, "../..");
export const SAMPLE_CSV = readFileSync(path.resolve(API_ROOT, "../../data/samples/trd_sample.csv"), "utf8");

let bundlePromise: Promise<string> | null = null;
function bundle() {
  bundlePromise ??= (async () => {
    // 打包结果放在项目目录里（.wrangler/ 已忽略）：workerd 不允许模块路径用 .. 跳出启动目录
    const dir = path.join(API_ROOT, ".wrangler/test");
    mkdirSync(dir, { recursive: true });
    const outfile = path.join(dir, `harness-${process.pid}-${Date.now()}.mjs`);
    await build({
      entryPoints: [path.join(here, "harness-worker.ts")],
      bundle: true,
      format: "esm",
      platform: "browser",
      conditions: ["workerd", "worker", "browser"],
      target: "es2022",
      outfile,
      logLevel: "silent",
    });
    return outfile;
  })();
  return bundlePromise;
}

/** 按文件名顺序读取全部迁移文件并拆分为 SQL 语句 */
export function migrationStatements(): string[] {
  const migDir = path.join(API_ROOT, "migrations");
  const files = readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
  const out: string[] = [];
  for (const file of files) {
    const text = readFileSync(path.join(migDir, file), "utf8");
    const stmts = text
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n")
      .split(/;\s*\n/)
      .map((s) => s.trim().replace(/;$/, ""))
      .filter(Boolean);
    out.push(...stmts);
  }
  return out;
}

let seq = 0;

export async function startHarness({
  maxRows = 5000,
  withDb = true,
  migrate = true,
  seed = true,
  enableTradeWrite = true,
  tradeWriteToken,
  enableLocalCsvImport = true,
  csvImportAdminToken,
}: {
  maxRows?: number;
  withDb?: boolean;
  migrate?: boolean;
  seed?: boolean;
  enableTradeWrite?: boolean;
  tradeWriteToken?: string;
  enableLocalCsvImport?: boolean;
  csvImportAdminToken?: string;
} = {}) {
  const bindings: Record<string, string> = {
    IMPORT_MAX_ROWS: String(maxRows),
    ENABLE_TEST_HOOKS: "1",
  };
  if (enableTradeWrite) {
    bindings.ENABLE_TRADE_WRITE = "1";
  }
  if (tradeWriteToken !== undefined) {
    bindings.TRADE_WRITE_TOKEN = tradeWriteToken;
  }
  if (enableLocalCsvImport) {
    bindings.ENABLE_LOCAL_CSV_IMPORT = "1";
  }
  if (csvImportAdminToken !== undefined) {
    bindings.CSV_IMPORT_ADMIN_TOKEN = csvImportAdminToken;
  }
  const mf = new Miniflare({
    cf: false,
    modules: true,
    scriptPath: await bundle(),
    compatibilityDate: "2026-07-01",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: withDb ? { DB: `mdes-test-${process.pid}-${++seq}` } : undefined,
    bindings,
  });
  await mf.ready;

  const request = async (p: string, init?: RequestInit) => {
    let next = init;
    if (init?.body instanceof FormData) {
      // Miniflare 自带的 undici 不认 Node 的 FormData：先用 Node 的 Request 编码成 multipart 字节
      const encoded = new Request("http://localhost", { method: init.method ?? "POST", body: init.body });
      next = {
        ...init,
        body: await encoded.arrayBuffer(),
        headers: { ...(init.headers as Record<string, string>), "content-type": encoded.headers.get("content-type")! },
      };
    }
    const targetUrl = /^https?:\/\//i.test(p) ? p : `http://localhost${p}`;
    const res = await mf.dispatchFetch(targetUrl, next as never);
    return res as unknown as Response;
  };
  const post = (p: string, body: unknown) =>
    request(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const sql = async (statements: string[]) => {
    const res = await post("/__test/sql", { statements });
    if (!res.ok) throw new Error(`SQL 执行失败：${await res.text()}`);
  };
  const query = async <T = Record<string, unknown>>(q: string) =>
    (await (await post("/__test/query", { sql: q })).json()) as T[];
  const queryWithMeta = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) =>
    (await (await post("/__test/query-meta", { sql: q, params })).json()) as {
      results: T[];
      meta: { rows_read?: number; rows_written?: number; duration?: number };
    };

  if (withDb && migrate) await sql(migrationStatements());
  if (withDb && seed) await sql(seedStatements());

  return {
    request,
    post,
    sql,
    query,
    queryWithMeta,
    reset: async () => {
      await sql([
        "delete from trade_publish_staged_observation",
        "delete from trade_publish_staged_snapshot",
        "delete from trade_current_snapshot",
        "delete from trade_period_snapshot",
        "delete from trade_release",
        "delete from trade_reconciliation_log",
        "delete from trade_active_scope",
        "delete from trade_active_hs8_slot",
        "delete from trade_batch_evidence",
        "delete from trade_hs_coverage",
        "delete from trade_fact",
        "delete from trade_import_batch",
        "delete from observation",
        "delete from import_batch",
        "delete from document_chunk",
        "delete from document",
        "delete from trade_hs_year_applicability",
      ]);
      if (seed) {
        await sql(seedTradeDictStatements());
      }
    },
    dispose: () => mf.dispose(),
  };
}

export type Harness = Awaited<ReturnType<typeof startHarness>>;

export function csvUpload(csv: string, filename = "upload.csv"): RequestInit {
  const form = new FormData();
  form.append("file", new File([csv], filename, { type: "text/csv" }));
  return { method: "POST", body: form };
}
