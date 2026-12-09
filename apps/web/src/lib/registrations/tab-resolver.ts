export type RegTabKey = "all" | "regular" | "innovation" | "priority" | "cert" | "guideline";

export type ResolveRegistrationTabOptions = {
  /** 校验三通道（常规 / 创新 / 优先）注册审批名录中是否存在该证号 */
  hasReviewMatch?: (regNo: string) => boolean;
  /** @deprecated 兼容旧调用方，等价于 hasReviewMatch */
  hasInnovationSeedMatch?: (regNo: string) => boolean;
  isValidRegNo?: (q: string) => boolean;
};

export function normalizeRegTabToken(raw: string | null | undefined): RegTabKey | null {
  const v = raw?.trim().toLowerCase() ?? "";
  if (v === "all") return "all";
  if (v === "regular") return "regular";
  if (v === "priority") return "priority";
  if (v === "innovation" || v === "innov") return "innovation";
  if (v === "cert" || v === "reg") return "cert";
  if (v === "guideline") return "guideline";
  return null;
}

/**
 * 共享注册页签解析（供 pages/registrations/index.tsx 与 app/nav.ts 共用）。
 * 优先级：tab > subkind > channel > id 前缀 > q 注册证号回退 > 默认 all（全部三通道）。
 */
export function resolveRegistrationTab(
  search: string | URLSearchParams,
  opts?: ResolveRegistrationTabOptions,
): RegTabKey {
  const sp = typeof search === "string" ? new URLSearchParams(search) : search;

  // 1. 显式参数优先级严格为 tab > subkind > channel
  const explicit =
    normalizeRegTabToken(sp.get("tab")) ??
    normalizeRegTabToken(sp.get("subkind")) ??
    normalizeRegTabToken(sp.get("channel"));
  if (explicit) return explicit;

  // 2. id 前缀推断（补齐 regular:*、v2-seed 的 reg-gd-*、reg-priority-*、cert-* 与 innov:*）
  const id = sp.get("id")?.trim() ?? "";
  if (id.startsWith("regular:")) return "regular";
  if (id.startsWith("priority:") || id.startsWith("reg-priority-")) return "priority";
  if (id.startsWith("reg-cert-") || id.startsWith("cert-")) return "cert";
  if (id.startsWith("gd-") || id.startsWith("reg-gd-")) return "guideline";
  if (id.startsWith("innov:")) return "innovation";

  // 3. 注册证号回退（兼容无 tab 历史证书深链，不影响顶栏归属）
  const q = sp.get("q")?.trim() ?? "";
  const matchedInWorkspace = Boolean(opts?.hasReviewMatch?.(q) || opts?.hasInnovationSeedMatch?.(q));
  if (q && opts?.isValidRegNo?.(q) && !matchedInWorkspace) {
    return "cert";
  }

  return "all";
}
