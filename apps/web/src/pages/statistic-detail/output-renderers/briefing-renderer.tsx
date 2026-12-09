import { Link } from "react-router";
import type {
  Statistic,
  StatisticBriefingMetric,
  StatisticBriefingSection,
} from "@mdes/shared";
import { IconArrowUpRight, IconDownload, IconFileText } from "@tabler/icons-react";
import { PUBLICATION_FONT_SANS, PUBLICATION_LIGHT_TOKENS } from "@/lib/charts/publication-theme";
import { downloadText } from "@/lib/download";
import { cn } from "@/lib/utils";

type BriefingPayload = Extract<NonNullable<Statistic["artifact_payload"]>, { kind: "briefing" }>;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}

function formatMetricInline(metric: StatisticBriefingMetric): string {
  const valuePart = metric.unit ? `${metric.value} ${metric.unit}` : metric.value;
  return metric.note ? `${valuePart}（${metric.note}）` : valuePart;
}

function buildBriefingPlainText(statistic: Statistic, payload: BriefingPayload): string {
  const scopeLabel = payload.scope === "cross_cluster" ? "跨指标簇综合简报" : "单指标簇监测简报";
  const lines: string[] = [
    `【${statistic.title}】`,
    `简报类别：${scopeLabel}`,
    `统计期间：${payload.period_label}`,
    `版本与发布：v${statistic.version}（${statistic.published_at.slice(0, 10)}）`,
    "",
  ];

  if (payload.summary_metrics.length > 0) {
    lines.push("核心指标摘要：");
    for (const metric of payload.summary_metrics) {
      lines.push(`- ${metric.label}：${formatMetricInline(metric)}`);
    }
    lines.push("");
  }

  for (const section of payload.sections) {
    lines.push(section.heading);
    if (section.metrics && section.metrics.length > 0) {
      for (const m of section.metrics) {
        lines.push(`  · ${m.label}：${formatMetricInline(m)}`);
      }
    }
    for (const paragraph of section.paragraphs) {
      lines.push(paragraph);
    }
    lines.push("");
  }

  const sourceLine =
    statistic.sources.length > 0
      ? statistic.sources.map((s) => `${s.organization}《${s.document_title}》`).join("；")
      : "机械工业仪器仪表综合技术经济研究所（ITEI MDES）";
  lines.push(`数据来源：${sourceLine}`);
  return `${lines.join("\n")}\n`;
}

function buildBriefingPrintableHtml(statistic: Statistic, payload: BriefingPayload): string {
  const scopeLabel = payload.scope === "cross_cluster" ? "跨指标簇综合简报" : "单指标簇监测简报";
  const tokens = PUBLICATION_LIGHT_TOKENS;

  const summaryRowsHtml = payload.summary_metrics
    .map(
      (m) =>
        `<tr><td class="left">${escapeHtml(m.label)}</td><td><strong>${escapeHtml(m.value)}</strong>${m.unit ? ` ${escapeHtml(m.unit)}` : ""}</td><td class="left muted">${escapeHtml(m.note ?? "—")}</td></tr>`,
    )
    .join("\n");

  const sectionsHtml = payload.sections
    .map((sec: StatisticBriefingSection) => {
      const secMetricsHtml =
        sec.metrics && sec.metrics.length > 0
          ? `<table><thead><tr><th class="left">指标项</th><th>数值</th><th class="left">说明</th></tr></thead><tbody>${sec.metrics
              .map(
                (m) =>
                  `<tr><td class="left">${escapeHtml(m.label)}</td><td><strong>${escapeHtml(m.value)}</strong>${m.unit ? ` ${escapeHtml(m.unit)}` : ""}</td><td class="left muted">${escapeHtml(m.note ?? "—")}</td></tr>`,
              )
              .join("")}</tbody></table>`
          : "";
      const parasHtml = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("\n");
      return `<h2>${escapeHtml(sec.heading)}</h2>\n${secMetricsHtml}\n${parasHtml}`;
    })
    .join("\n\n");

  const sourceText =
    statistic.sources.length > 0
      ? statistic.sources.map((s) => `${s.organization}《${s.document_title}》`).join("；")
      : "机械工业仪器仪表综合技术经济研究所（ITEI MDES）";

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(statistic.title)} · 医疗器械产业数据平台</title>
<style>
  body { font-family: ${PUBLICATION_FONT_SANS}; color: ${tokens.ink}; background: ${tokens.surface}; margin: 0; padding: 28px 36px; line-height: 1.75; font-size: 14px; font-variant-numeric: tabular-nums; }
  h1 { font-size: 22px; color: ${tokens["brand-navy"]}; border-bottom: 2px solid ${tokens["brand-navy"]}; padding-bottom: 8px; margin: 0 0 8px; }
  .meta { color: ${tokens["ink-muted"]}; font-size: 12px; margin-bottom: 18px; }
  h2 { font-size: 15px; color: ${tokens["brand-navy"]}; margin: 22px 0 8px; border-left: 4px solid ${tokens["brand-navy"]}; padding-left: 10px; }
  p { margin: 0 0 10px; text-align: justify; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 13px; font-variant-numeric: tabular-nums; }
  th, td { padding: 6px 10px; border-bottom: 1px solid ${tokens.border}; text-align: right; }
  th.left, td.left { text-align: left; }
  th { border-top: 2px solid ${tokens["brand-navy"]}; border-bottom: 1px solid ${tokens["border-strong"]}; color: ${tokens["brand-navy"]}; background: ${tokens["surface-sunken"]}; font-weight: 600; }
  tbody tr:last-child td { border-bottom: 2px solid ${tokens["brand-navy"]}; }
  .muted { color: ${tokens["ink-muted"]}; }
  .foot { margin-top: 26px; border-top: 1px solid ${tokens.border}; padding-top: 10px; color: ${tokens["ink-muted"]}; font-size: 12px; }
  @media print { body { padding: 14px 20px; } }
</style>
</head>
<body>
  <h1>${escapeHtml(statistic.title)}</h1>
  <div class="meta">${escapeHtml(scopeLabel)} ｜ 统计期间：${escapeHtml(payload.period_label)} ｜ 版本：v${escapeHtml(statistic.version)}（${escapeHtml(statistic.published_at.slice(0, 10))}）</div>

  ${
    payload.summary_metrics.length > 0
      ? `<table>
    <thead><tr><th class="left">核心指标</th><th>当期数值</th><th class="left">口径与变化说明</th></tr></thead>
    <tbody>
      ${summaryRowsHtml}
    </tbody>
  </table>`
      : ""
  }

  ${sectionsHtml}

  <div class="foot">数据来源：${escapeHtml(sourceText)} ｜ 医疗器械产业数据平台（ITEI MDES）</div>
</body>
</html>`;
}

export function BriefingRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "briefing") return null;

  const scopeLabel = payload.scope === "cross_cluster" ? "跨指标簇综合简报" : "单指标簇监测简报";
  const fileStem = `${statistic.slug || statistic.statistic_id}-v${statistic.version}`;

  const handleDownloadHtml = () => {
    const html = buildBriefingPrintableHtml(statistic, payload);
    downloadText(`${fileStem}-briefing.html`, html, "text/html;charset=utf-8");
  };

  const handleDownloadTxt = () => {
    const txt = buildBriefingPlainText(statistic, payload);
    downloadText(`${fileStem}-briefing.txt`, txt, "text/plain;charset=utf-8");
  };

  return (
    <section
      aria-label="监测简报正文"
      className="grid gap-5 border border-border border-t-2 border-t-brand-navy bg-surface p-5 md:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="label text-brand-navy">{scopeLabel}</span>
          <span className="caption text-ink-muted tabular-nums">统计期间：{payload.period_label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
          >
            <IconFileText size={14} aria-hidden="true" />
            <span>下载可打印简报（HTML）</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
          >
            <IconDownload size={14} aria-hidden="true" />
            <span>下载纯文本简报（TXT）</span>
          </button>
        </div>
      </header>

      {payload.summary_metrics.length > 0 && (
        <div
          aria-label="关键指标摘要"
          className="border-y border-border-strong bg-surface-sunken px-4 py-3"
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

      <div className="grid gap-6">
        {payload.sections.map((section, idx) => (
          <article key={`${section.heading}-${idx}`} className="grid gap-2.5">
            <h3 className="title-nav text-brand-navy">{section.heading}</h3>

            {section.metrics && section.metrics.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border-t border-b border-border-strong body-sm text-ink tabular-nums">
                  <thead>
                    <tr className="border-b border-border bg-surface-sunken">
                      <th className="px-3 py-1.5 text-left label text-brand-navy">指标项</th>
                      <th className="px-3 py-1.5 text-right label text-brand-navy">数值</th>
                      <th className="px-3 py-1.5 text-left label text-brand-navy">口径与说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.metrics.map((m) => (
                      <tr key={m.label} className="border-b border-border last:border-b-0">
                        <td className="px-3 py-1.5 text-ink">{m.label}</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-brand-navy whitespace-nowrap">
                          {m.value}
                          {m.unit ? ` ${m.unit}` : ""}
                        </td>
                        <td className="px-3 py-1.5 caption text-ink-muted">{m.note ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid gap-2">
              {section.paragraphs.map((paragraph, pIdx) => (
                <p key={pIdx} className="body text-ink tabular-nums">
                  {paragraph}
                </p>
              ))}
            </div>
          </article>
        ))}
      </div>

      {payload.linked_statistic_ids && payload.linked_statistic_ids.length > 0 && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="caption font-semibold text-ink-muted">支撑统计序列：</span>
          {payload.linked_statistic_ids.map((statId) => (
            <Link
              key={statId}
              to={`/statistics/${encodeURIComponent(statId)}`}
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-border-strong bg-surface-sunken px-2 caption font-semibold text-link transition-colors duration-150 hover:bg-info-bg hover:underline focus-ring"
            >
              <span className="code">{statId}</span>
              <IconArrowUpRight size={13} aria-hidden="true" />
            </Link>
          ))}
        </footer>
      )}
    </section>
  );
}
