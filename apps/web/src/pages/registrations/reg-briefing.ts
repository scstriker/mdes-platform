import { isRegListOrColumnUrl, type RegChannelType, type RegSpecialReviewListItem } from "@mdes/shared";
import { downloadText } from "@/lib/download";

export type RegChannelFilter = "all" | RegChannelType;

export type RegBriefingSpan = {
  text: string;
  strong?: boolean;
};

export type RegBriefingItem = {
  key: string;
  heading: string;
  spans: RegBriefingSpan[];
};

export type RegBriefingDocument = {
  title: string;
  channelLabel: string;
  items: RegBriefingItem[];
};

export type RegStatGroupDimension = "category" | "region";

export type RegStatGroupRow = {
  key: string;
  total: number;
  firmCount: number;
  approved: number;
  underReview: number;
  publicized: number;
  withdrawn: number;
  reportCount: number;
};

export type RegStatGroupTotals = {
  total: number;
  firmCount: number;
  approved: number;
  underReview: number;
  publicized: number;
  withdrawn: number;
  reportCount: number;
};

export type RegHighlights = {
  featuredApproved: RegSpecialReviewListItem[];
  latestPending: RegSpecialReviewListItem[];
};

export function formatRegSourceOrgName(org: string): string {
  switch (org) {
    case "NMPA":
      return "国家药监局";
    case "CMDE":
      return "国家药监局器审中心";
    case "NMPA-UDID":
      return "国家药监局唯一标识库";
    default:
      return org || "国家药监局";
  }
}

export function formatRegChannelName(channel: RegChannelType): string {
  switch (channel) {
    case "innovation":
      return "创新审批";
    case "priority":
      return "优先审批";
    case "regular":
      return "常规注册";
  }
}

export function formatRegChannelShortTag(channel: RegChannelType): string {
  switch (channel) {
    case "innovation":
      return "创新";
    case "priority":
      return "优先";
    case "regular":
      return "常规";
  }
}

/**
 * 依据原件 URL 是否为官网栏目列表页（如 /index.html），返回诚实准确的跳转文案：
 * - 具体文章页 / PDF / UDID 详情 -> 「查看官方原件」
 * - 官网栏目列表页（因反爬未被公开索引单篇 URL）-> 「器审中心公示栏目」/「国家药监局专栏」
 */
export function formatRegDocLinkLabel(
  sourceOrg: string,
  sourceUrl: string,
): { label: string; isListPage: boolean } {
  const isListPage = isRegListOrColumnUrl(sourceUrl);
  if (!isListPage) {
    return { label: "查看官方原件", isListPage: false };
  }
  if (sourceOrg === "CMDE") {
    return { label: "器审中心公示栏目", isListPage: true };
  }
  if (sourceOrg === "NMPA") {
    return { label: "国家药监局专栏", isListPage: true };
  }
  return { label: "官方公告栏目", isListPage: true };
}

export function formatRegStageName(stage: RegSpecialReviewListItem["review_stage"]): string {
  switch (stage) {
    case "approved":
      return "已获批";
    case "under_review":
      return "审评中";
    case "publicized":
      return "公示中";
    case "withdrawn":
      return "已撤回";
  }
}

/**
 * 去除企业工商全称后缀（如“股份有限公司”“医疗科技有限公司”），用于高密度名录主表扫视；
 * 完整工商全称保留在鼠标悬停提示与右侧审评档案抽屉中。
 */
export function formatShortEnterpriseName(fullName: string): string {
  const cleaned = fullName
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(
      /(?:生物医疗电子|医疗科技|医疗系统|医疗器械|医疗设备|医学科技|生物科技|生物医疗科技|医学技术|健康科技|医学检验所)(?:股份|集团)?(?:有限(?:责任)?公司)?$/g,
      "",
    )
    .replace(/(?:股份)?有限(?:责任)?公司$/g, "")
    .trim();
  return cleaned || fullName;
}

/**
 * 为紧凑名录表生成辨识度更高的产品展示名：
 * 当法定通用名为宽泛名称（如「磁共振成像系统」）且亮点含关键技术特征（如 5.0T、肺部氙核）时自动补充精炼短定语。
 */
export function formatCompactProductTitle(
  item: Pick<RegSpecialReviewListItem, "product_name" | "reason_or_highlight">,
): string {
  const name = item.product_name.trim();
  const hl = item.reason_or_highlight ?? "";
  if (name === "磁共振成像系统") {
    if (hl.includes("5.0T")) return "5.0T 全身临床超导磁共振成像系统";
    if (hl.includes("300 mT/m")) return "超高梯度头部磁共振成像系统";
    if (hl.includes("uMR 880")) return "磁共振成像系统（uMR 880）";
    if (hl.includes("i_Vision")) return "无液氦超导磁共振成像系统（i_Vision 1.5T）";
    if (hl.includes("NeuMR Luna")) return "磁共振成像系统（NeuMR Luna）";
    if (hl.includes("MAGNETOM Vida")) return "磁共振成像系统（MAGNETOM Vida）";
  }
  if (name === "X射线计算机体层摄影设备" && hl.includes("uCT Orion Extra")) {
    return "X射线计算机体层摄影设备（uCT Orion Extra）";
  }
  if (name === "彩色多普勒超声诊断系统" && hl.includes("Resona I9")) {
    return "彩色多普勒超声诊断系统（Resona I9）";
  }
  if (name === "医用直线加速器系统" && hl.includes("uRT-linac 306")) {
    return "医用直线加速器系统（uRT-linac 306）";
  }
  return name;
}

/**
 * 按技术领域或申报省市/来源聚合当前通道样本，复刻 NMPA 年报「产品数 + 涉及企业数」双指标与顶刊三线分层表结构。
 */
export function computeRegStatGroups(
  items: readonly RegSpecialReviewListItem[],
  dimension: RegStatGroupDimension,
): { rows: RegStatGroupRow[]; totals: RegStatGroupTotals } {
  const map = new Map<
    string,
    {
      key: string;
      total: number;
      firms: Set<string>;
      approved: number;
      underReview: number;
      publicized: number;
      withdrawn: number;
      reportCount: number;
    }
  >();

  const allFirms = new Set<string>();
  let approved = 0;
  let underReview = 0;
  let publicized = 0;
  let withdrawn = 0;
  let reportCount = 0;

  for (const item of items) {
    const rawKey = dimension === "region" ? item.region : item.product_category;
    const key = rawKey.trim() || "未标注";
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        total: 0,
        firms: new Set<string>(),
        approved: 0,
        underReview: 0,
        publicized: 0,
        withdrawn: 0,
        reportCount: 0,
      };
      map.set(key, entry);
    }

    entry.total += 1;
    if (item.applicant_name.trim()) {
      entry.firms.add(item.applicant_name.trim());
      allFirms.add(item.applicant_name.trim());
    }
    if (item.review_stage === "approved") {
      entry.approved += 1;
      approved += 1;
    } else if (item.review_stage === "under_review") {
      entry.underReview += 1;
      underReview += 1;
    } else if (item.review_stage === "publicized") {
      entry.publicized += 1;
      publicized += 1;
    } else if (item.review_stage === "withdrawn") {
      entry.withdrawn += 1;
      withdrawn += 1;
    }
    if (item.review_report_doc_id) {
      entry.reportCount += 1;
      reportCount += 1;
    }
  }

  const rows: RegStatGroupRow[] = [...map.values()]
    .map((entry) => ({
      key: entry.key,
      total: entry.total,
      firmCount: entry.firms.size,
      approved: entry.approved,
      underReview: entry.underReview,
      publicized: entry.publicized,
      withdrawn: entry.withdrawn,
      reportCount: entry.reportCount,
    }))
    .sort((a, b) => b.total - a.total || b.approved - a.approved || a.key.localeCompare(b.key, "zh-CN"));

  return {
    rows,
    totals: {
      total: items.length,
      firmCount: allFirms.size,
      approved,
      underReview,
      publicized,
      withdrawn,
      reportCount,
    },
  };
}

/**
 * 精选标志性已批准上市品种（最多 4 个）与最新公示/在审前瞻品种（最多 3 项）。
 * 选品规则：优先按技术领域代表性（每个领域先取 1 项附技术审评报告且较新的获批品种，按通道主流领域覆盖）再补足，
 * 确保如「医学影像」等第一大领域代表成果不会因时间排序被遗漏。
 */
export function pickRegHighlights(items: readonly RegSpecialReviewListItem[]): RegHighlights {
  const categoryTotals = new Map<string, number>();
  for (const item of items) {
    categoryTotals.set(item.product_category, (categoryTotals.get(item.product_category) ?? 0) + 1);
  }

  const approvedSorted = items
    .filter((item) => item.review_stage === "approved")
    .sort((a, b) => {
      const repDiff = (b.review_report_doc_id ? 1 : 0) - (a.review_report_doc_id ? 1 : 0);
      if (repDiff !== 0) return repDiff;
      const catDiff = (categoryTotals.get(b.product_category) ?? 0) - (categoryTotals.get(a.product_category) ?? 0);
      if (catDiff !== 0) return catDiff;
      const dateDiff = (b.approval_date ?? "").localeCompare(a.approval_date ?? "");
      if (dateDiff !== 0) return dateDiff;
      return a.id.localeCompare(b.id);
    });

  const featuredApproved: RegSpecialReviewListItem[] = [];
  const coveredCategories = new Set<string>();
  for (const item of approvedSorted) {
    if (featuredApproved.length >= 4) break;
    if (!coveredCategories.has(item.product_category)) {
      featuredApproved.push(item);
      coveredCategories.add(item.product_category);
    }
  }
  for (const item of approvedSorted) {
    if (featuredApproved.length >= 4) break;
    if (!featuredApproved.some((picked) => picked.id === item.id)) {
      featuredApproved.push(item);
    }
  }

  const latestPending = items
    .filter((item) => item.review_stage === "publicized" || item.review_stage === "under_review")
    .sort((a, b) => {
      const stageRank = (s: RegSpecialReviewListItem["review_stage"]) => (s === "publicized" ? 0 : 1);
      const dateDiff = b.apply_or_publicity_date.localeCompare(a.apply_or_publicity_date);
      if (dateDiff !== 0) return dateDiff;
      const rankDiff = stageRank(a.review_stage) - stageRank(b.review_stage);
      if (rankDiff !== 0) return rankDiff;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 3);

  return { featuredApproved, latestPending };
}

/**
 * 基于当前通道真实解析样本生成面向部委领导与智库研究员的公报体四要点研判：
 * - 严格遵守 NMPA 官方量词红线：批准上市用「个」，进入审评/公示用「项」，绝不计算跨期伪转化率；
 * - 突出标志性首创成果、重点技术赛道、区域与内外资分布及审评报告溯源覆盖。
 */
export function buildRegBriefing(
  channel: RegChannelFilter,
  items: readonly RegSpecialReviewListItem[],
): RegBriefingDocument {
  const isAll = channel === "all";
  const isRegular = channel === "regular";
  const isInnovation = channel === "innovation";
  const channelLabel = isAll
    ? "三通道注册准入"
    : isRegular
      ? "常规医疗器械注册"
      : isInnovation
        ? "创新医疗器械特别审查"
        : "医疗器械优先审批";
  const title = isAll
    ? "注册准入综合态势研判"
    : isRegular
      ? "常规注册通道态势研判"
      : isInnovation
        ? "创新审批通道态势研判"
        : "优先审批通道态势研判";

  const { rows: catRows, totals } = computeRegStatGroups(items, "category");
  const { rows: regRows } = computeRegStatGroups(items, "region");
  const { featuredApproved } = pickRegHighlights(items);
  const inTransit = totals.underReview + totals.publicized;
  const importItems = items.filter((item) => item.region.startsWith("进口"));
  const latestYear = items.reduce((max, item) => Math.max(max, item.apply_year), 0);
  const latestYearCount = items.filter((item) => item.apply_year === latestYear).length;

  const progressSpans: RegBriefingSpan[] = isRegular
    ? [
        { text: "当前收录国家药监局第三类常规注册代表产品 " },
        { text: `${totals.approved} 个`, strong: true },
        { text: "，覆盖 " },
        { text: `${catRows.length} 个`, strong: true },
        { text: "重点临床技术领域与 " },
        { text: `${totals.firmCount} 家`, strong: true },
        { text: "境内外注册人，均附官方注册证号与国家药监局公开溯源。" },
      ]
    : [
        { text: `当前收录国家药监局${channelLabel}代表样本 ` },
        { text: `${totals.total} 例`, strong: true },
        { text: "：其中" },
        { text: `已批准上市 ${totals.approved} 个`, strong: true },
        ...(inTransit > 0
          ? [
              { text: "，特殊通道在途 " },
              { text: `${inTransit} 项`, strong: true },
              { text: `（审评中 ${totals.underReview} 项、公示中 ${totals.publicized} 项），进入程序与正式获批分列统计。` },
            ]
          : [{ text: "。" }]),
        ...(latestYear > 0 && latestYearCount > 0
          ? [
              { text: `${latestYear} 年新增记录 ` },
              { text: `${latestYearCount} 项`, strong: true },
              { text: "。" },
            ]
          : []),
      ];

  const topCats = catRows.slice(0, 2);
  const catText = topCats.map((c) => `${c.key}（${c.total} 例）`).join("与");
  const featuredNames = featuredApproved
    .slice(0, 3)
    .map((item) => formatCompactProductTitle(item))
    .join("、");

  const trackSpans: RegBriefingSpan[] = [
    ...(catText
      ? [
          { text: "从技术领域看，" },
          { text: catText, strong: true },
          { text: isInnovation ? "最为集中，" : "占比居前，" },
        ]
      : []),
    ...(featuredNames
      ? [
          { text: "已获批代表品种包括" },
          { text: featuredNames, strong: true },
          {
            text: isRegular
              ? "，涵盖高端医学影像、心血管植介入、生命支持与体外诊断等临床主干装备。"
              : isInnovation
                ? "，集中体现国产首创与高端装备突破。"
                : isAll
                  ? "，兼顾临床常规主干装备与特殊通道前沿突破。"
                  : "，直接回应临床急需与重大疾病诊疗需求。",
          },
        ]
      : [{ text: "覆盖多个高临床价值细分赛道。" }]),
  ];

  const topDomesticRegs = regRows.filter((r) => !r.key.startsWith("进口")).slice(0, 4);
  const domesticRegText = topDomesticRegs.map((r) => `${r.key}（${r.total} 例/${r.firmCount} 企）`).join("、");
  const regionSpans: RegBriefingSpan[] = [
    { text: "名录共涉及 " },
    { text: `${totals.firmCount} 家`, strong: true },
    { text: "申报与注册企业。" },
    ...(domesticRegText
      ? [
          { text: "境内主要集中在" },
          { text: domesticRegText, strong: true },
          { text: "。" },
        ]
      : []),
    ...(importItems.length > 0
      ? [
          { text: "同时包含 " },
          { text: `${importItems.length} 个进口品种`, strong: true },
          { text: "，反映国内市场对全球领先与临床急需产品的同步准入。" },
        ]
      : [{ text: "科研转化集群与头部整机企业引领特征明显。" }]),
  ];

  const sourceSpans: RegBriefingSpan[] = isRegular
    ? [
        { text: "全部常规注册品种均核验 11 位国家药监局标准注册证编号，关联官方送达信息或医疗器械唯一标识（UDID）档案，" },
        { text: "支持按证号、企业与技术领域交叉核查。" },
      ]
    : [
        { text: "已批准上市品种中，共有 " },
        { text: `${totals.reportCount} 个`, strong: true },
        { text: "关联国家药监局器审中心《产品技术审评报告》核心摘录与原文链接，" },
        { text: "其余获批及在途项目均逐条留存官方公告或公示出处" },
        { text: isInnovation || isAll ? "，高端影像等重点品种已同步关联唯一标识档案。" : "，支持一键核验纳入理由与审批进展。" },
      ];

  return {
    title,
    channelLabel,
    items: [
      { key: "progress", heading: isRegular ? "常规准入格局" : "通道推进格局", spans: progressSpans },
      { key: "tracks", heading: isInnovation ? "重点技术赛道" : isRegular ? "重点临床领域" : "重点赛道与临床导向", spans: trackSpans },
      { key: "regions", heading: "区域与主体分布", spans: regionSpans },
      { key: "evidence", heading: isRegular ? "证照核验与溯源" : "审评报告与溯源", spans: sourceSpans },
    ],
  };
}

const CN_NUMERALS = ["一", "二", "三", "四", "五", "六"] as const;

export function formatRegBriefingPlainText(doc: RegBriefingDocument, scopeNotice: string): string {
  const lines: string[] = [
    `【${doc.title}】`,
    `通道口径：${doc.channelLabel}（精选深度解析样本）`,
    `口径说明：${scopeNotice}`,
    "",
  ];
  doc.items.forEach((item, idx) => {
    const num = CN_NUMERALS[idx] ?? String(idx + 1);
    const body = item.spans.map((s) => s.text).join("");
    lines.push(`${num}、${item.heading}：${body}`);
  });
  lines.push("", "数据来源：国家药监局及医疗器械技术审评中心公开信息");
  return `${lines.join("\n")}\n`;
}

export function exportRegBriefingText(doc: RegBriefingDocument, scopeNotice: string): void {
  const filename = `mdes-reg-briefing-${doc.channelLabel}.txt`;
  downloadText(filename, formatRegBriefingPlainText(doc, scopeNotice), "text/plain;charset=utf-8");
}
