import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link, useParams } from "react-router";
import { useQueryState } from "nuqs";
import {
  describeMethodologyComparability,
  formatStatisticCitation,
  formatStatNumber,
  formatStatPeriodLabel,
  projectStatisticView,
  STATISTIC_OUTPUT_FORM_LABEL,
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
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconFileSpreadsheet,
  IconFileText,
  IconLink,
  IconPhoto,
  IconPresentation,
  IconRefresh,
  IconTable,
} from "@tabler/icons-react";
import { Breadcrumbs, EmptyState, Notice, Tag, TextLink } from "@/components/itei";
import { QueryError } from "@/components/layout/query-error";
import { StatisticFigure, type StatisticFigureMode } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  downloadBriefingHtml,
  downloadBriefingText,
  downloadEnterprisePoolCsv,
  downloadMatrixTablesCsv,
  downloadProductGalleryCsv,
  downloadSpecificationCsv,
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
};

const PRODUCT_MODEL_DISPLAY_NAMES: Record<string, string> = {
  "umr-jupiter": "联影 uMR Jupiter（5.0T 超导磁共振）",
  "umr-880": "联影 uMR 880（3.0T 超导磁共振）",
  "toumai-mt1000": "图迈 MT-1000（四臂腔镜手术机器人）",
};

const FORMS_WITH_HEADER_INSIGHT = new Set<StatisticOutputForm>(["chart", "enterprise_pool", "product_gallery"]);

function formatEntityEnterpriseName(slug: string): string {
  return ENTERPRISE_DISPLAY_NAMES[slug.toLowerCase()] ?? "关联企业档案";
}

function formatEntityModelName(slug: string): string {
  return PRODUCT_MODEL_DISPLAY_NAMES[slug.toLowerCase()] ?? "关联器械型号档案";
}

function formatHeadlineKpi(headlineValue: string, unit: string): string {
  const cleanVal = headlineValue.replace(/,/g, "");
  if (!unit || cleanVal.endsWith("%")) return cleanVal;
  if (unit === "%") return `${cleanVal}%`;
  return `${cleanVal} ${unit}`;
}

function normalizeStatusLabel(label: string): string {
  return label === "非完整期累计" ? "阶段累计" : label;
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
    metaParts.push(normalizeStatusLabel(featured.point.status_label));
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

type ExportActionItem = {
  id: string;
  label: string;
  description: string;
  icon: typeof IconDownload;
  onSelect: () => void;
};

export default function StatisticDetailPage() {
  const { id = "" } = useParams();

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

  // 原生 WAI-ARIA Disclosure「导出与引文」状态（对齐 /trade live-trade-view.tsx）
  const [exportOpen, setExportOpen] = useState(false);
  const exportPanelId = useId();
  const exportContainerRef = useRef<HTMLDivElement | null>(null);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const exportOpenRef = useRef(exportOpen);
  exportOpenRef.current = exportOpen;

  const stat = detailQuery.data?.statistic;

  useEffect(() => {
    if (!stat?.title || typeof document === "undefined") return;
    const nextTitle = `${stat.title} · ITEI 医疗器械产业数据平台`;
    document.title = nextTitle;
    const rafId =
      typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
        ? window.requestAnimationFrame(() => {
            document.title = nextTitle;
          })
        : null;
    return () => {
      if (rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [stat?.title]);

  useEffect(() => {
    if (!exportOpen) return;

    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !exportOpenRef.current) return;
      e.preventDefault();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }

    function handleDocMouseDown(e: MouseEvent) {
      if (!exportOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && exportContainerRef.current && !exportContainerRef.current.contains(target)) {
        setExportOpen(false);
      }
    }

    function handleDocFocusIn(e: FocusEvent) {
      if (!exportOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && exportContainerRef.current && !exportContainerRef.current.contains(target)) {
        setExportOpen(false);
      }
    }

    document.addEventListener("keydown", handleDocKeyDown);
    document.addEventListener("mousedown", handleDocMouseDown);
    document.addEventListener("focusin", handleDocFocusIn);
    return () => {
      document.removeEventListener("keydown", handleDocKeyDown);
      document.removeEventListener("mousedown", handleDocMouseDown);
      document.removeEventListener("focusin", handleDocFocusIn);
    };
  }, [exportOpen]);

  const handleExportContainerKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && exportOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setExportOpen(false);
      exportTriggerRef.current?.focus();
    }
  }, []);

  const handleExportContainerBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!exportOpenRef.current) return;
    const next = e.relatedTarget as Node | null;
    if (next && exportContainerRef.current && !exportContainerRef.current.contains(next)) {
      setExportOpen(false);
    }
  }, []);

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
        <div className="mx-auto w-full max-w-content px-4 py-10 md:px-8">
          <EmptyState
            title="未找到指定统计成果"
            description="该成果不存在，或所请求的历史归档版本尚未发布。"
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {vParam && (
                  <Button variant="secondary" size="sm" onClick={() => void setVParam(null)}>
                    切换至最新版本
                  </Button>
                )}
                <Button asChild size="sm">
                  <Link to="/statistics">返回统计成果库</Link>
                </Button>
              </div>
            }
          />
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-content px-4 py-10 md:px-8">
        <QueryError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      </div>
    );
  }

  if (detailQuery.isPending || !detailQuery.data || !stat) {
    return (
      <div className="mx-auto grid w-full max-w-content gap-5 px-4 py-8 md:px-8" aria-busy="true">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-16 w-full" />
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
  const showHeaderInsight = FORMS_WITH_HEADER_INSIGHT.has(outputForm) && Boolean(stat.insight);

  const projected = projectStatisticView(stat, viewState);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://mdes-web.pages.dev";

  const versions = versionsQuery.data?.items ?? [
    {
      version: stat.version,
      content_hash: stat.content_hash,
      published_at: stat.published_at,
    },
  ];
  const versionDateCounts = new Map<string, number>();
  for (const ver of versions) {
    const day = ver.published_at.slice(0, 10);
    versionDateCounts.set(day, (versionDateCounts.get(day) ?? 0) + 1);
  }

  const v3Indicators = stat.indicator_refs.v3_seqs
    .map((seq) => SYSTEM_INDICATORS.find((ind) => ind.seq === seq))
    .filter((ind): ind is NonNullable<typeof ind> => Boolean(ind));

  const workbenchDrills = stat.workbench_drill ?? [];
  const primaryClusterLabel = v3Indicators[0]?.level1 ?? workbenchDrills[0]?.cluster_label ?? null;

  const hasCustomView = Boolean(
    viewParam || chartParam || modeParam || sortParam || fromParam || toParam || labelsParam || seriesParam || hiddenParam,
  );

  const headline = resolveStatisticHeadline(stat, projected);
  const showLabels = viewState.showLabels ?? stat.visualization.default_show_labels;
  const hiddenCoords = viewState.hiddenLabelCoords ?? [];
  const sortOrder = viewState.sort ?? stat.visualization.default_sort ?? "none";
  const metricModes = stat.visualization.metric_modes ?? [];

  async function handleCopyPerspectiveUrl() {
    if (typeof window === "undefined") return;
    await copyText(window.location.href);
    announceCopied("已复制页面链接");
  }

  async function handleCopyCitation(style: CitationStyle, label: string) {
    const text = formatStatisticCitation(stat!, style, origin);
    await copyText(text);
    announceCopied(`已复制${label}`);
  }

  function handleExportTableData() {
    if (!stat) return;
    if (outputForm === "enterprise_pool") {
      downloadEnterprisePoolCsv(stat);
      return;
    }
    if (outputForm === "specification") {
      downloadSpecificationCsv(stat);
      return;
    }
    if (outputForm === "matrix_table") {
      downloadMatrixTablesCsv(stat);
      return;
    }
    if (outputForm === "product_gallery") {
      downloadProductGalleryCsv(stat);
      return;
    }
    const denom = stat.dataset.denominators;
    const headers = [
      projected.periodLabel,
      "统计指标",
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
      normalizeStatusLabel(r.status_label),
      ...(denom ? [r.denominator_text ?? ""] : []),
      r.note === "超出 5 条序列上限，图表未画出" ? "未在图中展示" : (r.note ?? ""),
    ]);
    downloadText(`${stat.slug || stat.statistic_id}-v${stat.version}.csv`, toCsv(headers, rows));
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

  const downloadActions: ExportActionItem[] = (() => {
    switch (outputForm) {
      case "briefing":
        return [
          {
            id: "briefing-html",
            label: "下载简报（打印版）",
            description: "含指标摘要与正文排版，可直接打印或另存 PDF",
            icon: IconFileText,
            onSelect: () => downloadBriefingHtml(stat),
          },
          {
            id: "briefing-txt",
            label: "下载文字稿",
            description: "纯文本完整内容，便于公文摘编与二次引用",
            icon: IconDownload,
            onSelect: () => downloadBriefingText(stat),
          },
          {
            id: "briefing-csv",
            label: "下载数据表",
            description: "当期汇总指标数据，可用 Excel 直接打开",
            icon: IconFileSpreadsheet,
            onSelect: handleExportTableData,
          },
        ];
      case "matrix_table":
        return [
          {
            id: "matrix-xlsx",
            label: "下载汇总工作簿",
            description: "包含数据、元数据与统计口径说明表",
            icon: IconFileSpreadsheet,
            onSelect: () => void handleExportXlsx(),
          },
          {
            id: "matrix-csv",
            label: "下载数据表",
            description: "对照表原始数据，可用 Excel 直接打开",
            icon: IconTable,
            onSelect: handleExportTableData,
          },
        ];
      case "specification":
        return [
          {
            id: "spec-csv",
            label: "下载规格表",
            description: "逐项参数与依据标准清单，可用 Excel 直接打开",
            icon: IconFileSpreadsheet,
            onSelect: handleExportTableData,
          },
          {
            id: "spec-pptx",
            label: "下载演示文稿",
            description: "汇报用单页幻灯片，支持在演示软件中编辑",
            icon: IconPresentation,
            onSelect: () => void handleExportPptx(),
          },
        ];
      case "enterprise_pool":
        return [
          {
            id: "pool-csv",
            label: "下载企业名录",
            description: "含板块、排名代码、地区、主营领域与官网清单",
            icon: IconFileSpreadsheet,
            onSelect: handleExportTableData,
          },
        ];
      case "product_gallery":
        return [
          {
            id: "gallery-csv",
            label: "下载产品清单",
            description: "含产品名称、企业、通道、领域与注册证号",
            icon: IconFileSpreadsheet,
            onSelect: handleExportTableData,
          },
        ];
      case "chart":
      default:
        return [
          {
            id: "chart-csv",
            label: "下载数据表",
            description: "图表底层完整统计数据，可用 Excel 直接打开",
            icon: IconFileSpreadsheet,
            onSelect: handleExportTableData,
          },
          {
            id: "chart-png",
            label: "下载高清图表",
            description: "高分辨率图表图片，适合直接插入文档与汇报",
            icon: IconPhoto,
            onSelect: () => void handleExportPng(),
          },
          {
            id: "chart-svg",
            label: "下载出版矢量图",
            description: "无损缩放矢量图形，适合印刷与专业排版",
            icon: IconDownload,
            onSelect: () => void handleExportSvg("publication"),
          },
          {
            id: "chart-pptx",
            label: "下载演示文稿",
            description: "含原生可编辑图表的汇报幻灯片页面",
            icon: IconPresentation,
            onSelect: () => void handleExportPptx(),
          },
        ];
    }
  })();

  const citationActions: ExportActionItem[] = [
    {
      id: "cite-gbt7714",
      label: "复制标准引文（GB/T 7714）",
      description: "符合国家文后参考文献著录规则",
      icon: IconCopy,
      onSelect: () => void handleCopyCitation("gbt7714", "标准引文（GB/T 7714）"),
    },
    {
      id: "cite-brief",
      label: "复制来源标注",
      description: "简短出处说明，适合图表底注与公文引用",
      icon: IconCopy,
      onSelect: () => void handleCopyCitation("brief", "来源标注"),
    },
    {
      id: "cite-url",
      label: "复制页面链接",
      description: "复制当前页面完整网址",
      icon: IconLink,
      onSelect: () => void handleCopyPerspectiveUrl(),
    },
  ];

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

  function renderMainContent() {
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
          <div className="grid gap-5">
            <div
              role="toolbar"
              aria-label="统计图表操作"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="图表与数据表视图切换"
                  className="inline-flex h-7 overflow-hidden rounded-sm border border-border-strong bg-surface"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === "chart"}
                    onClick={() => handleViewModeChange("chart")}
                    className={cn(
                      "inline-flex h-full cursor-pointer items-center gap-1 px-2.5 caption font-semibold transition-colors focus-ring-inset",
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
                      "inline-flex h-full cursor-pointer items-center gap-1 border-l border-border-strong px-2.5 caption font-semibold transition-colors focus-ring-inset",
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
                      <SelectTrigger className="h-7 w-auto min-w-36 rounded-sm border-border-strong bg-surface caption" aria-label="起始期间">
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
                      <SelectTrigger className="h-7 w-auto min-w-44 rounded-sm border-border-strong bg-surface caption" aria-label="截止期间">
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
                    恢复默认
                  </Button>
                )}
              </div>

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
                      <span className="label text-brand-navy">图表类型</span>
                      <div className="flex flex-wrap gap-1.5">
                        {stat!.visualization.allowed_chart_types.map((ct: ChartTypeId) => (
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
                        <span className="label text-brand-navy">显示指标</span>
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
                            ["none", "默认排序"],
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
                          htmlFor={`toggle-labels-${stat!.statistic_id}`}
                          className="caption font-semibold text-ink"
                        >
                          显示数值标签
                        </label>
                        <Checkbox
                          id={`toggle-labels-${stat!.statistic_id}`}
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
            </div>

            <StatisticFigure
              key={stat!.statistic_id}
              variant="bare"
              statistic={stat!}
              viewMode={viewMode}
              onViewModeChange={handleViewModeChange}
              viewState={viewState}
              onViewStateChange={handleViewStateChange}
              height={360}
            />
          </div>
        );
    }
  }

  const hasEntityLinks =
    (stat.entity_refs.enterprises?.length ?? 0) > 0 ||
    (stat.entity_refs.product_models?.length ?? 0) > 0 ||
    (stat.entity_refs.hs_codes?.length ?? 0) > 0;

  return (
    <div className="w-full bg-surface">
      {/* 1. 白底页头带：精简面包屑 + 标题与原生 WAI-ARIA Disclosure「导出与引文」+ 按需导语 + 单行静谧元信息 */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-content gap-3 px-4 py-6 md:px-8 md:py-7">
          <Breadcrumbs
            items={[
              { label: "统计成果库", href: "/statistics" },
              { label: formLabel },
            ]}
          />

          {isRetiredArchive && (
            <Notice
              tone="warning"
              title="该成果已从现行发布目录归档下线（保留历史引文只读核验）"
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link to="/statistics">返回现行成果库</Link>
                </Button>
              }
            >
              该早期版本成果已由经过官方原件或海关实采核验的现行版本替代，本页面仅用于支持既有报告与引文的只读核对。
            </Notice>
          )}

          {isHistoricalVersion && (
            <Notice
              tone="info"
              title={`当前查看历史归档版本（${stat.published_at.slice(0, 10)}）`}
              action={
                <Button variant="secondary" size="sm" onClick={() => void setVParam(null)}>
                  切换至现行版本
                </Button>
              }
            >
              历史归档数据已冻结保存，确保既有研究报告与引文读数在后续更新后仍可核验。
            </Notice>
          )}

          <header className="grid gap-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <h1 className="min-w-0 flex-1 title-page text-ink">{projected.title}</h1>

              <div
                ref={exportContainerRef}
                onKeyDown={handleExportContainerKeyDown}
                onBlur={handleExportContainerBlur}
                className="relative shrink-0"
              >
                <button
                  ref={exportTriggerRef}
                  type="button"
                  data-testid="btn-stat-export-menu"
                  aria-expanded={exportOpen}
                  aria-controls={exportPanelId}
                  disabled={exportBusy !== null}
                  title={copyMessage ?? undefined}
                  onClick={() => setExportOpen((prev) => !prev)}
                  className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 body-sm font-semibold text-ink transition-colors hover:border-brand-navy hover:text-brand-navy disabled:cursor-not-allowed disabled:opacity-60 focus-ring"
                >
                  {copyMessage ? (
                    <>
                      <IconCheck size={14} aria-hidden="true" className="shrink-0 text-brand-navy" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <IconDownload size={15} aria-hidden="true" className="shrink-0 text-brand-navy" />
                      <span>{exportBusy !== null ? "生成中…" : "导出与引文"}</span>
                      <IconChevronDown
                        size={14}
                        aria-hidden="true"
                        className={cn(
                          "shrink-0 text-ink-muted transition-transform duration-150 ease-out",
                          exportOpen && "rotate-180",
                        )}
                      />
                    </>
                  )}
                </button>

                {exportOpen && (
                  <div
                    id={exportPanelId}
                    data-slot="stat-export-menu"
                    className="absolute right-0 top-full z-(--z-dropdown) mt-1.5 w-80 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal"
                  >
                    <ul className="divide-y divide-border py-1">
                      {downloadActions.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setExportOpen(false);
                                item.onSelect();
                              }}
                              className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                            >
                              <ItemIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                              <span className="min-w-0 flex-1">
                                <span className="block body-sm font-semibold text-ink">{item.label}</span>
                                <span className="mt-0.5 block caption text-ink-muted">{item.description}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <ul className="divide-y divide-border border-t border-border-strong py-1">
                      {citationActions.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setExportOpen(false);
                                item.onSelect();
                              }}
                              className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                            >
                              <ItemIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                              <span className="min-w-0 flex-1">
                                <span className="block body-sm font-semibold text-ink">{item.label}</span>
                                <span className="mt-0.5 block caption text-ink-muted">{item.description}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {isChartForm && (
              <div data-testid="stat-headline" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="title-sub tabular-nums text-brand-navy">{headline.valueText}</span>
                <span className="body-sm text-ink-muted">{headline.metaText}</span>
              </div>
            )}

            {showHeaderInsight && <p className="max-w-3xl body text-ink-muted">{stat.insight}</p>}

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pt-0.5 caption text-ink-muted">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                <span>统计期间：{stat.coverage.time_span}</span>
                {stat.coverage.sample_scope && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{stat.coverage.sample_scope}</span>
                  </>
                )}
              </div>
              {workbenchDrills[0] && (
                <Link
                  to={workbenchDrills[0].href}
                  className="shrink-0 font-semibold text-link hover:underline focus-ring"
                >
                  {workbenchDrills[0].label} →
                </Link>
              )}
            </div>

            <span role="status" aria-live="polite" className="sr-only">
              {copyMessage ?? ""}
            </span>
          </header>
        </div>
      </section>

      {/* 2. 单一主内容区：零卡片套娃、直铺 1200px 白纸 */}
      <section className="bg-surface">
        <div className="mx-auto w-full max-w-content px-4 py-7 md:px-8 md:py-9">{renderMainContent()}</div>
      </section>

      {/* 3. 统一页尾溯源带：静谧双列键值对（无外框卡片） */}
      <section id="sec-traceability" className="border-t border-border bg-surface-sunken">
        <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8">
          <div className="grid gap-8 md:grid-cols-2">
            {/* 左列：指标溯源 */}
            <div data-testid="stat-indicator-traceability" className="grid content-start gap-3">
              <h2 className="border-b border-border pb-2 body-sm font-bold text-brand-navy">指标溯源</h2>
              <ul className="grid gap-2.5 body-sm text-ink-muted">
                {primaryClusterLabel && (
                  <li>
                    <strong className="font-semibold text-ink">所属指标簇：</strong>
                    {primaryClusterLabel}
                  </li>
                )}

                {v3Indicators.length > 0 && (
                  <li className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <strong className="font-semibold text-ink">对应 V3.0 指标：</strong>
                    {v3Indicators.map((ind, idx) => (
                      <span key={ind.seq}>
                        {idx > 0 && "、"}
                        <Link to={`/system/${ind.seq}`} className="text-link hover:underline focus-ring">
                          {ind.seq} {ind.name}
                        </Link>
                      </span>
                    ))}
                  </li>
                )}

                {citedByReports.length > 0 && (
                  <li className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                    <strong className="font-semibold text-ink">被深度报告引用：</strong>
                    {citedByReports.map((rep, idx) => (
                      <span key={`${rep.slug}-${rep.pinned_version ?? idx}`}>
                        {idx > 0 && "、"}
                        <Link
                          to={`/reports/${encodeURIComponent(rep.slug)}`}
                          className="font-semibold text-link hover:underline focus-ring"
                        >
                          {rep.title}
                        </Link>
                      </span>
                    ))}
                  </li>
                )}

                {workbenchDrills.length > 0 && (
                  <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <strong className="font-semibold text-ink">明细查询：</strong>
                    {workbenchDrills.map((drill) => (
                      <Link
                        key={drill.href}
                        to={drill.href}
                        className="font-semibold text-link hover:underline focus-ring"
                      >
                        {drill.label} →
                      </Link>
                    ))}
                  </li>
                )}

                {hasEntityLinks && (
                  <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <strong className="font-semibold text-ink">关联档案：</strong>
                    {stat.entity_refs.enterprises?.map((entSlug) => (
                      <TextLink key={entSlug} to={`/enterprises/${encodeURIComponent(entSlug)}`} className="body-sm">
                        {formatEntityEnterpriseName(entSlug)}
                      </TextLink>
                    ))}
                    {stat.entity_refs.product_models?.map((mdlSlug) => (
                      <TextLink key={mdlSlug} to={`/products/${encodeURIComponent(mdlSlug)}`} className="body-sm">
                        {formatEntityModelName(mdlSlug)}
                      </TextLink>
                    ))}
                    {stat.entity_refs.hs_codes && stat.entity_refs.hs_codes.length > 0 && (
                      <TextLink
                        to={`/trade?tab=hs&q=${encodeURIComponent(stat.entity_refs.hs_codes[0]!)}#trade-query`}
                        className="body-sm"
                      >
                        海关税号（{stat.entity_refs.hs_codes.join("、")}）
                      </TextLink>
                    )}
                  </li>
                )}
              </ul>
            </div>

            {/* 右列：统计口径与说明 */}
            <div aria-labelledby="sec-sources" className="grid content-start gap-3">
              <h2 id="sec-sources" className="border-b border-border pb-2 body-sm font-bold text-brand-navy">
                统计口径与说明
              </h2>
              <ul className="grid gap-2.5 body-sm text-ink-muted">
                {stat.sources.map((src, idx) => (
                  <li key={idx}>
                    <strong className="font-semibold text-ink">数据来源：</strong>
                    {src.organization}《{src.document_title}》
                    {src.page_or_section ? `（${src.page_or_section}）` : ""}
                    {src.source_url && (
                      <>
                        {" "}
                        <a
                          href={src.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-semibold text-link hover:underline focus-ring"
                        >
                          原文
                          <IconExternalLink size={12} aria-hidden="true" />
                        </a>
                      </>
                    )}
                  </li>
                ))}

                <li>
                  <strong className="font-semibold text-ink">口径说明：</strong>
                  {stat.methodology.definition}
                </li>

                <li>
                  <strong className="font-semibold text-ink">覆盖范围：</strong>
                  {stat.coverage.time_span} · {stat.coverage.geographic_scope} · {stat.coverage.sample_scope}
                </li>

                {stat.methodology.methodology_breaks.map((brk) => (
                  <li key={`${brk.effective_period}-${brk.short_label}`}>
                    <strong className="font-semibold text-ink">口径调整（{brk.effective_period}）：</strong>
                    {brk.explanation}{" "}
                    <Tag size="sm" tone={brk.comparability === "non_comparable" ? "danger" : "neutral"}>
                      {describeMethodologyComparability(brk.comparability)}
                    </Tag>
                  </li>
                ))}

                {stat.methodology.prohibited_inferences.length > 0 && (
                  <li>
                    <strong className="font-semibold text-ink">注意事项：</strong>
                    {stat.methodology.prohibited_inferences.join(" ")}
                  </li>
                )}

                {versions.length > 0 && (
                  <li className="flex flex-wrap items-center gap-1.5" role="group" aria-label="版本切换">
                    <strong className="font-semibold text-ink">发布版本：</strong>
                    {versions.map((ver) => {
                      const isSelected = ver.version === stat.version;
                      const isLatest = ver.version === latestVersion;
                      const day = ver.published_at.slice(0, 10);
                      const hasSameDayConflict = (versionDateCounts.get(day) ?? 0) > 1;
                      const label = hasSameDayConflict
                        ? `${day}（${ver.version}${isLatest ? " · 现行" : ""}）`
                        : `${day}${isLatest ? "（现行）" : ""}`;
                      return (
                        <button
                          key={ver.version}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => void setVParam(isLatest ? null : ver.version)}
                          className={cn(
                            "h-6 cursor-pointer rounded-sm border px-2 caption tabular-nums transition-colors focus-ring",
                            isSelected
                              ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                              : "border-border-strong bg-surface text-ink hover:border-brand-navy",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* 精简相关成果（单行紧凑清单） */}
          {related.length > 0 && (
            <div aria-labelledby="sec-related-stats" className="grid gap-2.5 border-t border-border pt-6">
              <h2 id="sec-related-stats" className="body-sm font-bold text-brand-navy">
                相关统计成果
              </h2>
              <ul className="divide-y divide-border border-y border-border">
                {related.slice(0, 4).map((rel) => {
                  const relForm: StatisticOutputForm = rel.output_form ?? "chart";
                  return (
                    <li
                      key={rel.statistic_id}
                      className="flex flex-wrap items-baseline justify-between gap-3 py-2.5 transition-colors hover:bg-surface"
                    >
                      <div className="flex min-w-0 flex-1 items-baseline gap-3">
                        <span className="w-20 shrink-0 caption font-semibold text-ink-muted">
                          {STATISTIC_OUTPUT_FORM_LABEL[relForm]}
                        </span>
                        <Link
                          to={`/statistics/${encodeURIComponent(rel.statistic_id)}`}
                          className="truncate body-sm font-semibold text-ink hover:text-brand-navy hover:underline focus-ring"
                        >
                          {rel.title}
                        </Link>
                      </div>
                      <span className="shrink-0 body-sm font-semibold tabular-nums text-brand-navy">
                        {formatHeadlineKpi(rel.summary_kpi.headline_value, rel.summary_kpi.unit)}
                      </span>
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
