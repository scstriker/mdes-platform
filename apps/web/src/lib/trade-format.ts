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

export type TradePeriodKind = "year" | "ytd" | "quarter" | "month";

export const TRADE_PERIOD_KIND_OPTIONS: readonly { key: TradePeriodKind; label: string }[] = [
  { key: "year", label: "年度" },
  { key: "ytd", label: "累计" },
  { key: "quarter", label: "季度" },
  { key: "month", label: "单月" },
];

export function classifyTradePeriod(period: string): TradePeriodKind {
  const p = period.trim();
  if (/^\d{4}$/.test(p)) return "year";
  if (/^\d{4}-YTD-(0[1-9]|1[0-2])$/.test(p)) return "ytd";
  if (/^\d{4}-Q[1-4]$/.test(p)) return "quarter";
  return "month";
}

export function formatTradePeriodLabel(period: string): string {
  const p = period.trim();
  if (/^\d{4}$/.test(p)) {
    return `${p}年全年`;
  }
  const ytdMatch = /^(\d{4})-YTD-(0[1-9]|1[0-2])$/.exec(p);
  if (ytdMatch) {
    const endMonth = Number(ytdMatch[2]);
    return endMonth === 1 ? `${ytdMatch[1]}年1月（累计）` : `${ytdMatch[1]}年1–${endMonth}月（累计）`;
  }
  const qMatch = /^(\d{4})-Q([1-4])$/.exec(p);
  if (qMatch) {
    return `${qMatch[1]}年第${qMatch[2]}季度`;
  }
  const mMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(p);
  if (mMatch) {
    return `${mMatch[1]}年${mMatch[2]}月`;
  }
  return p;
}

/**
 * 将已发布期间按「年度 / 累计 / 季度 / 单月」四类拆桶并倒序（最新在前）排列；
 * 累计桶自动过滤与单月完全等价的 YTD-01 及与完整年完全等价的 YTD-12（若当前停留该期间则保底保留）。
 */
export function groupTradePeriodsByKind(
  periods: readonly string[],
  currentPeriod?: string,
): Record<TradePeriodKind, string[]> {
  const unique = [...new Set(periods.map((p) => p.trim()).filter(Boolean))];
  if (currentPeriod && currentPeriod.trim() && !unique.includes(currentPeriod.trim())) {
    unique.push(currentPeriod.trim());
  }
  const periodSet = new Set(unique);
  const current = currentPeriod?.trim() ?? "";

  const buckets: Record<TradePeriodKind, string[]> = {
    year: [],
    ytd: [],
    quarter: [],
    month: [],
  };

  for (const p of unique) {
    const kind = classifyTradePeriod(p);
    if (kind === "ytd" && p !== current) {
      const m = /^(\d{4})-YTD-(0[1-9]|1[0-2])$/.exec(p);
      if (m) {
        if (m[2] === "01" && periodSet.has(`${m[1]}-01`)) continue;
        if (m[2] === "12" && periodSet.has(m[1])) continue;
      }
    }
    buckets[kind].push(p);
  }

  for (const kind of Object.keys(buckets) as TradePeriodKind[]) {
    buckets[kind].sort((a, b) => b.localeCompare(a));
  }
  return buckets;
}
