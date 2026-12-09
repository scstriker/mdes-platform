import { Fragment, useState } from "react";
import { Link } from "react-router";
import type { Statistic } from "@mdes/shared";
import { IconArrowRight, IconArrowUpRight, IconDownload, IconPhotoOff } from "@tabler/icons-react";
import { Tag } from "@/components/itei";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";

type SpecificationPayload = Extract<
  NonNullable<Statistic["artifact_payload"]>,
  { kind: "specification" }
>;
type SpecModelCardData = SpecificationPayload["primary_model"];

function SpecModelCard({
  roleLabel,
  isPrimary,
  model,
}: {
  roleLabel: string;
  isPrimary: boolean;
  model: SpecModelCardData;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article className="flex min-w-0 flex-col border border-border border-t-2 border-t-brand-navy bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-sunken px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Tag tone={isPrimary ? "brand" : "info"} size="sm">
            {roleLabel}
          </Tag>
          <h3 className="title-nav text-brand-navy">{model.code}</h3>
        </div>
        <span className="caption text-ink-muted tabular-nums">批准日期：{model.approval_date}</span>
      </header>

      <div className="flex h-44 items-center justify-center border-b border-border bg-surface p-4">
        {!imgFailed && model.image_url ? (
          <img
            src={model.image_url}
            alt={`${model.code} ${model.name}`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 text-ink-muted">
            <IconPhotoOff size={24} aria-hidden="true" />
            <span className="caption">实拍官图暂未加载</span>
          </div>
        )}
      </div>

      <dl className="grid flex-1 gap-1.5 p-4 body-sm">
        <div>
          <dt className="sr-only">产品名称</dt>
          <dd className="body font-semibold text-ink">{model.name}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 caption text-ink-muted">生产企业</dt>
          <dd className="min-w-0 text-ink">{model.enterprise_name}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 caption text-ink-muted">注册证号</dt>
          <dd className="min-w-0 code text-ink tabular-nums">{model.reg_no}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <dt className="shrink-0 caption text-ink-muted">审批通道</dt>
          <dd className="min-w-0 text-ink-muted">{model.channel_label}</dd>
        </div>
      </dl>

      <footer className="border-t border-border px-4 py-2.5">
        <Link
          to={model.drill_href}
          className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
        >
          <span>进入型号档案</span>
          <IconArrowRight size={14} aria-hidden="true" />
        </Link>
      </footer>
    </article>
  );
}

export function SpecificationRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "specification") return null;

  const hasCompare = Boolean(payload.compare_model);
  const colCount = hasCompare ? 4 : 3;

  const handleDownloadCsv = () => {
    const header = hasCompare
      ? [
          "参数分组",
          "参数项",
          `主机型（${payload.primary_model.code}）`,
          `对照机型（${payload.compare_model!.code}）`,
          "依据标准或出处",
          "补充说明",
        ]
      : ["参数分组", "参数项", `主机型（${payload.primary_model.code}）`, "依据标准或出处", "补充说明"];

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

    const csv = toCsv(header, rows);
    downloadText(`${statistic.slug || statistic.statistic_id}-spec-v${statistic.version}.csv`, csv);
  };

  return (
    <section aria-label="技术规格对照" className="grid gap-5">
      <div className={cn("grid gap-4", hasCompare ? "md:grid-cols-2" : "grid-cols-1")}>
        <SpecModelCard roleLabel="主机型" isPrimary model={payload.primary_model} />
        {payload.compare_model && (
          <SpecModelCard roleLabel="对照机型" isPrimary={false} model={payload.compare_model} />
        )}
      </div>

      <div className="grid gap-3 border border-border bg-surface p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="title-nav text-brand-navy">技术规格对照表</h3>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
          >
            <IconDownload size={14} aria-hidden="true" />
            <span>下载规格对照表（UTF-8 CSV）</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border-t-2 border-t-brand-navy border-b-2 border-b-brand-navy text-left body-sm text-ink tabular-nums">
            <thead>
              <tr className="border-b border-border-strong bg-surface-sunken">
                <th className="px-3 py-2 label text-brand-navy whitespace-nowrap">参数项</th>
                <th className="px-3 py-2 label text-brand-navy whitespace-nowrap">
                  主机型（{payload.primary_model.code}）
                </th>
                {payload.compare_model && (
                  <th className="px-3 py-2 label text-brand-navy whitespace-nowrap">
                    对照机型（{payload.compare_model.code}）
                  </th>
                )}
                <th className="px-3 py-2 label text-brand-navy whitespace-nowrap">依据标准或出处</th>
              </tr>
            </thead>
            <tbody>
              {payload.spec_groups.map((group) => (
                <Fragment key={group.group_title}>
                  <tr className="border-b border-border bg-surface-sunken">
                    <th colSpan={colCount} className="px-3 py-2 label text-brand-navy">
                      {group.group_title}
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr
                      key={`${group.group_title}-${row.param}`}
                      className="border-b border-border transition-colors duration-150 hover:bg-info-bg"
                    >
                      <td className="px-3 py-2.5 align-top font-semibold text-ink whitespace-nowrap">
                        {row.param}
                      </td>
                      <td className="px-3 py-2.5 align-top text-ink">
                        <div>{row.primary_value}</div>
                        {row.note && <div className="mt-0.5 caption text-ink-muted">{row.note}</div>}
                      </td>
                      {payload.compare_model && (
                        <td className="px-3 py-2.5 align-top text-ink">{row.compare_value ?? "—"}</td>
                      )}
                      <td className="px-3 py-2.5 align-top caption text-ink-muted">
                        {row.standard_ref ?? "—"}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {payload.standards.length > 0 && (
        <section aria-label="适用强制性国行标" className="grid gap-2.5 border border-border bg-surface p-4 md:p-5">
          <h3 className="title-nav text-brand-navy">适用强制性国家与行业标准</h3>
          <ul className="grid divide-y divide-border border-y border-border">
            {payload.standards.map((std) => (
              <li key={std.code}>
                <Link
                  to={std.href}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 transition-colors duration-150 hover:bg-info-bg focus-ring"
                >
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="code font-semibold text-brand-navy tabular-nums">{std.code}</span>
                    <span className="body-sm text-ink">{std.title}</span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 caption font-semibold text-link">
                    <span>查看标准库</span>
                    <IconArrowUpRight size={13} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
