import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Statistic, StatisticMatrixTableBlock } from "@mdes/shared";
import { IconArrowUpRight, IconDownload } from "@tabler/icons-react";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

const ALL_TABLES_ID = "__ALL_TABLES__";

function formatMatrixCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "—";
  }
  return value;
}

function MatrixBlockCard({
  statistic,
  block,
}: {
  statistic: Statistic;
  block: StatisticMatrixTableBlock;
}) {
  const navigate = useNavigate();

  const handleExportCsv = () => {
    const header = block.columns.map((c) => c.label);
    const rows = block.rows.map((row) =>
      block.columns.map((col) => {
        const val = row[col.key];
        if (val === null || val === undefined) return "";
        return typeof val === "number" ? String(val) : val;
      }),
    );
    const csv = toCsv(header, rows);
    downloadText(`${statistic.slug || statistic.statistic_id}-${block.id}-v${statistic.version}.csv`, csv);
  };

  return (
    <section className="grid gap-3 border border-border bg-surface p-4 md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 className="title-nav text-brand-navy">{block.title}</h3>
          {block.caption && <p className="caption text-ink-muted">{block.caption}</p>}
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
        >
          <IconDownload size={14} aria-hidden="true" />
          <span>下载本表数据（UTF-8 CSV）</span>
        </button>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse border-t-2 border-t-brand-navy border-b-2 border-b-brand-navy body-sm text-ink tabular-nums">
          <thead>
            <tr className="border-b border-border-strong bg-surface-sunken">
              {block.columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "px-3 py-2 label text-brand-navy whitespace-nowrap",
                    col.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIdx) => {
              const drillHref = row._drill_href;
              return (
                <tr
                  key={`${block.id}-row-${rowIdx}`}
                  onClick={
                    drillHref
                      ? (e) => {
                          if ((e.target as HTMLElement).closest("a")) return;
                          navigate(drillHref);
                        }
                      : undefined
                  }
                  className={cn(
                    "border-b border-border last:border-b-0 transition-colors duration-150",
                    drillHref && "cursor-pointer hover:bg-info-bg",
                  )}
                >
                  {block.columns.map((col, colIdx) => {
                    const formatted = formatMatrixCell(row[col.key]);
                    const isRight = col.align === "right";
                    const isFirstWithDrill = colIdx === 0 && Boolean(drillHref);

                    return (
                      <td
                        key={col.key}
                        className={cn(
                          "px-3 py-2 align-middle",
                          isRight ? "text-right tabular-nums whitespace-nowrap" : "text-left",
                        )}
                      >
                        {isFirstWithDrill && drillHref ? (
                          <Link
                            to={drillHref}
                            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                          >
                            <span>{formatted}</span>
                            <IconArrowUpRight size={13} aria-hidden="true" />
                          </Link>
                        ) : (
                          formatted
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function MatrixTableRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  const [activeTableId, setActiveTableId] = useState<string>(ALL_TABLES_ID);

  if (!payload || payload.kind !== "matrix_table") return null;

  const hasMultipleTables = payload.tables.length > 1;
  const visibleTables =
    activeTableId === ALL_TABLES_ID
      ? payload.tables
      : payload.tables.filter((t) => t.id === activeTableId);

  return (
    <section aria-label="结构化矩阵表单" className="grid gap-4">
      {payload.summary_metrics.length > 0 && (
        <div
          aria-label="摘要指标"
          className="border border-border border-t-2 border-t-brand-navy bg-surface-sunken px-4 py-3"
        >
          <dl
            className={cn(
              "grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2",
              payload.summary_metrics.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
            )}
          >
            {payload.summary_metrics.map((metric) => (
              <div key={metric.label} className="grid gap-0.5">
                <dt className="caption text-ink-muted">{metric.label}</dt>
                <dd className="flex flex-wrap items-baseline gap-1 tabular-nums">
                  <span className="title-nav text-brand-navy">{metric.value}</span>
                  {metric.unit && <span className="body-sm text-ink-muted">{metric.unit}</span>}
                </dd>
                {metric.note && <dd className="caption text-ink-muted tabular-nums">{metric.note}</dd>}
              </div>
            ))}
          </dl>
        </div>
      )}

      {hasMultipleTables && (
        <div
          role="tablist"
          aria-label="切换数据子表"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTableId === ALL_TABLES_ID}
            onClick={() => setActiveTableId(ALL_TABLES_ID)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm tabular-nums transition-colors duration-150 focus-ring",
              activeTableId === ALL_TABLES_ID
                ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
            )}
          >
            全部表单（{payload.tables.length}）
          </button>
          {payload.tables.map((table) => {
            const active = activeTableId === table.id;
            return (
              <button
                key={table.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTableId(table.id)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-sm border px-3 body-sm transition-colors duration-150 focus-ring",
                  active
                    ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                    : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
                )}
              >
                {table.title}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-4">
        {visibleTables.map((block) => (
          <MatrixBlockCard key={block.id} statistic={statistic} block={block} />
        ))}
      </div>
    </section>
  );
}
