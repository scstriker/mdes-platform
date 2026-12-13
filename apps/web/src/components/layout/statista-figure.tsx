import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Link, useInRouterContext, useNavigate } from "react-router";
import { projectStatisticView, type Statistic, type StatisticViewState } from "@mdes/shared";
import {
  IconChartBar,
  IconChevronDown,
  IconDownload,
  IconFileCode,
  IconFileSpreadsheet,
  IconPhoto,
  IconPresentation,
  IconTable,
} from "@tabler/icons-react";
import { Tag, type TagTone } from "@/components/itei";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ChartPointClickPayload } from "@/lib/charts/chart";
import type { ChartOption } from "@/lib/charts/echarts";
import { LazyChart } from "@/lib/charts/lazy-chart";
import { buildStatisticChartOption, makeLabelCoordKey, type ChartPointDatum } from "@/lib/charts/templates";
import type { ChartTheme } from "@/lib/charts/theme";
import { downloadText, toCsv } from "@/lib/download";
import { useResolveRouterHref } from "@/lib/router-href";
import { cn } from "@/lib/utils";

export type StatistaTableColumn = {
  key: string;
  title: string;
  align?: "left" | "right";
};

export type StatistaFigureProps = {
  /** 供首页研判或目录深链锚定 */
  id?: string;
  /** 图序眉标，如 "图 1 · 审评准入趋势" */
  eyebrow?: string;
  /** 结论式主标题（观点先行） */
  title: string;
  /** 可选副标题：明确标注时间跨度、地域口径与计量单位；不传时不渲染 */
  subtitle?: string;
  /** 右上角核心趋势/极值徽标 */
  badge?: {
    label: string;
    tone?: TagTone;
  };
  /** 附加维度切换或筛选器插槽 */
  controls?: ReactNode;
  /** ECharts 配置生成函数 */
  option: (theme: ChartTheme) => ChartOption;
  /** 无障碍图表摘要 */
  ariaLabel: string;
  height?: number;
  /** 提供结构化底层行数据时，自动启用右上角「图表 / 数据表」原地切换与 CSV 导出 */
  tableColumns?: readonly StatistaTableColumn[];
  tableRows?: readonly Record<string, string | number>[];
  /** 导出文件名前缀 */
  exportName?: string;
  /** 权威数据来源说明（完整版，用于 SVG / PNG / CSV 导出溯源） */
  source: string;
  /** 可选：界面底栏精简展示的数据来源；未传时展示完整 source */
  displaySource?: string;
  /** 可选：开启后仅在图卡接近视口（rootMargin: 200px）时才初始化 ECharts */
  deferChartUntilVisible?: boolean;
  /** 可选：CSV 导出首部 # 溯源注释行；未传时默认附 # 图表标题 与 # 数据来源 */
  csvMetaLines?: readonly string[];
  /** 一句话统计口径或对账核验说明 */
  note?: string;
  className?: string;
};

const UTF8_BOM = "\uFEFF";

function normalizeCsvMetaLine(raw: string): string {
  const cleaned = raw.replace(/\uFEFF/g, "").replace(/[\r\n]+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.startsWith("#") ? cleaned : `# ${cleaned}`;
}

/** 生成带首部 # 溯源注释且整份文件仅第 0 字节含唯一 UTF-8 BOM 的图卡 CSV */
export function buildStatistaFigureCsv(opts: {
  title: string;
  source: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  csvMetaLines?: readonly string[];
}): string {
  const metaSource =
    opts.csvMetaLines && opts.csvMetaLines.length > 0
      ? opts.csvMetaLines
      : [`# 图表标题=${opts.title}`, `# 数据来源=${opts.source}`];
  const normalizedMeta = metaSource.map(normalizeCsvMetaLine).filter((line) => line.length > 0);
  // 剥离 toCsv() 头部自带的 BOM，保证整份 CSV 仅第 0 字节存在唯一 UTF-8 BOM
  const csvBody = toCsv(opts.headers, opts.rows).replace(/^\uFEFF+/, "");
  return normalizedMeta.length > 0
    ? `${UTF8_BOM}${normalizedMeta.join("\r\n")}\r\n${csvBody}`
    : `${UTF8_BOM}${csvBody}`;
}

/**
 * 出版物四段式信息图容器（不挂载 data-slot="card"）。
 * SVG / PNG 离屏导出器按需懒加载，避免将 ECharts 引入非图表入口包。
 */
export function StatistaFigure({
  id,
  eyebrow,
  title,
  subtitle,
  badge,
  controls,
  option,
  ariaLabel,
  height = 276,
  tableColumns,
  tableRows,
  exportName = "mdes-figure",
  source,
  displaySource,
  deferChartUntilVisible = false,
  csvMetaLines,
  note,
  className,
}: StatistaFigureProps) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const downloadPanelId = useId();
  const downloadContainerRef = useRef<HTMLDivElement | null>(null);
  const downloadTriggerRef = useRef<HTMLButtonElement | null>(null);
  const downloadOpenRef = useRef(downloadOpen);
  downloadOpenRef.current = downloadOpen;

  const hasTable = Boolean(tableColumns && tableColumns.length > 0 && tableRows && tableRows.length > 0);

  useEffect(() => {
    if (!downloadOpen) return;

    function handleDocKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || !downloadOpenRef.current) return;
      e.preventDefault();
      setDownloadOpen(false);
      downloadTriggerRef.current?.focus();
    }

    function handleDocMouseDown(e: MouseEvent) {
      if (!downloadOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && downloadContainerRef.current && !downloadContainerRef.current.contains(target)) {
        setDownloadOpen(false);
      }
    }

    function handleDocFocusIn(e: FocusEvent) {
      if (!downloadOpenRef.current) return;
      const target = e.target as Node | null;
      if (target && downloadContainerRef.current && !downloadContainerRef.current.contains(target)) {
        setDownloadOpen(false);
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
  }, [downloadOpen]);

  const handleDownloadKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && downloadOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setDownloadOpen(false);
      downloadTriggerRef.current?.focus();
    }
  }, []);

  const handleDownloadBlur = useCallback((e: ReactFocusEvent<HTMLDivElement>) => {
    if (!downloadOpenRef.current) return;
    const next = e.relatedTarget as Node | null;
    if (next && downloadContainerRef.current && !downloadContainerRef.current.contains(next)) {
      setDownloadOpen(false);
    }
  }, []);

  async function handleExportSvg() {
    const { exportOptionFigureSvg } = await import("@/lib/charts/exporters/export-svg-png");
    exportOptionFigureSvg({
      option,
      exportHeight: height,
      eyebrow,
      title,
      subtitle: subtitle ?? "",
      badgeLabel: badge?.label,
      source,
      note,
      filename: `${exportName}.svg`,
      preset: "publication",
    });
  }

  async function handleExportPng() {
    const { exportOptionFigurePng } = await import("@/lib/charts/exporters/export-svg-png");
    await exportOptionFigurePng({
      option,
      exportHeight: height,
      eyebrow,
      title,
      subtitle: subtitle ?? "",
      badgeLabel: badge?.label,
      source,
      note,
      filename: `${exportName}-2x.png`,
      preset: "publication",
      scale: 2,
    });
  }

  function handleExportCsv() {
    if (!tableColumns || !tableRows) return;
    const headers = tableColumns.map((c) => c.title);
    const rows = tableRows.map((r) => tableColumns.map((c) => r[c.key] ?? ""));
    const csv = buildStatistaFigureCsv({
      title,
      source,
      headers,
      rows,
      csvMetaLines,
    });
    downloadText(`${exportName}.csv`, csv);
  }

  return (
    <figure
      id={id}
      className={cn(
        "flex min-w-0 max-w-full flex-col justify-between border border-border border-t-2 border-t-brand-navy bg-surface",
        className,
      )}
    >
      <div className="min-w-0">
        <div
          className={cn(
            "flex flex-wrap justify-between gap-3 border-b border-border px-4 py-3.5 md:px-5",
            eyebrow || subtitle?.trim() ? "items-start" : "items-center",
          )}
        >
          <div className={cn("grid min-w-0 basis-56 flex-1 grid-cols-1", (eyebrow || subtitle?.trim()) && "gap-1")}>
            {eyebrow && <p className="label text-brand-navy">{eyebrow}</p>}
            <h3 className="title-nav text-ink">{title}</h3>
            {subtitle?.trim() ? <p className="body-sm text-ink-muted">{subtitle}</p> : null}
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {badge && (
              <Tag size="sm" tone={badge.tone ?? "info"}>
                {badge.label}
              </Tag>
            )}
            {hasTable && (
              <div
                role="group"
                aria-label="图表与数据表视图切换"
                className="inline-flex h-7 overflow-hidden rounded-sm border border-border-strong bg-surface"
              >
                <button
                  type="button"
                  aria-pressed={mode === "chart"}
                  onClick={() => setMode("chart")}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center gap-1 px-2.5 caption font-semibold transition-colors focus-ring-inset",
                    mode === "chart" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                  )}
                >
                  <IconChartBar size={14} aria-hidden="true" />
                  图表
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "table"}
                  onClick={() => setMode("table")}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center gap-1 border-l border-border-strong px-2.5 caption font-semibold transition-colors focus-ring-inset",
                    mode === "table" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
                  )}
                >
                  <IconTable size={14} aria-hidden="true" />
                  数据表
                </button>
              </div>
            )}
          </div>
        </div>

        {controls && <div className="border-b border-border bg-surface-sunken px-4 py-2 md:px-5">{controls}</div>}

        <div data-slot="figure-canvas" className="px-4 py-3.5 md:px-5">
          {mode === "chart" || !hasTable ? (
            <LazyChart
              option={option}
              ariaLabel={ariaLabel}
              height={height}
              deferUntilVisible={deferChartUntilVisible}
            />
          ) : (
            <Table dense>
              <TableCaption className="sr-only">{title}底层统计数据表</TableCaption>
              <TableHeader>
                <TableRow>
                  {tableColumns!.map((col) => (
                    <TableHead key={col.key} className={col.align === "right" ? "text-right" : "text-left"}>
                      {col.title}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {tableRows!.map((row, idx) => (
                  <TableRow key={idx}>
                    {tableColumns!.map((col) => (
                      <TableCell
                        key={col.key}
                        className={cn(col.align === "right" ? "text-right tabular-nums" : "text-left")}
                      >
                        {row[col.key] ?? "—"}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-border bg-surface-sunken px-4 py-2.5 caption text-ink-muted md:px-5">
        <div className="min-w-0 basis-48 flex-1">
          <span className="font-semibold text-ink">数据来源：</span>
          <span>{displaySource ?? source}</span>
          {note && <span> · 注：{note}</span>}
        </div>
        <div
          ref={downloadContainerRef}
          onKeyDown={handleDownloadKeyDown}
          onBlur={handleDownloadBlur}
          className="relative shrink-0"
        >
          <button
            ref={downloadTriggerRef}
            type="button"
            aria-expanded={downloadOpen}
            aria-controls={downloadPanelId}
            onClick={() => setDownloadOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 caption font-semibold text-link hover:underline focus-ring"
          >
            <IconDownload size={14} aria-hidden="true" />
            <span>下载</span>
            <IconChevronDown
              size={14}
              aria-hidden="true"
              className={cn("shrink-0 transition-transform duration-150 ease-out", downloadOpen && "rotate-180")}
            />
          </button>

          {downloadOpen && (
            <div
              id={downloadPanelId}
              data-slot="figure-download-menu"
              className="absolute right-0 bottom-full z-(--z-dropdown) mb-1.5 w-64 border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal"
            >
              <ul className="divide-y divide-border py-1">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadOpen(false);
                      void handleExportPng();
                    }}
                    className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                  >
                    <IconPhoto size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                    <span className="min-w-0 flex-1">
                      <span className="block body-sm font-semibold text-ink">下载高清图片</span>
                      <span className="mt-0.5 block caption text-ink-muted">适合直接插入 Word 报告或 PPT</span>
                    </span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadOpen(false);
                      void handleExportSvg();
                    }}
                    className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                  >
                    <IconDownload size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                    <span className="min-w-0 flex-1">
                      <span className="block body-sm font-semibold text-ink">下载出版矢量图</span>
                      <span className="mt-0.5 block caption text-ink-muted">放大不失真，适合印刷与专业排版</span>
                    </span>
                  </button>
                </li>
                {hasTable && (
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setDownloadOpen(false);
                        handleExportCsv();
                      }}
                      className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-info-bg focus-ring-inset"
                    >
                      <IconFileSpreadsheet size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-navy" />
                      <span className="min-w-0 flex-1">
                        <span className="block body-sm font-semibold text-ink">下载本图统计数据</span>
                        <span className="mt-0.5 block caption text-ink-muted">表格文件，可直接用 Excel 打开</span>
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

/* ============================================================================
 * StatisticFigure：超轻双层标准统计容器（embedded / bare）
 * ============================================================================ */

type RouterBridge = {
  navigate: (to: string) => void;
  resolveHref: (to: string) => string;
};

function RouterNavigateBridge({ bridgeRef }: { bridgeRef: MutableRefObject<RouterBridge | null> }) {
  const navigate = useNavigate();
  const resolveHref = useResolveRouterHref();
  bridgeRef.current = {
    navigate: (to: string) => {
      void navigate(to);
    },
    resolveHref,
  };
  return null;
}

export type StatisticFigureVariant = "embedded" | "bare";
export type StatisticFigureMode = "chart" | "table";

export type StatisticFigureProps = {
  id?: string;
  /** 仅用于离屏 SVG 出版图卡的可选眉标，不在嵌入页头渲染 */
  eyebrow?: string;
  /** 可选出版图序编号（如 "图 1"），在嵌入页头主标题左侧紧邻渲染，导出时合并入主标题 */
  figureNo?: string;
  /** 可选主标题覆盖文本（如研究报告内嵌图题） */
  titleOverride?: string;
  statistic: Statistic;
  /** 呈现模式：embedded（嵌入图卡，默认）或 bare（纯画布/数据表，供 /statistics/:id 使用） */
  variant?: StatisticFigureVariant;
  /** 受控图表/数据表视图模式 */
  viewMode?: StatisticFigureMode;
  defaultViewMode?: StatisticFigureMode;
  onViewModeChange?: (mode: StatisticFigureMode) => void;
  /** 受控或非受控统计视图参数 */
  viewState?: StatisticViewState;
  defaultViewState?: StatisticViewState;
  onViewStateChange?: (next: StatisticViewState) => void;
  /** 标题与“详情”链接目标；默认链向 /statistics/{statistic_id}，传 null 或 false 时不渲染链接 */
  titleHref?: string | null | false;
  /** 可选页脚附加底注（如研究报告锁定版本标注） */
  footnote?: ReactNode;
  /** 可选“对照最新版”轻链接（供研究报告锁定旧版时使用） */
  compareLatestHref?: string;
  compareLatestLabel?: string;
  /** 可选：所有详情与跳转链接在新窗口打开（用于研究报告阅读页防打断阅读流） */
  openLinksInNewTab?: boolean;
  height?: number;
  compact?: boolean;
  className?: string;
};

function normalizeStatusLabel(label: string): string {
  return label === "非完整期累计" ? "阶段累计" : label;
}

function normalizeRowNote(note: string | null | undefined): string {
  if (!note) return "—";
  return note === "超出 5 条序列上限，图表未画出" ? "未在图中展示" : note;
}

export function StatisticFigure({
  id,
  eyebrow,
  figureNo,
  titleOverride,
  statistic,
  variant = "embedded",
  viewMode,
  defaultViewMode = "chart",
  onViewModeChange,
  viewState,
  defaultViewState,
  onViewStateChange,
  titleHref,
  footnote,
  compareLatestHref,
  compareLatestLabel = "对照最新版",
  openLinksInNewTab = false,
  height,
  compact = false,
  className,
}: StatisticFigureProps) {
  const inRouter = useInRouterContext();
  const routerBridgeRef = useRef<RouterBridge | null>(null);

  const [internalMode, setInternalMode] = useState<StatisticFigureMode>(defaultViewMode);
  const [internalViewState, setInternalViewState] = useState<StatisticViewState>(() => defaultViewState ?? {});
  const [exportBusy, setExportBusy] = useState<"svg" | "png" | "xlsx" | "pptx" | null>(null);
  const [drillState, setDrillState] = useState<{ statId: string; label: string; href: string } | null>(null);

  const drillPrompt = drillState?.statId === statistic.statistic_id ? drillState : null;

  const effectiveMode = viewMode ?? internalMode;
  const effectiveViewState = viewState ?? internalViewState;

  const setMode = useCallback(
    (nextMode: StatisticFigureMode) => {
      if (viewMode === undefined) {
        setInternalMode(nextMode);
      }
      onViewModeChange?.(nextMode);
    },
    [onViewModeChange, viewMode],
  );

  const updateViewState = useCallback(
    (updater: Partial<StatisticViewState> | ((prev: StatisticViewState) => StatisticViewState)) => {
      const next =
        typeof updater === "function" ? updater(effectiveViewState) : { ...effectiveViewState, ...updater };
      if (viewState === undefined) {
        setInternalViewState(next);
      }
      onViewStateChange?.(next);
    },
    [effectiveViewState, onViewStateChange, viewState],
  );

  const projected = useMemo(
    () => projectStatisticView(statistic, effectiveViewState),
    [statistic, effectiveViewState],
  );

  const chartOptionBuilder = useCallback(
    (theme: ChartTheme) => buildStatisticChartOption(statistic, effectiveViewState, theme).option,
    [statistic, effectiveViewState],
  );

  const resolvedHeight = height ?? (compact ? 236 : 296);

  const displayTitle = titleOverride || projected.title;

  const resolvedTitleHref =
    titleHref === undefined
      ? `/statistics/${encodeURIComponent(statistic.statistic_id)}`
      : titleHref || null;

  const showLabels = effectiveViewState.showLabels ?? statistic.visualization.default_show_labels;

  const nonActualSummary = useMemo(() => {
    const labels = new Set<string>();
    for (const s of projected.plottedSeries) {
      for (const pt of s.points) {
        if (pt.status !== "A") {
          labels.add(normalizeStatusLabel(pt.status_label));
        }
      }
    }
    return Array.from(labels);
  }, [projected.plottedSeries]);

  const handlePointClick = useCallback(
    (payload: ChartPointClickPayload) => {
      const datum = (payload.data ?? null) as Partial<ChartPointDatum> | null;
      const seriesKey = datum?.seriesKey;
      const period = datum?.period ?? payload.name;
      const drillHref = datum?.drillHref;

      if (showLabels && seriesKey && period) {
        const key = makeLabelCoordKey(seriesKey, period);
        updateViewState((prev) => {
          const current = new Set(prev.hiddenLabelCoords ?? []);
          if (current.has(key)) {
            current.delete(key);
          } else {
            current.add(key);
          }
          return { ...prev, hiddenLabelCoords: Array.from(current) };
        });
        if (drillHref) {
          setDrillState({
            statId: statistic.statistic_id,
            label: `${datum?.seriesLabel ?? payload.seriesName} · ${period}`,
            href: drillHref,
          });
        }
        return;
      }

      if (drillHref) {
        if (openLinksInNewTab && typeof window !== "undefined") {
          const targetHref = routerBridgeRef.current ? routerBridgeRef.current.resolveHref(drillHref) : drillHref;
          window.open(targetHref, "_blank", "noopener,noreferrer");
        } else if (routerBridgeRef.current) {
          routerBridgeRef.current.navigate(drillHref);
        } else if (typeof window !== "undefined") {
          window.location.assign(drillHref);
        }
      }
    },
    [openLinksInNewTab, showLabels, statistic.statistic_id, updateViewState],
  );

  function handleExportCsv() {
    const denom = statistic.dataset.denominators;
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
      r.note ? normalizeRowNote(r.note) : "",
    ]);
    downloadText(`${statistic.slug || statistic.statistic_id}-v${statistic.version}.csv`, toCsv(headers, rows));
  }

  function handleExportJson() {
    const snapshot = {
      statistic,
      view_state: effectiveViewState,
      projected_view: projected,
    };
    downloadText(
      `${statistic.slug || statistic.statistic_id}-v${statistic.version}.json`,
      JSON.stringify(snapshot, null, 2),
      "application/json;charset=utf-8",
    );
  }

  const exportTitle = figureNo ? `${figureNo}  ${displayTitle}` : titleOverride || undefined;

  async function handleExportSvg(preset: "publication" | "bare") {
    setExportBusy("svg");
    try {
      const { exportStatisticFigureSvg } = await import("@/lib/charts/exporters/export-svg-png");
      exportStatisticFigureSvg(statistic, effectiveViewState, {
        preset,
        ...(figureNo ? { eyebrow: undefined } : eyebrow !== undefined ? { eyebrow } : {}),
        ...(exportTitle ? { title: exportTitle } : {}),
        subtitle: "",
      });
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportPng() {
    setExportBusy("png");
    try {
      const { exportFigurePng } = await import("@/lib/charts/exporters/export-svg-png");
      await exportFigurePng(statistic, effectiveViewState, {
        scale: 2,
        ...(figureNo ? { eyebrow: undefined } : eyebrow !== undefined ? { eyebrow } : {}),
        ...(exportTitle ? { title: exportTitle } : {}),
        subtitle: "",
      });
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportXlsx() {
    setExportBusy("xlsx");
    try {
      const { exportStatisticXlsx } = await import("@/lib/charts/exporters/export-xlsx");
      await exportStatisticXlsx(statistic, effectiveViewState);
    } finally {
      setExportBusy(null);
    }
  }

  async function handleExportPptx() {
    setExportBusy("pptx");
    try {
      const { exportStatisticPptx } = await import("@/lib/charts/exporters/export-pptx");
      await exportStatisticPptx(statistic, effectiveViewState);
    } finally {
      setExportBusy(null);
    }
  }

  const firstSource = statistic.sources[0];

  const hasAnnotationStrip =
    nonActualSummary.length > 0 ||
    projected.unplottedSeries.length > 0 ||
    drillPrompt !== null;

  const renderDataTable = () => {
    const denom = statistic.dataset.denominators;
    const showNoteCol = projected.unplottedSeries.length > 0;
    return (
      <div className="grid gap-2">
        <Table dense>
          <TableCaption className="sr-only">
            {variant === "bare" ? "统计数据表" : `${displayTitle}统计数据表`}
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{projected.periodLabel}</TableHead>
              <TableHead>统计指标</TableHead>
              <TableHead className="text-right">数值</TableHead>
              <TableHead>单位</TableHead>
              <TableHead>数据性质</TableHead>
              {denom && <TableHead className="text-right">{denom.label}</TableHead>}
              {showNoteCol && <TableHead>说明</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {projected.tableRows.map((row) => (
              <TableRow key={`${row.period}-${row.series_key}`}>
                <TableCell className="font-semibold">{row.period}</TableCell>
                <TableCell>
                  <span>{row.series_label}</span>
                  {!row.plotted && <span className="ml-1.5 caption text-ink-muted">（未在图中展示）</span>}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{row.formatted_value}</TableCell>
                <TableCell className="text-ink-muted">{row.unit}</TableCell>
                <TableCell className="text-ink-muted">{normalizeStatusLabel(row.status_label)}</TableCell>
                {denom && <TableCell className="text-right tabular-nums">{row.denominator_text ?? "—"}</TableCell>}
                {showNoteCol && <TableCell className="text-ink-muted">{normalizeRowNote(row.note)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  const renderCanvasContent = () =>
    effectiveMode === "chart" ? (
      <div className="grid gap-2.5">
        <LazyChart
          option={chartOptionBuilder}
          ariaLabel={
            variant === "bare"
              ? `${projected.subtitle || displayTitle}统计图表`
              : projected.subtitle
                ? `${displayTitle}（${projected.subtitle}）`
                : `${displayTitle}统计图表`
          }
          height={resolvedHeight}
          onPointClick={handlePointClick}
        />

        {hasAnnotationStrip && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 caption text-ink-muted">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {nonActualSummary.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-4 border border-dashed border-brand-navy bg-info-bg" />
                  <span>虚线标注：{nonActualSummary.join("、")}</span>
                </span>
              )}
              {projected.unplottedSeries.length > 0 && (
                <span>图表展示前 5 项，全部数据见下表</span>
              )}
            </div>

            {drillPrompt && (
              <span className="inline-flex items-center gap-1.5">
                <span>已选：{drillPrompt.label}</span>
                {inRouter ? (
                  <Link
                    to={drillPrompt.href}
                    target={openLinksInNewTab ? "_blank" : undefined}
                    rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                    className="font-semibold text-link hover:underline focus-ring"
                  >
                    查看详情 →
                  </Link>
                ) : (
                  <a
                    href={drillPrompt.href}
                    target={openLinksInNewTab ? "_blank" : undefined}
                    rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                    className="font-semibold text-link hover:underline focus-ring"
                  >
                    查看详情 →
                  </a>
                )}
              </span>
            )}
          </div>
        )}
      </div>
    ) : (
      renderDataTable()
    );

  if (variant === "bare") {
    return (
      <div
        id={id}
        data-slot="figure-canvas"
        data-statistic-id={statistic.statistic_id}
        className={cn("min-w-0 max-w-full", className)}
      >
        {inRouter && <RouterNavigateBridge bridgeRef={routerBridgeRef} />}
        {renderCanvasContent()}
      </div>
    );
  }

  return (
    <figure
      id={id ?? statistic.slug}
      data-statistic-id={statistic.statistic_id}
      className={cn(
        "flex min-w-0 max-w-full flex-col justify-between border border-border border-t-2 border-t-brand-navy bg-surface",
        className,
      )}
    >
      {inRouter && <RouterNavigateBridge bridgeRef={routerBridgeRef} />}

      <div className="min-w-0">
        {/* 极简页头：单行标题（含可选图序）+ 图表/数据表切换 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 md:px-5">
          <div className="min-w-0 basis-56 flex-1">
            <h3 className="title-sub text-ink">
              {figureNo && <span className="mr-2 font-bold text-brand-navy tabular-nums">{figureNo}</span>}
              {resolvedTitleHref ? (
                inRouter ? (
                  <Link
                    to={resolvedTitleHref}
                    target={openLinksInNewTab ? "_blank" : undefined}
                    rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                    className="hover:text-brand-navy hover:underline focus-ring"
                  >
                    {displayTitle}
                  </Link>
                ) : (
                  <a
                    href={resolvedTitleHref}
                    target={openLinksInNewTab ? "_blank" : undefined}
                    rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                    className="hover:text-brand-navy hover:underline focus-ring"
                  >
                    {displayTitle}
                  </a>
                )
              ) : (
                displayTitle
              )}
            </h3>
          </div>

          <div
            role="group"
            aria-label="图表与数据表视图切换"
            className="inline-flex h-7 shrink-0 overflow-hidden rounded-sm border border-border-strong bg-surface"
          >
            <button
              type="button"
              aria-pressed={effectiveMode === "chart"}
              onClick={() => setMode("chart")}
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 px-2.5 caption font-semibold transition-colors focus-ring",
                effectiveMode === "chart" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
              )}
            >
              <IconChartBar size={14} aria-hidden="true" />
              图表
            </button>
            <button
              type="button"
              aria-pressed={effectiveMode === "table"}
              onClick={() => setMode("table")}
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1 border-l border-border px-2.5 caption font-semibold transition-colors focus-ring",
                effectiveMode === "table" ? "bg-brand-navy text-on-brand" : "text-ink-muted hover:text-ink",
              )}
            >
              <IconTable size={14} aria-hidden="true" />
              数据表
            </button>
          </div>
        </div>

        {/* 画布或内联数据表 */}
        <div data-slot="figure-canvas" className="px-4 py-3.5 md:px-5">
          {renderCanvasContent()}
        </div>
      </div>

      {/* 精简页脚：单行来源（含可选锁定版本底注）+ 右侧对照最新版、下载下拉与详情轻链接 */}
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-surface-sunken px-4 py-2.5 caption text-ink-muted md:px-5">
        <div className="flex min-w-0 basis-48 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            <span className="font-semibold text-ink">数据来源：</span>
            {firstSource ? (
              <span>
                {firstSource.organization}《{firstSource.document_title}》
                {firstSource.page_or_section ? `（${firstSource.page_or_section}）` : ""}
              </span>
            ) : (
              <span>MDES 医疗器械产业数据平台</span>
            )}
          </span>
          {footnote && (
            <span>{typeof footnote === "string" ? `· ${footnote}` : footnote}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {compareLatestHref &&
            (inRouter ? (
              <Link
                to={compareLatestHref}
                target={openLinksInNewTab ? "_blank" : undefined}
                rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                className="caption font-semibold text-link hover:underline focus-ring"
              >
                {compareLatestLabel}
              </Link>
            ) : (
              <a
                href={compareLatestHref}
                target={openLinksInNewTab ? "_blank" : undefined}
                rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                className="caption font-semibold text-link hover:underline focus-ring"
              >
                {compareLatestLabel}
              </a>
            ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={exportBusy !== null}
                className="inline-flex cursor-pointer items-center gap-1 caption font-semibold text-link hover:underline disabled:cursor-not-allowed disabled:opacity-60 focus-ring"
              >
                <IconDownload size={14} aria-hidden="true" />
                {exportBusy !== null ? "生成中…" : "下载"}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuItem onSelect={() => void handleExportPng()}>
                <IconPhoto size={15} />
                下载高清图片 · PNG 栅格图
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExportSvg("publication")}>
                <IconDownload size={15} />
                下载出版图卡 · SVG 矢量图
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExportSvg("bare")}>
                <IconDownload size={15} />
                下载纯图表 · SVG 矢量图
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleExportCsv}>
                <IconFileSpreadsheet size={15} />
                下载本图数据 · UTF-8 CSV 表格
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExportXlsx()}>
                <IconFileSpreadsheet size={15} />
                下载多表底稿 · Excel 工作簿
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExportPptx()}>
                <IconPresentation size={15} />
                下载汇报页面 · 可编辑幻灯片
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleExportJson}>
                <IconFileCode size={15} />
                下载完整快照 · JSON 结构文件
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {resolvedTitleHref &&
            (inRouter ? (
              <Link
                to={resolvedTitleHref}
                target={openLinksInNewTab ? "_blank" : undefined}
                rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                className="caption font-semibold text-link hover:underline focus-ring"
              >
                详情
              </Link>
            ) : (
              <a
                href={resolvedTitleHref}
                target={openLinksInNewTab ? "_blank" : undefined}
                rel={openLinksInNewTab ? "noopener noreferrer" : undefined}
                className="caption font-semibold text-link hover:underline focus-ring"
              >
                详情
              </a>
            ))}
        </div>
      </figcaption>
    </figure>
  );
}
