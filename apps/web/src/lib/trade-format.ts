import type { TradeQuantityStat } from "@mdes/shared";

const YI_DIVISOR = 100_000_000;

export function usdToYiNumber(usd: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round((usd / YI_DIVISOR + Number.EPSILON) * factor) / factor;
}

export function formatUsdToYi(usd: number, decimals = 4): string {
  return (usd / YI_DIVISOR).toFixed(decimals);
}

export function formatBalanceYi(usd: number, decimals = 4): string {
  const abs = Math.abs(usd) / YI_DIVISOR;
  if (usd > 0) return `+${abs.toFixed(decimals)}`;
  if (usd < 0) return `-${abs.toFixed(decimals)}`;
  return abs.toFixed(decimals);
}

/**
 * 顶部 KPI 与核心观察单阈值跨精度格式化（ADR-008 §4.2）：
 * 先从原始美元独立换算为亿美元，|yi| >= 10 保留 2 位小数，< 10 保留 4 位小数。
 */
export function formatKpiUsdYi(usd: number, opts?: { signed?: boolean }): string {
  if (!Number.isFinite(usd)) return "—";
  const absYi = Math.abs(usd) / YI_DIVISOR;
  const decimals = absYi >= 10 ? 2 : 4;
  const formatted = absYi.toFixed(decimals);
  if (usd < 0) return `-${formatted}`;
  if (usd > 0 && opts?.signed) return `+${formatted}`;
  return formatted;
}

export function formatRawUsd(usd: number): string {
  return `${usd.toLocaleString("zh-CN")} 美元`;
}

export function formatYoyPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "暂无数据";
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

export function formatSharePct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "暂无数据";
  return `${pct.toFixed(1)}%`;
}

export function formatQtyStat(q: TradeQuantityStat): string {
  if (q.value === null) return q.unit === "MIXED" ? "跨单位不可加总" : "—";
  return `${q.value.toLocaleString("zh-CN")}${q.unit ? ` ${q.unit}` : ""}`;
}
