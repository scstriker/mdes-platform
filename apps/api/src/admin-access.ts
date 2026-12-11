import type { Context } from "hono";
import type { AppEnv } from "./env";

export function hasAdminToken(c: Context<AppEnv>, expected: string): boolean {
  const bearer = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization")?.trim() ?? "")?.[1]?.trim();
  const provided = c.req.header("x-admin-token")?.trim() || bearer;
  if (!provided) return false;

  const encoder = new TextEncoder();
  const actualBytes = encoder.encode(provided);
  const expectedBytes = encoder.encode(expected);
  let diff = actualBytes.length ^ expectedBytes.length;
  for (let i = 0; i < Math.max(actualBytes.length, expectedBytes.length); i++) {
    diff |= (actualBytes[i] ?? 0) ^ (expectedBytes[i] ?? 0);
  }
  return diff === 0;
}

export function isLoopbackHost(rawUrl: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(rawUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}
