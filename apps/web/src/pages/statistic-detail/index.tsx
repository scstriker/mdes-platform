import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useQueryState } from "nuqs";
import {
  buildCopyForAiMarkdown,
  describeMethodologyComparability,
  formatStatisticCitation,
  formatStatNumber,
  formatStatPeriodLabel,
  projectStatisticView,
  STATISTIC_OUTPUT_FORM_LABEL,
  STATISTIC_PROVENANCE_LABEL,
  type ChartTypeId,
  type CitationStyle,
  type MetricModeKey,
  type ProjectedStatisticView,
  type Statistic,
  type StatisticOutputForm,
  type StatisticViewState,
} from "@mdes/shared";
import {
  IconAdjustmentsHorizontal,
  IconArrowRight,
  IconArrowUpRight,
  IconBook,
  IconChartBar,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconFileCode,
  IconFileSpreadsheet,
  IconLink,
  IconPhoto,
  IconPresentation,
  IconQuote,
  IconRefresh,
  IconSparkles,
  IconTable,
} from "@tabler/icons-react";
import {
  Breadcrumbs,
  Descriptions,
  EmptyState,
  Notice,
  Tag,
  TextLink,
  type DescriptionItem,
} from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { StatisticFigure, type StatisticFigureMode } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SYSTEM_INDICATORS } from "@/content/system-v3";
import { ApiError, useStatisticDetail, useStatisticVersions } from "@/lib/api";
import { CHART_TYPE_LABELS } from "@/lib/charts/templates";
import { downloadText, toCsv } from "@/lib/download";
import { cn } from "@/lib/utils";
import {
  BriefingRenderer,
  EnterprisePoolRenderer,
  MatrixTableRenderer,
  ProductGalleryRenderer,
  SpecificationRenderer,
} from "./output-renderers";

const VALID_CHART_TYPES = new Set<ChartTypeId>([
  "line",
  "bar",
  "horizontal_bar",
  "stacked_bar",
  "stacked_bar_100",
  "grouped_bar",
  "area",
  "pie",
  "scatter",
]);

const VALID_METRIC_MODES = new Set<MetricModeKey>(["absolute", "yoy_growth", "share_pct"]);
const VALID_SORTS = new Set<"none" | "desc" | "asc">(["none", "desc", "asc"]);

const ENTERPRISE_DISPLAY_NAMES: Record<string, string> = {
  uih: "联影医疗",
  "united-imaging": "联影医疗",
  mindray: "迈瑞医疗",
  microport: "微创医疗",
  sonoscape: "开立医疗",
  iray: "奕瑞科技",
  wandong: "万东医疗",
  neusoft: "东软医疗",
  siemens: "西门子医疗",
  "siemens-healthineers": "西门子医疗",
  ge: "GE医疗",
  "ge-healthcare": "GE医疗",
  philips: "飞利浦",
};

const PRODUCT_MODEL_DISPLAY_NAMES: Record<string, string> = {
  "umr-jupiter": "联影 uMR Jupiter（5.0T 超导磁共振）",
  "umr-880": "联影 uMR 880（3.0T 超导磁共振）",
  "uih-umr-jupiter-5t": "联影 uMR Jupiter（5.0T 超导磁共振）",
  "toumai-mt1000": "图迈 MT-1000（四臂腔镜手术机器人）",
};

function formatEntityEnterpriseName(slug: string): string {
  return ENTERPRISE_DISPLAY_NAMES[slug.toLowerCase()] ?? "关联企业档案";
}

function formatEntityModelName(slug: string): string {
  return PRODUCT_MODEL_DISPLAY_NAMES[slug.toLowerCase()] ?? "关联器械型号档案";
}

function formatHeadlineKpi(headlineValue: string, unit: string): string {
  if (!unit || headlineValue.endsWith("%")) return headlineValue;
  if (unit === "%") return `${headlineValue}%`;
  return `${headlineValue} ${unit}`;
}

export function resolveStatisticHeadline(
  stat: Statistic,
  projected: ProjectedStatisticView,
): { valueText: string; metaText: string } {
  const rawHeadline = formatHeadlineKpi(stat.summary_kpi.headline_value, stat.summary_kpi.unit);
  if (projected.metricMode === "absolute") {
    const cleanPeriod = formatStatPeriodLabel(stat.summary_kpi.period);
    return {
      valueText: rawHeadline,
      metaText: `${cleanPeriod}${stat.summary_kpi.delta_label ? ` · ${stat.summary_kpi.delta_label}` : ""}`,
    };
  }

  const modeSpec = stat.visualization.metric_modes?.find((m) => m.key === projected.metricMode);
  const modeLabel = modeSpec?.label ?? (projected.metricMode === "yoy_growth" ? "年度同比" : "构成占比");
  const pool = projected.plottedSeries.length > 0 ? projected.plottedSeries : projected.allSeries;

  const findLatestPeriodIndex = (actualOnly: boolean): number => {
    for (let i = projected.periods.length - 1; i >= 0; i -= 1) {
      const hasValid = pool.some((series) => {
        const pt = series.points[i];
        return (
          pt !== undefined &&
          pt.value !== null &&
          Number.isFinite(pt.value) &&
          (!actualOnly || pt.status === "A")
        );
      });
      if (hasValid) return i;
    }
    return -1;
  };

  let targetIdx = findLatestPeriodIndex(true);
  if (targetIdx < 0) {
    targetIdx = findLatestPeriodIndex(false);
  }

  if (targetIdx < 0) {
    return {
      valueText: "—",
      metaText: `当前区间无可计算${modeLabel}（发布基准：${rawHeadline}）`,
    };
  }

  const validEntries = pool
    .map((series) => ({ series, point: series.points[targetIdx] }))
    .filter(
      (
        entry,
      ): entry is {
        series: (typeof pool)[number];
        point: NonNullable<(typeof pool)[number]["points"][number]> & { value: number };
      } => entry.point !== undefined && entry.point.value !== null && Number.isFinite(entry.point.value),
    );

  const featured =
    projected.metricMode === "share_pct"
      ? validEntries.reduce((best, cur) => (cur.point.value > best.point.value ? cur : best), validEntries[0]!)
      : validEntries[0]!;

  const activeUnit = featured.series.unit || projected.unit;
  const formattedNumber = formatStatNumber(featured.point.value, activeUnit);
  const signedNumber =
    projected.metricMode === "yoy_growth" && featured.point.value > 0
      ? `+${formattedNumber}`
      : formattedNumber;
  const valueText = formatHeadlineKpi(signedNumber, activeUnit);

  const metaParts = [formatStatPeriodLabel(featured.point.period), featured.series.label, modeLabel];
  if (featured.point.status !== "A") {
    metaParts.push(featured.point.status_label);
  }

  return {
    valueText,
    metaText: metaParts.filter(Boolean).join(" · "),
  };
}

async function copyText(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  if (typeof document !== "undefined") {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

export default function StatisticDetailPage() {
  const { id = "" } = useParams();

  // URL 查询参数双向同步：确保复制当前视角链接可复现视图模式、版本、期间与图表设置
  const [viewParam, setViewParam] = useQueryState("view", { defaultValue: "", history: "replace" });
  const [vParam, setVParam] = useQueryState("v", { defaultValue: "", shallow: false });
  const [chartParam, setChartParam] = useQueryState("chart", { defaultValue: "", history: "replace" });
  const [modeParam, setModeParam] = useQueryState("mode", { defaultValue: "", history: "replace" });
  const [sortParam, setSortParam] = useQueryState("sort", { defaultValue: "", history: "replace" });
  const [fromParam, setFromParam] = useQueryState("from", { defaultValue: "", history: "replace" });
  const [toParam, setToParam] = useQueryState("to", { defaultValue: "", history: "replace" });
  const [labelsParam, setLabelsParam] = useQueryState("labels", { defaultValue: "", history: "replace" });
  const [seriesParam, setSeriesParam] = useQueryState("series", { defaultValue: "", history: "replace" });
  const [hiddenParam, setHiddenParam] = useQueryState("hidden", { defaultValue: "", history: "replace" });

  const detailQuery = useStatisticDetail(id, vParam || undefined);
  const versionsQuery = useStatisticVersions(id);

  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<"svg" | "png" | "xlsx" | "pptx" | null>(null);

  const viewMode: StatisticFigureMode = viewParam === "table" ? "table" : "chart";

  const handleViewModeChange = useCallback(
    (nextMode: StatisticFigureMode) => {
      void setViewParam(nextMode === "table" ? "table" : null);
    },
    [setViewParam],
  );

  const viewState = useMemo<StatisticViewState>(() => {
    const chartType = VALID_CHART_TYPES.has(chartParam as ChartTypeId) ? (chartParam as ChartTypeId) : undefined;
    const metricMode = VALID_METRIC_MODES.has(modeParam as MetricModeKey) ? (modeParam as MetricModeKey) : undefined;
    const sort = VALID_SORTS.has(sortParam as "none" | "desc" | "asc")
      ? (sortParam as "none" | "desc" | "asc")
      : undefined;
    const showLabels = labelsParam === "1" ? true : labelsParam === "0" ? false : undefined;
    const selectedSeriesKeys = seriesParam
      ? seriesParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;
    const hiddenLabelCoords = hiddenParam
      ? hiddenParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    return {
      chartType,
      metricMode,
      sort,
      periodFrom: fromParam || undefined,
      periodTo: toParam || undefined,
      showLabels,
      selectedSeriesKeys,
      hiddenLabelCoords,
    };
  }, [chartParam, modeParam, sortParam, fromParam, toParam, labelsParam, seriesParam, hiddenParam]);

  const stat = detailQuery.data?.statistic;

  const handleViewStateChange = useCallback(
    (next: StatisticViewState) => {
      if (!stat) return;
      const defaultChart = stat.visualization.default_chart_type;
      const defaultSort = stat.visualization.default_sort ?? "none";
      const defaultLabels = stat.visualization.default_show_labels;

      void setChartParam(next.chartType && next.chartType !== defaultChart ? next.chartType : null);
      void setModeParam(next.metricMode && next.metricMode !== "absolute" ? next.metricMode : null);
      void setSortParam(next.sort && next.sort !== defaultSort ? next.sort : null);
      void setFromParam(next.periodFrom || null);
      void setToParam(next.periodTo || null);
      void setLabelsParam(
        next.showLabels === undefined || next.showLabels === defaultLabels ? null : next.showLabels ? "1" : "0",
      );
      void setSeriesParam(
        next.selectedSeriesKeys && next.selectedSeriesKeys.length > 0 ? next.selectedSeriesKeys.join(",") : null,
      );
      void setHiddenParam(
        next.hiddenLabelCoords && next.hiddenLabelCoords.length > 0 ? next.hiddenLabelCoords.join(",") : null,
      );
    },
    [
      stat,
      setChartParam,
      setModeParam,
      setSortParam,
      setFromParam,
      setToParam,
      setLabelsParam,
      setSeriesParam,
      setHiddenParam,
    ],
  );

  function updateViewState(patch: Partial<StatisticViewState>) {
    handleViewStateChange({ ...viewState, ...patch });
  }

  function resetViewParams() {
    void setViewParam(null);
    void setChartParam(null);
    void setModeParam(null);
    void setSortParam(null);
    void setFromParam(null);
    void setToParam(null);
    void setLabelsParam(null);
    void setSeriesParam(null);
    void setHiddenParam(null);
  }

  function announceCopied(message: string) {
    setCopyMessage(message);
    setTimeout(() => {
      setCopyMessage((prev) => (prev === message ? null : prev));
    }, 2400);
  }

  if (detailQuery.isError) {
    if (detailQuery.error instanceof ApiError && detailQuery.error.status === 404) {
      return (
        <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 md:px-8">
          <EmptyState
            title={`未找到统计成果「${id}」${vParam ? `（版本 ${vParam}）` : ""}`}
            description="该成果编号不存在，或所请求的历史归档版本尚未发布。"
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {vParam && (
                  <Button variant="secondary" size="sm" onClick={() => void setVParam(null)}>
                    切换至最新版本
                  </Button>
                )}
                <Button asChild size="sm">
                  <Link to="/statistics">返回成果库</Link>
                </Button>
              </div>
            }
          />
        </div>
      );
    }
    return (
      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 md:px-8">
        <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      </div>
    );
  }

  if (detailQuery.isPending || !detailQuery.data || !stat) {
    return (
      <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 md:px-8" aria-busy="true">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const {
    latest_version: latestVersion,
    is_historical_version: isHistoricalVersion,
    is_retired_archive: isRetiredArchive = false,
    related,
    cited_by_reports: citedByReports = [],
  } = detailQuery.data;

  const outputForm: StatisticOutputForm = stat.output_form ?? "chart";
  const isChartForm = outputForm === "chart";
  const formLabel = STATISTIC_OUTPUT_FORM_LABEL[outputForm];
  const provenanceLabel = STATISTIC_PROVENANCE_LABEL[stat.provenance_tier ?? "verified_filing"];

  const projected = projectStatisticView(stat, viewState);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://mdes-web.pages.dev";

  const versions = versionsQuery.data?.items ?? [
    {
      version: stat.version,
      content_hash: stat.content_hash,
      published_at: stat.published_at,
    },
  ];

  const v3Indicators = stat.indicator_refs.v3_seqs
    .map((seq) => SYSTEM_INDICATORS.find((ind) => ind.seq === seq))
    .filter((ind): ind is NonNullable<typeof ind> => Boolean(ind));

  const workbenchDrills = stat.workbench_drill ?? [];

  const hasCustomView = Boolean(
    viewParam || chartParam || modeParam || sortParam || fromParam || toParam || labelsParam || seriesParam || hiddenParam,
  );

  const headline = resolveStatisticHeadline(stat, projected);

  const showLabels = viewState.showLabels ?? stat.visualization.default_show_labels;
  const hiddenCoords = viewState.hiddenLabelCoords ?? [];
  const sortOrder = viewState.sort ?? stat.visualization.default_sort ?? "none";
  const metricModes = stat.visualization.metric_modes ?? [];

  const methodologyItems: DescriptionItem[] = [
    { term: "统计定义", value: stat.methodology.definition, full: true },
    ...(stat.methodology.formula ? [{ term: "计算公式", value: stat.methodology.formula, full: true }] : []),
    ...(stat.methodology.denominator_note
      ? [{ term: "分母口径", value: stat.methodology.denominator_note, full: true }]
      : []),
    ...(stat.methodology.base_period_note
      ? [{ term: "比较基期", value: stat.methodology.base_period_note, full: true }]
      : []),
    { term: "时间跨度", value: stat.coverage.time_span },
    { term: "地域范围", value: stat.coverage.geographic_scope },
    { term: "收录范围", value: stat.coverage.sample_scope, full: true },
    ...(stat.coverage.limitations ? [{ term: "数据局限", value: stat.coverage.limitations, full: true }] : []),
  ];

  async function handleCopyPerspectiveUrl() {
    if (typeof window === "undefined") return;
    await copyText(window.location.href);
    announceCopied("已复制当前视角链接");
  }

  async function handleCopyCitation(style: CitationStyle, label: string) {
    const text = formatStatisticCitation(stat!, style, origin);
    await copyText(text);
    announceCopied(`已复制 ${label} 引用`);
  }

  async function handleCopyForAi() {
    const md = buildCopyForAiMarkdown(stat!, viewState, origin);
    await copyText(md);
    announceCopied("已复制供 AI 使用文本");
  }

  function handleExportCsv() {
    if (!stat) return;
    const denom = stat.dataset.denominators;
    const headers = [
      projected.periodLabel,
      "序列/对象",
      "数值",
      "单位",
      "数据性质",
      ...(denom ? [denom.label] : []),
      "备注",
    ];
    const rows = projected.tableRows.map((r) => [
      r.period,
      r.series_label,
      r.value ?? "",
      r.unit,
      r.status_label,
      ...(denom ? [r.denominator_text ?? ""] : []),
      r.note ?? "",
    ]);
    downloadText(`${stat.slug || stat.statistic_id}-v${stat.version}.csv`, toCsv(headers, rows));
  }

  function handleExportJson() {
    if (!stat) return;
    downloadText(
      `${stat.slug || stat.statistic_id}-v${stat.version}.json`,
      JSON.stringify({ statistic: stat, view_state: viewState, projected_view: projected }, null, 2),
      "application/json;charset=utf-8",
    );
  }

  async function handleExportSvg(preset: "publication" | "bare") {
    if (!stat) return;
    setExportBusy("svg");
    try {
      const { exportStatisticFigureSvg } = await import("@/lib/charts/exporters/export-svg-png");
      exportStatisticFigureSvg(stat, viewState, { preset });
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportPng() {
    if (!stat) return;
    setExportBusy("png");
    try {
      const { exportFigurePng } = await import("@/lib/charts/exporters/export-svg-png");
      await exportFigurePng(stat, viewState, { scale: 2 });
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportXlsx() {
    if (!stat) return;
    setExportBusy("xlsx");
    try {
      const { exportStatisticXlsx } = await import("@/lib/charts/exporters/export-xlsx");
      await exportStatisticXlsx(stat, viewState);
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportPptx() {
    if (!stat) return;
    setExportBusy("pptx");
    try {
      const { exportStatisticPptx } = await import("@/lib/charts/exporters/export-pptx");
      await exportStatisticPptx(stat, viewState);
    } finally {
      setExportBusy(null);
    }
  }

  const allPeriods = stat.dataset.periods;
  const isTimeSeriesLike =
    isChartForm &&
    (stat.template_type === "time_series" ||
      stat.template_type === "growth_rate" ||
      stat.template_type === "grouped_comparison" ||
      stat.template_type === "structure_change");

  function handleFromPeriodChange(val: string) {
    const nextFrom = val === "__start__" ? null : val;
    void setFromParam(nextFrom);
    if (nextFrom && toParam) {
      const fromIdx = allPeriods.indexOf(nextFrom);
      const toIdx = allPeriods.indexOf(toParam);
      if (fromIdx > -1 && toIdx > -1 && fromIdx > toIdx) {
        void setToParam(nextFrom);
      }
    }
  }

  function handleToPeriodChange(val: string) {
    const nextTo = val === "__end__" ? null : val;
    void setToParam(nextTo);
    if (nextTo && fromParam) {
      const fromIdx = allPeriods.indexOf(fromParam);
      const toIdx = allPeriods.indexOf(nextTo);
      if (fromIdx > -1 && toIdx > -1 && toIdx < fromIdx) {
        void setFromParam(nextTo);
      }
    }
  }

  function renderOutputCanvas() {
    switch (outputForm) {
      case "briefing":
        return <BriefingRenderer statistic={stat!} />;
      case "product_gallery":
        return <ProductGalleryRenderer statistic={stat!} />;
      case "specification":
        return <SpecificationRenderer statistic={stat!} />;
      case "matrix_table":
        return <MatrixTableRenderer statistic={stat!} />;
      case "enterprise_pool":
        return <EnterprisePoolRenderer statistic={stat!} />;
      case "chart":
      default:
        return (
          <StatisticFigure
            key={stat!.statistic_id}
            variant="bare"
            statistic={stat!}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            viewState={viewState}
            onViewStateChange={handleViewStateChange}
            height={340}
          />
        );
    }
  }

  return (
    <div className="w-full">
      {/* 顶部白色通栏：面包屑、归档提示、核心页头与指标回溯速览 */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-5xl gap-5 px-4 py-6 md:px-8 md:py-7">
          <Breadcrumbs
            items={[
              { label: "产业总览", href: "/" },
              { label: "ITEI 研判 · 成果库", href: "/statistics" },
              { label: formLabel },
            ]}
          />

          {isRetiredArchive && (
            <Notice
              tone="warning"
              title="该成果已从现行发布目录归档下线（仅保留历史引文只读快照）"
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link to="/statistics">返回现行成果库</Link>
                </Button>
              }
            >
              该早期版本成果已由经过官方原件或海关实采核验的新一代成果替代，本页面仅用于支持历史报告与既有引文的只读核对。
            </Notice>
          )}

          {isHistoricalVersion && (
            <Notice
              tone="info"
              title={`您正在查看历史归档版本 v${stat.version}，最新已发布版本为 v${latestVersion}`}
              action={
                <Button variant="secondary" size="sm" onClick={() => void setVParam(null)}>
                  切换至最新版本 v{latestVersion}
                </Button>
              }
            >
              历史归档快照的数据序列与版本号（v{stat.version}）已冻结，确保既有研究报告与引文读数在后续修订后仍可核验。
            </Notice>
          )}

          <header className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2 caption text-ink-muted">
              <Tag tone={isChartForm ? "brand" : "info"} size="sm">
                {formLabel}
              </Tag>
              <span>{provenanceLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">版本 v{stat.version}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">更新于 {stat.published_at.slice(0, 10)}</span>
            </div>

            <h1 className="title-page text-ink">{projected.title}</h1>
            <p className="body-sm text-ink-muted">{projected.subtitle}</p>

            <div data-testid="stat-headline" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1">
              <span className="numeral tabular-nums text-brand-navy">{headline.valueText}</span>
              <span className="body-sm text-ink-muted">{headline.metaText}</span>
            </div>

            <p className="body text-ink">{stat.insight}</p>

            {v3Indicators.length > 0 && (
              <div
                data-testid="stat-indicator-traceability"
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-3 caption text-ink-muted"
              >
                <span className="font-semibold text-brand-navy">指标回溯：</span>
                {v3Indicators.map((ind, idx) => (
                  <span key={ind.seq} className="inline-flex flex-wrap items-center gap-1">
                    {idx > 0 && (
                      <span aria-hidden="true" className="mr-1 text-border-strong">
                        ｜
                      </span>
                    )}
                    <Link
                      to={ind.subpageHref}
                      className="font-semibold text-ink transition-colors hover:text-brand-navy hover:underline focus-ring"
                    >
                      {ind.level1}
                    </Link>
                    <span aria-hidden="true" className="text-ink-muted">
                      ›
                    </span>
                    <Link
                      to={`/system/${ind.seq}`}
                      className="text-link transition-colors hover:underline focus-ring"
                    >
                      {ind.seq} {ind.name}
                    </Link>
                  </span>
                ))}
              </div>
            )}
          </header>
        </div>
      </section>

      {/* 01 浅灰通栏：多形态成果工作台（工具栏 + 6 形态画布分发） */}
      <section aria-labelledby="sec-output-workbench" className="border-b border-border bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-6 md:px-8 md:py-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sec-output-workbench" className="title-sub text-ink">
              <span className="mr-2 tabular-nums text-brand-navy">01</span>
              {isChartForm ? "统计图表与结构化数据表" : `${formLabel}正文`}
            </h2>
            <a
              href="#sec-traceability"
              className="caption font-semibold text-link hover:underline focus-ring"
            >
              跳转至指标回溯与数据口径 ↓
            </a>
          </div>

          <div
            role="toolbar"
            aria-label="统计成果操作工具栏"
            className="flex flex-wrap items-center justify-between gap-2 border border-border bg-surface px-3 py-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              {isChartForm ? (
                <>
                  <div
                    role="group"
                    aria-label="图表与数据表视图切换"
                    className="inline-flex border border-border bg-surface-sunken p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={viewMode === "chart"}
                      onClick={() => handleViewModeChange("chart")}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm px-2.5 caption font-semibold transition-colors focus-ring",
                        viewMode === "chart" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                      )}
                    >
                      <IconChartBar size={14} aria-hidden="true" />
                      图表
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === "table"}
                      onClick={() => handleViewModeChange("table")}
                      className={cn(
                        "inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm px-2.5 caption font-semibold transition-colors focus-ring",
                        viewMode === "table" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                      )}
                    >
                      <IconTable size={14} aria-hidden="true" />
                      数据表
                    </button>
                  </div>

                  {isTimeSeriesLike && allPeriods.length > 2 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Select value={fromParam || "__start__"} onValueChange={handleFromPeriodChange}>
                        <SelectTrigger className="h-7 w-36 rounded-sm bg-surface caption" aria-label="起始期间">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__start__">起：{formatStatPeriodLabel(allPeriods[0] ?? "")}</SelectItem>
                          {allPeriods.map((p) => (
                            <SelectItem key={p} value={p}>
                              {formatStatPeriodLabel(p)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="caption text-ink-muted">至</span>
                      <Select value={toParam || "__end__"} onValueChange={handleToPeriodChange}>
                        <SelectTrigger className="h-7 w-36 rounded-sm bg-surface caption" aria-label="截止期间">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__end__">
                            止：{formatStatPeriodLabel(allPeriods[allPeriods.length - 1] ?? "")}
                          </SelectItem>
                          {allPeriods.map((p) => (
                            <SelectItem key={p} value={p}>
                              {formatStatPeriodLabel(p)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {hasCustomView && (
                    <Button variant="ghost" size="sm" className="h-7 rounded-sm" onClick={resetViewParams}>
                      <IconRefresh size={14} aria-hidden="true" />
                      恢复默认视角
                    </Button>
                  )}
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="caption font-semibold text-ink">成果形态：{formLabel}</span>
                  {workbenchDrills[0] && (
                    <Link
                      to={workbenchDrills[0].href}
                      className="inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-surface-sunken px-2.5 caption font-semibold text-brand-navy transition-colors hover:bg-info-bg focus-ring"
                    >
                      进入第一层原数工作台
                      <IconArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* 图表设置 Popover（仅图表形态） */}
              {isChartForm && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="secondary" size="sm" className="h-7 rounded-sm" aria-label="图表设置">
                      <IconAdjustmentsHorizontal size={14} aria-hidden="true" />
                      图表设置
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80">
                    <div className="grid gap-3.5">
                      <div className="grid gap-1.5">
                        <span className="label text-brand-navy">图表形态</span>
                        <div className="flex flex-wrap gap-1.5">
                          {stat.visualization.allowed_chart_types.map((ct: ChartTypeId) => (
                            <button
                              key={ct}
                              type="button"
                              aria-pressed={projected.chartType === ct}
                              onClick={() => updateViewState({ chartType: ct })}
                              className={cn(
                                "cursor-pointer rounded-sm border px-2.5 py-1 caption font-semibold transition-colors focus-ring",
                                projected.chartType === ct
                                  ? "border-brand-navy bg-brand-navy text-on-brand"
                                  : "border-border bg-surface text-ink hover:bg-info-bg",
                              )}
                            >
                              {CHART_TYPE_LABELS[ct]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {metricModes.length > 1 && (
                        <div className="grid gap-1.5 border-t border-border pt-2.5">
                          <span className="label text-brand-navy">统计量纲</span>
                          <div className="flex flex-wrap gap-1.5">
                            {metricModes.map((mm) => (
                              <button
                                key={mm.key}
                                type="button"
                                aria-pressed={projected.metricMode === mm.key}
                                onClick={() => updateViewState({ metricMode: mm.key })}
                                className={cn(
                                  "cursor-pointer rounded-sm border px-2.5 py-1 caption font-semibold transition-colors focus-ring",
                                  projected.metricMode === mm.key
                                    ? "border-brand-navy bg-brand-navy text-on-brand"
                                    : "border-border bg-surface text-ink hover:bg-info-bg",
                                )}
                              >
                                {mm.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid gap-1.5 border-t border-border pt-2.5">
                        <span className="label text-brand-navy">排序方式</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              ["none", "原始顺序"],
                              ["desc", "降序"],
                              ["asc", "升序"],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              aria-pressed={sortOrder === val}
                              onClick={() => updateViewState({ sort: val })}
                              className={cn(
                                "cursor-pointer rounded-sm border px-2.5 py-1 caption font-semibold transition-colors focus-ring",
                                sortOrder === val
                                  ? "border-brand-navy bg-brand-navy text-on-brand"
                                  : "border-border bg-surface text-ink hover:bg-info-bg",
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid gap-2 border-t border-border pt-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`toggle-labels-${stat.statistic_id}`}
                            className="caption font-semibold text-ink"
                          >
                            显示数值标签
                          </label>
                          <Checkbox
                            id={`toggle-labels-${stat.statistic_id}`}
                            checked={showLabels}
                            onCheckedChange={(checked) => updateViewState({ showLabels: checked === true })}
                          />
                        </div>
                        {hiddenCoords.length > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="justify-start px-0"
                            onClick={() => updateViewState({ hiddenLabelCoords: [] })}
                          >
                            恢复已隐藏标签（{hiddenCoords.length} 处）
                          </Button>
                        )}
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {/* 下载下拉（清晰业务格式命名，去工程后缀） */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm" className="h-7 rounded-sm" disabled={exportBusy !== null}>
                    <IconDownload size={14} aria-hidden="true" />
                    {exportBusy !== null ? "生成中…" : "下载"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                  {isChartForm && (
                    <>
                      <DropdownMenuItem onSelect={() => void handleExportSvg("publication")}>
                        <IconDownload size={15} />
                        出版图卡（SVG 矢量）
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void handleExportSvg("bare")}>
                        <IconDownload size={15} />
                        纯图画布（SVG 矢量）
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void handleExportPng()}>
                        <IconPhoto size={15} />
                        高清图片（PNG）
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => void handleExportXlsx()}>
                        <IconFileSpreadsheet size={15} />
                        Excel 多表底稿
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void handleExportPptx()}>
                        <IconPresentation size={15} />
                        可编辑幻灯片（PPT）
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onSelect={handleExportCsv}>
                    <IconFileSpreadsheet size={15} />
                    结构化数据表（CSV）
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={handleExportJson}>
                    <IconFileCode size={15} />
                    结构化数据快照（JSON）
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* 引用与分享下拉 */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-7 rounded-sm"
                    title={copyMessage ?? undefined}
                  >
                    {copyMessage ? (
                      <>
                        <IconCheck size={14} aria-hidden="true" />
                        已复制
                      </>
                    ) : (
                      <>
                        <IconQuote size={14} aria-hidden="true" />
                        引用与分享
                      </>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                  <DropdownMenuItem onSelect={() => void handleCopyCitation("gbt7714", "GB/T 7714")}>
                    <IconCopy size={15} />
                    GB/T 7714 引用格式
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleCopyCitation("apa7", "APA 7")}>
                    <IconCopy size={15} />
                    APA 7 引用格式
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleCopyCitation("brief", "公文简注")}>
                    <IconCopy size={15} />
                    公文简注
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void handleCopyPerspectiveUrl()}>
                    <IconLink size={15} />
                    复制当前视角链接
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleCopyForAi()}>
                    <IconSparkles size={15} />
                    复制供 AI 使用
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <span role="status" aria-live="polite" className="sr-only">
              {copyMessage ?? ""}
            </span>
          </div>

          <div className="border border-border bg-surface p-4 md:p-5">{renderOutputCanvas()}</div>
        </div>
      </section>

      {/* 02 白色通栏：指标回溯与数据边界（常显透明，绝不折叠藏起） */}
      <section id="sec-traceability" aria-labelledby="sec-traceability-heading" className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 md:px-8 md:py-8">
          <div className="grid gap-1">
            <h2 id="sec-traceability-heading" className="title-sub text-ink">
              <span className="mr-2 tabular-nums text-brand-navy">02</span>
              指标回溯与数据边界
            </h2>
            <p className="body-sm text-ink-muted">
              本成果由第一层指标库原始实采数据加工生成，以下列明对应工作台入口、V3.0 指标口径定义、统计边界及原始官方出处。
            </p>
          </div>

          {/* A. 第一层工作台直达入口与 V3.0 指标定义卡 */}
          {(workbenchDrills.length > 0 || v3Indicators.length > 0) && (
            <div className="grid gap-4">
              {workbenchDrills.length > 0 && (
                <div className="grid gap-2">
                  <h3 className="label text-brand-navy">第一层指标库工作台直达</h3>
                  <div className="flex flex-wrap gap-2">
                    {workbenchDrills.map((drill) => (
                      <Link
                        key={`${drill.href}-${drill.label}`}
                        to={drill.href}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-brand-navy bg-surface px-3 py-1.5 caption font-semibold text-brand-navy transition-colors hover:bg-brand-navy hover:text-on-brand focus-ring"
                      >
                        <span className="text-ink-muted">{drill.cluster_label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{drill.label}</span>
                        <IconArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {v3Indicators.length > 0 && (
                <div className="grid gap-2">
                  <h3 className="label text-brand-navy">溯源 V3.0 指标定义（{v3Indicators.length} 项）</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {v3Indicators.map((ind) => (
                      <div
                        key={ind.seq}
                        className="flex flex-col justify-between gap-2 border border-border bg-surface-sunken p-3.5"
                      >
                        <div className="grid gap-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
                            <Link
                              to={ind.subpageHref}
                              className="font-semibold text-brand-navy hover:underline focus-ring"
                            >
                              {ind.level1}
                            </Link>
                            <span className="tabular-nums">
                              {ind.unit} · {ind.frequency}
                            </span>
                          </div>
                          <Link
                            to={`/system/${ind.seq}`}
                            className="body-sm font-semibold text-ink hover:text-brand-navy hover:underline focus-ring"
                          >
                            {ind.seq} {ind.name}
                          </Link>
                          <p className="caption text-ink-muted line-clamp-2">{ind.recordWhat}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-2 caption">
                          <Link
                            to={`/system/${ind.seq}`}
                            className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                          >
                            指标定义与口径
                            <IconArrowRight size={12} aria-hidden="true" />
                          </Link>
                          <Link
                            to={ind.subpageHref}
                            className="inline-flex items-center gap-1 text-ink-muted hover:text-brand-navy hover:underline focus-ring"
                          >
                            进入{ind.subpageLabel}
                            <IconArrowUpRight size={12} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* B. 统计口径与覆盖范围 */}
          <div className="grid gap-2.5">
            <h3 className="label text-brand-navy">统计口径与覆盖范围</h3>
            <Descriptions items={methodologyItems} columns={2} />
          </div>

          {/* C. 口径变更与可比性 */}
          {stat.methodology.methodology_breaks.length > 0 && (
            <div className="grid gap-2.5">
              <h3 className="label text-brand-navy">口径变更与可比性</h3>
              <ul className="divide-y divide-border border border-border bg-surface-sunken">
                {stat.methodology.methodology_breaks.map((brk) => {
                  const comparabilityText = describeMethodologyComparability(brk.comparability);
                  return (
                    <li key={`${brk.effective_period}-${brk.short_label}`} className="grid gap-1.5 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="code font-semibold text-brand-navy">{brk.effective_period}</span>
                          <span className="body-sm font-semibold text-ink">{brk.short_label}</span>
                        </div>
                        {brk.comparability === "non_comparable" ? (
                          <Tag size="sm" tone="danger">
                            {comparabilityText}
                          </Tag>
                        ) : (
                          <span className="caption text-ink-muted">{comparabilityText}</span>
                        )}
                      </div>
                      <p className="body-sm text-ink">{brk.explanation}</p>
                      {brk.reference_href && (
                        <div>
                          <TextLink to={brk.reference_href} className="caption font-semibold">
                            查看相关口径说明 →
                          </TextLink>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* D. 使用限制 */}
          {stat.methodology.prohibited_inferences.length > 0 && (
            <div className="grid gap-2.5">
              <h3 className="label text-brand-navy">使用限制与解读边界</h3>
              <ul className="grid list-disc gap-1.5 pl-5 body-sm text-ink">
                {stat.methodology.prohibited_inferences.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>
          )}

          {/* E. 原始来源与页码定位（保留 sec-sources 语义锚点） */}
          <div aria-labelledby="sec-sources" className="grid gap-2.5">
            <h3 id="sec-sources" className="label text-brand-navy">
              原始来源
            </h3>
            <ul className="divide-y divide-border border-y border-border">
              {stat.sources.map((src, idx) => (
                <li key={idx} className="grid gap-1.5 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="body-sm text-ink">
                      <span className="font-semibold">{src.organization}</span>《{src.document_title}》
                    </p>
                    <span className="caption text-ink-muted">
                      {[src.page_or_section, src.source_published_at].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 caption">
                    {src.document_id && (
                      <TextLink to={`/sources?id=${encodeURIComponent(src.document_id)}`} className="caption">
                        来源库记录 →
                      </TextLink>
                    )}
                    {src.source_url && (
                      <a
                        href={src.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-link hover:underline focus-ring"
                      >
                        打开原文{src.page_or_section ? `（${src.page_or_section}）` : ""}
                        <IconExternalLink size={13} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* F. 版本归档与关联实体目录 */}
          <div className="grid gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 caption text-ink-muted">
              <span className="tabular-nums">
                成果编号 <span className="code text-ink">{stat.statistic_id}</span> · 版本 v{stat.version} · 发布于{" "}
                {stat.published_at.slice(0, 10)}
              </span>
              {versions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="版本切换">
                  <span>版本归档：</span>
                  {versions.map((ver) => {
                    const isSelected = ver.version === stat.version;
                    const isLatest = ver.version === latestVersion;
                    return (
                      <button
                        key={ver.version}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => void setVParam(isLatest ? null : ver.version)}
                        className={cn(
                          "h-7 cursor-pointer rounded-sm border px-2 caption tabular-nums transition-colors focus-ring",
                          isSelected
                            ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                            : "border-border bg-surface text-ink hover:bg-info-bg",
                        )}
                      >
                        v{ver.version}
                        {isLatest ? "（最新）" : ""}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {((stat.entity_refs.enterprises?.length ?? 0) > 0 ||
              (stat.entity_refs.product_models?.length ?? 0) > 0 ||
              (stat.entity_refs.hs_codes?.length ?? 0) > 0) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 caption text-ink-muted">
                <span>关联实体档案：</span>
                {stat.entity_refs.enterprises?.map((entSlug) => (
                  <TextLink key={entSlug} to={`/enterprises/${encodeURIComponent(entSlug)}`} className="caption">
                    企业档案 · {formatEntityEnterpriseName(entSlug)}
                  </TextLink>
                ))}
                {stat.entity_refs.product_models?.map((mdlSlug) => (
                  <TextLink key={mdlSlug} to={`/products/${encodeURIComponent(mdlSlug)}`} className="caption">
                    产品型号 · {formatEntityModelName(mdlSlug)}
                  </TextLink>
                ))}
                {stat.entity_refs.hs_codes && stat.entity_refs.hs_codes.length > 0 && (
                  <TextLink
                    to={`/trade?tab=hs&q=${encodeURIComponent(stat.entity_refs.hs_codes[0]!)}#trade-query`}
                    className="caption"
                  >
                    海关税号（{stat.entity_refs.hs_codes.join("、")}）
                  </TextLink>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 03 浅灰通栏：第三层权威发布反向引用与相关成果 */}
      <section aria-labelledby="sec-downstream-heading" className="bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-6 md:px-8 md:py-8">
          {/* 第三层深度报告反向引用 */}
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sec-downstream-heading" className="title-sub text-ink">
                <span className="mr-2 tabular-nums text-brand-navy">03</span>
                被第三层权威发布引用
              </h2>
              <Link to="/reports" className="caption font-semibold text-link hover:underline focus-ring">
                进入深度报告库 →
              </Link>
            </div>

            {citedByReports.length > 0 ? (
              <ul className="divide-y divide-border border border-border bg-surface">
                {citedByReports.map((rep) => (
                  <li
                    key={`${rep.slug}-${rep.pinned_version}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <IconBook size={16} className="mt-0.5 shrink-0 text-brand-navy" aria-hidden="true" />
                      <div className="grid min-w-0 gap-0.5">
                        <Link
                          to={`/reports/${encodeURIComponent(rep.slug)}`}
                          className="body-sm font-semibold text-brand-navy hover:underline focus-ring"
                        >
                          {rep.title}
                        </Link>
                        <span className="caption text-ink-muted tabular-nums">
                          {rep.issue_label ? `${rep.issue_label} · ` : ""}
                          {rep.pinned_version ? `锁版引用本成果 v${rep.pinned_version}` : "已引用本成果"}
                        </span>
                      </div>
                    </div>
                    <Tag size="sm" tone={rep.pinned_version === stat.version ? "brand" : "info"}>
                      {rep.pinned_version
                        ? rep.pinned_version === stat.version
                          ? "引用当前版本"
                          : `锁版 v${rep.pinned_version}`
                        : "深度引用"}
                    </Tag>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="border border-border bg-surface px-4 py-3 caption text-ink-muted">
                当前成果暂未被第三层深度专题报告锁版引用，已开放作为标准底稿供后续深度研究报告直接调用。
              </div>
            )}
          </div>

          {/* 同簇/相关统计成果 */}
          {related.length > 0 && (
            <div aria-labelledby="sec-related-stats" className="grid gap-3">
              <h3 id="sec-related-stats" className="label text-brand-navy">
                相关成果推荐
              </h3>
              <ul className="divide-y divide-border border border-border bg-surface">
                {related.slice(0, 4).map((rel) => {
                  const relForm: StatisticOutputForm = rel.output_form ?? "chart";
                  return (
                    <li
                      key={rel.statistic_id}
                      className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-sunken"
                    >
                      <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Tag size="sm" tone={relForm === "chart" ? "brand" : "neutral"}>
                            {STATISTIC_OUTPUT_FORM_LABEL[relForm]}
                          </Tag>
                          <Link
                            to={`/statistics/${encodeURIComponent(rel.statistic_id)}`}
                            className="body font-semibold text-brand-navy hover:underline focus-ring"
                          >
                            {rel.title}
                          </Link>
                        </div>
                        <span className="caption text-ink-muted">{rel.subtitle}</span>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="body-sm font-semibold tabular-nums text-ink">
                          {formatHeadlineKpi(rel.summary_kpi.headline_value, rel.summary_kpi.unit)}
                        </div>
                        <div className="caption text-ink-muted">{formatStatPeriodLabel(rel.summary_kpi.period)}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
