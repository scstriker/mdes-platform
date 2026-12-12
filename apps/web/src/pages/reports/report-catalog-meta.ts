import type { CatalogRecord, ReportChapterSpec } from "@mdes/shared";
import pubCoverDomestic from "@/assets/visuals/pub-cover-domestic.webp";
import pubCoverQuarterly from "@/assets/visuals/pub-cover-quarterly.webp";
import reportCover2025Registration from "@/assets/visuals/report-cover-2025-registration.webp";
import reportCover2025Trade from "@/assets/visuals/report-cover-2025-trade.webp";

export type ReportHighlightMetric = {
  label: string;
  value: string;
};

export type ReportEditorialPresentation = {
  coverSrc: string;
  coverAlt: string;
  topic: string;
  briefSummary: string;
  primaryMetric: string;
  highlights: readonly ReportHighlightMetric[];
  shortChapterTitles?: Readonly<Record<string, string>>;
};

export const REPORT_INSTITUTE_IMPRINT = "机械工业仪器仪表综合技术经济研究所";

const REPORT_PRESENTATION_BY_SLUG: Readonly<Record<string, ReportEditorialPresentation>> = {
  "mdes-2025-medical-device-registration-report": {
    coverSrc: reportCover2025Registration,
    coverAlt: "现代高场强磁共振医学影像设备与临床研发洁净实验室实景",
    topic: "注册准入",
    briefSummary:
      "立足“十四五”收官截面，系统梳理 2025 年全国医疗器械注册准入全景、境内三类高端替代路径与创新优先审评突破。",
    primaryMetric: "41268 项",
    highlights: [
      { value: "41268 项", label: "全国首次准入" },
      { value: "94.02%", label: "国产首次占比" },
      { value: "76 个", label: "创新器械获批" },
    ],
    shortChapterTitles: {
      第一章: "注册准入总体格局",
      第二章: "境内进口结构分化",
      第三章: "品种技术与影像迭代",
      第四章: "创新优先通道突破",
      第五章: "区域集群与省域审评",
    },
  },
  "mdes-2025-medical-device-trade-report": {
    coverSrc: reportCover2025Trade,
    coverAlt: "现代化深水集装箱港区与航空货运枢纽晨景",
    topic: "进出口贸易",
    briefSummary:
      "基于 164 项 8 位海关核心税号同口径核算，系统解析 2025 年中国医疗器械外贸顺差扩张、高技术诊疗装备出海与核心零部件供应链韧性。",
    primaryMetric: "1179.68 亿美元",
    highlights: [
      { value: "1179.68 亿美元", label: "进出口总额" },
      { value: "167.79 亿美元", label: "年度贸易顺差" },
      { value: "31.92%", label: "出口伙伴 CR3" },
    ],
    shortChapterTitles: {
      第一章: "外贸走势与区域韧性",
      第二章: "出口品类结构升级",
      第三章: "多元市场版图重塑",
      第四章: "进口替代与零件韧性",
      第五章: "合规博弈与出海展望",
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

  return {
    coverSrc: isRegistrationLike ? pubCoverQuarterly : pubCoverDomestic,
    coverAlt: `${record.title}封面配图`,
    topic: resolveReportTopic(record),
    briefSummary: conclusion,
    primaryMetric: "—",
    highlights: [],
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
    ...chapters.map((ch) => `${ch.chapter_no} ${ch.title}`),
  ].join(" ");
}
