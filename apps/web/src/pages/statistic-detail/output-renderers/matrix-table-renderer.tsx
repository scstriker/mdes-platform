import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Statistic, StatisticMatrixTableBlock } from "@mdes/shared";
import { IconArrowUpRight } from "@tabler/icons-react";
import { downloadText, toCsv } from "@/lib/download";
import { useResolveRouterHref } from "@/lib/router-href";
import { cn } from "@/lib/utils";

const ALL_TABLES_ID = "__ALL_TABLES__";

function formatMatrixCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "—";
  }
  return value;
}

function getShortTabLabel(table: StatisticMatrixTableBlock): string {
  if (table.id === "channels-overview" || table.title.includes("审批通道") || table.title.includes("三通道法定")) {
    return "按审批通道";
  }
  if (table.id === "by-category" || table.title.includes("产品领域")) {
    return "按产品领域";
  }
  if (table.id === "by-region" || table.title.includes("属地")) {
    return "按属地分布";
  }
  return table.title.replace(/^表\s*\d+[：:]\s*/, "").slice(0, 12);
}

function resolveColWidthClasses(block: StatisticMatrixTableBlock): string[] {
  const count = block.columns.length;
  if (count === 6 && block.columns[1]?.key === "scope") {
    return ["w-2/12", "w-3/12", "w-2/12", "w-2/12", "w-2/12", "w-1/12"];
  }
  if (count === 4) {
    return ["w-2/5", "w-1/5", "w-1/5", "w-1/5"];
  }
  if (count === 3) {
    return ["w-1/2", "w-1/4", "w-1/4"];
  }
  if (count === 5) {
    return ["w-1/3", "w-1/6", "w-1/6", "w-1/6", "w-1/6"];
  }
  return block.columns.map(() => "");
}

function computeSummaryFooter(block: StatisticMatrixTableBlock): (string | number)[] | null {
  if (block.id !== "channels-overview" || block.rows.length === 0) return null;
  const firstColKey = block.columns[0]?.key;
  if (!firstColKey) return null;
  const alreadyHasTotal = block.rows.some((r) => String(r[firstColKey] ?? "").trim() === "合计");
  if (alreadyHasTotal) return null;

  return block.columns.map((col, idx) => {
    if (idx === 0) return "合计";
    if (col.align !== "right") return "三通道汇总";
    let sum = 0;
    let hasNumeric = false;
    for (const row of block.rows) {
      const val = row[col.key];
      if (typeof val === "number" && Number.isFinite(val)) {
        sum += val;
        hasNumeric = true;
      }
    }
    return hasNumeric ? sum : "—";
  });
}

export function downloadMatrixTablesCsv(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "matrix_table") return;
  const first = payload.tables[0];
  if (!first) return;
  const header = first.columns.map((c) => c.label);
  const rows = first.rows.map((row) =>
    first.columns.map((col) => {
      const val = row[col.key];
      if (val === null || val === undefined) return "";
      return typeof val === "number" ? String(val) : val;
    }),
  );
  downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.csv`, toCsv(header, rows));
}

function MatrixBlock({
  block,
  showBlockTitle,
  constrained = false,
  openLinksInNewTab = false,
}: {
  block: StatisticMatrixTableBlock;
  showBlockTitle: boolean;
  constrained?: boolean;
  openLinksInNewTab?: boolean;
}) {
  const navigate = useNavigate();
  const resolveRouterHref = useResolveRouterHref();
  const colWidths = resolveColWidthClasses(block);
  const summaryFooter = computeSummaryFooter(block);

  return (
    <div aria-label={block.title} className={cn("grid content-start gap-3", constrained && "max-w-3xl")}>
      {showBlockTitle && <h2 className="body-sm font-bold text-ink">{block.title}</h2>}

      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse border-t-2 border-t-ink border-b-2 border-b-ink body-sm text-ink">
          <colgroup>
            {block.columns.map((col, idx) => (
              <col key={col.key} className={colWidths[idx] || undefined} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-border-strong bg-surface caption font-semibold text-ink-muted">
              {block.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    "px-2.5 py-2.5 align-bottom leading-snug",
                    col.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {block.rows.map((row, idx) => {
              const rawDrill = row._drill_href;
              const drillHref = typeof rawDrill === "string" && rawDrill.trim() ? rawDrill : undefined;

              return (
                <tr
                  key={idx}
                  onClick={
                    drillHref
                      ? (e) => {
                          if ((e.target as HTMLElement).closest("a")) return;
                          if (openLinksInNewTab && typeof window !== "undefined") {
                            window.open(resolveRouterHref(drillHref), "_blank", "noopener,noreferrer");
                          } else {
                            navigate(drillHref);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    "transition-colors duration-150",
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
                          "px-2.5 py-2.5 align-top",
                          isRight ? "text-right tabular-nums" : "text-left",
                        )}
                      >
                        {isFirstWithDrill && drillHref ? (
                          <Link
                            to={drillHref}
                            target={openLinksInNewTab ? "_blank" : undefined}
                            rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                          >
                            <span>{formatted}</span>
                            <IconArrowUpRight size={13} aria-hidden="true" className="shrink-0" />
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
          {summaryFooter && (
            <tfoot>
              <tr className="border-t border-border-strong bg-surface-sunken font-semibold text-ink">
                {block.columns.map((col, idx) => {
                  const isRight = col.align === "right";
                  return (
                    <td
                      key={col.key}
                      className={cn(
                        "px-2.5 py-2.5 align-middle",
                        isRight ? "text-right font-bold tabular-nums text-brand-navy" : "text-left",
                        idx === 1 && "caption font-normal text-ink-muted",
                      )}
                    >
                      {summaryFooter[idx]}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export function MatrixTableRenderer({
  statistic,
  openLinksInNewTab = false,
}: {
  statistic: Statistic;
  openLinksInNewTab?: boolean;
}) {
  const payload = statistic.artifact_payload;
  const [activeTableId, setActiveTableId] = useState<string>(ALL_TABLES_ID);

  if (!payload || payload.kind !== "matrix_table") return null;

  const hasMultipleTables = payload.tables.length > 1;
  const isShowingAll = activeTableId === ALL_TABLES_ID;
  const selectedTable = !isShowingAll ? payload.tables.find((t) => t.id === activeTableId) ?? payload.tables[0] : null;
  const primaryTable = payload.tables[0];
  const secondaryTables = payload.tables.slice(1);

  return (
    <div aria-label="统计报表" className="grid gap-7">
      {hasMultipleTables && (
        <div
          role="tablist"
          aria-label="切换对照附表"
          className="flex flex-wrap items-center gap-6 border-b border-border"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isShowingAll}
            onClick={() => setActiveTableId(ALL_TABLES_ID)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 pb-2.5 body-sm transition-colors focus-ring",
              isShowingAll
                ? "border-brand-navy font-semibold text-brand-navy"
                : "border-transparent text-ink-muted hover:text-brand-navy",
            )}
          >
            全部（{payload.tables.length}）
          </button>
          {payload.tables.map((t) => {
            const selected = activeTableId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTableId(t.id)}
                className={cn(
                  "-mb-px cursor-pointer border-b-2 pb-2.5 body-sm transition-colors focus-ring",
                  selected
                    ? "border-brand-navy font-semibold text-brand-navy"
                    : "border-transparent text-ink-muted hover:text-brand-navy",
                )}
              >
                {getShortTabLabel(t)}
              </button>
            );
          })}
        </div>
      )}

      {isShowingAll ? (
        <div className="grid gap-9">
          {primaryTable && (
            <MatrixBlock
              block={primaryTable}
              showBlockTitle={hasMultipleTables}
              openLinksInNewTab={openLinksInNewTab}
            />
          )}
          {secondaryTables.length > 0 && (
            <div className={cn("grid gap-8", secondaryTables.length >= 2 && "lg:grid-cols-2")}>
              {secondaryTables.map((block) => (
                <MatrixBlock
                  key={block.id}
                  block={block}
                  showBlockTitle={hasMultipleTables}
                  openLinksInNewTab={openLinksInNewTab}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        selectedTable && (
          <MatrixBlock
            block={selectedTable}
            showBlockTitle={hasMultipleTables}
            constrained={selectedTable.columns.length <= 4}
            openLinksInNewTab={openLinksInNewTab}
          />
        )
      )}
    </div>
  );
}
