import { Link } from "react-router";
import { IconX } from "@tabler/icons-react";
import {
  formatStatNumber,
  formatStatPeriodLabel,
  STATISTIC_OUTPUT_FORM_LABEL,
  V2_SEED_STATISTICS,
  type Statistic,
  type StatisticListItem,
  type StatisticOutputForm,
} from "@mdes/shared";
import { EnterpriseTop10Map } from "./enterprise-top10-map";

const SEED_BY_ID = new Map<string, Statistic>(V2_SEED_STATISTICS.map((s) => [s.statistic_id, s]));

function MiniChartPreview({ item, stat }: { item: StatisticListItem; stat?: Statistic }) {
  const dataset = stat?.dataset;
  const periods = dataset?.periods ?? [];
  const primarySeries = dataset?.series[0];
  const secondarySeries = dataset?.series[1];

  // 1. 横向排名条形图（如 CR3 集中度排名）
  if (stat?.template_type === "entity_ranking" && primarySeries && periods.length > 0) {
    const rows = periods
      .map((label, idx) => ({ label, value: primarySeries.values[idx] ?? 0 }))
      .slice(0, 5);
    const maxVal = Math.max(100, ...rows.map((r) => r.value));
    return (
      <svg viewBox="0 0 440 132" aria-hidden="true" className="block h-auto w-full">
        {rows.map((row, idx) => {
          const y = 10 + idx * 24;
          const barW = Math.max(4, Math.round((row.value / maxVal) * 245));
          return (
            <g key={row.label}>
              <text x="116" y={y + 11} textAnchor="end" fontSize="11" fill="currentColor" className="text-ink">
                {row.label.length > 8 ? `${row.label.slice(0, 8)}…` : row.label}
              </text>
              <rect x="124" y={y} width={barW} height="13" fill="currentColor" className="text-brand-navy" />
              <text
                x={130 + barW}
                y={y + 11}
                fontSize="11"
                fontWeight="700"
                fill="currentColor"
                className="text-brand-navy"
              >
                {formatStatNumber(row.value, primarySeries.unit)}
                {primarySeries.unit === "%" ? "%" : ""}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 2. 零基线正负增速柱图（严守深蓝/灰蓝零红绿）
  if (stat?.template_type === "growth_rate" && primarySeries && periods.length > 0) {
    const pts = periods.map((p, i) => ({ label: formatStatPeriodLabel(p), v: primarySeries.values[i] ?? 0 }));
    const maxAbs = Math.max(10, ...pts.map((p) => Math.abs(p.v)));
    const baselineY = 58;
    const step = 360 / Math.max(1, pts.length);
    return (
      <svg viewBox="0 0 440 128" aria-hidden="true" className="block h-auto w-full">
        <line x1="36" y1={baselineY} x2="416" y2={baselineY} stroke="currentColor" className="text-border-strong" />
        <text x="28" y={baselineY + 3} textAnchor="end" fontSize="10" fill="currentColor" className="text-ink-muted">
          0%
        </text>
        {pts.map((pt, i) => {
          const barH = Math.max(6, Math.round((Math.abs(pt.v) / maxAbs) * 40));
          const x = 48 + i * step + (step - 40) / 2;
          const y = pt.v >= 0 ? baselineY - barH : baselineY;
          const labelY = pt.v >= 0 ? y - 6 : baselineY + barH + 13;
          return (
            <g key={pt.label}>
              <rect
                x={x}
                y={y}
                width="40"
                height={barH}
                fill="currentColor"
                className={pt.v >= 0 ? "text-brand-navy" : "text-border-strong"}
              />
              <text x={x + 20} y={labelY} textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" className="text-ink">
                {pt.v > 0 ? `+${pt.v.toFixed(1)}%` : `${pt.v.toFixed(1)}%`}
              </text>
              <text x={x + 20} y="121" textAnchor="middle" fontSize="11" fill="currentColor" className="text-ink-muted">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 3. 双序列分组柱对比（如磁共振整机 vs 零件）
  if (stat?.template_type === "grouped_comparison" && primarySeries && secondarySeries && periods.length > 0) {
    const sliceLen = Math.min(5, periods.length);
    const items = periods.slice(0, sliceLen).map((p, i) => ({
      label: formatStatPeriodLabel(p).replace(" 年 1–10 月", "前10月").replace(" 年", ""),
      a: primarySeries.values[i] ?? 0,
      b: secondarySeries.values[i] ?? 0,
    }));
    const maxV = Math.max(1, ...items.flatMap((it) => [it.a, it.b]));
    const step = 380 / Math.max(1, items.length);
    return (
      <svg viewBox="0 0 440 148" aria-hidden="true" className="block h-auto w-full">
        <g fontSize="10" fill="currentColor" className="text-ink-muted">
          <rect x="20" y="6" width="9" height="9" fill="currentColor" className="text-brand-navy" />
          <text x="33" y="14">{primarySeries.label.slice(0, 14)}</text>
          <rect x="195" y="6" width="9" height="9" fill="currentColor" className="text-brand-sky" />
          <text x="208" y="14">{secondarySeries.label.slice(0, 14)}</text>
        </g>
        <line x1="20" y1="124" x2="420" y2="124" stroke="currentColor" className="text-border-strong" />
        {items.map((it, i) => {
          const baseX = 32 + i * step;
          const ha = Math.max(4, Math.round((it.a / maxV) * 86));
          const hb = Math.max(4, Math.round((it.b / maxV) * 86));
          return (
            <g key={it.label}>
              <rect x={baseX} y={124 - ha} width="20" height={ha} fill="currentColor" className="text-brand-navy" />
              <rect x={baseX + 23} y={124 - hb} width="20" height={hb} fill="currentColor" className="text-brand-sky" />
              <text x={baseX + 21} y="141" textAnchor="middle" fontSize="10" fill="currentColor" className="text-ink-muted">
                {it.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // 4. 折线 / 柱状时序趋势（含联影研发占比、年度进出口总额或列表 sparkline）
  const rawValues =
    primarySeries?.values.filter((v): v is number => v !== null && Number.isFinite(v)) ??
    item.summary_kpi.sparkline ??
    [];
  const labels =
    periods.length === rawValues.length
      ? periods.map((p) => formatStatPeriodLabel(p).replace(" 年 1–10 月", "前10月").replace(" 年", ""))
      : rawValues.map((_, i) => String(i + 1));

  if (rawValues.length >= 2) {
    const isLine = stat?.visualization.default_chart_type === "line";
    const maxV = Math.max(...rawValues);
    const minV = isLine ? Math.min(...rawValues) * 0.85 : 0;
    const span = Math.max(0.01, maxV - minV);
    const step = 360 / Math.max(1, rawValues.length - (isLine ? 1 : 0));

    if (isLine) {
      const pts = rawValues.map((v, i) => ({
        x: 40 + i * step,
        y: 108 - Math.round(((v - minV) / span) * 76),
        v,
        label: labels[i] ?? "",
      }));
      return (
        <svg viewBox="0 0 440 134" aria-hidden="true" className="block h-auto w-full">
          <line x1="24" y1="112" x2="416" y2="112" stroke="currentColor" className="text-border-strong" />
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className="text-brand-navy"
            points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
          />
          {pts.map((p) => (
            <g key={p.label}>
              <circle cx={p.x} cy={p.y} r="3.8" fill="currentColor" className="text-brand-navy" />
              <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" className="text-ink">
                {formatStatNumber(p.v, item.summary_kpi.unit)}
                {item.summary_kpi.unit === "%" ? "%" : ""}
              </text>
              <text x={p.x} y="128" textAnchor="middle" fontSize="10" fill="currentColor" className="text-ink-muted">
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      );
    }

    return (
      <svg viewBox="0 0 440 138" aria-hidden="true" className="block h-auto w-full">
        <line x1="24" y1="114" x2="416" y2="114" stroke="currentColor" className="text-border-strong" />
        {rawValues.map((v, i) => {
          const barH = Math.max(8, Math.round((v / Math.max(1, maxV)) * 84));
          const x = 36 + i * step + (step - 34) / 2;
          const y = 114 - barH;
          const isPartial = primarySeries?.status?.[i] === "P";
          return (
            <g key={`${labels[i]}-${i}`}>
              <rect
                x={x}
                y={y}
                width="34"
                height={barH}
                fill="currentColor"
                className={isPartial ? "text-border-strong" : "text-brand-navy"}
              />
              <text x={x + 17} y={y - 6} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" className="text-ink">
                {formatStatNumber(v, item.summary_kpi.unit)}
              </text>
              <text x={x + 17} y="131" textAnchor="middle" fontSize="10" fill="currentColor" className="text-ink-muted">
                {labels[i]}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  return null;
}

export function StatisticHoverPreviewCard({
  item,
  liveStat,
  detailHref,
  position,
  onMouseEnter,
  onMouseLeave,
  onClose,
}: {
  item: StatisticListItem;
  liveStat?: Statistic;
  detailHref?: string;
  position: { left: number; top: number };
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onClose?: () => void;
}) {
  const targetHref = detailHref ?? `/statistics/${encodeURIComponent(item.statistic_id)}`;
  const resolvedStat = liveStat ?? SEED_BY_ID.get(item.statistic_id);
  const outputForm: StatisticOutputForm = item.output_form ?? resolvedStat?.output_form ?? "chart";
  const formLabel = STATISTIC_OUTPUT_FORM_LABEL[outputForm] ?? "统计图表";
  const payload = resolvedStat?.artifact_payload;

  function renderVisualBody() {
    if (outputForm === "enterprise_pool") {
      const groups = payload?.kind === "enterprise_pool" ? payload.groups : [];
      return (
        <div className="grid gap-2.5">
          <EnterpriseTop10Map compact />
          {groups.length > 0 && (
            <table className="w-full border-collapse border-y border-border-strong caption tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-sunken text-ink-muted">
                  {groups.map((g) => (
                    <th key={g.key} className="px-2 py-1 text-left font-semibold">
                      {g.key === "big100" ? "全球医疗器械百强" : g.key === "a_share" ? "A 股上市医疗器械" : "港股上市医疗器械"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {groups.map((g) => (
                    <td key={g.key} className="px-2 py-1.5 font-bold text-brand-navy">
                      {g.count} 家
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      );
    }

    if (outputForm === "briefing") {
      const metrics = payload?.kind === "briefing" ? payload.summary_metrics.slice(0, 4) : [];
      return (
        <div className="grid gap-2.5">
          {metrics.length > 0 && (
            <table className="w-full border-collapse border-y border-border-strong caption tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-sunken text-ink-muted">
                  {metrics.map((m) => (
                    <th key={m.label} className="px-2 py-1 text-left font-semibold">
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {metrics.map((m) => (
                    <td key={m.label} className="px-2 py-1.5">
                      <div className="body-sm font-bold text-brand-navy">
                        {m.value}
                        {m.unit ? ` ${m.unit}` : ""}
                      </div>
                      {m.note && <div className="caption text-ink-muted">{m.note}</div>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
          <p className="caption leading-5 text-ink-muted">{item.insight}</p>
        </div>
      );
    }

    if (outputForm === "matrix_table" && payload?.kind === "matrix_table") {
      const firstTable = payload.tables[0];
      if (firstTable) {
        const displayCols = firstTable.columns.filter((c) => c.key !== "scope").slice(0, 5);
        return (
          <div className="grid gap-2.5">
            <table className="w-full border-collapse border-y border-border-strong caption tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-sunken text-brand-navy">
                  {displayCols.map((c) => (
                    <th key={c.key} className={c.align === "right" ? "px-2 py-1 text-right font-semibold" : "px-2 py-1 text-left font-semibold"}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {firstTable.rows.slice(0, 4).map((row, idx) => (
                  <tr key={idx}>
                    {displayCols.map((c) => (
                      <td
                        key={c.key}
                        className={
                          c.align === "right"
                            ? "px-2 py-1.5 text-right font-semibold text-ink"
                            : "px-2 py-1.5 text-ink"
                        }
                      >
                        {String(row[c.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="caption leading-5 text-ink-muted">{item.insight}</p>
          </div>
        );
      }
    }

    if (outputForm === "product_gallery" && payload?.kind === "product_gallery") {
      const thumbs = payload.items.slice(0, 6);
      return (
        <div className="grid gap-2.5">
          <div className="grid grid-cols-3 gap-2">
            {thumbs.map((prod) => (
              <div key={prod.id} className="grid gap-1 border border-border bg-surface p-1.5">
                <div className="flex h-16 items-center justify-center bg-surface-sunken p-1">
                  <img
                    src={prod.image_url}
                    alt={prod.product_name}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="truncate text-center caption text-ink">{prod.product_name}</div>
              </div>
            ))}
          </div>
          <p className="caption leading-5 text-ink-muted">{item.insight}</p>
        </div>
      );
    }

    if (outputForm === "specification" && payload?.kind === "specification") {
      const models = [payload.primary_model, ...(payload.compare_model ? [payload.compare_model] : [])];
      const previewRows = payload.spec_groups.flatMap((g) => g.rows).slice(0, 3);
      return (
        <div className="grid gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            {models.map((m) => (
              <div key={m.code} className="flex items-center gap-2 border border-border bg-surface-sunken p-2">
                <div className="flex h-12 w-16 shrink-0 items-center justify-center border border-border bg-surface p-1">
                  <img src={m.image_url} alt={m.code} loading="lazy" className="max-h-full max-w-full object-contain" />
                </div>
                <div className="min-w-0">
                  <div className="truncate body-sm font-bold text-brand-navy">{m.code}</div>
                  <div className="truncate caption text-ink-muted">{m.reg_no}</div>
                </div>
              </div>
            ))}
          </div>
          {previewRows.length > 0 && (
            <table className="w-full border-collapse border-y border-border-strong caption">
              <thead>
                <tr className="border-b border-border bg-surface-sunken text-brand-navy">
                  <th className="px-2 py-1 text-left font-semibold">对照项目</th>
                  <th className="px-2 py-1 text-left font-semibold">{payload.primary_model.code}</th>
                  {payload.compare_model && (
                    <th className="px-2 py-1 text-left font-semibold">{payload.compare_model.code}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {previewRows.map((row) => (
                  <tr key={row.param}>
                    <td className="px-2 py-1 text-ink-muted">{row.param}</td>
                    <td className="px-2 py-1 font-semibold text-ink">{row.primary_value}</td>
                    {payload.compare_model && <td className="px-2 py-1 text-ink">{row.compare_value ?? "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      );
    }

    return (
      <div className="grid gap-2">
        <MiniChartPreview item={item} stat={resolvedStat} />
        <p className="caption leading-5 text-ink-muted">{item.insight}</p>
      </div>
    );
  }

  return (
    <aside
      data-testid="stat-hover-preview"
      role="dialog"
      aria-label={`${item.title} 预览`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      className="fixed z-50 w-full max-w-lg border border-border-strong border-t-2 border-t-brand-navy bg-surface shadow-raised"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-sunken px-3.5 py-2.5">
        <Link
          to={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="min-w-0 flex-1 body-sm font-bold text-ink hover:text-brand-navy hover:underline focus-ring"
        >
          {item.title}
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <span className="caption font-semibold text-brand-navy">{formLabel}</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭预览"
              className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-ring"
            >
              <IconX size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="p-3.5">{renderVisualBody()}</div>
      <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-sunken px-3.5 py-2 caption text-ink-muted">
        <span className="truncate">数据来源：{item.source_org}</span>
        <Link
          to={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="shrink-0 font-semibold text-brand-navy hover:underline focus-ring"
        >
          查看详情 →
        </Link>
      </div>
    </aside>
  );
}
