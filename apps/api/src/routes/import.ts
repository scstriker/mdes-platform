import type { Context, Hono } from "hono";
import type { CsvWriteMode, ImportBatch } from "@mdes/shared";
import { hasAdminToken, isLoopbackHost } from "../admin-access";
import { parseJson } from "../db";
import { AppError } from "../errors";
import type { AppEnv } from "../env";
import { importObservations } from "../import";

function requireCsvImportAccess(c: Context<AppEnv>): void {
  const token = c.env.CSV_IMPORT_ADMIN_TOKEN?.trim();
  if (token) {
    if (!hasAdminToken(c, token)) throw new AppError(403, "CSV_IMPORT_FORBIDDEN", { reason: "token_required" });
    return;
  }
  if (c.env.ENABLE_LOCAL_CSV_IMPORT === "1" && isLoopbackHost(c.req.url)) return;
  throw new AppError(403, "CSV_IMPORT_FORBIDDEN", { reason: "disabled" });
}

function parseWriteMode(raw: unknown): CsvWriteMode {
  if (raw === undefined || raw === null || raw === "") return "append";
  if (raw === "upsert" || raw === "append") return raw;
  throw new AppError(400, "INVALID_WRITE_MODE", { value: String(raw) });
}

/** 读取上传：multipart 的 file（或 csvText 字段），或 JSON { filename, csvText, mode } */
async function readUpload(c: Context<AppEnv>): Promise<{ filename: string; csvText: string; mode: CsvWriteMode }> {
  const contentType = c.req.header("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const body = await c.req.parseBody();
    const mode = parseWriteMode(body["mode"]);
    const file = body["file"];
    if (file && typeof file === "object" && "text" in file) {
      return { filename: file.name || "upload.csv", csvText: await file.text(), mode };
    }
    if (typeof body["csvText"] === "string") {
      return {
        filename: typeof body["filename"] === "string" ? body["filename"] : "upload.csv",
        csvText: body["csvText"],
        mode,
      };
    }
    throw new AppError(400, "FILE_REQUIRED");
  }
  let body: { filename?: unknown; csvText?: unknown; mode?: unknown };
  try {
    body = await c.req.json();
  } catch {
    throw new AppError(400, "FILE_REQUIRED");
  }
  const mode = parseWriteMode(body?.mode);
  const raw = body?.csvText;
  const csvText = Array.isArray(raw) ? raw.join("\n") : typeof raw === "string" ? raw : null;
  if (csvText === null) throw new AppError(400, "FILE_REQUIRED");
  return { filename: typeof body.filename === "string" && body.filename ? body.filename : "upload.csv", csvText, mode };
}

export function importRoutes(app: Hono<AppEnv>) {
  app.post("/api/import/csv", async (c) => {
    requireCsvImportAccess(c);
    const { filename, csvText, mode } = await readUpload(c);
    const result = await importObservations(c.get("db"), { filename, csvText, mode, maxRows: c.get("importMaxRows") });
    return c.json(result);
  });

  app.get("/api/import/batches", async (c) => {
    const { results } = await c
      .get("db")
      .prepare(
        `select id, filename, status, row_ok, row_err, errors_json, created_at
         from import_batch
         order by created_at desc, rowid desc
         limit 50`,
      )
      .all<Record<string, unknown>>();
    const items = results.map((b) => ({ ...b, errors_json: parseJson(b.errors_json, []) })) as unknown as ImportBatch[];
    return c.json({ items });
  });
}
