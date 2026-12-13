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

/**
 * DIKW 第二层「ITEI 研判 · 成果库」六大标准信息成果形态：
 * 一切由第一层指标簇数据自动派生或经权威核验汇编的可复用信息对象。
 */
export type StatisticOutputForm =
  | "chart"
  | "briefing"
  | "product_gallery"
  | "specification"
  | "matrix_table"
  | "enterprise_pool";

export const STATISTIC_OUTPUT_FORM_LABEL: Record<StatisticOutputForm, string> = {
  chart: "统计图表",
  briefing: "监测简报",
  product_gallery: "产品图鉴",
  specification: "技术规格",
  matrix_table: "统计报表",
  enterprise_pool: "企业名录",
};

export type StatisticProvenanceTier = "live_derived" | "verified_filing";

export const STATISTIC_PROVENANCE_LABEL: Record<StatisticProvenanceTier, string> = {
  live_derived: "指标库自动生成",
  verified_filing: "公开年报与名录核验",
};

export type StatisticBriefingScope = "single_cluster" | "cross_cluster";

export type StatisticWorkbenchDrill = {
  label: string;
  href: string;
  cluster_label?: string;
};

export type StatisticBriefingMetric = {
  label: string;
  value: string;
  unit?: string;
  note?: string;
};

export type StatisticBriefingSection = {
  heading: string;
  paragraphs: string[];
  metrics?: StatisticBriefingMetric[];
};

export type StatisticProductGalleryItem = {
  id: string;
  product_name: string;
  model_spec?: string;
  enterprise_name: string;
  channel_type: "innovation" | "priority" | "regular";
  channel_label: string;
  stage_label: string;
  product_category: string;
  region: string;
  reg_no?: string | null;
  image_url: string;
  image_caption: string;
  source_label: string;
  drill_href: string;
};

export type StatisticSpecificationRow = {
  param: string;
  primary_value: string;
  compare_value?: string;
  standard_ref?: string;
  note?: string;
};

export type StatisticSpecificationGroup = {
  group_title: string;
  rows: StatisticSpecificationRow[];
};

export type StatisticMatrixColumn = {
  key: string;
  label: string;
  align?: "left" | "right";
};

export type StatisticMatrixTableBlock = {
  id: string;
  title: string;
  caption?: string;
  columns: StatisticMatrixColumn[];
  rows: (Record<string, string | number | null> & { _drill_href?: string })[];
};

export type StatisticEnterprisePoolGroup = {
  key: "big100" | "a_share" | "hk_share";
  title: string;
  subtitle: string;
  count: number;
};

export type StatisticEnterprisePoolEntry = {
  id: string;
  group: "big100" | "a_share" | "hk_share";
  rank_or_ticker: string;
  name: string;
  sub_name?: string;
  region: string;
  market_label: string;
  exchange?: string;
  domain: string;
  revenue_usd_100m?: number;
  website_url: string;
  logo_url?: string;
  enterprise_slug?: string;
};

export type StatisticArtifactPayload =
  | {
      kind: "briefing";
      scope: StatisticBriefingScope;
      period_label: string;
      summary_metrics: StatisticBriefingMetric[];
      sections: StatisticBriefingSection[];
      linked_statistic_ids?: string[];
    }
  | {
      kind: "product_gallery";
      total_count: number;
      channel_counts: { innovation: number; priority: number; regular: number };
      items: StatisticProductGalleryItem[];
    }
  | {
      kind: "specification";
      primary_model: {
        name: string;
        code: string;
        enterprise_name: string;
        reg_no: string;
        channel_label: string;
        approval_date: string;
        image_url: string;
        drill_href: string;
      };
      compare_model?: {
        name: string;
        code: string;
        enterprise_name: string;
        reg_no: string;
        channel_label: string;
        approval_date: string;
        image_url: string;
        drill_href: string;
      };
      spec_groups: StatisticSpecificationGroup[];
      standards: { code: string; title: string; href: string }[];
    }
  | {
      kind: "matrix_table";
      summary_metrics: StatisticBriefingMetric[];
      tables: StatisticMatrixTableBlock[];
    }
  | {
      kind: "enterprise_pool";
      total_count: number;
      groups: StatisticEnterprisePoolGroup[];
      items: StatisticEnterprisePoolEntry[];
    };

export type StatisticCitedByReport = {
  slug: string;
  title: string;
  issue_label?: string;
  pinned_version?: string;
};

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
  /** DIKW 第二层成果形态（缺省视为 "chart"） */
  output_form?: StatisticOutputForm;
  /** 真源生成方式（指标库实时派生 / 公开年报与名录核验） */
  provenance_tier?: StatisticProvenanceTier;
  /** 带筛选条件精准回溯第一层指标簇工作台的入口 */
  workbench_drill?: StatisticWorkbenchDrill[];
  /** 非图表类成果的结构化渲染载荷 */
  artifact_payload?: StatisticArtifactPayload;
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
  output_form?: StatisticOutputForm;
  provenance_tier?: StatisticProvenanceTier;
  topic_tags: string[];
  v3_seqs: string[];
  entity_refs: Statistic["entity_refs"];
  summary_kpi: StatisticSummaryKpi;
  source_org: string;
  has_forecast: boolean;
  has_methodology_break: boolean;
  /** 可选轻量版本清单（按发布时间倒序），供成果库目录页直接切换历史版本 */
  versions?: StatisticVersionEntry[];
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
  is_retired_archive?: boolean;
  related: StatisticListItem[];
  cited_by_reports?: StatisticCitedByReport[];
};

export type StatisticListQuery = {
  q?: string;
  topic?: string;
  v3_seq?: string;
  form?: StatisticOutputForm;
  cluster?: string;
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

/**
 * 全站无千分位逗号数值格式化（严守部委公报体与 tabular-nums 规范）。
 */
export function formatStatNumber(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const wantsTwoDecimals =
    unit.includes("%") || unit.includes("百分点") || unit.includes("亿") || unit.includes("百万");
  if (!wantsTwoDecimals && Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(2);
}

/**
 * 将统计期间工程码转换为中文自然公报期间文案（杜绝前端裸露 2026-YTD-10 / 2026Q1-Q3 / 2026-10）。
 */
export function formatStatPeriodLabel(period: string): string {
  const raw = period.trim();
  const ytdMatch = /^(\d{4})-YTD-(\d{2})$/i.exec(raw);
  if (ytdMatch) {
    const year = ytdMatch[1]!;
    const month = Number(ytdMatch[2]!);
    return `${year} 年 1–${month} 月`;
  }
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (monthMatch) {
    const year = monthMatch[1]!;
    const month = Number(monthMatch[2]!);
    return `${year} 年 ${month} 月`;
  }
  const qRangeMatch = /^(\d{4})Q1-Q3$/i.exec(raw);
  if (qRangeMatch) {
    return `${qRangeMatch[1]} 年前三季度`;
  }
  const qMatch = /^(\d{4})Q([1-4])$/i.exec(raw);
  if (qMatch) {
    const qNames: Record<string, string> = { "1": "一", "2": "二", "3": "三", "4": "四" };
    return `${qMatch[1]} 年${qNames[qMatch[2]!] ?? qMatch[2]}季度`;
  }
  if (/^\d{4}$/.test(raw)) {
    return `${raw} 年`;
  }
  return raw;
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
    output_form: stat.output_form ?? "chart",
    provenance_tier: stat.provenance_tier ?? "verified_filing",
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

export type TradeStatisticAdapterRevision = "r1" | "r2" | "r3" | "r4";

export const LEGACY_TRADE_STATISTIC_ADAPTER_REVISION: TradeStatisticAdapterRevision = "r1";
export const LATEST_TRADE_STATISTIC_ADAPTER_REVISION: TradeStatisticAdapterRevision = "r4";

export type ParsedTradeStatisticVersion = {
  period: string | null;
  releaseToken: string;
  revision: TradeStatisticAdapterRevision;
};

/**
 * 格式化海关适配统计版本号：
 * - r1（历史不可变版，与 main@41c327e / 4010198a 完全一致）：`<period>.<releaseId前8位>`
 * - r2（4010198a 修订中文正文双序列版）：`<period>.<releaseId前8位>.r2`
 * - r3（四序列公报体与成果库元数据长标题版）：`<period>.<releaseId前8位>.r3`
 * - r4（精简短标题与去冗余副标题最新版）：`<period>.<releaseId前8位>.r4`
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
 * 解析海关适配统计版本参数（支持 r1 无后缀历史版、r2/r3 历史版及 r4 最新版 `<period>.<releaseToken>.r4`）。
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
      (candidateRev === "r2" || candidateRev === "r3" || candidateRev === "r4") &&
      parseTradePeriod(candidatePeriod) &&
      /^[0-9a-zA-Z_-]{8,}$/.test(candidateRelease)
    ) {
      return { period: candidatePeriod, releaseToken: candidateRelease, revision: candidateRev };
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
  /** 实际发布时间戳（ISO 8601，来自 trade_release.created_at / trade_period_snapshot.created_at）；作用于 r2/r3，不影响 r1 历史快照不可变性 */
  publishedAt?: string | null;
  /** 可选修订版本号覆盖（默认使用 LATEST_TRADE_STATISTIC_ADAPTER_REVISION） */
  revision?: TradeStatisticAdapterRevision;
};

export function resolveTradePublishedAt(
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

export const resolveTradeR2PublishedAt = resolveTradePublishedAt;

export type TradeBalanceSummary = {
  label: "贸易顺差" | "贸易逆差" | "贸易平衡";
  shortLabel: "顺差" | "逆差" | "基本平衡";
  absYi: string;
  clause: string;
};

/**
 * 统一格式化贸易顺逆差公报体文案，杜绝出现“贸易顺差 -X.XX 亿美元”或“基本平衡 0.00 亿美元”。
 */
export function formatTradeBalanceSummary(balanceUsd: number): TradeBalanceSummary {
  const safeUsd = Number.isFinite(balanceUsd) ? balanceUsd : 0;
  const absYi = (Math.abs(safeUsd) / 1e8).toFixed(2);
  if (safeUsd === 0 || absYi === "0.00") {
    return {
      label: "贸易平衡",
      shortLabel: "基本平衡",
      absYi: "0.00",
      clause: "进出口基本平衡",
    };
  }
  if (safeUsd > 0) {
    return {
      label: "贸易顺差",
      shortLabel: "顺差",
      absYi,
      clause: `贸易顺差 ${absYi} 亿美元`,
    };
  }
  return {
    label: "贸易逆差",
    shortLabel: "逆差",
    absYi,
    clause: `贸易逆差 ${absYi} 亿美元`,
  };
}

function formatYoyBulletinClause(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  const absStr = Math.abs(rounded).toFixed(2);
  if (absStr === "0.00") {
    return "与上年同期基本持平（0.00%）";
  }
  return rounded > 0 ? `同比增长 ${absStr}%` : `同比下降 ${absStr}%`;
}

function formatExportYoyYearClause(year: number, ratePct: number, withPrefix = false): string {
  const rounded = Math.round(ratePct * 100) / 100;
  const absStr = Math.abs(rounded).toFixed(2);
  if (absStr === "0.00") {
    return `${year} 年与上年基本持平（0.00%）`;
  }
  const dir = rounded > 0 ? (withPrefix ? "同比增长" : "增长") : (withPrefix ? "同比下降" : "下降");
  return `${year} 年${dir} ${absStr}%`;
}

/**
 * 将已发布海关贸易快照零拷贝适配为标准单项统计对象，供 /statistics、品类页与报告直接引用。
 * - 默认输出最新修订版（r4）：四序列（总额/出口/进口/差额）、精简短标题、空副标题、版本号（.r4）及真实 SHA-256 哈希；
 * - 显式指定 revision="r3" 时逐字节复现 main@62cb3a1 四序列公报体长标题与副标题版；
 * - 显式指定 revision="r2" 时逐字节复现 4010198a 的双序列中文修订版与真实 SHA-256 哈希；
 * - 显式指定 revision="r1" 时逐字节复现 4010198a / main@41c327e 原始正文、原发布时间、原版本号与原强 ETag（trd-annual-<releaseId>）。
 */
export function adaptTradeSnapshotToStatistics(
  snap: TradeOverviewPublished,
  revision: TradeStatisticAdapterRevision = LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
  options?: AdaptTradeSnapshotOptions,
): Statistic[] {
  const pubVersion = formatTradeStatisticVersion(snap.period, snap.releaseId, revision);
  const results: Statistic[] = [];

  if (snap.annualTrend.length > 0) {
    const periods = snap.annualTrend.map((p) => p.period);
    const statuses: ObsStatus[] = snap.annualTrend.map((p) => (p.isPartial ? "P" : "A"));

    if (revision === "r1" || revision === "r2") {
      const isLegacyR1 = revision === LEGACY_TRADE_STATISTIC_ADAPTER_REVISION;
      const legacyDraft: Omit<Statistic, "content_hash"> = {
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
        : computeStatisticContentHash(legacyDraft);

      results.push({
        statistic_id: legacyDraft.statistic_id,
        slug: legacyDraft.slug,
        version: legacyDraft.version,
        content_hash,
        published_at: legacyDraft.published_at,
        indicator_refs: legacyDraft.indicator_refs,
        entity_refs: legacyDraft.entity_refs,
        topic_tags: legacyDraft.topic_tags,
        title: legacyDraft.title,
        subtitle: legacyDraft.subtitle,
        insight: legacyDraft.insight,
        summary_kpi: legacyDraft.summary_kpi,
        template_type: legacyDraft.template_type,
        dimensions: legacyDraft.dimensions,
        dataset: legacyDraft.dataset,
        visualization: legacyDraft.visualization,
        methodology: legacyDraft.methodology,
        sources: legacyDraft.sources,
        coverage: legacyDraft.coverage,
        related_statistic_ids: legacyDraft.related_statistic_ids,
      });
      return results;
    }

    // revision === "r3" | "r4": 四序列公报版（r3 逐字节保留长标题与副标题，r4 使用精简短标题与空副标题）
    const isLegacyR3 = revision === "r3";
    const fullYears = snap.annualTrend.filter((p) => !p.isPartial);
    const hasFullYear = fullYears.length > 0;
    const latestFullYear = hasFullYear ? fullYears[fullYears.length - 1]! : null;
    const latestPoint = latestFullYear ?? snap.annualTrend[snap.annualTrend.length - 1]!;
    const latestPartial = snap.annualTrend.find((p) => p.isPartial) ?? null;

    const r3Insight = (() => {
      if (!hasFullYear) {
        const bal = formatTradeBalanceSummary(latestPoint.balanceUsd);
        const yoyClause =
          latestPoint.totalYoyPct !== null
            ? `（${formatYoyBulletinClause(latestPoint.totalYoyPct)}）`
            : "";
        return `${formatStatPeriodLabel(latestPoint.period)}，我国医疗器械进出口总额 ${(latestPoint.totalUsd / 1e8).toFixed(2)} 亿美元${yoyClause}，其中出口 ${(latestPoint.exportUsd / 1e8).toFixed(2)} 亿美元、进口 ${(latestPoint.importUsd / 1e8).toFixed(2)} 亿美元，${bal.clause}。`;
      }

      const firstFull = fullYears[0]!;
      const latestFull = latestFullYear!;
      const parts: string[] = [];
      const fullBal = formatTradeBalanceSummary(latestFull.balanceUsd);
      if (firstFull.year !== latestFull.year) {
        parts.push(
          `${latestFull.year} 年，我国医疗器械进出口总额 ${(latestFull.totalUsd / 1e8).toFixed(2)} 亿美元（${firstFull.year} 年为 ${(firstFull.totalUsd / 1e8).toFixed(2)} 亿美元），其中出口 ${(latestFull.exportUsd / 1e8).toFixed(2)} 亿美元、进口 ${(latestFull.importUsd / 1e8).toFixed(2)} 亿美元，${fullBal.clause}`,
        );
      } else {
        parts.push(
          `${latestFull.year} 年，我国医疗器械进出口总额 ${(latestFull.totalUsd / 1e8).toFixed(2)} 亿美元，其中出口 ${(latestFull.exportUsd / 1e8).toFixed(2)} 亿美元、进口 ${(latestFull.importUsd / 1e8).toFixed(2)} 亿美元，${fullBal.clause}`,
        );
      }
      if (latestPartial) {
        const yoyClause =
          latestPartial.totalYoyPct !== null
            ? `，${formatYoyBulletinClause(latestPartial.totalYoyPct)}`
            : "";
        const partialBal = formatTradeBalanceSummary(latestPartial.balanceUsd);
        const partialBalPhrase =
          partialBal.label === "贸易平衡"
            ? partialBal.clause
            : `${partialBal.shortLabel} ${partialBal.absYi} 亿美元`;
        parts.push(
          `${formatStatPeriodLabel(latestPartial.period)}累计进出口 ${(latestPartial.totalUsd / 1e8).toFixed(2)} 亿美元${yoyClause}，${partialBalPhrase}`,
        );
      }
      return `${parts.join("；")}。`;
    })();

    const kpiBalance = formatTradeBalanceSummary(latestPoint.balanceUsd);

    const draft: Omit<Statistic, "content_hash"> = {
      statistic_id: "STAT-TRD-OVERALL-ANNUAL",
      slug: "china-medtech-customs-annual-scale",
      version: pubVersion,
      published_at: resolveTradePublishedAt(snap, options),
      indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-002"] },
      entity_refs: { regions: ["CN"] },
      topic_tags: ["overview", "trade"],
      title: isLegacyR3 ? "中国医疗器械年度进出口总额与贸易差额走势" : "医疗器械年度进出口额与贸易差额",
      subtitle: isLegacyR3 ? "164 项 8 位医疗器械海关税号汇总 · 单位：亿美元" : "",
      insight: r3Insight,
      summary_kpi: {
        headline_value: (latestPoint.totalUsd / 1e8).toFixed(2),
        unit: "亿美元",
        period: hasFullYear ? `${latestFullYear!.year} 年全年` : formatStatPeriodLabel(latestPoint.period),
        delta_label: kpiBalance.clause,
        sparkline: (hasFullYear ? fullYears : snap.annualTrend).map(
          (p) => Math.round((p.totalUsd / 1e8) * 100) / 100,
        ),
      },
      template_type: "time_series",
      output_form: "chart",
      provenance_tier: "live_derived",
      workbench_drill: [
        {
          label: "查询进出口明细数据",
          href: "/trade",
          cluster_label: "六、进出口贸易",
        },
      ],
      dimensions: [],
      dataset: {
        periods,
        period_label: "统计期",
        series: [
          {
            key: "total_usd_100m",
            label: "进出口总额",
            unit: "亿美元",
            drill_href: "/trade",
            values: snap.annualTrend.map((p) => Math.round((p.totalUsd / 1e8) * 100) / 100),
            status: statuses,
          },
          {
            key: "export_usd_100m",
            label: "出口额",
            unit: "亿美元",
            drill_href: "/trade",
            values: snap.annualTrend.map((p) => Math.round((p.exportUsd / 1e8) * 100) / 100),
            status: statuses,
          },
          {
            key: "import_usd_100m",
            label: "进口额",
            unit: "亿美元",
            drill_href: "/trade",
            values: snap.annualTrend.map((p) => Math.round((p.importUsd / 1e8) * 100) / 100),
            status: statuses,
          },
          {
            key: "balance_usd_100m",
            label: "贸易差额",
            unit: "亿美元",
            drill_href: "/trade",
            values: snap.annualTrend.map((p) => Math.round((p.balanceUsd / 1e8) * 100) / 100),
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
            label: "贸易金额",
            title_override: isLegacyR3 ? "中国医疗器械年度进出口总额与贸易差额走势" : "医疗器械年度进出口额与贸易差额",
            subtitle_override: isLegacyR3 ? "164 项 8 位医疗器械海关税号汇总 · 单位：亿美元" : "",
            unit: "亿美元",
          },
          {
            key: "yoy_growth",
            label: "同比增速",
            title_override: isLegacyR3 ? "中国医疗器械年度进出口同比增速" : "医疗器械年度进出口同比增速",
            subtitle_override: isLegacyR3 ? "以相邻完整年度为比较基期 · 单位：%" : "",
            unit: "%",
          },
        ],
      },
      methodology: {
        definition: "按 164 项 8 位医疗器械海关税号汇总进出口美元总额。",
        methodology_breaks: [
          {
            effective_period: "2023",
            short_label: "2023 年增设手术机器人税号",
            explanation: "2023 版税则新增 90189080（内窥镜辅助手术设备），2022 年适用税号为 163 项，2023 年起为 164 项。",
            comparability: "expanded_scope",
          },
        ],
        prohibited_inferences: [
          "海关报关进出口金额按货物跨境清关统计，不宜直接等同于国内终端市场销售额或上市企业境外合并营业收入。",
          "部分 8 位税号含通用零部件，不宜在无注册证或型号佐证时直接等同于单一品牌市场占有率。",
        ],
      },
      sources: [
        {
          organization: "中华人民共和国海关总署",
          document_title: "中国海关统计数据在线查询平台（164 项 8 位医疗器械海关税号）",
          page_or_section: `数据截至 ${formatStatPeriodLabel(snap.period)}`,
          source_url: "http://stats.customs.gov.cn/",
        },
      ],
      coverage: {
        time_span: `${formatStatPeriodLabel(periods[0] ?? "")}至 ${formatStatPeriodLabel(periods[periods.length - 1] ?? "")}`,
        geographic_scope: "中国大陆关境",
        sample_scope: `覆盖 ${snap.coverage.coveredHs8Count} 项 8 位医疗器械海关税号`,
      },
      related_statistic_ids: [
        "STAT-TRD-MONTHLY-BRIEFING",
        "STAT-TRD-PARTNER-CR3",
        "STAT-TRD-MRI-HS8",
        "STAT-GROWTH-MEDTECH-YOY",
      ],
    };

    results.push({
      ...draft,
      content_hash: computeStatisticContentHash(draft),
    });
  }

  return results;
}

/**
 * 由最新单月海关快照自动派生单一指标簇月度运行监测简报（STAT-TRD-MONTHLY-BRIEFING）。
 */
export function adaptTradeMonthlyBriefing(
  snap: TradeOverviewPublished,
  options?: AdaptTradeSnapshotOptions,
  revision: TradeStatisticAdapterRevision = options?.revision ?? LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
): Statistic {
  const periodLabel = formatStatPeriodLabel(snap.period);
  const totalYi = (snap.totals.totalUsd / 1e8).toFixed(2);
  const exportYi = (snap.totals.exportUsd / 1e8).toFixed(2);
  const importYi = (snap.totals.importUsd / 1e8).toFixed(2);
  const balanceSummary = formatTradeBalanceSummary(snap.totals.balanceUsd);
  const totalYoyText =
    snap.totals.totalYoyPct !== null
      ? formatYoyBulletinClause(snap.totals.totalYoyPct)
      : "同期数据待补齐";
  const exportYoyText =
    snap.totals.exportYoyPct !== null
      ? formatYoyBulletinClause(snap.totals.exportYoyPct)
      : undefined;
  const importYoyText =
    snap.totals.importYoyPct !== null
      ? formatYoyBulletinClause(snap.totals.importYoyPct)
      : undefined;

  const sortedCats = [...snap.categories].sort(
    (a, b) => b.importUsd + b.exportUsd - (a.importUsd + a.exportUsd),
  );
  const topCat = sortedCats[0];
  const secondCat = sortedCats[1];
  const topPartner = snap.partners[0];
  const latestYtd = snap.annualTrend.find((p) => p.isPartial);
  const ytdBalanceSummary = latestYtd ? formatTradeBalanceSummary(latestYtd.balanceUsd) : null;
  const ytdBalanceClause = ytdBalanceSummary
    ? ytdBalanceSummary.label === "贸易平衡"
      ? "累计进出口基本平衡"
      : `累计${ytdBalanceSummary.clause}`
    : "";

  const topCatPhrase = topCat
    ? `第一大品类为${topCat.category}，双边合计 ${((topCat.importUsd + topCat.exportUsd) / 1e8).toFixed(2)} 亿美元`
    : "品类结构分布平稳";

  const insight = `${periodLabel}，我国医疗器械海关进出口总额 ${totalYi} 亿美元（${totalYoyText}），其中出口 ${exportYi} 亿美元、进口 ${importYi} 亿美元，${balanceSummary.clause}；${topCatPhrase}。`;

  const isLegacyR3 = revision === "r3";
  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-TRD-MONTHLY-BRIEFING",
    slug: "china-medtech-customs-monthly-briefing",
    version: formatTradeStatisticVersion(snap.period, snap.releaseId, revision),
    published_at: resolveTradePublishedAt(snap, options),
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-002", "TRD-005"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["overview", "trade"],
    title: isLegacyR3 ? `${periodLabel}中国医疗器械海关进出口运行监测简报` : `${periodLabel}医疗器械进出口简报`,
    subtitle: isLegacyR3 ? "164 项 8 位医疗器械海关税号月度统计汇总" : "",
    insight,
    summary_kpi: {
      headline_value: totalYi,
      unit: "亿美元",
      period: periodLabel,
      delta_label: totalYoyText,
    },
    template_type: "grouped_comparison",
    output_form: "briefing",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: `查看 ${periodLabel}进出口明细`,
        href: `/trade?period=${encodeURIComponent(snap.period)}`,
        cluster_label: "六、进出口贸易",
      },
    ],
    dimensions: [],
    dataset: {
      periods: sortedCats.slice(0, 8).map((c) => c.category),
      period_label: "海关品类",
      series: [
        {
          key: "export_usd_100m",
          label: "出口额",
          unit: "亿美元",
          drill_href: `/trade?period=${encodeURIComponent(snap.period)}`,
          values: sortedCats.slice(0, 8).map((c) => Math.round((c.exportUsd / 1e8) * 100) / 100),
        },
        {
          key: "import_usd_100m",
          label: "进口额",
          unit: "亿美元",
          drill_href: `/trade?period=${encodeURIComponent(snap.period)}`,
          values: sortedCats.slice(0, 8).map((c) => Math.round((c.importUsd / 1e8) * 100) / 100),
        },
      ],
    },
    visualization: {
      default_chart_type: "grouped_bar",
      allowed_chart_types: ["grouped_bar", "horizontal_bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    artifact_payload: {
      kind: "briefing",
      scope: "single_cluster",
      period_label: periodLabel,
      summary_metrics: [
        { label: "进出口总额", value: totalYi, unit: "亿美元", note: totalYoyText },
        {
          label: "出口额",
          value: exportYi,
          unit: "亿美元",
          note: exportYoyText,
        },
        {
          label: "进口额",
          value: importYi,
          unit: "亿美元",
          note: importYoyText,
        },
        { label: balanceSummary.label, value: balanceSummary.absYi, unit: "亿美元" },
      ],
      sections: [
        {
          heading: "一、进出口总体情况",
          paragraphs: [
            `${periodLabel}，我国医疗器械货物贸易进出口总额 ${totalYi} 亿美元（${totalYoyText}），其中出口 ${exportYi} 亿美元、进口 ${importYi} 亿美元，${balanceSummary.clause}。`,
            ...(latestYtd
              ? [
                  `从年内累计看，${formatStatPeriodLabel(latestYtd.period)}累计进出口 ${(latestYtd.totalUsd / 1e8).toFixed(2)} 亿美元（出口 ${(latestYtd.exportUsd / 1e8).toFixed(2)} 亿美元、进口 ${(latestYtd.importUsd / 1e8).toFixed(2)} 亿美元），${ytdBalanceClause}。`,
                ]
              : []),
          ],
        },
        {
          heading: "二、主要品类与贸易伙伴分布",
          paragraphs: [
            topCat
              ? `按 11 大海关品类统计，${topCat.category}当期双边贸易额 ${((topCat.importUsd + topCat.exportUsd) / 1e8).toFixed(2)} 亿美元居首位（其中进口 ${(topCat.importUsd / 1e8).toFixed(2)} 亿美元、出口 ${(topCat.exportUsd / 1e8).toFixed(2)} 亿美元）${secondCat ? `；${secondCat.category}以 ${((secondCat.importUsd + secondCat.exportUsd) / 1e8).toFixed(2)} 亿美元位居次席` : ""}。`
              : "各海关品类明细请查询进出口贸易明细数据。",
            topPartner
              ? `伙伴分布方面，${topPartner.partnerName}位居首位贸易伙伴（占同期进口 ${(topPartner.importSharePct ?? 0).toFixed(1)}%、出口 ${(topPartner.exportSharePct ?? 0).toFixed(1)}%）；全行业进口前三大伙伴集中度为 ${(snap.concentration.import.cr3 ?? 0).toFixed(1)}%，出口前三大伙伴集中度为 ${(snap.concentration.export.cr3 ?? 0).toFixed(1)}%。`
              : `全行业进口前三大伙伴集中度为 ${(snap.concentration.import.cr3 ?? 0).toFixed(1)}%，出口前三大伙伴集中度为 ${(snap.concentration.export.cr3 ?? 0).toFixed(1)}%。`,
          ],
        },
      ],
      linked_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-PARTNER-CR3", "STAT-TRD-MRI-HS8"],
    },
    methodology: {
      definition: "依据海关总署月度公开统计数据汇总整理，覆盖 164 项 8 位医疗器械海关税号。",
      methodology_breaks: [],
      prohibited_inferences: [
        "单月报关数据易受节假日及大宗设备交付周期扰动，趋势判断应结合年内累计与完整年度序列综合评估。",
        "海关跨境货物统计口径不宜直接等同于企业合并口径境外营业收入。",
      ],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关统计数据在线查询平台月度数据",
        page_or_section: periodLabel,
        source_url: "http://stats.customs.gov.cn/",
      },
    ],
    coverage: {
      time_span: periodLabel,
      geographic_scope: "中国大陆关境",
      sample_scope: "覆盖 164 项 8 位医疗器械海关税号",
    },
    related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-PARTNER-CR3", "STAT-GROWTH-MEDTECH-YOY"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

/**
 * 由累计期海关快照自动派生 11 大官方品类进口伙伴集中度（CR3）排名（STAT-TRD-PARTNER-CR3）。
 */
export function adaptTradeCategoryCr3Statistic(
  snap: TradeOverviewPublished,
  options?: AdaptTradeSnapshotOptions,
  revision: TradeStatisticAdapterRevision = options?.revision ?? LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
): Statistic {
  const periodLabel = formatStatPeriodLabel(snap.period);
  const ranked = [...snap.categories]
    .filter((c) => c.importConcentration && Number.isFinite(c.importConcentration.cr3))
    .sort((a, b) => (b.importConcentration?.cr3 ?? 0) - (a.importConcentration?.cr3 ?? 0));

  const highBaseRanked = ranked.filter((c) => c.importUsd >= 1e7); // >= 0.1 亿美元常规体量
  const lowBaseHighCr3 = ranked.filter((c) => c.importUsd < 1e7 && (c.importConcentration?.cr3 ?? 0) >= 70);
  const topRegular = highBaseRanked[0] ?? ranked[0];
  const ivdCat = ranked.find((c) => c.category === "IVD");

  const insightParts: string[] = [];
  if (topRegular) {
    insightParts.push(
      `${periodLabel}，在具备一定进口体量的海关品类中，${topRegular.category}进口前三大伙伴集中度最高（${(topRegular.importConcentration?.cr3 ?? 0).toFixed(2)}%，同期进口 ${(topRegular.importUsd / 1e8).toFixed(2)} 亿美元）`,
    );
  }
  if (ivdCat) {
    insightParts.push(
      `第一大进口品类 IVD 同期进口 ${(ivdCat.importUsd / 1e8).toFixed(2)} 亿美元，进口前三大伙伴集中度为 ${(ivdCat.importConcentration?.cr3 ?? 0).toFixed(2)}%`,
    );
  }
  if (lowBaseHighCr3.length > 0) {
    const names = lowBaseHighCr3
      .map(
        (c) =>
          `${c.category}（${(c.importConcentration?.cr3 ?? 0).toFixed(2)}%，进口 ${(c.importUsd / 1e8).toFixed(2)} 亿美元）`,
      )
      .join("、");
    insightParts.push(`另需注意 ${names} 因进口基数较小，集中度数值偏高，不宜直接按常规大类同比解读`);
  }

  const isLegacyR3 = revision === "r3";
  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-TRD-PARTNER-CR3",
    slug: "medtech-key-categories-import-partner-cr3",
    version: formatTradeStatisticVersion(snap.period, snap.releaseId, revision),
    published_at: resolveTradePublishedAt(snap, options),
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-005"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["trade", "supply_chain"],
    title: isLegacyR3 ? "中国医疗器械 11 大海关品类进口伙伴集中度（CR3）排名" : "十一大海关品类进口来源集中度排名",
    subtitle: isLegacyR3 ? `${periodLabel} · 官方 11 大医疗器械海关品类 · 单位：%` : "",
    insight: `${insightParts.join("；")}。`,
    summary_kpi: {
      headline_value: (topRegular?.importConcentration?.cr3 ?? 0).toFixed(2),
      unit: "%",
      period: `${periodLabel}（${topRegular?.category ?? "常规品类最高"}）`,
      delta_label: `全行业进口 CR3 为 ${(snap.concentration.import.cr3 ?? 0).toFixed(2)}%`,
    },
    template_type: "entity_ranking",
    output_form: "chart",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看各品类贸易伙伴明细",
        href: `/trade?period=${encodeURIComponent(snap.period)}`,
        cluster_label: "六、进出口贸易",
      },
    ],
    dimensions: [],
    dataset: {
      periods: ranked.map((c) => c.category),
      period_label: "海关品类",
      denominators: {
        label: "同期进口额",
        unit: "亿美元",
        values: ranked.map((c) => Math.round((c.importUsd / 1e8) * 100) / 100),
      },
      series: [
        {
          key: "import_cr3_pct",
          label: "前三大进口伙伴占比（CR3）",
          unit: "%",
          drill_href: `/trade?period=${encodeURIComponent(snap.period)}`,
          values: ranked.map((c) => Math.round((c.importConcentration?.cr3 ?? 0) * 100) / 100),
        },
      ],
    },
    visualization: {
      default_chart_type: "horizontal_bar",
      allowed_chart_types: ["horizontal_bar", "bar"],
      zero_baseline: true,
      default_sort: "desc",
      default_show_labels: true,
      reference_lines: [{ value: 70, label: "70% 高集中度参考线", tone: "warning" }],
    },
    methodology: {
      definition: "按 11 大官方医疗器械海关品类汇总进口额，计算前三大贸易伙伴合计占比。",
      formula: "CR3 = 前三大贸易伙伴进口额之和 ÷ 该品类进口总额 × 100%",
      methodology_breaks: [],
      prohibited_inferences: [
        "海关原产国集中度反映跨境产地分布，不等同于外资厂商在华本土化供应占比。",
        "进口额低于 0.1 亿美元的小基数品类波动较大，建议结合同期进口额综合判断。",
      ],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关统计数据在线查询平台（11 大品类贸易伙伴）",
        page_or_section: periodLabel,
        source_url: "http://stats.customs.gov.cn/",
      },
    ],
    coverage: {
      time_span: periodLabel,
      geographic_scope: "中国大陆关境",
      sample_scope: `官方 ${ranked.length} 大医疗器械海关品类（164 项 8 位税号）`,
    },
    related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-MONTHLY-BRIEFING", "STAT-TRD-MRI-HS8"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

export type TradeMriHs8PeriodRow = {
  period: string;
  completeUsd: number;
  partsUsd: number;
  isPartial?: boolean;
};

/**
 * 由海关实采数据库 90181310（成套装置）与 90181390（零件）逐年记录自动派生（STAT-TRD-MRI-HS8）。
 */
export function adaptTradeMriHs8Statistic(
  rows: readonly TradeMriHs8PeriodRow[],
  publishedAt = "2026-12-12T20:00:00Z",
  version = "2026.12.3",
): Statistic {
  const resolvedVersion = typeof version === "string" && version.trim().length > 0 ? version.trim() : "2026.12.3";
  const isLegacyR3 = parseTradeStatisticVersion(resolvedVersion)?.revision === "r3";
  const periods = rows.map((r) => r.period);
  const completeM = rows.map((r) => Math.round((r.completeUsd / 1e6) * 100) / 100);
  const partsM = rows.map((r) => Math.round((r.partsUsd / 1e6) * 100) / 100);
  const statuses: ObsStatus[] = rows.map((r) => (r.isPartial ? "P" : "A"));

  const fullRows = rows.filter((r) => !r.isPartial);
  const hasFullRows = fullRows.length > 0;
  const latestFull = hasFullRows ? fullRows[fullRows.length - 1]! : rows[rows.length - 1]!;
  const latestFullTotalM = ((latestFull.completeUsd + latestFull.partsUsd) / 1e6).toFixed(2);
  const latestFullPartsShare =
    latestFull.completeUsd + latestFull.partsUsd > 0
      ? ((latestFull.partsUsd / (latestFull.completeUsd + latestFull.partsUsd)) * 100).toFixed(2)
      : "0.00";
  const latestPartial = rows.find((r) => r.isPartial);
  const row2024 = rows.find((r) => r.period === "2024");
  const row2022 = rows.find((r) => r.period === "2022");

  const insightParts = [
    row2022 && row2024
      ? `据海关统计，2022 至 2023 年成套核磁共振装置（90181310）进口额高于专用零件（90181390）；自 2024 年起结构发生反转，当年零件进口额（${(row2024.partsUsd / 1e6).toFixed(2)} 百万美元）首次超过成套装置（${(row2024.completeUsd / 1e6).toFixed(2)} 百万美元）`
      : "据海关统计，磁共振核心专用零件进口占比持续高于整机",
    `${formatStatPeriodLabel(latestFull.period)}成套装置与零件合计进口 ${latestFullTotalM} 百万美元，其中零件占比升至 ${latestFullPartsShare}%`,
  ];
  if (latestPartial && latestPartial !== latestFull) {
    insightParts.push(
      `${formatStatPeriodLabel(latestPartial.period)}成套装置进口 ${(latestPartial.completeUsd / 1e6).toFixed(2)} 百万美元、零件进口 ${(latestPartial.partsUsd / 1e6).toFixed(2)} 百万美元`,
    );
  }

  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-TRD-MRI-HS8",
    slug: "china-mri-system-and-parts-imports",
    version: resolvedVersion,
    published_at: publishedAt,
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-004"] },
    entity_refs: { product_categories: ["mri"], hs_codes: ["90181310", "90181390"] },
    topic_tags: ["trade", "imaging", "supply_chain"],
    title: isLegacyR3 ? "中国磁共振成像装置整机与零件年度进口金额对比" : "磁共振装置整机与零件年度进口对比",
    subtitle: isLegacyR3 ? "8 位海关税号 90181310（成套装置）与 90181390（专用零件） · 单位：百万美元" : "",
    insight: `${insightParts.join("；")}。`,
    summary_kpi: {
      headline_value: latestFullTotalM,
      unit: "百万美元",
      period: hasFullRows ? `${latestFull.period} 年全年合计` : `${formatStatPeriodLabel(latestFull.period)}合计`,
      delta_label: `专用零件占合计 ${latestFullPartsShare}%`,
      sparkline: (hasFullRows ? fullRows : rows).map((r) => Math.round(((r.completeUsd + r.partsUsd) / 1e6) * 100) / 100),
    },
    template_type: "grouped_comparison",
    output_form: "chart",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看 901813 磁共振税号明细",
        href: "/trade?q=901813",
        cluster_label: "六、进出口贸易",
      },
    ],
    dimensions: [
      { key: "hs8", label: "8 位税号", values: ["90181310 成套装置", "90181390 零件"], filterable: true },
    ],
    dataset: {
      periods,
      period_label: "统计期",
      series: [
        {
          key: "hs_90181310_import",
          label: "90181310 成套核磁共振成像装置",
          unit: "百万美元",
          dims: { hs8: "90181310 成套装置" },
          drill_href: "/trade?q=90181310",
          values: completeM,
          status: statuses,
        },
        {
          key: "hs_90181390_import",
          label: "90181390 核磁共振成像装置零件",
          unit: "百万美元",
          dims: { hs8: "90181390 零件" },
          drill_href: "/trade?q=90181390",
          values: partsM,
          status: statuses,
        },
      ],
    },
    visualization: {
      default_chart_type: "grouped_bar",
      allowed_chart_types: ["grouped_bar", "stacked_bar", "stacked_bar_100", "line"],
      zero_baseline: true,
      default_show_labels: true,
      metric_modes: [
        {
          key: "absolute",
          label: "进口金额（百万美元）",
          title_override: isLegacyR3 ? "中国磁共振成像装置整机与零件年度进口金额对比" : "磁共振装置整机与零件年度进口对比",
          subtitle_override: isLegacyR3 ? "8 位海关税号 90181310 与 90181390 · 单位：百万美元" : "",
          unit: "百万美元",
        },
        {
          key: "share_pct",
          label: "整机/零件占比",
          title_override: isLegacyR3 ? "中国磁共振成像装置整机与零件进口构成占比" : "磁共振装置整机与零件进口构成占比",
          subtitle_override: isLegacyR3 ? "同统计期整机与零件进口额之和 = 100% · 单位：%" : "",
          unit: "%",
        },
      ],
    },
    methodology: {
      definition: "汇总 8 位海关税号 90181310（成套装置）与 90181390（专用零件）年度及年内累计进口额。",
      methodology_breaks: [],
      prohibited_inferences: [
        "税号 90181310 不区分场强与品牌，场强与型号分析需结合药监注册及招采信息。",
        "年内累计期间非完整年度，不宜与完整年度直接作全年同比。",
      ],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关统计数据在线查询平台（税号 90181310 / 90181390）",
        page_or_section: `${formatStatPeriodLabel(periods[0] ?? "2022")}至 ${formatStatPeriodLabel(periods[periods.length - 1] ?? "2026-YTD-10")}`,
        source_url: "http://stats.customs.gov.cn/",
      },
    ],
    coverage: {
      time_span: `${formatStatPeriodLabel(periods[0] ?? "2022")}至 ${formatStatPeriodLabel(periods[periods.length - 1] ?? "2026-YTD-10")}`,
      geographic_scope: "中国大陆关境",
      sample_scope: "8 位海关税号 90181310 与 90181390 全部一般贸易及加工贸易进口记录",
    },
    related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-PRD-5T-MRI-SPEC", "STAT-ENT-UIH-RD-RATIO"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

/**
 * 由海关年度序列自动派生医疗器械出口额年度同比增速走势（STAT-GROWTH-MEDTECH-YOY）。
 */
export function adaptTradeExportYoyStatistic(
  snap: TradeOverviewPublished,
  options?: AdaptTradeSnapshotOptions,
  revision: TradeStatisticAdapterRevision = options?.revision ?? LATEST_TRADE_STATISTIC_ADAPTER_REVISION,
): Statistic {
  const fullWithYoy = snap.annualTrend.filter((p) => !p.isPartial && p.exportYoyPct !== null);
  const periods = fullWithYoy.map((p) => p.period);
  const values = fullWithYoy.map((p) => Math.round((p.exportYoyPct ?? 0) * 100) / 100);
  const latest = fullWithYoy[fullWithYoy.length - 1];
  const prev = fullWithYoy.length >= 2 ? fullWithYoy[fullWithYoy.length - 2] : undefined;

  const rawLatestVal = latest ? Math.round((latest.exportYoyPct ?? 0) * 100) / 100 : 0;
  const latestVal = Object.is(rawLatestVal, -0) ? 0 : rawLatestVal;
  const latestSigned = `${latestVal > 0 ? "+" : ""}${latestVal.toFixed(2)}`;

  const insight =
    fullWithYoy.length > 0
      ? `我国医疗器械海关出口额 ${fullWithYoy
          .map((p, idx) => formatExportYoyYearClause(p.year, values[idx]!, idx === 0))
          .join("，")}。`
      : "暂无可计算完整年度同比增速的海关医疗器械出口序列。";

  const prevDeltaLabel = (() => {
    if (!prev) return undefined;
    const rawPrev = Math.round((prev.exportYoyPct ?? 0) * 100) / 100;
    const safePrev = Object.is(rawPrev, -0) ? 0 : rawPrev;
    if (Math.abs(safePrev).toFixed(2) === "0.00") {
      return `${prev.year} 年基本持平（0.00%）`;
    }
    return safePrev > 0
      ? `${prev.year} 年增长 ${safePrev.toFixed(2)}%`
      : `${prev.year} 年下降 ${Math.abs(safePrev).toFixed(2)}%`;
  })();

  const isLegacyR3 = revision === "r3";
  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-GROWTH-MEDTECH-YOY",
    slug: "china-medtech-export-and-domestic-reg-growth-rate",
    version: formatTradeStatisticVersion(snap.period, snap.releaseId, revision),
    published_at: resolveTradePublishedAt(snap, options),
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["overview", "trade"],
    title: isLegacyR3 ? "中国医疗器械海关出口额年度同比增速走势" : "医疗器械海关出口额年度同比增速",
    subtitle: isLegacyR3 ? "完整年度同口径医疗器械海关出口额同比增速 · 单位：%" : "",
    insight,
    summary_kpi: {
      headline_value: latestSigned,
      unit: "%",
      period: `${latest?.year ?? 2025} 年年度出口增速`,
      delta_label: prevDeltaLabel,
    },
    template_type: "growth_rate",
    output_form: "chart",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看各品类出口增速明细",
        href: "/trade",
        cluster_label: "六、进出口贸易",
      },
    ],
    dimensions: [],
    dataset: {
      periods,
      period_label: "年度",
      series: [
        {
          key: "customs_export_yoy",
          label: "海关医疗器械出口额同比增速",
          unit: "%",
          drill_href: "/trade",
          values,
        },
      ],
    },
    visualization: {
      default_chart_type: "bar",
      allowed_chart_types: ["bar", "line"],
      zero_baseline: true,
      default_show_labels: true,
      reference_lines: [{ value: 0, label: "零增长基准线", tone: "info" }],
    },
    methodology: {
      definition: "按 164 项 8 位医疗器械海关税号汇总完整年度出口额，计算同比增速。",
      formula: "年度出口增速 =（当年出口额 − 上年出口额）÷ 上年出口额 × 100%",
      methodology_breaks: [],
      prohibited_inferences: ["分析出口增速波动时，建议区分高值设备与常规耗材结构观察。"],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关统计数据在线查询平台（医疗器械年度出口）",
        page_or_section: `${periods[0] ?? "2023"}—${periods[periods.length - 1] ?? "2025"} 年`,
        source_url: "http://stats.customs.gov.cn/",
      },
    ],
    coverage: {
      time_span: `${periods[0] ?? "2023"}—${periods[periods.length - 1] ?? "2025"} 年`,
      geographic_scope: "中国大陆关境",
      sample_scope: "164 项 8 位医疗器械海关税号",
    },
    related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-MONTHLY-BRIEFING", "STAT-TRD-PARTNER-CR3"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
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

export type ReportPinnedStatisticRef = {
  statistic_id: string;
  /** 不可变锁定版本号（如 "2026.12.1"）；对实时海关派生统计可使用 "latest" 表示实时联动最新发布快照 */
  version: string;
  /** 正式出版物图序，如 "图 1" */
  figure_no?: string;
  /** 出版物图题（省略时回退至统计标题） */
  caption?: string;
};

export type ReportCitationKind = "platform" | "official" | "corporate" | "industry" | "research";

export const REPORT_CITATION_KIND_LABEL: Record<ReportCitationKind, string> = {
  official: "官方公报与法规",
  corporate: "上市公司年报",
  industry: "行业协会统计",
  research: "市场与机构研报",
  platform: "平台监测数据",
};

export type ReportCitationRef = {
  id: string;
  label: string;
  href: string;
  kind?: ReportCitationKind;
};

export interface ReportTertiaryItemSpec {
  item_no: string;
  title: string;
  paragraphs: string[];
}

export interface ReportSubSectionSpec {
  section_id?: string;
  section_no: string;
  title: string;
  lead?: string;
  paragraphs?: string[];
  items?: ReportTertiaryItemSpec[];
  tail_paragraphs?: string[];
  pinned_statistics?: ReportPinnedStatisticRef[];
}

export type ReportChapterSpec = {
  chapter_no: string;
  title: string;
  judgment: string;
  body: string;
  /** 分段正文（支持文内角标 [1][2] 与文末/章末溯源清单锚定） */
  paragraphs?: string[];
  /** 二级小节与三级子标题结构化章节正文（存在时按多级标题与就近穿插统计图卡渲染） */
  sections?: ReportSubSectionSpec[];
  pinned_statistics: ReportPinnedStatisticRef[];
  source_refs: {
    label: string;
    href: string;
  }[];
  citations?: ReportCitationRef[];
};

export function finalizeReportChapter(
  input: Omit<ReportChapterSpec, "body" | "pinned_statistics"> & {
    body?: string;
    pinned_statistics?: ReportPinnedStatisticRef[];
  },
): ReportChapterSpec {
  if (input.sections && input.sections.length > 0) {
    let paragraphs: string[];
    if (input.paragraphs && input.paragraphs.length > 0) {
      paragraphs = [...input.paragraphs];
    } else {
      const flattened: string[] = [];
      for (const sec of input.sections) {
        const secHeading = `${sec.section_no.trim()}${sec.title.trim()}`.trim();
        if (secHeading) {
          flattened.push(secHeading);
        }
        if (sec.lead && sec.lead.trim()) {
          flattened.push(sec.lead.trim());
        }
        for (const para of sec.paragraphs ?? []) {
          if (para.trim()) {
            flattened.push(para.trim());
          }
        }
        for (const item of sec.items ?? []) {
          const itemPrefix = [item.item_no.trim(), item.title.trim()].filter(Boolean).join(" ");
          const itemParas = item.paragraphs.map((para) => para.trim()).filter(Boolean);
          if (itemParas.length > 0) {
            flattened.push(itemPrefix ? `${itemPrefix}：${itemParas[0]}` : itemParas[0]!);
            for (let i = 1; i < itemParas.length; i += 1) {
              flattened.push(itemParas[i]!);
            }
          } else if (itemPrefix) {
            flattened.push(itemPrefix);
          }
        }
        for (const tailPara of sec.tail_paragraphs ?? []) {
          if (tailPara.trim()) {
            flattened.push(tailPara.trim());
          }
        }
      }
      if (flattened.length < 2 && input.judgment.trim()) {
        flattened.unshift(input.judgment.trim());
      }
      if (flattened.length < 2 && input.title.trim()) {
        flattened.unshift(`${input.chapter_no.trim()} ${input.title.trim()}`.trim());
      }
      paragraphs = flattened;
    }

    const body = paragraphs.join("\n\n");

    const pinnedList: ReportPinnedStatisticRef[] = [];
    const seenPinKeys = new Set<string>();
    const pushUniquePin = (pin: ReportPinnedStatisticRef) => {
      const key = `${pin.statistic_id}@${pin.version}`;
      if (seenPinKeys.has(key)) return;
      seenPinKeys.add(key);
      pinnedList.push(pin);
    };

    if (input.pinned_statistics && input.pinned_statistics.length > 0) {
      for (const pin of input.pinned_statistics) {
        pushUniquePin(pin);
      }
    }
    for (const sec of input.sections) {
      for (const pin of sec.pinned_statistics ?? []) {
        pushUniquePin(pin);
      }
    }

    return {
      ...input,
      paragraphs,
      body,
      pinned_statistics: pinnedList,
    };
  }

  const hasParagraphs = Boolean(input.paragraphs && input.paragraphs.length > 0);
  const body =
    input.body !== undefined
      ? input.body
      : hasParagraphs
        ? input.paragraphs!.join("\n\n")
        : "";

  return {
    ...input,
    body,
    pinned_statistics: input.pinned_statistics ?? [],
  };
}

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
      return record.slug === "ultra-high-field-5t-mri"
        ? "/products/umr-jupiter?section=technology"
        : `/products?q=${encodeURIComponent(record.title)}`;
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
