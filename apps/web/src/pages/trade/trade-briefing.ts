import type { TradeOverviewPublished } from "@mdes/shared";
import { downloadText } from "@/lib/download";
import { formatTradePeriodLabel } from "@/lib/trade-format";

export type BriefingSpan = {
  text: string;
  strong?: boolean;
};

export type TradeBriefingItem = {
  key: string;
  heading: string;
  spans: BriefingSpan[];
};

export type TradeBriefingDocument = {
  title: string;
  periodLabel: string;
  items: TradeBriefingItem[];
};

function fmtYi(usd: number): string {
  if (!Number.isFinite(usd)) return "—";
  const absYi = Math.abs(usd) / 100_000_000;
  if (usd !== 0 && absYi < 0.01) {
    return `约 ${(Math.abs(usd) / 10_000).toFixed(1)} 万美元`;
  }
  return `${absYi.toFixed(2)} 亿美元`;
}

function fmtPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(1)}%`;
}

function describeYoyPhrase(yoy: number | null): string | null {
  if (yoy === null || !Number.isFinite(yoy)) return null;
  if (Math.abs(yoy) < 0.05) return "与上年同期基本持平";
  if (yoy > 0) return `同比增长 ${yoy.toFixed(1)}%`;
  return `同比下降 ${Math.abs(yoy).toFixed(1)}%`;
}

/**
 * 基于已发布海关快照生成面向智库研究员与部委领导的平实四要点研判简报：
 * - 全文统一中文自然期间与 2 位小数金额（不出现 4 位尾数、YTD 工程码、CR3/HHI 术语）；
 * - 多年走势仅取满 12 个月的完整自然年，避免非完整年混入造成误判；
 * - 通过 structured spans 标明重点加粗项，并支持一键导出纯文字简报。
 */
export function buildTradeBriefing(snap: TradeOverviewPublished): TradeBriefingDocument {
  const periodLabel = formatTradePeriodLabel(snap.period);
  const items: TradeBriefingItem[] = [];

  // 一、总体规模与顺逆差
  const totalYoy = describeYoyPhrase(snap.totals.totalYoyPct);
  const expYoy = describeYoyPhrase(snap.totals.exportYoyPct);
  const impYoy = describeYoyPhrase(snap.totals.importYoyPct);
  const bal = snap.totals.balanceUsd;

  const scaleSpans: BriefingSpan[] = [
    { text: `${periodLabel}，我国医疗器械进出口总额 ` },
    { text: fmtYi(snap.totals.totalUsd), strong: true },
    ...(totalYoy ? [{ text: `（${totalYoy}）` }] : []),
    { text: "。其中，出口 " },
    { text: fmtYi(snap.totals.exportUsd), strong: true },
    ...(expYoy ? [{ text: `（${expYoy}）` }] : []),
    { text: "，进口 " },
    { text: fmtYi(snap.totals.importUsd), strong: true },
    ...(impYoy ? [{ text: `（${impYoy}）` }] : []),
    { text: "，" },
    ...(bal > 0
      ? [
          { text: "实现贸易顺差 " },
          { text: fmtYi(bal), strong: true },
          { text: "，整体保持顺差格局。" },
        ]
      : bal < 0
        ? [
            { text: "出现贸易逆差 " },
            { text: fmtYi(Math.abs(bal)), strong: true },
            { text: "，进口规模高于出口。" },
          ]
        : [{ text: "进出口规模基本持平。" }]),
  ];
  items.push({ key: "scale", heading: "总体规模", spans: scaleSpans });

  // 二、多年走势（仅取完整自然年）
  const fullYears = (snap.annualTrend ?? []).filter((p) => !p.isPartial);
  if (fullYears.length >= 2) {
    const first = fullYears[0]!;
    const last = fullYears[fullYears.length - 1]!;
    const deltaPct =
      first.totalUsd > 0 ? ((last.totalUsd - first.totalUsd) / first.totalUsd) * 100 : null;
    const changePhrase =
      deltaPct === null
        ? null
        : Math.abs(deltaPct) < 0.05
          ? "总体基本持平"
          : deltaPct > 0
            ? `累计增长 ${deltaPct.toFixed(1)}%`
            : `累计下降 ${Math.abs(deltaPct).toFixed(1)}%`;

    const trendSpans: BriefingSpan[] = [
      { text: "从 " },
      { text: `${first.year}—${last.year} 年`, strong: true },
      { text: "完整年度看，我国医疗器械进出口总额由 " },
      { text: fmtYi(first.totalUsd), strong: true },
      { text: " 变为 " },
      { text: fmtYi(last.totalUsd), strong: true },
      ...(changePhrase ? [{ text: "（" }, { text: changePhrase, strong: true }, { text: "）" }] : []),
      { text: "；其中出口由 " },
      { text: fmtYi(first.exportUsd) },
      { text: " 变为 " },
      { text: fmtYi(last.exportUsd), strong: true },
      { text: "，进口由 " },
      { text: fmtYi(first.importUsd) },
      { text: " 变为 " },
      { text: fmtYi(last.importUsd), strong: true },
      { text: "。" },
    ];
    items.push({ key: "trend", heading: "多年走势", spans: trendSpans });
  }

  // 三、品类与流向格局
  const sortedCats = [...snap.categories].sort(
    (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
  );
  const topCat = sortedCats[0];
  const nextCats = sortedCats.slice(1, 3);
  const sortedPartners = [...snap.partners].sort(
    (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
  );
  const topPartner = sortedPartners[0];
  const sortedRegions = [...snap.regions].sort(
    (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
  );
  const topRegion = sortedRegions[0];
  const topExportRegime = [...snap.regimes].sort((a, b) => b.exportUsd - a.exportUsd)[0];

  if (topCat || topPartner) {
    const structSpans: BriefingSpan[] = [];
    if (topCat) {
      const catTotal = topCat.importUsd + topCat.exportUsd;
      const catShare = snap.totals.totalUsd > 0 ? (catTotal / snap.totals.totalUsd) * 100 : null;
      structSpans.push(
        { text: "品类方面，" },
        { text: topCat.category, strong: true },
        { text: "居首位，进出口合计 " },
        { text: fmtYi(catTotal), strong: true },
        ...(catShare !== null ? [{ text: `（占总额 ${fmtPct(catShare)}）` }] : []),
      );
      if (nextCats.length > 0) {
        structSpans.push({ text: "，其次为 " });
        nextCats.forEach((c, idx) => {
          if (idx > 0) structSpans.push({ text: "、" });
          structSpans.push({ text: c.category, strong: true });
        });
      }
      structSpans.push({ text: "。" });
    }
    if (topPartner) {
      structSpans.push(
        { text: "贸易伙伴方面，" },
        { text: topPartner.partnerName, strong: true },
        { text: "为第一大贸易伙伴（占我国进口 " },
        { text: fmtPct(topPartner.importSharePct), strong: true },
        { text: "、占出口 " },
        { text: fmtPct(topPartner.exportSharePct), strong: true },
        { text: "）" },
      );
      if (topRegion) {
        structSpans.push(
          { text: "；国内首位报关省市为 " },
          { text: topRegion.regionName, strong: true },
        );
      }
      if (topExportRegime && topExportRegime.exportUsd > 0) {
        structSpans.push(
          { text: "；出口贸易方式以 " },
          { text: topExportRegime.regimeName, strong: true },
          { text: "为主" },
          ...(topExportRegime.exportSharePct !== null
            ? [{ text: `（占出口 ${fmtPct(topExportRegime.exportSharePct)}）` }]
            : []),
        );
      }
      structSpans.push({ text: "。" });
    }
    items.push({ key: "structure", heading: "结构格局", spans: structSpans });
  }

  // 四、来源集中度关注
  const impCr3 = snap.concentration.import.cr3;
  const expCr3 = snap.concentration.export.cr3;
  if (impCr3 !== null || expCr3 !== null) {
    const highImpCats = [...snap.categories]
      .filter((c) => c.importUsd > 0 && c.importConcentration.cr3 !== null && c.importConcentration.cr3 >= 70)
      .sort((a, b) => (b.importConcentration.cr3 ?? 0) - (a.importConcentration.cr3 ?? 0));

    const concSpans: BriefingSpan[] = [
      { text: "全行业前三位进口来源合计占比 " },
      { text: fmtPct(impCr3), strong: true },
      { text: "，前三位出口目的地合计占比 " },
      { text: fmtPct(expCr3), strong: true },
      { text: "。" },
    ];

    if (highImpCats.length > 0) {
      concSpans.push({ text: "细分品类中，" });
      highImpCats.forEach((c, idx) => {
        if (idx > 0) concSpans.push({ text: "、" });
        const partners = c.topImportPartners.slice(0, 3).join("、");
        concSpans.push({
          text: `${c.category}（${fmtPct(c.importConcentration.cr3)}${partners ? `，主要来自${partners}` : ""}）`,
          strong: true,
        });
      });
      concSpans.push(
        { text: " 前三位进口来源占比超过 " },
        { text: "70%", strong: true },
        { text: "，建议持续关注供应渠道多元化水平。" },
      );
    } else {
      concSpans.push({ text: "各主要大类前三位进口来源占比均低于 70%，来源分布相对分散。" });
    }

    items.push({ key: "concentration", heading: "集中度关注", spans: concSpans });
  }

  return {
    title: `${periodLabel}我国医疗器械进出口态势研判`,
    periodLabel,
    items,
  };
}

const CN_NUMERALS = ["一", "二", "三", "四", "五", "六"] as const;

export function exportTradeBriefingText(snap: TradeOverviewPublished): void {
  const doc = buildTradeBriefing(snap);
  const lines: string[] = [
    doc.title,
    "=".repeat(36),
    "",
  ];
  doc.items.forEach((item, idx) => {
    const num = CN_NUMERALS[idx] ?? String(idx + 1);
    const body = item.spans.map((s) => s.text).join("");
    lines.push(`${num}、${item.heading}`);
    lines.push(body);
    lines.push("");
  });
  lines.push("数据来源：中国海关 医疗器械 统计");
  downloadText(`mdes-trade-briefing-${snap.period}.txt`, lines.join("\r\n"), "text/plain;charset=utf-8");
}
