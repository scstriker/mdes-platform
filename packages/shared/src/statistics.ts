import { parseTradePeriod } from "./trade";
import type { TradeOverviewPublished } from "./types";

/**
 * OECD SDMX CL_OBS_STATUS 观测点状态码：
 * - A: Actual 历史实际值（默认，传输层可省略）
 * - E: Estimate 估算值
 * - F: Forecast 预测值（冻结 forecast_as_of 时点，历史预测永不自动转正）
 * - P: Provisional / Partial 非完整期间或初步累计值（如 2026Q1-Q3、2026-YTD-10）
 */
export type ObsStatus = "A" | "E" | "F" | "P";

export type ChartTypeId =
  | "line"
  | "bar"
  | "horizontal_bar"
  | "stacked_bar"
  | "stacked_bar_100"
  | "grouped_bar"
  | "area"
  | "pie"
  | "scatter";

export type TemplateType =
  | "time_series"
  | "growth_rate"
  | "entity_ranking"
  | "grouped_comparison"
  | "structure_change"
  | "share_composition"
  | "multi_entity_benchmark";

export type MetricModeKey = "absolute" | "yoy_growth" | "share_pct";

export type MethodologyBreak = {
  effective_period: string;
  short_label: string;
  explanation: string;
  comparability: "non_comparable" | "adjusted" | "expanded_scope";
  reference_href?: string;
};

export const METHODOLOGY_COMPARABILITY_LABEL: Record<MethodologyBreak["comparability"], string> = {
  non_comparable: "不可比",
  adjusted: "口径调整后可比",
  expanded_scope: "统计范围扩大",
};

export function describeMethodologyComparability(
  comparability: MethodologyBreak["comparability"],
): string {
  return METHODOLOGY_COMPARABILITY_LABEL[comparability];
}

export type StatisticSourceRef = {
  organization: string;
  document_title: string;
  page_or_section?: string;
  source_published_at?: string;
  document_id?: string;
  source_url?: string;
};

/**
 * OWID 列式序列定义：与 dataset.periods 等长对齐，体积较行对象缩减 60%–75%
 */
export type StatisticSeries = {
  key: string;
  label: string;
  unit: string;
  geo?: string;
  dims?: Record<string, string>;
  drill_href?: string;
  /** 与 periods 等长；null 代表缺失，禁止用 0 顶替缺失 */
  values: (number | null)[];
  /** 可选，省略时全点位视为 "A"（实际值） */
  status?: ObsStatus[];
  /** 当点位为 "F" 或 "E" 时记录作出预测/估算的冻结年月，如 "2025-12" */
  forecast_as_of?: (string | null)[];
};

export type StatisticDataset = {
  /** 横轴期间（如 ["2021","2022",...]）或横向对比分类标签（如各省市/企业名） */
  periods: string[];
  /** 首列标题，默认 "期间"（排名/分类图可设为 "省市"、"企业" 等） */
  period_label?: string;
  /** 可选逐项下钻链接（用于单序列对象排名如省域/企业/税号排行） */
  item_drill_hrefs?: (string | null)[];
  /** 可选分母补充列（如“每百家企业有效证数”对应的生产企业数分母） */
  denominators?: {
    label: string;
    unit: string;
    values: (number | null)[];
  };
  series: StatisticSeries[];
};

export type StatisticSummaryKpi = {
  headline_value: string;
  unit: string;
  period: string;
  delta_label?: string;
  sparkline?: number[];
};

export type StatisticDimensionMeta = {
  key: string;
  label: string;
  values: string[];
  filterable: boolean;
};

export type MetricModeSpec = {
  key: MetricModeKey;
  label: string;
  title_override: string;
  subtitle_override: string;
  unit: string;
};

export type ReferenceLineSpec = {
  value: number;
  label: string;
  tone?: "info" | "warning";
};

export type Statistic = {
  statistic_id: string;
  slug: string;
  version: string;
  content_hash: string;
  published_at: string;
  indicator_refs: {
    v3_seqs: string[];
    v12_codes?: string[];
  };
  entity_refs: {
    enterprises?: string[];
    product_categories?: string[];
    product_models?: string[];
    hs_codes?: string[];
    regions?: string[];
    standards?: string[];
  };
  topic_tags: string[];
  title: string;
  subtitle: string;
  insight: string;
  summary_kpi: StatisticSummaryKpi;
  template_type: TemplateType;
  dimensions: StatisticDimensionMeta[];
  dataset: StatisticDataset;
  visualization: {
    default_chart_type: ChartTypeId;
    allowed_chart_types: ChartTypeId[];
    zero_baseline: boolean;
    default_sort?: "none" | "desc" | "asc";
    default_show_labels: boolean;
    metric_modes?: MetricModeSpec[];
    reference_lines?: ReferenceLineSpec[];
  };
  methodology: {
    definition: string;
    formula?: string;
    denominator_note?: string;
    base_period_note?: string;
    methodology_breaks: MethodologyBreak[];
    prohibited_inferences: string[];
  };
  sources: StatisticSourceRef[];
  coverage: {
    time_span: string;
    geographic_scope: string;
    sample_scope: string;
    limitations?: string;
  };
  related_statistic_ids: string[];
};

export type StatisticListItem = {
  statistic_id: string;
  slug: string;
  version: string;
  latest_version: string;
  content_hash: string;
  published_at: string;
  title: string;
  subtitle: string;
  insight: string;
  template_type: TemplateType;
  topic_tags: string[];
  v3_seqs: string[];
  entity_refs: Statistic["entity_refs"];
  summary_kpi: StatisticSummaryKpi;
  source_org: string;
  has_forecast: boolean;
  has_methodology_break: boolean;
};

export type StatisticVersionEntry = {
  version: string;
  content_hash: string;
  published_at: string;
};

export type StatisticVersionsResponse = {
  statistic_id: string;
  latest_version: string;
  items: StatisticVersionEntry[];
};

export type StatisticDetailResponse = {
  statistic: Statistic;
  latest_version: string;
  is_historical_version: boolean;
  related: StatisticListItem[];
};

export type StatisticListQuery = {
  q?: string;
  topic?: string;
  v3_seq?: string;
  entity?: string;
  has_forecast?: boolean;
  has_break?: boolean;
  limit?: number;
  offset?: number;
};

export type StatisticListPage = {
  items: StatisticListItem[];
  total: number;
  limit: number;
  offset: number;
};

/** 视图状态：用于图表、数据表、离屏导出与 URL 查询参数同源投影 */
export type StatisticViewState = {
  chartType?: ChartTypeId;
  metricMode?: MetricModeKey;
  sort?: "none" | "desc" | "asc";
  periodFrom?: string;
  periodTo?: string;
  selectedSeriesKeys?: string[];
  showLabels?: boolean;
  hiddenLabelCoords?: string[];
  maxPlottedSeries?: number;
};

export type ProjectedPoint = {
  period: string;
  value: number | null;
  raw_value: number | null;
  status: ObsStatus;
  status_label: string;
  forecast_as_of: string | null;
  drill_href?: string;
};

export type ProjectedSeries = {
  key: string;
  label: string;
  unit: string;
  plotted: boolean;
  drill_href?: string;
  points: ProjectedPoint[];
};

export type ProjectedTableRow = {
  period: string;
  series_key: string;
  series_label: string;
  value: number | null;
  formatted_value: string;
  unit: string;
  status: ObsStatus;
  status_label: string;
  denominator_text?: string;
  plotted: boolean;
  note?: string;
};

export type ProjectedStatisticView = {
  title: string;
  subtitle: string;
  unit: string;
  chartType: ChartTypeId;
  metricMode: MetricModeKey;
  zeroBaseline: boolean;
  periodLabel: string;
  periods: string[];
  plottedSeries: ProjectedSeries[];
  unplottedSeries: ProjectedSeries[];
  allSeries: ProjectedSeries[];
  tableRows: ProjectedTableRow[];
  methodologyBreaks: MethodologyBreak[];
  referenceLines: ReferenceLineSpec[];
};

export function describeObsStatus(status: ObsStatus, forecastAsOf?: string | null): string {
  switch (status) {
    case "F":
      return forecastAsOf ? `预测值（截至 ${forecastAsOf} 预测）` : "预测值";
    case "E":
      return forecastAsOf ? `估算值（截至 ${forecastAsOf} 估算）` : "估算值";
    case "P":
      return "非完整期累计";
    default:
      return "实际值";
  }
}

export function formatStatNumber(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const decimals = unit.includes("%") || unit.includes("百分点") || unit.includes("亿") ? 2 : Number.isInteger(value) ? 0 : 2;
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: Number.isInteger(value) && decimals === 0 ? 0 : Math.min(decimals, 2),
    maximumFractionDigits: 2,
  });
}

export function resolveAllowedChartType(stat: Statistic, requested?: ChartTypeId): ChartTypeId {
  if (requested && stat.visualization.allowed_chart_types.includes(requested)) {
    return requested;
  }
  return stat.visualization.default_chart_type;
}

/**
 * 客户端单一事实源投影：确保图表、数据表、CSV、Excel 多表底稿、PPT 与供 AI 使用文本数值一致
 */
export function projectStatisticView(stat: Statistic, state: StatisticViewState = {}): ProjectedStatisticView {
  const chartType = resolveAllowedChartType(stat, state.chartType);
  const requestedMode = state.metricMode ?? "absolute";
  const modeSpec = stat.visualization.metric_modes?.find((m) => m.key === requestedMode);
  const metricMode: MetricModeKey = modeSpec ? modeSpec.key : "absolute";

  const title = modeSpec ? modeSpec.title_override : stat.title;
  const subtitle = modeSpec ? modeSpec.subtitle_override : stat.subtitle;
  const fallbackUnit = stat.dataset.series[0]?.unit ?? "";
  const activeUnit = modeSpec ? modeSpec.unit : fallbackUnit;

  // 1. 期间切片索引
  const allPeriods = stat.dataset.periods;
  let indices = allPeriods.map((_, idx) => idx);
  if (state.periodFrom || state.periodTo) {
    indices = indices.filter((idx) => {
      const p = allPeriods[idx]!;
      if (state.periodFrom && p < state.periodFrom) return false;
      if (state.periodTo && p > state.periodTo) return false;
      return true;
    });
    if (indices.length === 0) {
      indices = allPeriods.map((_, idx) => idx);
    }
  }

  // 不可比口径变更集合：跨不可比断点时不强算同比增速
  const nonComparablePeriods = new Set(
    stat.methodology.methodology_breaks
      .filter((b) => b.comparability === "non_comparable")
      .map((b) => b.effective_period),
  );

  // 2. 过滤选中序列
  const candidateSeries =
    state.selectedSeriesKeys && state.selectedSeriesKeys.length > 0
      ? stat.dataset.series.filter((s) => state.selectedSeriesKeys!.includes(s.key))
      : stat.dataset.series;
  const effectiveSeries = candidateSeries.length > 0 ? candidateSeries : stat.dataset.series;

  // 3. 计算全周期派生值（先在全量时间轴算同比/占比，再按 indices 截取）
  const periodSums = allPeriods.map((_, pIdx) =>
    effectiveSeries.reduce((acc, s) => {
      const v = s.values[pIdx];
      return v !== null && v !== undefined && Number.isFinite(v) ? acc + v : acc;
    }, 0),
  );

  const derivedBySeries = effectiveSeries.map((s) => {
    const unit = modeSpec ? modeSpec.unit : s.unit;
    const fullPoints: ProjectedPoint[] = allPeriods.map((period, pIdx) => {
      const rawVal = s.values[pIdx] ?? null;
      const st: ObsStatus = s.status?.[pIdx] ?? "A";
      const asOf = s.forecast_as_of?.[pIdx] ?? null;
      let val: number | null = rawVal;

      if (metricMode === "yoy_growth") {
        if (pIdx === 0 || nonComparablePeriods.has(period)) {
          val = null;
        } else {
          const prev = s.values[pIdx - 1] ?? null;
          if (rawVal === null || prev === null || prev === 0) {
            val = null;
          } else {
            val = Math.round(((rawVal - prev) / Math.abs(prev)) * 10000) / 100;
          }
        }
      } else if (metricMode === "share_pct") {
        const sum = periodSums[pIdx] ?? 0;
        val = rawVal === null || sum <= 0 ? null : Math.round((rawVal / sum) * 10000) / 100;
      }

      const drillHref = stat.dataset.item_drill_hrefs?.[pIdx] ?? s.drill_href;
      return {
        period,
        value: val,
        raw_value: rawVal,
        status: st,
        status_label: describeObsStatus(st, asOf),
        forecast_as_of: asOf,
        drill_href: drillHref ?? undefined,
      };
    });
    return { meta: s, unit, fullPoints };
  });

  // 4. 针对单序列排名/分类比较支持按值排序
  const sortOrder = state.sort ?? stat.visualization.default_sort ?? "none";
  let orderedIndices = [...indices];
  const canSortCrossSection =
    sortOrder !== "none" &&
    (stat.template_type === "entity_ranking" ||
      stat.template_type === "share_composition" ||
      (derivedBySeries.length === 1 && chartType === "horizontal_bar"));

  if (canSortCrossSection && derivedBySeries.length > 0) {
    const primary = derivedBySeries[0]!.fullPoints;
    orderedIndices.sort((a, b) => {
      const va = primary[a]?.value ?? Number.NEGATIVE_INFINITY;
      const vb = primary[b]?.value ?? Number.NEGATIVE_INFINITY;
      return sortOrder === "desc" ? vb - va : va - vb;
    });
  }

  // 5. 多序列折线/分组比较强制执行前 5 条绘制上限（ADR-002），超出序列保留在数据表并标注「未画出」
  const maxSeries = state.maxPlottedSeries ?? 5;
  let rankedSeries = [...derivedBySeries];
  if (rankedSeries.length > maxSeries) {
    const lastIdx = orderedIndices[orderedIndices.length - 1] ?? 0;
    rankedSeries.sort((a, b) => {
      const va = a.fullPoints[lastIdx]?.value ?? Number.NEGATIVE_INFINITY;
      const vb = b.fullPoints[lastIdx]?.value ?? Number.NEGATIVE_INFINITY;
      return vb - va;
    });
  }

  const periods = orderedIndices.map((idx) => allPeriods[idx]!);
  const allSeries: ProjectedSeries[] = rankedSeries.map((entry, sIdx) => ({
    key: entry.meta.key,
    label: entry.meta.label,
    unit: entry.unit,
    plotted: sIdx < maxSeries,
    drill_href: entry.meta.drill_href,
    points: orderedIndices.map((pIdx) => entry.fullPoints[pIdx]!),
  }));

  const plottedSeries = allSeries.filter((s) => s.plotted);
  const unplottedSeries = allSeries.filter((s) => !s.plotted);

  const periodLabel = stat.dataset.period_label ?? "期间";
  const denoms = stat.dataset.denominators;

  const tableRows: ProjectedTableRow[] = [];
  for (let pPos = 0; pPos < orderedIndices.length; pPos++) {
    const origIdx = orderedIndices[pPos]!;
    const period = periods[pPos]!;
    const denomVal = denoms?.values[origIdx] ?? null;
    const denomText =
      denoms && denomVal !== null ? `${formatStatNumber(denomVal, denoms.unit)} ${denoms.unit}` : undefined;

    for (const s of allSeries) {
      const pt = s.points[pPos]!;
      tableRows.push({
        period,
        series_key: s.key,
        series_label: s.label,
        value: pt.value,
        formatted_value: formatStatNumber(pt.value, s.unit),
        unit: s.unit,
        status: pt.status,
        status_label: pt.status_label,
        denominator_text: denomText,
        plotted: s.plotted,
        note: s.plotted ? undefined : "超出 5 条序列上限，图表未画出",
      });
    }
  }

  const isBarLike =
    chartType === "bar" ||
    chartType === "horizontal_bar" ||
    chartType === "stacked_bar" ||
    chartType === "stacked_bar_100" ||
    chartType === "grouped_bar";

  const zeroBaseline = metricMode === "yoy_growth" ? true : isBarLike ? true : stat.visualization.zero_baseline;

  return {
    title,
    subtitle,
    unit: activeUnit,
    chartType,
    metricMode,
    zeroBaseline,
    periodLabel,
    periods,
    plottedSeries,
    unplottedSeries,
    allSeries,
    tableRows,
    methodologyBreaks: stat.methodology.methodology_breaks.filter((b) => periods.includes(b.effective_period)),
    referenceLines: metricMode === "absolute" ? (stat.visualization.reference_lines ?? []) : [],
  };
}

export function toStatisticListItem(stat: Statistic, latestVersion = stat.version): StatisticListItem {
  const hasForecast = stat.dataset.series.some((s) => s.status?.some((st) => st === "F" || st === "E"));
  return {
    statistic_id: stat.statistic_id,
    slug: stat.slug,
    version: stat.version,
    latest_version: latestVersion,
    content_hash: stat.content_hash,
    published_at: stat.published_at,
    title: stat.title,
    subtitle: stat.subtitle,
    insight: stat.insight,
    template_type: stat.template_type,
    topic_tags: stat.topic_tags,
    v3_seqs: stat.indicator_refs.v3_seqs,
    entity_refs: stat.entity_refs,
    summary_kpi: stat.summary_kpi,
    source_org: stat.sources.map((s) => s.organization).join("、"),
    has_forecast: hasForecast,
    has_methodology_break: stat.methodology.methodology_breaks.length > 0,
  };
}

export type CitationStyle = "gbt7714" | "apa7" | "brief";

export function formatStatisticCitation(
  stat: Statistic,
  style: CitationStyle,
  baseOrigin = "https://mdes-web.pages.dev",
  accessDate = stat.published_at.slice(0, 10),
): string {
  const pubDate = stat.published_at.slice(0, 10);
  const year = pubDate.slice(0, 4);
  const canonicalUrl = `${baseOrigin.replace(/\/$/, "")}/statistics/${encodeURIComponent(stat.statistic_id)}?v=${encodeURIComponent(stat.version)}`;
  const firstSource = stat.sources[0];

  if (style === "apa7") {
    return `ITEI. (${year}). ${stat.title} [Statistic, Version ${stat.version}]. MDES Platform. ${canonicalUrl}`;
  }
  if (style === "brief") {
    const srcPart = firstSource
      ? `${firstSource.organization}《${firstSource.document_title}》${firstSource.page_or_section ? `（${firstSource.page_or_section}）` : ""}`
      : "MDES 权威数据源";
    return `数据来源：${srcPart}，由机械工业仪器仪表综合技术经济研究所（MDES 平台，版本 ${stat.version}）整理发布。永久核验链接：${canonicalUrl}`;
  }
  return `机械工业仪器仪表综合技术经济研究所（ITEI）. ${stat.title} [DB/OL]. 医疗器械产业数据平台（MDES）, 版本 ${stat.version}, ${pubDate} [${accessDate}]. ${canonicalUrl}.`;
}

/**
 * 生成供 AI 使用的结构化统计 Markdown 数据包（含口径说明与使用限制）
 */
export function buildCopyForAiMarkdown(
  stat: Statistic,
  state: StatisticViewState = {},
  baseOrigin = "https://mdes-web.pages.dev",
): string {
  const proj = projectStatisticView(stat, state);
  const canonicalUrl = `${baseOrigin.replace(/\/$/, "")}/statistics/${encodeURIComponent(stat.statistic_id)}?v=${encodeURIComponent(stat.version)}`;

  const lines: string[] = [
    `# ${proj.title}`,
    `> ${proj.subtitle}`,
    "",
    "## 1. 统计范围与当前筛选",
    `- **统计编号**：\`${stat.statistic_id}\`（发布版本：\`${stat.version}\`，发布时间：\`${stat.published_at.slice(0, 10)}\`）`,
    `- **关联指标**：指标序号 \`${stat.indicator_refs.v3_seqs.join(", ")}\`${stat.indicator_refs.v12_codes?.length ? ` · 编码 \`${stat.indicator_refs.v12_codes.join(", ")}\`` : ""}`,
    `- **时间跨度**：${proj.periods[0] ?? ""} 至 ${proj.periods[proj.periods.length - 1] ?? ""}（原始覆盖：${stat.coverage.time_span}）`,
    `- **地域与样本范围**：${stat.coverage.geographic_scope} · ${stat.coverage.sample_scope}`,
    `- **计量单位**：${proj.unit}`,
    `- **永久引用地址**：${canonicalUrl}`,
    "",
    "## 2. 规范化统计数据表",
    `| ${proj.periodLabel} | 序列/对象 | 数值 | 单位 | 数据性质 |${stat.dataset.denominators ? ` ${stat.dataset.denominators.label} |` : ""}`,
    `| --- | --- | ---: | --- | --- |${stat.dataset.denominators ? " ---: |" : ""}`,
  ];

  for (const row of proj.tableRows) {
    lines.push(
      `| ${row.period} | ${row.series_label} | ${row.formatted_value} | ${row.unit} | ${row.status_label} |${stat.dataset.denominators ? ` ${row.denominator_text ?? "—"} |` : ""}`,
    );
  }

  lines.push(
    "",
    "## 3. 统计口径与计算规则",
    `- **定义**：${stat.methodology.definition}`,
  );
  if (stat.methodology.formula) {
    lines.push(`- **计算公式**：${stat.methodology.formula}`);
  }
  if (stat.methodology.denominator_note) {
    lines.push(`- **分母说明**：${stat.methodology.denominator_note}`);
  }

  if (stat.methodology.methodology_breaks.length > 0) {
    lines.push("", "## 4. 口径变更说明");
    for (const brk of stat.methodology.methodology_breaks) {
      lines.push(
        `- **${brk.effective_period}**（${brk.short_label}）：${brk.explanation}（可比性：${describeMethodologyComparability(brk.comparability)}）`,
      );
    }
  }

  lines.push("", "## 5. 权威数据来源与原文定位");
  for (const src of stat.sources) {
    lines.push(
      `- ${src.organization}：《${src.document_title}》${src.page_or_section ? `，${src.page_or_section}` : ""}${src.source_url ? ` (${src.source_url})` : ""}`,
    );
  }

  lines.push("", "## 6. 使用限制与禁止推断红线（AI 写作必须严格遵守）");
  for (const rule of stat.methodology.prohibited_inferences) {
    lines.push(`- **禁止推断**：${rule}`);
  }

  return lines.join("\n");
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * 零依赖同步 FIPS 180-4 SHA-256（兼容浏览器、Cloudflare Workers 与 Node），用于为不可变统计快照与强 ETag 生成确定性摘要。
 */
export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15]!, 7) ^ rotr32(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr32(w[i - 2]!, 17) ^ rotr32(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) | 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => (v >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

/**
 * 基于统计快照规范内容（剔除 content_hash 本身）计算确定性 SHA-256 摘要（sha256-<24位十六进制>）。
 */
export function computeStatisticContentHash(
  stat: Omit<Statistic, "content_hash"> & { content_hash?: string },
): string {
  const { content_hash: _omit, ...canonical } = stat;
  void _omit;
  return `sha256-${sha256HexSync(JSON.stringify(canonical)).slice(0, 24)}`;
}

export type TradeStatisticAdapterRevision = "r1" | "r2";

export const LEGACY_TRADE_STATISTIC_ADAPTER_REVISION: TradeStatisticAdapterRevision = "r1";
export const LATEST_TRADE_STATISTIC_ADAPTER_REVISION: TradeStatisticAdapterRevision = "r2";

export type ParsedTradeStatisticVersion = {
  period: string | null;
  releaseToken: string;
  revision: TradeStatisticAdapterRevision;
};

/**
 * 格式化海关适配统计版本号：
 * - r1（历史不可变版，与 main@41c327e 完全一致）：`<period>.<releaseId前8位>`
 * - r2（修订中文正文版）：`<period>.<releaseId前8位>.r2`
 */
export function formatTradeStatisticVersion(
  period: string,
  releaseId: string,
  revision: TradeStatisticAdapterRevision = LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
): string {
  const base = `${period}.${releaseId.slice(0, 8)}`;
  return revision === LEGACY_TRADE_STATISTIC_ADAPTER_REVISION ? base : `${base}.${revision}`;
}

/**
 * 解析海关适配统计版本参数（支持 r1 历史版 `<period>.<releaseToken>` 与 r2 修订版 `<period>.<releaseToken>.r2`）。
 * 拒绝 `.r1` 等非规范别名及未知修订号，返回 null 供接口返回 404。
 */
export function parseTradeStatisticVersion(rawVersion: string): ParsedTradeStatisticVersion | null {
  const trimmed = rawVersion.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(".");
  if (parts.length === 3) {
    const [candidatePeriod, candidateRelease, candidateRev] = parts;
    if (
      candidatePeriod &&
      candidateRelease &&
      candidateRev === "r2" &&
      parseTradePeriod(candidatePeriod) &&
      /^[0-9a-zA-Z_-]{8,}$/.test(candidateRelease)
    ) {
      return { period: candidatePeriod, releaseToken: candidateRelease, revision: "r2" };
    }
    return null;
  }

  if (parts.length === 2) {
    const [candidatePeriod, candidateRelease] = parts;
    if (
      candidatePeriod &&
      candidateRelease &&
      parseTradePeriod(candidatePeriod) &&
      /^[0-9a-zA-Z_-]{8,}$/.test(candidateRelease)
    ) {
      return { period: candidatePeriod, releaseToken: candidateRelease, revision: "r1" };
    }
    return null;
  }

  if (parts.length === 1 && /^[0-9a-zA-Z_-]{8,}$/.test(trimmed)) {
    return { period: null, releaseToken: trimmed, revision: "r1" };
  }

  return null;
}

export type AdaptTradeSnapshotOptions = {
  /** 实际发布时间戳（ISO 8601，来自 trade_release.created_at / trade_period_snapshot.created_at）；仅作用于 r2，不影响 r1 历史快照不可变性 */
  publishedAt?: string | null;
};

function resolveTradeR2PublishedAt(
  snap: TradeOverviewPublished,
  options?: AdaptTradeSnapshotOptions,
): string {
  const fromOption = typeof options?.publishedAt === "string" ? options.publishedAt.trim() : "";
  if (fromOption) return fromOption;

  const snapWithMeta = snap as TradeOverviewPublished & {
    publishedAt?: unknown;
    generatedAt?: unknown;
  };
  const fromSnapPublished = typeof snapWithMeta.publishedAt === "string" ? snapWithMeta.publishedAt.trim() : "";
  if (fromSnapPublished) return fromSnapPublished;
  const fromSnapGenerated = typeof snapWithMeta.generatedAt === "string" ? snapWithMeta.generatedAt.trim() : "";
  if (fromSnapGenerated) return fromSnapGenerated;

  const parsed = parseTradePeriod(snap.period);
  if (parsed && parsed.months.length > 0) {
    return `${parsed.months[parsed.months.length - 1]}-01T00:00:00Z`;
  }
  const yearMatch = /^(\d{4})/.exec(snap.period.trim());
  const year = yearMatch ? yearMatch[1] : "1970";
  return `${year}-01-01T00:00:00Z`;
}

/**
 * 将已发布海关贸易快照零拷贝适配为标准单项统计对象，供 /statistics、品类页与报告直接引用。
 * - 默认输出最新修订版（r2）：使用真实发布时间戳、修订后的中文副标题/来源/样本范围、新版本号（.r2）及内容派生的真实 SHA-256 哈希；
 * - 显式指定 revision="r1" 时严格复现 main@41c327e 原始正文、原发布时间、原版本号与原强 ETag（trd-annual-<releaseId>）。
 */
export function adaptTradeSnapshotToStatistics(
  snap: TradeOverviewPublished,
  revision: TradeStatisticAdapterRevision = LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  options?: AdaptTradeSnapshotOptions,
): Statistic[] {
  const isLegacyR1 = revision === LEGACY_TRADE_STATISTIC_ADAPTER_REVISION;
  const pubVersion = formatTradeStatisticVersion(snap.period, snap.releaseId, revision);
  const results: Statistic[] = [];

  if (snap.annualTrend.length > 0) {
    const periods = snap.annualTrend.map((p) => p.period);
    const statuses: ObsStatus[] = snap.annualTrend.map((p) => (p.isPartial ? "P" : "A"));
    const draft: Omit<Statistic, "content_hash"> = {
      statistic_id: "STAT-TRD-OVERALL-ANNUAL",
      slug: "china-medtech-customs-annual-scale",
      version: pubVersion,
      published_at: isLegacyR1
        ? `${snap.period.slice(0, 4)}-11-27T00:00:00Z`
        : resolveTradeR2PublishedAt(snap, options),
      indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-002"] },
      entity_refs: { regions: ["CN"] },
      topic_tags: ["overview", "trade"],
      title: "中国医疗器械海关进出口年度总额与顺逆差走势",
      subtitle: isLegacyR1
        ? `中国海关 ${snap.dictVersion} 字典 164 项 HS8 汇总 · 单位：亿美元`
        : `中国海关 ${snap.dictVersion} 字典 164 项 8 位海关税号汇总 · 单位：亿美元`,
      insight: snap.narrativeSummary.multiYearParagraph || snap.narrativeSummary.headline,
      summary_kpi: {
        headline_value: (snap.totals.totalUsd / 1e8).toFixed(2),
        unit: "亿美元",
        period: snap.period,
        delta_label:
          snap.totals.totalYoyPct !== null
            ? `同比 ${snap.totals.totalYoyPct >= 0 ? "+" : ""}${snap.totals.totalYoyPct.toFixed(2)}%`
            : undefined,
        sparkline: snap.annualTrend.map((p) => Math.round((p.totalUsd / 1e8) * 100) / 100),
      },
      template_type: "time_series",
      dimensions: [],
      dataset: {
        periods,
        period_label: "统计期",
        series: [
          {
            key: "export_usd_100m",
            label: "出口额",
            unit: "亿美元",
            values: snap.annualTrend.map((p) => Math.round((p.exportUsd / 1e8) * 100) / 100),
            status: statuses,
          },
          {
            key: "import_usd_100m",
            label: "进口额",
            unit: "亿美元",
            values: snap.annualTrend.map((p) => Math.round((p.importUsd / 1e8) * 100) / 100),
            status: statuses,
          },
        ],
      },
      visualization: {
        default_chart_type: "line",
        allowed_chart_types: ["line", "bar", "grouped_bar"],
        zero_baseline: true,
        default_show_labels: true,
        metric_modes: [
          {
            key: "absolute",
            label: "绝对规模",
            title_override: "中国医疗器械海关进出口年度总额走势",
            subtitle_override: `中国海关 ${snap.dictVersion} 字典 · 单位：亿美元`,
            unit: "亿美元",
          },
          {
            key: "yoy_growth",
            label: "年度同比",
            title_override: "中国医疗器械海关进出口年度同比增速",
            subtitle_override: "以相邻完整年度为比较基期 · 单位：%",
            unit: "%",
          },
        ],
      },
      methodology: {
        definition: "按中国海关统计在线查询平台 8 位商品编码（164 项医疗器械相关税号）美元值汇总。",
        methodology_breaks: [
          {
            effective_period: "2023",
            short_label: "2023起增设手术机器人税号",
            explanation: "2023 版税则新增 90189080（内窥镜辅助手术设备），2022 年适用税号为 163 项，2023 年起为 164 项。",
            comparability: "expanded_scope",
          },
        ],
        prohibited_inferences: [
          "海关报关进出口金额按货物跨境清关统计，严禁直接等同于国内终端市场销售额或上市企业境外合并营业收入。",
          "部分 8 位税号含通用零部件，严禁在无注册证/型号佐证时推断单一品牌市场占有率。",
        ],
      },
      sources: [
        {
          organization: "中华人民共和国海关总署",
          document_title: isLegacyR1
            ? `海关统计数据在线查询平台（MDES 发布批次 ${snap.releaseId.slice(0, 8)}）`
            : `海关统计数据在线查询平台（发布版本 ${snap.releaseId.slice(0, 8)}）`,
          page_or_section: `覆盖期间 ${snap.period}`,
          source_url: "http://stats.customs.gov.cn/",
        },
      ],
      coverage: {
        time_span: `${periods[0]} – ${periods[periods.length - 1]}`,
        geographic_scope: "中国大陆关境",
        sample_scope: isLegacyR1
          ? `${snap.coverage.coveredHs8Count}/${snap.coverage.applicableHs8Count} 项适用 8 位 HS 税号`
          : `${snap.coverage.coveredHs8Count}/${snap.coverage.applicableHs8Count} 项适用 8 位海关税号`,
      },
      related_statistic_ids: ["STAT-TRD-MRI-HS8", "STAT-TRD-PARTNER-CR3"],
    };

    const content_hash = isLegacyR1
      ? `trd-annual-${snap.releaseId}`
      : computeStatisticContentHash(draft);

    results.push({
      statistic_id: draft.statistic_id,
      slug: draft.slug,
      version: draft.version,
      content_hash,
      published_at: draft.published_at,
      indicator_refs: draft.indicator_refs,
      entity_refs: draft.entity_refs,
      topic_tags: draft.topic_tags,
      title: draft.title,
      subtitle: draft.subtitle,
      insight: draft.insight,
      summary_kpi: draft.summary_kpi,
      template_type: draft.template_type,
      dimensions: draft.dimensions,
      dataset: draft.dataset,
      visualization: draft.visualization,
      methodology: draft.methodology,
      sources: draft.sources,
      coverage: draft.coverage,
      related_statistic_ids: draft.related_statistic_ids,
    });
  }

  return results;
}

// ==================== 目录实体与关系图谱契约 ====================

export type CatalogKind =
  | "model"
  | "registration"
  | "enterprise"
  | "institution"
  | "policy"
  | "standard"
  | "source"
  | "market_deal"
  | "technology"
  | "report";

export type UdiPackageSpec = {
  udi_di: string;
  package_level: string;
  quantity_per_pack: number;
  spec_note: string;
};

export type ModelParameterItem = {
  key: string;
  label: string;
  value: string;
  unit?: string;
  source_label: string;
  source_url?: string;
};

export type ClinicalActivationItem = {
  hospital: string;
  city: string;
  activated_date: string;
  notice_date: string;
  summary: string;
  source_title: string;
  source_url: string;
};

export type ReportChapterSpec = {
  chapter_no: string;
  title: string;
  judgment: string;
  body: string;
  pinned_statistics: {
    statistic_id: string;
    version: string;
  }[];
  source_refs: {
    label: string;
    href: string;
  }[];
};

export type CatalogRecord = {
  id: string;
  kind: CatalogKind;
  slug: string;
  title: string;
  subtitle: string;
  /** 证书号、标准编号、政策文号、证券代码或项目编号 */
  code?: string;
  region?: string;
  period?: string;
  category?: string;
  /** 子分类或通道，如 reg / innov / priority / testing / gcp / rd / ashare / hk */
  subkind?: string;
  tags: string[];
  /** 旧版别名或历史废止/误写词（如 GB 9706.233-2020 -> YY 9706.233-2021），命中时返回纠偏提示 */
  legacy_aliases?: string[];
  summary_fields: { label: string; value: string; href?: string }[];
  detail: Record<string, unknown>;
  source_title: string;
  source_page?: string;
  source_url?: string;
  updated_at: string;
};

export type EntityRelation = {
  from_id: string;
  to_id: string;
  rel_type: string;
  note?: string;
};

export type CatalogQuery = {
  kind?: CatalogKind;
  q?: string;
  region?: string;
  period?: string;
  category?: string;
  subkind?: string;
  tag?: string;
  limit?: number;
  offset?: number;
};

export type CatalogPage = {
  items: CatalogRecord[];
  total: number;
  limit: number;
  offset: number;
  /** 当查询词命中 legacy_aliases 时返回的明确纠偏提示 */
  alias_correction?: {
    queried: string;
    canonical_code: string;
    canonical_title: string;
    canonical_slug: string;
    explanation: string;
  } | null;
};

export type CatalogDetailResponse = {
  record: CatalogRecord;
  related_records: CatalogRecord[];
  related_statistics: StatisticListItem[];
};

export type UnifiedSearchHit = {
  id: string;
  group: "statistics" | CatalogKind;
  subkind?: string | null;
  title: string;
  subtitle: string;
  code?: string;
  region?: string;
  period?: string;
  href: string;
  source_label: string;
  alias_note?: string;
};

function resolveRegistrationCatalogTab(
  subkind?: string | null,
): "guideline" | "priority" | "innovation" | "cert" {
  const norm = subkind?.trim().toLowerCase() ?? "";
  if (norm === "guideline") return "guideline";
  if (norm === "priority") return "priority";
  if (norm === "innov" || norm === "innovation") return "innovation";
  return "cert";
}

export function buildCatalogRecordHref(
  record: Pick<CatalogRecord, "kind" | "slug" | "code" | "title"> & { subkind?: string | null },
): string {
  switch (record.kind) {
    case "model":
      return `/products/${encodeURIComponent(record.slug)}`;
    case "enterprise":
      return `/enterprises/${encodeURIComponent(record.slug)}`;
    case "report":
      return `/reports/${encodeURIComponent(record.slug)}`;
    case "registration": {
      const tab = resolveRegistrationCatalogTab(record.subkind);
      return `/regulation/registrations?tab=${tab}&q=${encodeURIComponent(record.code ?? record.slug)}`;
    }
    case "standard":
      return `/standards?q=${encodeURIComponent(record.code ?? record.slug)}`;
    case "institution":
      return `/institutions?q=${encodeURIComponent(record.title)}`;
    case "policy":
      return `/policies?q=${encodeURIComponent(record.code ?? record.slug)}`;
    case "market_deal":
      return `/markets?q=${encodeURIComponent(record.code ?? record.slug)}`;
    case "technology":
      return `/technologies?q=${encodeURIComponent(record.slug)}`;
    case "source":
      return `/sources?q=${encodeURIComponent(record.code ?? record.slug)}`;
  }
}

export function normalizeAliasKey(raw: string): string {
  return raw.replace(/[\s\u3000]+/g, "").toLowerCase();
}

export function detectCatalogAliasCorrection(
  rawQuery: string | null | undefined,
  records: readonly CatalogRecord[],
): CatalogPage["alias_correction"] {
  const trimmed = rawQuery?.trim() ?? "";
  if (!trimmed) return null;
  const normQ = normalizeAliasKey(trimmed);
  if (!normQ) return null;

  for (const record of records) {
    const canonicalNorm = record.code ? normalizeAliasKey(record.code) : "";
    if (canonicalNorm && normQ === canonicalNorm) continue;
    for (const alias of record.legacy_aliases ?? []) {
      const normAlias = normalizeAliasKey(alias);
      if (!normAlias) continue;
      if (normQ === normAlias || (normAlias.length >= 6 && normQ.includes(normAlias))) {
        const notice =
          typeof record.detail?.correction_notice === "string" && record.detail.correction_notice.trim()
            ? record.detail.correction_notice.trim()
            : `检索词“${trimmed}”对应历史旧称或废止/误引编号，现行规范条目为 ${record.code ?? record.id}（${record.title}）。`;
        return {
          queried: trimmed,
          canonical_code: record.code ?? record.id,
          canonical_title: record.title,
          canonical_slug: record.slug,
          explanation: notice,
        };
      }
    }
  }
  return null;
}
