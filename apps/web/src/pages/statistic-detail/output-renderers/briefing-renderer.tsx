import { Link } from "react-router";
import type { Statistic, StatisticBriefingMetric } from "@mdes/shared";
import { IconArrowUpRight } from "@tabler/icons-react";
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

export function downloadBriefingText(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "briefing") return;
  const lines: string[] = [
    statistic.title,
    `统计期间：${payload.period_label}`,
    `发布日期：${statistic.published_at.slice(0, 10)}`,
    "",
  ];
  if (payload.summary_metrics.length > 0) {
    lines.push("【主要指标】");
    for (const metric of payload.summary_metrics) {
      lines.push(`- ${metric.label}：${formatMetricInline(metric)}`);
    }
    lines.push("");
  }
  for (const section of payload.sections) {
    lines.push(section.heading);
    for (const paragraph of section.paragraphs) {
      lines.push(paragraph);
    }
    lines.push("");
  }
  if (statistic.sources.length > 0) {
    lines.push("【数据来源】");
    for (const src of statistic.sources) {
      lines.push(`- ${src.organization}《${src.document_title}》`);
    }
  }
  downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.txt`, lines.join("\n"));
}

export function downloadBriefingHtml(statistic: Statistic): void {
  const payload = statistic.artifact_payload;
  if (!payload || payload.kind !== "briefing") return;
  const t = PUBLICATION_LIGHT_TOKENS;
  const brandNavy = t["brand-navy"];
  const inkMuted = t["ink-muted"];
  const borderStrong = t["border-strong"];
  const surfaceSunken = t["surface-sunken"];
  const summaryCells = payload.summary_metrics
    .map(
      (m) => `
      <td style="padding:10px 12px;vertical-align:top;">
        <div style="font-size:12px;color:${inkMuted};margin-bottom:4px;">${escapeHtml(m.label)}</div>
        <div style="font-size:16px;font-weight:700;color:${brandNavy};font-variant-numeric:tabular-nums;">${escapeHtml(m.value)}${m.unit ? ` <span style="font-size:12px;font-weight:400;color:${inkMuted};">${escapeHtml(m.unit)}</span>` : ""}</div>
        ${m.note ? `<div style="font-size:12px;color:${inkMuted};margin-top:2px;">${escapeHtml(m.note)}</div>` : ""}
      </td>`,
    )
    .join("");

  const sectionsHtml = payload.sections
    .map(
      (sec) => `
      <section style="margin-top:22px;">
        <h2 style="margin:0 0 8px 0;font-size:16px;font-weight:700;color:${brandNavy};">${escapeHtml(sec.heading)}</h2>
        ${sec.paragraphs.map((p) => `<p style="margin:0 0 10px 0;font-size:15px;line-height:1.75;color:${t.ink};">${escapeHtml(p)}</p>`).join("")}
      </section>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(statistic.title)}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    body { margin: 0; padding: 28px 20px; background: ${t.surface}; color: ${t.ink}; font-family: ${PUBLICATION_FONT_SANS}; }
    main { max-width: 780px; margin: 0 auto; }
  </style>
</head>
<body>
  <main>
    <header style="border-bottom:2px solid ${brandNavy};padding-bottom:12px;margin-bottom:18px;">
      <h1 style="margin:0 0 6px 0;font-size:22px;line-height:1.35;font-weight:700;color:${t.ink};">${escapeHtml(statistic.title)}</h1>
      <div style="font-size:13px;color:${inkMuted};">统计期间：${escapeHtml(payload.period_label)} · 发布日期：${escapeHtml(statistic.published_at.slice(0, 10))}</div>
    </header>
    ${summaryCells ? `<table style="width:100%;border-collapse:collapse;border-top:1px solid ${borderStrong};border-bottom:1px solid ${borderStrong};background:${surfaceSunken};"><tr>${summaryCells}</tr></table>` : ""}
    ${sectionsHtml}
  </main>
</body>
</html>`;

  downloadText(
    `${statistic.slug || statistic.statistic_id}-v${statistic.version}.html`,
    html,
    "text/html;charset=utf-8",
  );
}

export function BriefingRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload as BriefingPayload | undefined;
  if (!payload || payload.kind !== "briefing") return null;

  return (
    <div aria-label="监测简报正文" className="grid gap-8">
      {payload.summary_metrics.length > 0 && (
        <div className="grid gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="body-sm font-bold text-brand-navy">当月主要指标</h2>
            <span className="caption tabular-nums text-ink-muted">统计期间：{payload.period_label}</span>
          </div>

          <dl className="grid grid-cols-2 border-t-2 border-t-ink border-b border-border md:grid-cols-4">
            {payload.summary_metrics.map((metric, idx) => (
              <div
                key={metric.label}
                className={cn(
                  "grid content-start gap-1 py-4 pr-4",
                  idx % 2 === 1 && "border-l border-border pl-4",
                  idx >= 2 && "border-t border-border md:border-t-0",
                  idx > 0 && "md:border-l md:border-border md:pl-5",
                )}
              >
                <dt className="caption text-ink-muted">{metric.label}</dt>
                <dd className="title-nav tabular-nums text-brand-navy">
                  {metric.value}
                  {metric.unit && <span className="ml-1 body-sm font-normal text-ink-muted">{metric.unit}</span>}
                </dd>
                {metric.note && <dd className="caption text-ink-muted">{metric.note}</dd>}
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="grid max-w-3xl gap-7">
        {payload.sections.map((section, idx) => (
          <article key={`${section.heading}-${idx}`} className="grid gap-2.5">
            <h2 className="title-nav text-brand-navy">{section.heading}</h2>
            <div className="grid gap-2.5">
              {section.paragraphs.map((paragraph, pIdx) => (
                <p key={pIdx} className="body leading-7 text-ink tabular-nums">
                  {paragraph}
                </p>
              ))}
            </div>
          </article>
        ))}
      </div>

      {payload.linked_statistic_ids && payload.linked_statistic_ids.length > 0 && (
        <div className="flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-4 caption text-ink-muted">
          <span className="font-semibold text-brand-navy">配套数据图表：</span>
          {payload.linked_statistic_ids.map((sid) => (
            <Link
              key={sid}
              to={`/statistics/${encodeURIComponent(sid)}`}
              className="inline-flex items-center gap-0.5 text-link hover:underline focus-ring"
            >
              <span>
                {sid === "STAT-TRD-OVERALL-ANNUAL"
                  ? "年度进出口总额走势"
                  : sid === "STAT-TRD-PARTNER-CR3"
                    ? "11 大品类进口集中度排名"
                    : sid === "STAT-TRD-MRI-HS8"
                      ? "磁共振整机与零件进口对比"
                      : "查看配套图表"}
              </span>
              <IconArrowUpRight size={12} aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
