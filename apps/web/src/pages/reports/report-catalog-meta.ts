import type { CatalogRecord, ReportChapterSpec } from "@mdes/shared";
import pubCoverDomestic from "@/assets/visuals/pub-cover-domestic.webp";
import pubCoverQuarterly from "@/assets/visuals/pub-cover-quarterly.webp";
import reportCover2025Registration from "@/assets/visuals/report-cover-2025-registration.webp";
import reportCover2025Trade from "@/assets/visuals/report-cover-2025-trade.webp";
import reportJournal2025Registration from "@/assets/visuals/report-journal-2025-registration.webp";
import reportJournal2025Trade from "@/assets/visuals/report-journal-2025-trade.webp";

export type ReportBulletinSegment = {
  text: string;
  emphasis?: boolean;
};

export type ReportEditorialPresentation = {
  /** 4:3 无字实景配图（用于「图文」横排列表视图） */
  coverSrc: string;
  /** 3:4 MDPI 期刊版式竖版封面图（用于首屏与「封面」书架视图） */
  journalCoverSrc: string;
  /** 竖版封面图本身是否已内嵌题名（通用无字底图回落时需在封面下方补显题名） */
  hasEmbeddedCoverTitle: boolean;
  coverAlt: string;
  topic: string;
  briefSummary: string;
  /** 首屏政务公报导读句（核心数值行内加粗，零独立 KPI 指标条） */
  bulletinLead: readonly ReportBulletinSegment[];
  primaryMetric: string;
  shortChapterTitles?: Readonly<Record<string, string>>;
};

const REPORT_PRESENTATION_BY_SLUG: Readonly<Record<string, ReportEditorialPresentation>> = {
  "mdes-2025-medical-device-registration-report": {
    coverSrc: reportCover2025Registration,
    journalCoverSrc: reportJournal2025Registration,
    hasEmbeddedCoverTitle: true,
    coverAlt: "2025医疗器械注册报告封面",
    topic: "注册准入",
    briefSummary:
      "系统核算 2025 年全国医疗器械三级注册备案总量、境内外准入对比、创新与优先审批进展及 2082 项现行技术标准支撑情况。",
    bulletinLead: [
      {
        text: "系统核算 2025 年全国医疗器械三级注册备案总量、境内外准入对比、创新与优先审批进展及现行技术标准支撑情况。全年全国一、二、三类器械首次准入 ",
      },
      { text: "41268 项", emphasis: true },
      { text: "，国产首次占比达 " },
      { text: "94.02%", emphasis: true },
      { text: "；国家药监局批准创新医疗器械 " },
      { text: "76 个", emphasis: true },
      { text: "、优先审批 " },
      { text: "25 个", emphasis: true },
      { text: "，年末现行有效标准达 " },
      { text: "2082 项", emphasis: true },
      { text: "。" },
    ],
    primaryMetric: "41268 项",
    shortChapterTitles: {
      第一章: "注册备案总体情况",
      第二章: "境内外与重点品类",
      第三章: "创新与优先审批",
      第四章: "技术标准审评支撑",
      第五章: "审评改革工作建议",
    },
  },
  "mdes-2025-medical-device-trade-report": {
    coverSrc: reportCover2025Trade,
    journalCoverSrc: reportJournal2025Trade,
    hasEmbeddedCoverTitle: true,
    coverAlt: "2025医疗器械进出口分析报告封面",
    topic: "进出口贸易",
    briefSummary:
      "基于 164 项 8 位医疗器械海关税号同口径核算，梳理 2025 年我国医疗器械进出口规模、主要出口品类与市场分布、关键零部件进口结构及外部贸易规制与企业出海表现。",
    bulletinLead: [
      {
        text: "基于 164 项 8 位医疗器械海关税号同口径核算，梳理 2025 年我国医疗器械进出口规模、主要品类与市场分布、关键零部件进口结构及上市企业境外业务实证。全年进出口总额达 ",
      },
      { text: "1179.68 亿美元", emphasis: true },
      { text: "，出口 " },
      { text: "673.74 亿美元", emphasis: true },
      { text: "，实现贸易顺差 " },
      { text: "167.79 亿美元", emphasis: true },
      { text: "。" },
    ],
    primaryMetric: "1179.68 亿美元",
    shortChapterTitles: {
      第一章: "总体规模省市结构",
      第二章: "主要出口品类分析",
      第三章: "主要出口市场分布",
      第四章: "进口与关键零部件",
      第五章: "贸易限制与出海",
    },
  },
};

export function resolveReportTopic(record: CatalogRecord): string {
  const preset = REPORT_PRESENTATION_BY_SLUG[record.slug];
  if (preset) return preset.topic;

  const text = `${record.category ?? ""} ${record.subkind ?? ""} ${record.title}`;
  if (/注册|审评|准入/.test(text)) return "注册准入";
  if (/进出口|外贸|海关|供应链/.test(text)) return "进出口贸易";
  if (/政策|更新|监管/.test(text)) return "政策监管";
  if (/产业链|影像|产品/.test(text)) return "产业链专题";
  return record.category?.trim() || "综合专题";
}

export function resolveReportYear(record: CatalogRecord): string {
  const candidates = [
    record.period,
    typeof record.detail?.issue_label === "string" ? record.detail.issue_label : "",
    record.title,
    typeof record.detail?.published_date === "string" ? record.detail.published_date : "",
  ];
  for (const raw of candidates) {
    const m = /(20\d{2})/.exec(raw ?? "");
    if (m?.[1]) return m[1];
  }
  return "";
}

export function resolveReportPublishedDate(record: CatalogRecord): string {
  if (typeof record.detail?.published_date === "string" && record.detail.published_date.trim()) {
    return record.detail.published_date.trim();
  }
  const year = resolveReportYear(record);
  return year ? `${year} 年` : "—";
}

export function resolveReportPresentation(record: CatalogRecord): ReportEditorialPresentation {
  const preset = REPORT_PRESENTATION_BY_SLUG[record.slug];
  if (preset) return preset;

  const isRegistrationLike =
    record.detail?.cover_variant === "quarterly" ||
    record.slug.includes("registration") ||
    record.slug.includes("2026q3");
  const conclusion =
    typeof record.detail?.core_conclusion === "string" && record.detail.core_conclusion.trim()
      ? record.detail.core_conclusion.trim()
      : record.subtitle;
  const fallbackImg = isRegistrationLike ? pubCoverQuarterly : pubCoverDomestic;

  return {
    coverSrc: fallbackImg,
    journalCoverSrc: fallbackImg,
    hasEmbeddedCoverTitle: false,
    coverAlt: `${record.title}封面`,
    topic: resolveReportTopic(record),
    briefSummary: conclusion,
    bulletinLead: [{ text: conclusion }],
    primaryMetric: "—",
  };
}

export function resolveShortChapterTitle(
  record: CatalogRecord,
  chapter: ReportChapterSpec,
): string {
  const preset = REPORT_PRESENTATION_BY_SLUG[record.slug];
  const mapped = preset?.shortChapterTitles?.[chapter.chapter_no];
  if (mapped) return mapped;
  const cleaned = chapter.title.replace(/^20\d{2}\s*年/, "").trim();
  return cleaned.length > 14 ? `${cleaned.slice(0, 14)}…` : cleaned;
}

export function buildReportSearchHaystack(record: CatalogRecord): string {
  const rd = record.detail ?? {};
  const chapters = Array.isArray(rd.chapters) ? (rd.chapters as ReportChapterSpec[]) : [];
  const presentation = resolveReportPresentation(record);
  return [
    record.title,
    record.subtitle,
    record.code ?? "",
    record.category ?? "",
    record.subkind ?? "",
    record.period ?? "",
    presentation.topic,
    presentation.briefSummary,
    ...(record.tags ?? []),
    typeof rd.core_conclusion === "string" ? rd.core_conclusion : "",
    ...chapters.map((ch) => `${ch.chapter_no} ${ch.title} ${resolveShortChapterTitle(record, ch)}`),
  ].join(" ");
}
