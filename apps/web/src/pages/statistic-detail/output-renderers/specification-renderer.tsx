import { Fragment, useState } from "react";
import { Link } from "react-router";
import type { Statistic } from "@mdes/shared";
import { IconArrowUpRight, IconPhotoOff } from "@tabler/icons-react";
import { Checkbox } from "@/components/ui/checkbox";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

type SpecificationPayload = Extract<
  NonNullable<Statistic["artifact_payload"]>,
  { kind: "specification" }
>;
type SpecModelHeaderData = SpecificationPayload["primary_model"];

export function downloadSpecificationCsv(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "specification") return;
  const hasCompare = Boolean(payload.compare_model);
  const header = hasCompare
    ? [
        "参数分组",
        "对照项目",
        payload.primary_model.code,
        payload.compare_model!.code,
        "信息来源",
        "补充说明",
      ]
    : ["参数分组", "对照项目", payload.primary_model.code, "信息来源", "补充说明"];

  const rows: (string | null | undefined)[][] = [];
  for (const group of payload.spec_groups) {
    for (const row of group.rows) {
      if (hasCompare) {
        rows.push([
          group.group_title,
          row.param,
          row.primary_value,
          row.compare_value ?? "—",
          row.standard_ref ?? "—",
          row.note ?? "",
        ]);
      } else {
        rows.push([
          group.group_title,
          row.param,
          row.primary_value,
          row.standard_ref ?? "—",
          row.note ?? "",
        ]);
      }
    }
  }
  downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.csv`, toCsv(header, rows));
}

function ModelHeaderCell({
  model,
  openLinksInNewTab = false,
}: {
  model: SpecModelHeaderData;
  openLinksInNewTab?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-3 text-left font-normal">
      <div className="flex h-16 w-24 shrink-0 items-center justify-center border border-border bg-surface p-1.5">
        {!imgFailed && model.image_url ? (
          <img
            src={model.image_url}
            alt={`${model.code} 产品实拍图`}
            onError={() => setImgFailed(true)}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <IconPhotoOff size={18} className="text-ink-muted" aria-hidden="true" />
        )}
      </div>

      <div className="grid min-w-0 gap-0.5">
        <Link
          to={model.drill_href}
          target={openLinksInNewTab ? "_blank" : undefined}
          rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
          className="inline-flex items-center gap-1 body font-semibold text-ink hover:text-brand-navy hover:underline focus-ring"
        >
          <span className="truncate">{model.code}</span>
          <IconArrowUpRight size={14} aria-hidden="true" className="shrink-0" />
        </Link>
        <span className="truncate caption tabular-nums text-ink-muted">{model.approval_date} 获批</span>
      </div>
    </div>
  );
}

export function SpecificationRenderer({
  statistic,
  openLinksInNewTab = false,
}: {
  statistic: Statistic;
  openLinksInNewTab?: boolean;
}) {
  const payload = statistic.artifact_payload;
  const [onlyDiff, setOnlyDiff] = useState(false);

  if (!payload || payload.kind !== "specification") return null;

  const hasCompare = Boolean(payload.compare_model);
  const colCount = hasCompare ? 4 : 3;

  const visibleGroups = payload.spec_groups
    .map((group) => {
      const rows = group.rows.filter((row) => {
        if (!onlyDiff || !hasCompare) return true;
        return row.primary_value.trim() !== (row.compare_value ?? "").trim();
      });
      return { ...group, rows };
    })
    .filter((group) => group.rows.length > 0);

  return (
    <div aria-label="技术规格对照" className="grid gap-4">
      {hasCompare && (
        <div className="flex items-center justify-end">
          <label className="inline-flex cursor-pointer items-center gap-2 body-sm text-ink-muted hover:text-ink">
            <Checkbox checked={onlyDiff} onCheckedChange={(checked) => setOnlyDiff(checked === true)} />
            <span>仅看差异项</span>
          </label>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse border-t-2 border-t-ink border-b-2 border-b-ink body-sm text-ink">
          <colgroup>
            {hasCompare ? (
              <>
                <col className="w-1/6" />
                <col className="w-1/3" />
                <col className="w-1/3" />
                <col className="w-1/6" />
              </>
            ) : (
              <>
                <col className="w-1/5" />
                <col className="w-3/5" />
                <col className="w-1/5" />
              </>
            )}
          </colgroup>
          <thead>
            <tr className="border-b border-border-strong bg-surface">
              <th scope="col" className="px-3 py-4 text-left align-bottom caption font-bold text-ink-muted">
                对照项目
              </th>
              <th scope="col" className="px-3 py-4 text-left align-bottom">
                <ModelHeaderCell model={payload.primary_model} openLinksInNewTab={openLinksInNewTab} />
              </th>
              {hasCompare && payload.compare_model && (
                <th scope="col" className="px-3 py-4 text-left align-bottom">
                  <ModelHeaderCell model={payload.compare_model} openLinksInNewTab={openLinksInNewTab} />
                </th>
              )}
              <th scope="col" className="px-3 py-4 text-left align-bottom caption font-bold text-ink-muted">
                信息来源
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleGroups.map((group) => (
              <Fragment key={group.group_title}>
                <tr className="border-y border-border bg-surface-sunken">
                  <td colSpan={colCount} className="px-3 py-2 caption font-semibold text-brand-navy">
                    {group.group_title}
                  </td>
                </tr>
                {group.rows.map((row) => {
                  const isDiff = hasCompare && row.primary_value.trim() !== (row.compare_value ?? "").trim();
                  return (
                    <tr key={`${group.group_title}-${row.param}`} className="border-b border-border last:border-b-0">
                      <td className="px-3 py-3 align-top font-semibold text-ink">{row.param}</td>
                      <td
                        className={cn(
                          "px-3 py-3 align-top tabular-nums text-ink",
                          isDiff && "bg-info-bg",
                        )}
                      >
                        <div>{row.primary_value}</div>
                        {row.note && <div className="mt-0.5 caption text-ink-muted">{row.note}</div>}
                      </td>
                      {hasCompare && (
                        <td className="px-3 py-3 align-top tabular-nums text-ink">{row.compare_value ?? "—"}</td>
                      )}
                      <td className="px-3 py-3 align-top caption text-ink-muted">{row.standard_ref ?? "—"}</td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {payload.standards.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2 caption text-ink-muted">
          <span className="font-semibold text-brand-navy">适用强制性标准：</span>
          {payload.standards.map((std) => (
            <Link
              key={std.code}
              to={std.href}
              target={openLinksInNewTab ? "_blank" : undefined}
              rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
              className="inline-flex items-center gap-1 text-link hover:underline focus-ring"
            >
              <span className="font-semibold tabular-nums">{std.code}</span>
              <span>{std.title}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
