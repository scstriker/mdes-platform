import type { CatalogRecord, RegSpecialReviewListItem } from "@mdes/shared";
import { PUBLICATION_FONT_SANS, PUBLICATION_LIGHT_TOKENS } from "@/lib/charts/publication-theme";
import { downloadText, toCsv } from "@/lib/download";
import {
  buildRegBriefing,
  computeRegStatGroups,
  formatRegChannelName,
  formatRegSourceOrgName,
  formatRegStageName,
  pickRegHighlights,
  type RegChannelFilter,
  type RegStatGroupDimension,
  type RegStatGroupRow,
  type RegStatGroupTotals,
} from "./reg-briefing";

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

function buildCsvWithComments(
  metaLines: readonly string[],
  header: string[],
  rows: (string | number | null | undefined)[][],
): string {
  const csvBody = toCsv(header, rows);
  if (metaLines.length === 0) return csvBody;
  // 去掉 toCsv 开头 BOM 后，统一在首行写入一次 BOM + 元数据注释行
  const stripped = csvBody.startsWith("\uFEFF") ? csvBody.slice(1) : csvBody;
  return `\uFEFF${metaLines.join("\r\n")}\r\n${stripped}`;
}

export function exportRegItemsCsv(
  channelLabel: string,
  items: readonly RegSpecialReviewListItem[],
  scopeNotice: string,
  hasFilters: boolean,
): void {
  const metaLines = [
    `# 通道=${channelLabel}`,
    `# 导出范围=${hasFilters ? "当前筛选命中结果" : "当前通道全部样本"}（共 ${items.length} 条）`,
    `# 口径说明=${scopeNotice}`,
    `# 数据来源=国家药监局及医疗装备技术审评中心公开信息`,
  ];
  const header = [
    "审批通道",
    "状态",
    "产品名称",
    "产品类别",
    "注册人 / 申请人",
    "所在地 / 进口",
    "申请 / 公示日期",
    "批准日期",
    "注册证编号",
    "受理号 / 公示批次",
    "产品说明 / 审查依据",
    "发布机构",
    "官方原件链接",
    "技术审评报告标题",
    "技术审评报告链接",
  ];
  const rows = items.map((item) => [
    formatRegChannelName(item.channel_type),
    formatRegStageName(item.review_stage),
    item.product_name,
    item.product_category,
    item.applicant_name,
    item.region,
    item.apply_or_publicity_date,
    item.review_stage === "approved" ? (item.approval_date ?? "") : "",
    item.reg_no ?? "",
    item.acceptance_or_batch_no,
    item.reason_or_highlight,
    formatRegSourceOrgName(item.primary_doc_summary.source_org),
    item.primary_doc_summary.source_url,
    item.review_report_summary?.title ?? "",
    item.review_report_summary?.source_url ?? "",
  ]);
  const suffix = hasFilters ? "filtered" : "all";
  downloadText(`mdes-reg-${channelLabel}-${suffix}.csv`, buildCsvWithComments(metaLines, header, rows));
}

export function exportRegStatsCsv(
  channelLabel: string,
  dimension: RegStatGroupDimension,
  rows: readonly RegStatGroupRow[],
  totals: RegStatGroupTotals,
  scopeNotice: string,
): void {
  const dimLabel = dimension === "region" ? "省市/来源" : "产品技术领域";
  const metaLines = [
    `# 统计表=${channelLabel}分层统计（按${dimLabel}）`,
    `# 口径说明=${scopeNotice}`,
    `# 量词说明=已获批单位为「个」，审评中与公示中单位为「项」，涉及企业为去重口径`,
  ];
  const header = [dimLabel, "合计(项)", "涉及企业(家)", "已批准上市(个)", "审评中(项)", "公示中(项)", "公开审评报告(份)"];
  const bodyRows: (string | number)[][] = rows.map((r) => [
    r.key,
    r.total,
    r.firmCount ?? "—",
    r.approved,
    r.underReview,
    r.publicized,
    r.reportCount ?? "—",
  ]);
  bodyRows.push([
    "合计（去重企业）",
    totals.total,
    totals.firmCount,
    totals.approved,
    totals.underReview,
    totals.publicized,
    totals.reportCount,
  ]);
  downloadText(`mdes-reg-stats-${channelLabel}-${dimension}.csv`, buildCsvWithComments(metaLines, header, bodyRows));
}

export function exportCatalogItemsCsv(
  tabLabel: string,
  items: readonly CatalogRecord[],
  hasFilters: boolean,
): void {
  const metaLines = [
    `# 目录类型=${tabLabel}`,
    `# 导出范围=${hasFilters ? "当前筛选命中结果" : "当前目录全部记录"}（共 ${items.length} 条）`,
    `# 数据来源=国家药监局及医疗装备技术审评中心公开信息`,
  ];
  const header = ["编号/文号", "标题", "摘要", "地区", "发布期间", "来源依据", "原文链接"];
  const rows = items.map((rec) => [
    rec.code ?? "",
    rec.title,
    rec.subtitle,
    rec.region ?? "全国",
    rec.period ?? "",
    rec.source_title,
    rec.source_url ?? "",
  ]);
  downloadText(`mdes-reg-${tabLabel}.csv`, buildCsvWithComments(metaLines, header, rows));
}

/**
 * 生成可打印/另存 PDF 的注册准入专题分析简报（自包含 HTML，遵循 ITEI 出版物三线表排版）。
 */
export function exportRegReportHtml(
  channel: RegChannelFilter,
  allChannelItems: readonly RegSpecialReviewListItem[],
  scopeNotice: string,
): void {
  const briefing = buildRegBriefing(channel, allChannelItems);
  const { rows: catRows, totals } = computeRegStatGroups(allChannelItems, "category");
  const { rows: regRows } = computeRegStatGroups(allChannelItems, "region");
  const { featuredApproved } = pickRegHighlights(allChannelItems);
  const cnNums = ["一", "二", "三", "四", "五"];

  const tokens = PUBLICATION_LIGHT_TOKENS;
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(briefing.title)} · 医疗装备产业数据平台</title>
<style>
  body { font-family: ${PUBLICATION_FONT_SANS}; color: ${tokens.ink}; background: ${tokens.surface}; margin: 0; padding: 28px 36px; line-height: 1.65; font-size: 13px; }
  h1 { font-size: 22px; color: ${tokens["brand-navy"]}; border-bottom: 2px solid ${tokens["brand-navy"]}; padding-bottom: 8px; margin: 0 0 8px; }
  .meta { color: ${tokens["ink-muted"]}; font-size: 12px; margin-bottom: 18px; }
  h2 { font-size: 15px; color: ${tokens["brand-navy"]}; margin: 22px 0 8px; border-left: 4px solid ${tokens["brand-navy"]}; padding-left: 10px; }
  p { margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 12px; font-variant-numeric: tabular-nums; }
  th, td { padding: 6px 8px; border-bottom: 1px solid ${tokens.border}; text-align: right; }
  th.left, td.left { text-align: left; }
  th { border-top: 1.5px solid ${tokens["brand-navy"]}; border-bottom: 1.5px solid ${tokens["brand-navy"]}; color: ${tokens["ink-muted"]}; background: ${tokens["surface-sunken"]}; }
  tfoot td { font-weight: 700; border-top: 1.5px solid ${tokens["border-strong"]}; border-bottom: 1.5px solid ${tokens["brand-navy"]}; color: ${tokens["brand-navy"]}; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  .foot { margin-top: 24px; border-top: 1px solid ${tokens.border}; padding-top: 8px; color: ${tokens["ink-muted"]}; font-size: 11px; }
  @media print { body { padding: 14px 20px; } }
</style>
</head>
<body>
  <h1>${escapeHtml(briefing.title)}</h1>
  <div class="meta">通道口径：${escapeHtml(briefing.channelLabel)} ｜ ${escapeHtml(scopeNotice)}</div>

  <h2>一、注册审批统计综述</h2>
  ${briefing.items
    .map(
      (item, idx) =>
        `<p><strong>${cnNums[idx] ?? idx + 1}、${escapeHtml(item.heading)}：</strong>${item.spans
          .map((s) => (s.strong ? `<strong>${escapeHtml(s.text)}</strong>` : escapeHtml(s.text)))
          .join("")}</p>`,
    )
    .join("\n")}

  <h2>二、样本分层统计（已获批用“个”，在途通道用“项”）</h2>
  <div class="grid">
    <table>
      <thead><tr><th class="left">产品技术领域</th><th>企业(家)</th><th>已获批(个)</th><th>审评中(项)</th><th>公示中(项)</th><th>附报告</th></tr></thead>
      <tbody>
        ${catRows
          .map(
            (r) =>
              `<tr><td class="left">${escapeHtml(r.key)}</td><td>${r.firmCount ?? "—"}</td><td>${r.approved}</td><td>${r.underReview}</td><td>${r.publicized}</td><td>${r.reportCount || "—"}</td></tr>`,
          )
          .join("")}
      </tbody>
      <tfoot><tr><td class="left">合计（去重企业）</td><td>${totals.firmCount}</td><td>${totals.approved}</td><td>${totals.underReview}</td><td>${totals.publicized}</td><td>${totals.reportCount}</td></tr></tfoot>
    </table>
    <table>
      <thead><tr><th class="left">省市 / 进口来源</th><th>企业(家)</th><th>已获批(个)</th><th>审评中(项)</th><th>公示中(项)</th><th>附报告</th></tr></thead>
      <tbody>
        ${regRows
          .map(
            (r) =>
              `<tr><td class="left">${escapeHtml(r.key)}</td><td>${r.firmCount ?? "—"}</td><td>${r.approved}</td><td>${r.underReview}</td><td>${r.publicized}</td><td>${r.reportCount || "—"}</td></tr>`,
          )
          .join("")}
      </tbody>
      <tfoot><tr><td class="left">合计（去重企业）</td><td>${totals.firmCount}</td><td>${totals.approved}</td><td>${totals.underReview}</td><td>${totals.publicized}</td><td>${totals.reportCount}</td></tr></tfoot>
    </table>
  </div>

  <h2>三、代表性已批准上市品种</h2>
  <table>
    <thead><tr><th class="left">产品名称</th><th class="left">申报企业</th><th class="left">省市</th><th class="left">批准日期</th><th class="left">注册证号</th><th class="left">核心亮点</th></tr></thead>
    <tbody>
      ${featuredApproved
        .map(
          (it) =>
            `<tr><td class="left"><strong>${escapeHtml(it.product_name)}</strong></td><td class="left">${escapeHtml(it.applicant_name)}</td><td class="left">${escapeHtml(it.region)}</td><td class="left">${escapeHtml(it.approval_date ?? "—")}</td><td class="left">${escapeHtml(it.reg_no ?? "—")}</td><td class="left">${escapeHtml(it.reason_or_highlight)}</td></tr>`,
        )
        .join("")}
    </tbody>
  </table>

  <h2>四、全量解析样本清单（共 ${allChannelItems.length} 条）</h2>
  <table>
    <thead><tr><th class="left">阶段</th><th class="left">产品名称</th><th class="left">领域</th><th class="left">申报企业（地区）</th><th class="left">关键日期</th><th class="left">证号 / 受理号</th></tr></thead>
    <tbody>
      ${allChannelItems
        .map(
          (it) =>
            `<tr><td class="left">${escapeHtml(formatRegStageName(it.review_stage))}</td><td class="left">${escapeHtml(it.product_name)}</td><td class="left">${escapeHtml(it.product_category)}</td><td class="left">${escapeHtml(it.applicant_name)}（${escapeHtml(it.region)}）</td><td class="left">${escapeHtml(it.review_stage === "approved" && it.approval_date ? `批准 ${it.approval_date}` : `公示 ${it.apply_or_publicity_date}`)}</td><td class="left">${escapeHtml(it.reg_no || it.acceptance_or_batch_no)}</td></tr>`,
        )
        .join("")}
    </tbody>
  </table>

  <div class="foot">数据来源：国家药监局及医疗装备技术审评中心公开信息 ｜ 医疗装备产业数据平台（ITEI MDES）</div>
</body>
</html>`;

  downloadText(`mdes-reg-report-${channel}.html`, html, "text/html;charset=utf-8");
}
