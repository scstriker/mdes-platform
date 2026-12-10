#!/usr/bin/env node
/**
 * 离线校验并将 data/registrations/{source_docs,special_reviews,mri_udi}.json
 * 生成确定性幂等 SQL（ON CONFLICT DO UPDATE + reg_search_fts 同步），同步到本地或远端 Cloudflare D1。
 *
 * 用法：
 *   node scripts/sync-reg-to-d1.mjs --dry-run
 *   node scripts/sync-reg-to-d1.mjs --apply-local [--persist-to <dir>]
 *   node scripts/sync-reg-to-d1.mjs --apply-remote [--database mdes]
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tsImport } from "tsx/esm/api";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, "..");
export const API_ROOT = path.join(REPO_ROOT, "apps", "api");
export const DEFAULT_DATA_DIR = path.join(REPO_ROOT, "data", "registrations");
export const DEFAULT_DATABASE_NAME = "mdes";
export const MAX_STATEMENT_BYTES = 85_000;

let cachedModulesPromise = null;

async function loadWorkspaceModules() {
  if (!cachedModulesPromise) {
    cachedModulesPromise = (async () => {
      const sharedEntry = pathToFileURL(path.join(REPO_ROOT, "packages", "shared", "src", "index.ts")).href;
      const regStoreEntry = pathToFileURL(path.join(API_ROOT, "src", "reg-store.ts")).href;
      const [shared, regStore] = await Promise.all([
        tsImport(sharedEntry, import.meta.url),
        tsImport(regStoreEntry, import.meta.url),
      ]);
      return { shared, regStore };
    })();
  }
  return cachedModulesPromise;
}

function requireValue(argv, index, flag) {
  const next = argv[index + 1];
  if (next === undefined || next.startsWith("--")) {
    throw new Error(`INVALID_CLI_OPTION: missing value for ${flag}`);
  }
  return next;
}

export function parseArgs(argv) {
  const opts = {
    mode: "dry-run", // 'dry-run' | 'apply-local' | 'apply-remote'
    dataDir: DEFAULT_DATA_DIR,
    databaseName: DEFAULT_DATABASE_NAME,
    persistTo: "",
    outSql: "",
    help: false,
  };

  let modeFlags = 0;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") {
      opts.mode = "dry-run";
      modeFlags += 1;
    } else if (a === "--apply-local") {
      opts.mode = "apply-local";
      modeFlags += 1;
    } else if (a === "--apply-remote") {
      opts.mode = "apply-remote";
      modeFlags += 1;
    } else if (a === "--data-dir") {
      opts.dataDir = path.resolve(requireValue(argv, i++, a));
    } else if (a === "--database") {
      opts.databaseName = String(requireValue(argv, i++, a)).trim();
    } else if (a === "--persist-to") {
      opts.persistTo = path.resolve(requireValue(argv, i++, a));
    } else if (a === "--out-sql") {
      opts.outSql = path.resolve(requireValue(argv, i++, a));
    } else if (a === "--help" || a === "-h") {
      opts.help = true;
    } else {
      throw new Error(`INVALID_CLI_OPTION: unknown option '${a}' (use --help)`);
    }
  }

  if (modeFlags > 1) {
    throw new Error("INVALID_CLI_OPTION: specify at most one of --dry-run, --apply-local, --apply-remote");
  }
  if (!opts.databaseName) {
    throw new Error("INVALID_CLI_OPTION: --database must not be empty");
  }
  return opts;
}

function cmpAscii(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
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

function readJsonArrayFile(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`REG_DATA_MISSING: missing ${label} file at ${filePath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`REG_JSON_INVALID: failed to parse ${label} (${filePath}): ${err.message}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`REG_JSON_INVALID: ${label} must be a JSON array`);
  }
  return parsed;
}

/**
 * 读取并强校验 data/registrations/*.json（调用 @mdes/shared 校验器、SHA-256 核验与外键闭合检查）。
 */
export async function loadAndValidateRegData(dataDir = DEFAULT_DATA_DIR) {
  const { shared } = await loadWorkspaceModules();
  const {
    validateSourceDocPayload,
    validateSpecialReviewPayload,
    validateUdiPayload,
    computeSourceDocSha256,
    computeReviewStageStats,
  } = shared;

  const sourceDocsPath = path.join(dataDir, "source_docs.json");
  const specialReviewsPath = path.join(dataDir, "special_reviews.json");
  const mriUdiPath = path.join(dataDir, "mri_udi.json");

  const rawDocs = readJsonArrayFile(sourceDocsPath, "source_docs.json");
  const rawReviews = readJsonArrayFile(specialReviewsPath, "special_reviews.json");
  const rawUdi = readJsonArrayFile(mriUdiPath, "mri_udi.json");

  const errors = [];
  const docMap = new Map();
  const sourceDocs = [];

  for (let i = 0; i < rawDocs.length; i++) {
    const res = validateSourceDocPayload(rawDocs[i]);
    if (!res.ok) {
      for (const e of res.errors) {
        errors.push(`source_docs[${i}].${e.field}: ${e.reason}`);
      }
      continue;
    }
    const doc = res.value;
    if (docMap.has(doc.doc_id)) {
      errors.push(`source_docs[${i}].doc_id: duplicate doc_id '${doc.doc_id}'`);
      continue;
    }
    const expectedSha = computeSourceDocSha256(doc);
    if (doc.source_sha256 !== expectedSha) {
      errors.push(
        `source_docs[${i}].source_sha256: SHA-256 mismatch for '${doc.doc_id}' (got ${doc.source_sha256}, expected ${expectedSha})`,
      );
      continue;
    }
    docMap.set(doc.doc_id, doc);
    sourceDocs.push(doc);
  }

  const reviewIds = new Set();
  const specialReviews = [];

  for (let i = 0; i < rawReviews.length; i++) {
    const res = validateSpecialReviewPayload(rawReviews[i]);
    if (!res.ok) {
      for (const e of res.errors) {
        errors.push(`special_reviews[${i}].${e.field}: ${e.reason}`);
      }
      continue;
    }
    const review = res.value;
    if (reviewIds.has(review.id)) {
      errors.push(`special_reviews[${i}].id: duplicate review id '${review.id}'`);
      continue;
    }
    if (!docMap.has(review.primary_doc_id)) {
      errors.push(
        `special_reviews[${i}].primary_doc_id: foreign key missing in source_docs.json ('${review.primary_doc_id}')`,
      );
      continue;
    }
    if (review.review_report_doc_id !== null) {
      const pdfDoc = docMap.get(review.review_report_doc_id);
      if (!pdfDoc) {
        errors.push(
          `special_reviews[${i}].review_report_doc_id: foreign key missing in source_docs.json ('${review.review_report_doc_id}')`,
        );
        continue;
      }
      if (pdfDoc.doc_type !== "cmde_review_report_pdf") {
        errors.push(
          `special_reviews[${i}].review_report_doc_id: referenced doc '${review.review_report_doc_id}' must have doc_type 'cmde_review_report_pdf'`,
        );
        continue;
      }
    }
    reviewIds.add(review.id);
    specialReviews.push(review);
  }

  const udiIds = new Set();
  const udiItems = [];

  for (let i = 0; i < rawUdi.length; i++) {
    const res = validateUdiPayload(rawUdi[i]);
    if (!res.ok) {
      for (const e of res.errors) {
        errors.push(`mri_udi[${i}].${e.field}: ${e.reason}`);
      }
      continue;
    }
    const udi = res.value;
    if (udiIds.has(udi.udi_di)) {
      errors.push(`mri_udi[${i}].udi_di: duplicate udi_di '${udi.udi_di}'`);
      continue;
    }
    udiIds.add(udi.udi_di);
    udiItems.push(udi);
  }

  if (errors.length > 0) {
    throw new Error(
      `REG_VALIDATION_FAILED (${errors.length} error${errors.length === 1 ? "" : "s"}):\n- ${errors.slice(0, 20).join("\n- ")}`,
    );
  }

  sourceDocs.sort((a, b) => cmpAscii(a.doc_id, b.doc_id));
  specialReviews.sort((a, b) => cmpAscii(a.id, b.id));
  udiItems.sort((a, b) => cmpAscii(a.udi_di, b.udi_di));

  const stats = computeReviewStageStats(specialReviews, udiItems);
  const totalBytes =
    fs.statSync(sourceDocsPath).size +
    fs.statSync(specialReviewsPath).size +
    fs.statSync(mriUdiPath).size;

  return {
    dataDir,
    totalBytes,
    source_docs: sourceDocs,
    special_reviews: specialReviews,
    udi_items: udiItems,
    stats,
  };
}

/**
 * 生成确定性幂等 SQL 语句数组（供本地/远端 D1 重复执行保持行数与 SHA-256 严格一致）。
 */
export async function generateRegSyncStatements(bundle) {
  const { regStore } = await loadWorkspaceModules();
  const { buildRegReviewFtsEntry, buildRegUdiFtsEntry } = regStore;

  const statements = [];

  for (const doc of bundle.source_docs) {
    const vals = [
      sqlLiteral(doc.doc_id),
      sqlLiteral(doc.doc_type),
      sqlLiteral(doc.title),
      sqlLiteral(doc.source_org),
      sqlLiteral(doc.source_url),
      sqlLiteral(doc.source_sha256),
      sqlLiteral(doc.published_date),
      sqlLiteral(doc.page_count),
      sqlLiteral(doc.excerpt_page),
      sqlLiteral(doc.excerpt_text),
      sqlLiteral(JSON.stringify(doc.parsed_json ?? {})),
      sqlLiteral(doc.parser_version),
      sqlLiteral(doc.fetched_at),
    ].join(", ");
    statements.push(
      `INSERT INTO reg_source_document (doc_id, doc_type, title, source_org, source_url, source_sha256, published_date, page_count, excerpt_page, excerpt_text, parsed_json, parser_version, fetched_at) ` +
        `VALUES (${vals}) ` +
        `ON CONFLICT(doc_id) DO UPDATE SET doc_type = excluded.doc_type, title = excluded.title, source_org = excluded.source_org, source_url = excluded.source_url, source_sha256 = excluded.source_sha256, published_date = excluded.published_date, page_count = excluded.page_count, excerpt_page = excluded.excerpt_page, excerpt_text = excluded.excerpt_text, parsed_json = excluded.parsed_json, parser_version = excluded.parser_version, fetched_at = excluded.fetched_at`,
    );
  }

  const docMap = new Map(bundle.source_docs.map((doc) => [doc.doc_id, doc]));

  const reviewFtsEntries = [];
  for (const r of bundle.special_reviews) {
    const vals = [
      sqlLiteral(r.id),
      sqlLiteral(r.channel_type),
      sqlLiteral(r.v3_seq),
      sqlLiteral(r.indicator_id),
      sqlLiteral(r.acceptance_or_batch_no),
      sqlLiteral(r.product_name),
      sqlLiteral(r.product_category),
      sqlLiteral(r.applicant_name),
      sqlLiteral(r.enterprise_slug),
      sqlLiteral(r.region),
      sqlLiteral(r.apply_year),
      sqlLiteral(r.apply_or_publicity_date),
      sqlLiteral(r.review_stage),
      sqlLiteral(r.review_stage === "approved" ? r.approval_year : null),
      sqlLiteral(r.review_stage === "approved" ? r.approval_date : null),
      sqlLiteral(r.reg_no),
      sqlLiteral(r.reason_or_highlight),
      sqlLiteral(r.primary_doc_id),
      sqlLiteral(r.review_report_doc_id),
      sqlLiteral(r.batch_id),
      sqlLiteral(r.updated_at),
    ].join(", ");
    statements.push(
      `INSERT INTO reg_special_review (id, channel_type, v3_seq, indicator_id, acceptance_or_batch_no, product_name, product_category, applicant_name, enterprise_slug, region, apply_year, apply_or_publicity_date, review_stage, approval_year, approval_date, reg_no, reason_or_highlight, primary_doc_id, review_report_doc_id, batch_id, updated_at) ` +
        `VALUES (${vals}) ` +
        `ON CONFLICT(id) DO UPDATE SET channel_type = excluded.channel_type, v3_seq = excluded.v3_seq, indicator_id = excluded.indicator_id, acceptance_or_batch_no = excluded.acceptance_or_batch_no, product_name = excluded.product_name, product_category = excluded.product_category, applicant_name = excluded.applicant_name, enterprise_slug = excluded.enterprise_slug, region = excluded.region, apply_year = excluded.apply_year, apply_or_publicity_date = excluded.apply_or_publicity_date, review_stage = excluded.review_stage, approval_year = excluded.approval_year, approval_date = excluded.approval_date, reg_no = excluded.reg_no, reason_or_highlight = excluded.reason_or_highlight, primary_doc_id = excluded.primary_doc_id, review_report_doc_id = excluded.review_report_doc_id, batch_id = excluded.batch_id, updated_at = excluded.updated_at`,
    );
    reviewFtsEntries.push(buildRegReviewFtsEntry(r, docMap));
  }

  const udiFtsEntries = [];
  for (const u of bundle.udi_items) {
    const vals = [
      sqlLiteral(u.udi_di),
      sqlLiteral(u.issuing_agency),
      sqlLiteral(u.reg_no),
      sqlLiteral(u.product_name),
      sqlLiteral(u.model_spec),
      sqlLiteral(u.package_level),
      sqlLiteral(u.enterprise_name),
      sqlLiteral(u.enterprise_slug),
      sqlLiteral(u.model_slug),
      sqlLiteral(u.category_code),
      sqlLiteral(u.category_label),
      sqlLiteral(u.publish_date),
      sqlLiteral(u.source_url),
      sqlLiteral(u.batch_id),
      sqlLiteral(u.updated_at),
    ].join(", ");
    statements.push(
      `INSERT INTO reg_udi_item (udi_di, issuing_agency, reg_no, product_name, model_spec, package_level, enterprise_name, enterprise_slug, model_slug, category_code, category_label, publish_date, source_url, batch_id, updated_at) ` +
        `VALUES (${vals}) ` +
        `ON CONFLICT(udi_di) DO UPDATE SET issuing_agency = excluded.issuing_agency, reg_no = excluded.reg_no, product_name = excluded.product_name, model_spec = excluded.model_spec, package_level = excluded.package_level, enterprise_name = excluded.enterprise_name, enterprise_slug = excluded.enterprise_slug, model_slug = excluded.model_slug, category_code = excluded.category_code, category_label = excluded.category_label, publish_date = excluded.publish_date, source_url = excluded.source_url, batch_id = excluded.batch_id, updated_at = excluded.updated_at`,
    );
    udiFtsEntries.push(buildRegUdiFtsEntry(u));
  }

  if (reviewFtsEntries.length > 0) {
    const ids = reviewFtsEntries.map((e) => sqlLiteral(e.entry_id)).join(", ");
    statements.push(
      `DELETE FROM reg_search_fts WHERE entry_kind IN ('innovation', 'priority', 'regular') AND entry_id IN (${ids})`,
    );
    for (const e of reviewFtsEntries) {
      const vals = [
        sqlLiteral(e.entry_id),
        sqlLiteral(e.entry_kind),
        sqlLiteral(e.href),
        sqlLiteral(e.title),
        sqlLiteral(e.code),
        sqlLiteral(e.applicant),
        sqlLiteral(e.category),
        sqlLiteral(e.region),
        sqlLiteral(e.tokens),
      ].join(", ");
      statements.push(
        `INSERT INTO reg_search_fts (entry_id, entry_kind, href, title, code, applicant, category, region, tokens) VALUES (${vals})`,
      );
    }
  }

  if (udiFtsEntries.length > 0) {
    const ids = udiFtsEntries.map((e) => sqlLiteral(e.entry_id)).join(", ");
    statements.push(`DELETE FROM reg_search_fts WHERE entry_kind = 'udi' AND entry_id IN (${ids})`);
    for (const e of udiFtsEntries) {
      const vals = [
        sqlLiteral(e.entry_id),
        sqlLiteral(e.entry_kind),
        sqlLiteral(e.href),
        sqlLiteral(e.title),
        sqlLiteral(e.code),
        sqlLiteral(e.applicant),
        sqlLiteral(e.category),
        sqlLiteral(e.region),
        sqlLiteral(e.tokens),
      ].join(", ");
      statements.push(
        `INSERT INTO reg_search_fts (entry_id, entry_kind, href, title, code, applicant, category, region, tokens) VALUES (${vals})`,
      );
    }
  }

  let maxStatementBytes = 0;
  for (let i = 0; i < statements.length; i++) {
    const bytes = Buffer.byteLength(`${statements[i]};`, "utf8");
    if (bytes > MAX_STATEMENT_BYTES) {
      throw new Error(
        `SYNC_STATEMENT_TOO_LARGE: statement #${i + 1} is ${bytes} bytes (> ${MAX_STATEMENT_BYTES} bytes D1 safe limit)`,
      );
    }
    if (bytes > maxStatementBytes) maxStatementBytes = bytes;
  }

  return { statements, maxStatementBytes };
}

export async function generateRegSyncSql(bundle) {
  const { statements, maxStatementBytes } = await generateRegSyncStatements(bundle);
  const header = [
    "-- MDES Registration & MRI UDI deterministic idempotent D1 sync SQL",
    `-- source_docs=${bundle.source_docs.length} special_reviews=${bundle.special_reviews.length} udi_items=${bundle.udi_items.length}`,
  ].join("\n");
  const sqlText = `${header}\n${statements.map((s) => `${s};`).join("\n")}\n`;
  const byteLength = Buffer.byteLength(sqlText, "utf8");
  const sha256 = crypto.createHash("sha256").update(sqlText, "utf8").digest("hex");
  return {
    sqlText,
    statementCount: statements.length,
    byteLength,
    maxStatementBytes,
    sha256,
  };
}

function resolveWranglerBin() {
  const require = createRequire(import.meta.url);
  return path.resolve(path.dirname(require.resolve("wrangler/package.json")), "bin/wrangler.js");
}

function applySqlWithWrangler({ sqlFilePath, databaseName, remote, persistTo }) {
  const wranglerBin = resolveWranglerBin();
  const args = ["d1", "execute", databaseName, remote ? "--remote" : "--local"];
  if (remote) {
    args.push("--yes");
  } else if (persistTo) {
    args.push("--persist-to", persistTo);
  }
  args.push("--file", sqlFilePath);

  execFileSync(process.execPath, [wranglerBin, ...args], {
    cwd: API_ROOT,
    stdio: "inherit",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
  });
}

export async function runRegSync(opts) {
  const bundle = await loadAndValidateRegData(opts.dataDir);
  const sql = await generateRegSyncSql(bundle);

  let applied = false;
  let sqlFilePath = opts.outSql || "";

  if (opts.outSql) {
    fs.mkdirSync(path.dirname(opts.outSql), { recursive: true });
    fs.writeFileSync(opts.outSql, sql.sqlText, "utf8");
  }

  if (opts.mode === "apply-local" || opts.mode === "apply-remote") {
    sqlFilePath = opts.outSql || path.join(API_ROOT, ".wrangler", "reg-sync.sql");
    fs.mkdirSync(path.dirname(sqlFilePath), { recursive: true });
    fs.writeFileSync(sqlFilePath, sql.sqlText, "utf8");
    applySqlWithWrangler({
      sqlFilePath,
      databaseName: opts.databaseName,
      remote: opts.mode === "apply-remote",
      persistTo: opts.persistTo,
    });
    applied = true;
  }

  return {
    ok: true,
    mode: opts.mode,
    applied,
    databaseName: opts.databaseName,
    dataDir: opts.dataDir,
    dataBytes: bundle.totalBytes,
    sqlFilePath: sqlFilePath || null,
    counts: {
      source_docs: bundle.source_docs.length,
      special_reviews: bundle.special_reviews.length,
      innovation: bundle.stats.innovation.total,
      priority: bundle.stats.priority.total,
      regular: bundle.stats.regular.total,
      udi_items: bundle.udi_items.length,
      review_report_pdf_total: bundle.stats.review_report_pdf_total,
    },
    stage_breakdown: {
      innovation: bundle.stats.innovation.by_stage,
      priority: bundle.stats.priority.by_stage,
      regular: bundle.stats.regular.by_stage,
    },
    sql: {
      statementCount: sql.statementCount,
      byteLength: sql.byteLength,
      maxStatementBytes: sql.maxStatementBytes,
      sha256: sql.sha256,
    },
  };
}

function printHelp() {
  console.log(`Usage: node scripts/sync-reg-to-d1.mjs [options]

Validate data/registrations/{source_docs,special_reviews,mri_udi}.json via @mdes/shared,
verify SHA-256 digests and FK integrity, generate deterministic idempotent D1 SQL,
and optionally apply to local or remote Cloudflare D1.

Options:
  --dry-run              Validate & emit summary only (default, no DB writes)
  --apply-local          Apply generated SQL to local Wrangler D1
  --apply-remote         Apply generated SQL to remote Cloudflare D1
  --database <name>      D1 database name (default: ${DEFAULT_DATABASE_NAME})
  --data-dir <dir>       Registrations JSON directory (default: data/registrations)
  --persist-to <dir>     Local Wrangler D1 persistence directory (with --apply-local)
  --out-sql <file>       Write deterministic SQL to the specified path
  -h, --help             Show this help message`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }
  const summary = await runRegSync(opts);
  console.log(JSON.stringify(summary, null, 2));
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
