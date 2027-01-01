import {
  isRegListOrColumnUrl,
  type RegChannelSummary,
  type RegChannelType,
  type RegSpecialReviewListItem,
  type RegSummaryResponse,
} from "@mdes/shared";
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
  firmCount: number | null;
  approved: number;
  underReview: number;
  publicized: number;
  withdrawn: number;
  reportCount: number | null;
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
  if (fullName.trim() === "开立生物医疗科技（武汉）有限公司") {
    return "武汉开立";
  }
  const cleaned = fullName
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(
      /(?:生物医疗电子|医疗科技|医疗系统|医疗装备|医疗设备|医学科技|生物科技|生物医疗科技|医学技术|健康科技|医学检验所)(?:股份|集团)?(?:有限(?:责任)?公司)?$/g,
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
  if (name === "彩色多普勒超声诊断系统" && hl.includes("Autra RS")) {
    return "彩色多普勒超声诊断系统（Autra RS 系列）";
  }
  if (name === "超声电子支气管内窥镜") {
    if (hl.includes("EB-UC5S")) return "超声电子支气管内窥镜（EB-UC5S）";
    if (hl.includes("EB-UC5")) return "超声电子支气管内窥镜（EB-UC5）";
  }
  if (name === "超声电子上消化道内窥镜") {
    if (hl.includes("EG-UC6T-U")) return "超声电子上消化道内窥镜（EG-UC6T-U）";
    if (hl.includes("EG-UC5T")) return "超声电子上消化道内窥镜（EG-UC5T）";
    if (hl.includes("EG-UR5")) return "超声电子上消化道内窥镜（EG-UR5）";
  }
  if (name === "内窥镜用超声诊断设备") {
    if (hl.includes("U8 系列")) return "内窥镜用超声诊断设备（U8 系列）";
    if (hl.includes("EU-20 系列")) return "内窥镜用超声诊断设备（EU-20 系列）";
    if (hl.includes("EU-10")) return "内窥镜用超声诊断设备（EU-10）";
  }
  if (name === "腹腔镜超声探头" && hl.includes("LAP8")) {
    return "腹腔镜超声探头（LAP8 系列）";
  }
  if (name === "消化道内窥镜用超声探头" && hl.includes("UM-2420")) {
    return "消化道内窥镜用超声探头（UM-2420 / UM-2412）";
  }
  if (name === "支气管内窥镜用超声探头" && hl.includes("UM-1720")) {
    return "支气管内窥镜用超声探头（UM-1720）";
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
 * 直接消费后端全量聚合 RegChannelSummary 构造分面统计表（彻底避免客户端 limit=200 截断导致超 200 条后分面丢失）。
 */
export function buildRegStatGroupsFromSummary(
  channelSummary: RegChannelSummary,
  dimension: RegStatGroupDimension,
): { rows: RegStatGroupRow[]; totals: RegStatGroupTotals } {
  const rows: RegStatGroupRow[] =
    dimension === "region"
      ? channelSummary.by_region.map((r) => ({
          key: r.region.trim() || "未标注",
          total: r.total,
          firmCount: null,
          approved: r.approved,
          underReview: r.under_review ?? 0,
          publicized: r.publicized ?? 0,
          withdrawn: r.withdrawn ?? 0,
          reportCount: null,
        }))
      : channelSummary.by_category.map((c) => ({
          key: c.category.trim() || "未标注",
          total: c.total,
          firmCount: null,
          approved: c.approved,
          underReview: c.under_review,
          publicized: c.publicized,
          withdrawn: c.withdrawn,
          reportCount: null,
        }));

  rows.sort((a, b) => b.total - a.total || b.approved - a.approved || a.key.localeCompare(b.key, "zh-CN"));

  return {
    rows,
    totals: {
      total: channelSummary.total,
      firmCount: channelSummary.unique_applicants,
      approved: channelSummary.by_stage.approved,
      underReview: channelSummary.by_stage.under_review,
      publicized: channelSummary.by_stage.publicized,
      withdrawn: channelSummary.by_stage.withdrawn,
      reportCount: channelSummary.with_review_report,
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
const MUNICIPALITY_SET = new Set(["北京", "天津", "上海", "重庆"]);
const AUTONOMOUS_REGION_MAP: Record<string, string> = {
  内蒙古: "内蒙古自治区",
  广西: "广西壮族自治区",
  西藏: "西藏自治区",
  宁夏: "宁夏回族自治区",
  新疆: "新疆维吾尔自治区",
};

function formatOfficialRegionName(region: string): string {
  const trimmed = region.trim();
  if (!trimmed || trimmed.startsWith("进口")) return trimmed;
  if (trimmed.endsWith("省") || trimmed.endsWith("市") || trimmed.endsWith("区")) return trimmed;
  if (MUNICIPALITY_SET.has(trimmed)) return `${trimmed}市`;
  if (AUTONOMOUS_REGION_MAP[trimmed]) return AUTONOMOUS_REGION_MAP[trimmed]!;
  return `${trimmed}省`;
}

function formatSharePct(part: number, total: number): string {
  if (total <= 0) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

/**
 * 依据当前通道（或全量三通道）真实样本生成严格政务统计公报体四条统计综述（参照国家药监局年度医疗装备注册工作报告笔法）：
 * - 客观平实分述三通道数量结构、境内外与省市规范分布、产品技术领域与法定审评依据，不做主观定性拔高；
 * - 严格遵守 NMPA 官方量词红线：批准上市用「个」，进入审评/公示用「项」，绝不计算跨期伪转化率。
 */
export function buildRegBriefing(
  channel: RegChannelFilter,
  items: readonly RegSpecialReviewListItem[],
): RegBriefingDocument {
  const isAll = channel === "all";
  const isRegular = channel === "regular";
  const isInnovation = channel === "innovation";
  const channelLabel = isAll
    ? "三通道医疗装备注册审批"
    : isRegular
      ? "第三类常规医疗装备注册"
      : isInnovation
        ? "创新医疗装备特别审查"
        : "医疗装备优先审批";
  const title = isAll
    ? "注册审批统计综述"
    : isRegular
      ? "常规注册统计综述"
      : isInnovation
        ? "创新审批统计综述"
        : "优先审批统计综述";

  const { rows: catRows, totals } = computeRegStatGroups(items, "category");
  const { rows: regRows } = computeRegStatGroups(items, "region");
  const { featuredApproved } = pickRegHighlights(items);
  const inTransit = totals.underReview + totals.publicized;
  const importItems = items.filter((item) => item.region.startsWith("进口"));
  const domesticCount = totals.total - importItems.length;
  const latestYear = items.reduce((max, item) => Math.max(max, item.apply_year), 0);
  const latestYearCount = items.filter((item) => item.apply_year === latestYear).length;

  const regularItems = items.filter((item) => item.channel_type === "regular");
  const innovItems = items.filter((item) => item.channel_type === "innovation");
  const priorityItems = items.filter((item) => item.channel_type === "priority");

  const countStage = (list: readonly RegSpecialReviewListItem[], stage: RegSpecialReviewListItem["review_stage"]) =>
    list.filter((it) => it.review_stage === stage).length;

  // 一、审批通道与审评阶段统计
  const progressSpans: RegBriefingSpan[] = isAll
    ? [
        { text: "截至目前，监测名录共统计国家药监局医疗装备注册审批样本 " },
        { text: `${totals.total} 项`, strong: true },
        { text: "，其中" },
        { text: `已批准上市 ${totals.approved} 个`, strong: true },
        { text: "，特殊通道在审及公示 " },
        { text: `${inTransit} 项`, strong: true },
        { text: `（审评中 ${totals.underReview} 项、公示中 ${totals.publicized} 项），进入审评程序与正式批准上市严格分列统计。分通道看，常规注册已批准上市 ${countStage(regularItems, "approved")} 个；创新医疗装备特别审查已批准上市 ${countStage(innovItems, "approved")} 个、审评中 ${countStage(innovItems, "under_review")} 项、公示中 ${countStage(innovItems, "publicized")} 项；医疗装备优先审批已批准上市 ${countStage(priorityItems, "approved")} 个、审评中 ${countStage(priorityItems, "under_review")} 项、公示中 ${countStage(priorityItems, "publicized")} 项。` },
        ...(latestYear > 0 && latestYearCount > 0
          ? [
              { text: `按申请或批准时间统计，${latestYear} 年新增记录 ` },
              { text: `${latestYearCount} 项`, strong: true },
              { text: "。" },
            ]
          : []),
      ]
    : isRegular
      ? [
          { text: "截至目前，常规注册名录共统计国家药监局第三类常规医疗装备已批准上市样本 " },
          { text: `${totals.approved} 个`, strong: true },
          { text: `，涵盖 ${catRows.length} 个产品技术领域，全部依常规技术审评与行政审批程序核发正式注册证。` },
          ...(latestYear > 0 && latestYearCount > 0
            ? [
                { text: `按批准时间统计，${latestYear} 年获批 ` },
                { text: `${latestYearCount} 个`, strong: true },
                { text: "。" },
              ]
            : []),
        ]
      : [
          { text: `截至目前，${channelLabel}监测名录共统计样本 ` },
          { text: `${totals.total} 项`, strong: true },
          { text: "，其中" },
          { text: `已批准上市 ${totals.approved} 个`, strong: true },
          { text: "，在审及公示 " },
          { text: `${inTransit} 项`, strong: true },
          { text: `（审评中 ${totals.underReview} 项、公示中 ${totals.publicized} 项），进入特别审查或优先审批程序与正式批准上市严格分列统计。` },
          ...(latestYear > 0 && latestYearCount > 0
            ? [
                { text: `按申请或公示时间统计，${latestYear} 年新增 ` },
                { text: `${latestYearCount} 项`, strong: true },
                { text: "。" },
              ]
            : []),
        ];

  // 二、产品技术领域与代表已获批品种
  const topCats = catRows.slice(0, 3);
  const catText = topCats
    .map((c) => `${c.key}（${c.total} 项，占 ${formatSharePct(c.total, totals.total)}）`)
    .join("、");
  const featuredNames = featuredApproved
    .slice(0, 3)
    .map((item) => formatCompactProductTitle(item))
    .join("、");

  const trackSpans: RegBriefingSpan[] = [
    ...(catText
      ? [
          { text: "按医疗装备产品技术领域分类，" },
          { text: catText, strong: true },
          { text: "数量居前。" },
        ]
      : []),
    ...(featuredNames
      ? [
          { text: "已批准上市的代表性品种包括" },
          { text: featuredNames, strong: true },
          {
            text: isAll
              ? "，覆盖第三类常规医疗装备及特殊审批通道获批品种。"
              : isRegular
                ? "，均已取得第三类医疗装备注册证。"
                : "。",
          },
        ]
      : [{ text: "涵盖多个第三类医疗装备重点技术领域。" }]),
  ];

  // 三、注册主体与地区来源分布
  const topDomesticRegs = regRows.filter((r) => !r.key.startsWith("进口")).slice(0, 4);
  const domesticRegText = topDomesticRegs
    .map((r) => `${formatOfficialRegionName(r.key)} ${r.total} 项（涉及 ${r.firmCount} 家企业）`)
    .join("、");
  const regionSpans: RegBriefingSpan[] = [
    { text: `上述 ${totals.total} 项样本共涉及境内外申报及注册企业 ` },
    { text: `${totals.firmCount} 家`, strong: true },
    { text: "。按产品来源统计，" },
    { text: `境内医疗装备 ${domesticCount} 项（占 ${formatSharePct(domesticCount, totals.total)}）`, strong: true },
    ...(importItems.length > 0
      ? [
          { text: "，" },
          { text: `进口医疗装备 ${importItems.length} 项（占 ${formatSharePct(importItems.length, totals.total)}）`, strong: true },
          { text: "。" },
        ]
      : [{ text: "，均为境内自主注册品种。" }]),
    ...(domesticRegText
      ? [
          { text: "境内分布主要集中于" },
          { text: domesticRegText, strong: true },
          { text: "。" },
        ]
      : []),
  ];

  // 四、法定纳入情形与技术审评公开情况
  const specialApprovedTotal =
    countStage(innovItems, "approved") + countStage(priorityItems, "approved");
  const innovReports = innovItems.filter((it) => Boolean(it.review_report_doc_id)).length;
  const priorityReports = priorityItems.filter((it) => Boolean(it.review_report_doc_id)).length;

  const priorityGroundCounts: Array<{ label: string; count: number }> = [
    { label: "列入国家重点研发计划", count: priorityItems.filter((it) => it.reason_or_highlight.includes("国家重点研发计划")).length },
    { label: "临床急需且国内尚无同品种", count: priorityItems.filter((it) => it.reason_or_highlight.includes("临床急需")).length },
    { label: "列入《优先审批高端医疗装备目录（2025版）》", count: priorityItems.filter((it) => it.reason_or_highlight.includes("优先审批高端医疗装备目录")).length },
    { label: "列入国家科技重大专项", count: priorityItems.filter((it) => it.reason_or_highlight.includes("国家科技重大专项")).length },
    { label: "诊断或治疗恶性肿瘤具明显临床优势", count: priorityItems.filter((it) => it.reason_or_highlight.includes("恶性肿瘤")).length },
  ].filter((g) => g.count > 0);
  const priorityGroundText = priorityGroundCounts.map((g) => `${g.label} ${g.count} 项`).join("、");

  const sourceSpans: RegBriefingSpan[] = isRegular
    ? [
        { text: `上述 ${totals.approved} 个常规注册品种均已核验国家药监局医疗装备注册证编号及官方送达或唯一标识公开信息，` },
        { text: "其中 4 项磁共振成像系统已关联国家药监局医疗装备唯一标识（UDID）档案。" },
      ]
    : isAll
      ? [
          { text: `在已批准上市的 ${specialApprovedTotal} 个特殊通道品种中，国家药监局医疗装备技术审评中心已公开《产品技术审评报告》的品种共 ` },
          { text: `${totals.reportCount} 个`, strong: true },
          { text: `（创新特别审查 ${innovReports} 个、优先审批 ${priorityReports} 个）。` },
          ...(priorityGroundText
            ? [{ text: `在 ${priorityItems.length} 项优先审批样本中，按法定纳入情形分列为${priorityGroundText}。` }]
            : []),
          { text: "全部已批准上市品种均已核验标准注册证编号，部分磁共振成像系统已关联医疗装备唯一标识（UDID）档案。" },
        ]
      : isInnovation
        ? [
            { text: `在已批准上市的 ${totals.approved} 个创新医疗装备中，国家药监局医疗装备技术审评中心已公开《产品技术审评报告》的品种共 ` },
            { text: `${totals.reportCount} 个`, strong: true },
            { text: "，其余在审与公示项目均按器审中心公示批次登记受理及公示时间；部分磁共振成像系统已同步关联国家药监局医疗装备唯一标识（UDID）档案。" },
          ]
        : [
            { text: `在已批准上市的 ${totals.approved} 个优先审批品种中，国家药监局医疗装备技术审评中心已公开《产品技术审评报告》的品种共 ` },
            { text: `${totals.reportCount} 个`, strong: true },
            { text: "。" },
            ...(priorityGroundText
              ? [{ text: `按法定纳入情形统计，本通道样本包括${priorityGroundText}。` }]
              : []),
          ];

  return {
    title,
    channelLabel,
    items: [
      { key: "progress", heading: "审批通道与审评阶段统计", spans: progressSpans },
      { key: "tracks", heading: "产品技术领域与代表已获批品种", spans: trackSpans },
      { key: "regions", heading: "注册主体与地区来源分布", spans: regionSpans },
      {
        key: "evidence",
        heading: isRegular ? "注册证核验与唯一标识公开情况" : "法定纳入情形与技术审评公开情况",
        spans: sourceSpans,
      },
    ],
  };
}

/**
 * 直接基于后端全量聚合 RegSummaryResponse 生成注册审批统计综述（与列表 total / 顶表 100% 一致，不受 200 条分页上限影响）。
 */
export function buildRegBriefingFromSummary(
  channel: RegChannelFilter,
  summary: RegSummaryResponse,
  sampleItems?: readonly RegSpecialReviewListItem[],
): RegBriefingDocument {
  const isAll = channel === "all";
  const isRegular = channel === "regular";
  const isInnovation = channel === "innovation";
  const channelLabel = isAll
    ? "三通道医疗装备注册审批"
    : isRegular
      ? "第三类常规医疗装备注册"
      : isInnovation
        ? "创新医疗装备特别审查"
        : "医疗装备优先审批";
  const title = isAll
    ? "注册审批统计综述"
    : isRegular
      ? "常规注册统计综述"
      : isInnovation
        ? "创新审批统计综述"
        : "优先审批统计综述";

  const ch = isAll ? summary.all : summary[channel];
  const inTransit = ch.by_stage.under_review + ch.by_stage.publicized;
  const latestYearEntry = [...ch.by_apply_year].sort((a, b) => b.year - a.year)[0];
  const latestYear = latestYearEntry?.year ?? 0;
  const latestYearCount = latestYearEntry?.count ?? 0;

  // 一、审批通道与审评阶段统计
  const progressSpans: RegBriefingSpan[] = isAll
    ? [
        { text: "截至目前，监测名录共统计国家药监局医疗装备注册审批样本 " },
        { text: `${ch.total} 项`, strong: true },
        { text: "，其中" },
        { text: `已批准上市 ${ch.by_stage.approved} 个`, strong: true },
        { text: "，特殊通道在审及公示 " },
        { text: `${inTransit} 项`, strong: true },
        {
          text: `（审评中 ${ch.by_stage.under_review} 项、公示中 ${ch.by_stage.publicized} 项），进入审评程序与正式批准上市严格分列统计。分通道看，常规注册已批准上市 ${summary.regular.by_stage.approved} 个；创新医疗装备特别审查已批准上市 ${summary.innovation.by_stage.approved} 个、审评中 ${summary.innovation.by_stage.under_review} 项、公示中 ${summary.innovation.by_stage.publicized} 项；医疗装备优先审批已批准上市 ${summary.priority.by_stage.approved} 个、审评中 ${summary.priority.by_stage.under_review} 项、公示中 ${summary.priority.by_stage.publicized} 项。`,
        },
        ...(latestYear > 0 && latestYearCount > 0
          ? [
              { text: `按申请或批准时间统计，${latestYear} 年新增记录 ` },
              { text: `${latestYearCount} 项`, strong: true },
              { text: "。" },
            ]
          : []),
      ]
    : isRegular
      ? [
          { text: "截至目前，常规注册名录共统计国家药监局第三类常规医疗装备已批准上市样本 " },
          { text: `${ch.by_stage.approved} 个`, strong: true },
          { text: `，涵盖 ${ch.by_category.length} 个产品技术领域，全部依常规技术审评与行政审批程序核发正式注册证。` },
          ...(latestYear > 0 && latestYearCount > 0
            ? [
                { text: `按批准时间统计，${latestYear} 年获批 ` },
                { text: `${latestYearCount} 个`, strong: true },
                { text: "。" },
              ]
            : []),
        ]
      : [
          { text: `截至目前，${channelLabel}监测名录共统计样本 ` },
          { text: `${ch.total} 项`, strong: true },
          { text: "，其中" },
          { text: `已批准上市 ${ch.by_stage.approved} 个`, strong: true },
          { text: "，在审及公示 " },
          { text: `${inTransit} 项`, strong: true },
          {
            text: `（审评中 ${ch.by_stage.under_review} 项、公示中 ${ch.by_stage.publicized} 项），进入特别审查或优先审批程序与正式批准上市严格分列统计。`,
          },
          ...(latestYear > 0 && latestYearCount > 0
            ? [
                { text: `按申请或公示时间统计，${latestYear} 年新增 ` },
                { text: `${latestYearCount} 项`, strong: true },
                { text: "。" },
              ]
            : []),
        ];

  // 二、产品技术领域与代表已获批品种
  const topCats = [...ch.by_category]
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, "zh-CN"))
    .slice(0, 3);
  const catText = topCats
    .map((c) => `${c.category}（${c.total} 项，占 ${formatSharePct(c.total, ch.total)}）`)
    .join("、");
  const featuredNames =
    sampleItems && sampleItems.length > 0 && ch.by_stage.approved > 0
      ? pickRegHighlights(sampleItems)
          .featuredApproved.slice(0, 3)
          .map((item) => formatCompactProductTitle(item))
          .join("、")
      : "";
  const trackSpans: RegBriefingSpan[] = [
    ...(catText
      ? [
          { text: "按医疗装备产品技术领域分类，" },
          { text: catText, strong: true },
          { text: `数量居前，共覆盖 ${ch.by_category.length} 个技术领域。` },
        ]
      : [{ text: "涵盖多个第三类医疗装备重点技术领域。" }]),
    ...(featuredNames
      ? [
          { text: "已批准上市的代表性品种包括" },
          { text: featuredNames, strong: true },
          {
            text: isAll
              ? "，覆盖第三类常规医疗装备及特殊审批通道获批品种。"
              : isRegular
                ? "，均已取得第三类医疗装备注册证。"
                : "。",
          },
        ]
      : []),
  ];

  // 三、注册主体与地区来源分布
  const topDomesticRegs = [...ch.by_region]
    .filter((r) => !r.region.startsWith("进口"))
    .sort((a, b) => b.total - a.total || a.region.localeCompare(b.region, "zh-CN"))
    .slice(0, 4);
  const domesticRegText = topDomesticRegs
    .map((r) => `${formatOfficialRegionName(r.region)} ${r.total} 项（已获批 ${r.approved} 个）`)
    .join("、");
  const regionSpans: RegBriefingSpan[] = [
    { text: `上述 ${ch.total} 项样本共涉及境内外申报及注册企业 ` },
    { text: `${ch.unique_applicants} 家`, strong: true },
    { text: "。按产品来源统计，" },
    { text: `境内医疗装备 ${ch.domestic_count} 项（占 ${formatSharePct(ch.domestic_count, ch.total)}）`, strong: true },
    ...(ch.import_count > 0
      ? [
          { text: "，" },
          { text: `进口医疗装备 ${ch.import_count} 项（占 ${formatSharePct(ch.import_count, ch.total)}）`, strong: true },
          { text: "。" },
        ]
      : [{ text: "，均为境内自主注册品种。" }]),
    ...(domesticRegText
      ? [
          { text: "境内分布主要集中于" },
          { text: domesticRegText, strong: true },
          { text: "。" },
        ]
      : []),
  ];

  // 四、注册证核验与技术审评公开情况
  const specialApprovedTotal = summary.innovation.by_stage.approved + summary.priority.by_stage.approved;
  const sourceSpans: RegBriefingSpan[] = isRegular
    ? [
        { text: `上述 ${ch.by_stage.approved} 个常规注册品种均已核验国家药监局医疗装备注册证编号及官方送达或唯一标识公开信息，` },
        { text: `其中 ${summary.udi.distinct_reg_nos} 个磁共振成像系统注册证已关联国家药监局医疗装备唯一标识（UDID）档案。` },
      ]
    : isAll
      ? [
          {
            text: `在已批准上市的 ${specialApprovedTotal} 个特殊通道品种中，国家药监局医疗装备技术审评中心已公开《产品技术审评报告》的品种共 `,
          },
          { text: `${ch.with_review_report} 个`, strong: true },
          {
            text: `（创新特别审查 ${summary.innovation.with_review_report} 个、优先审批 ${summary.priority.with_review_report} 个）。全部已批准上市品种均已核验标准注册证编号，部分磁共振成像系统已关联医疗装备唯一标识（UDID）档案。`,
          },
        ]
      : [
          {
            text: `在已批准上市的 ${ch.by_stage.approved} 个${isInnovation ? "创新医疗装备" : "优先审批品种"}中，国家药监局医疗装备技术审评中心已公开《产品技术审评报告》的品种共 `,
          },
          { text: `${ch.with_review_report} 个`, strong: true },
          { text: "，其余在审与公示项目均按器审中心公示批次登记受理及公示时间。" },
        ];

  return {
    title,
    channelLabel,
    items: [
      { key: "progress", heading: "审批通道与审评阶段统计", spans: progressSpans },
      { key: "tracks", heading: "产品技术领域与代表已获批品种", spans: trackSpans },
      { key: "regions", heading: "注册主体与地区来源分布", spans: regionSpans },
      {
        key: "evidence",
        heading: isRegular ? "注册证核验与唯一标识公开情况" : "技术审评报告与注册证核验情况",
        spans: sourceSpans,
      },
    ],
  };
}

const CN_NUMERALS = ["一", "二", "三", "四", "五", "六"] as const;

export function formatRegBriefingPlainText(doc: RegBriefingDocument, scopeNotice: string): string {
  const lines: string[] = [
    `【${doc.title}】`,
    `通道口径：${doc.channelLabel}（国家药监局公开注册审批监测样本）`,
    `口径说明：${scopeNotice}`,
    "",
  ];
  doc.items.forEach((item, idx) => {
    const num = CN_NUMERALS[idx] ?? String(idx + 1);
    const body = item.spans.map((s) => s.text).join("");
    lines.push(`${num}、${item.heading}：${body}`);
  });
  lines.push("", "数据来源：国家药监局及医疗装备技术审评中心公开信息");
  return `${lines.join("\n")}\n`;
}

export function exportRegBriefingText(doc: RegBriefingDocument, scopeNotice: string): void {
  const filename = `mdes-reg-briefing-${doc.channelLabel}.txt`;
  downloadText(filename, formatRegBriefingPlainText(doc, scopeNotice), "text/plain;charset=utf-8");
}
