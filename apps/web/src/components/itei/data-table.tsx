import { Fragment, useCallback, useId, useMemo, useState, type ReactNode } from "react";
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import {
  IconAlertTriangle,
  IconArrowsSort,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconSortAscending,
  IconSortDescending,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "./format";

export type DataTableColumn<T extends RowData> = {
  key: string;
  title: string;
  /** number：右对齐、等宽数字、千分位；code：等宽字体；status：放 Tag（sm） */
  type?: "text" | "number" | "code" | "status";
  align?: "left" | "right" | "center";
  /** 取值，默认 row[key] */
  value?: (row: T) => unknown;
  /** 自定义单元格；不传则按 type 格式化 value */
  cell?: (row: T) => ReactNode;
  /** number 列的小数位 */
  digits?: number;
  sortable?: boolean;
  /** 窄屏卡片的标题列（默认第一列） */
  primary?: boolean;
  /** 窄屏卡片里不显示 */
  hideOnCard?: boolean;
  /** 桌面表格固定列宽类名（如 w-16、w-28、w-44），配合 fixedLayout 保证多表对齐 */
  colClassName?: string;
};

export type DataTablePagination = {
  /** 从 0 开始 */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

export type DataTableClientPagination = {
  /** 默认每页条数（默认 12） */
  defaultPageSize?: number;
  /** 可选每页条数列表（默认 [12, 20, 50]） */
  pageSizeOptions?: readonly number[];
  /** 外部筛选或上下文依赖变更时自动回到第 0 页 */
  resetDeps?: readonly unknown[];
};

export type DataTableProps<T extends RowData> = {
  columns: DataTableColumn<T>[];
  data: readonly T[];
  getRowId?: (row: T, index: number) => string;
  /** 表格用途，读屏用；也作为表格标题（视觉隐藏） */
  caption: string;
  loading?: boolean;
  /** 请求失败时的提示，与空数据区分开 */
  error?: ReactNode;
  empty?: ReactNode;
  dense?: boolean;
  /** 开启 table-fixed 与 colgroup，确保同页多张分组子表列宽严格一致 */
  fixedLayout?: boolean;
  /** 横向滚动时固定首列 */
  stickyFirstColumn?: boolean;
  /** 服务端排序：传入后不在前端排序 */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  pagination?: DataTablePagination;
  /** 客户端分页：在全量过滤与全量排序之后切片，桌面与移动共享同一状态 */
  clientPagination?: DataTableClientPagination;
  /** 行内展开详情内容：桌面端在下方插入全宽详情行，移动端嵌在卡片底部 */
  renderDetail?: (row: T) => ReactNode;
  /** 展开/收起详情按钮的无障碍标签 */
  detailToggleLabel?: (row: T) => string;
  className?: string;
};

const DEFAULT_CLIENT_PAGE_SIZE = 12;
const DEFAULT_CLIENT_PAGE_SIZE_OPTIONS = [12, 20, 50] as const;
const EMPTY_RESET_DEPS: readonly unknown[] = [];

function shallowArrayEqual(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function sortingKey(s: SortingState): string {
  return s.map((item) => `${item.id}:${item.desc ? "desc" : "asc"}`).join(",");
}

function sanitizeDomIdPart(raw: string): string {
  return raw.replace(/\s+/g, "-");
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});

function readValue<T extends RowData>(column: DataTableColumn<T>, row: T): unknown {
  return column.value ? column.value(row) : (row as Record<string, unknown>)[column.key];
}

function renderCell<T extends RowData>(column: DataTableColumn<T>, row: T): ReactNode {
  if (column.cell) return column.cell(row);
  const v = readValue(column, row);
  if (column.type === "number") return formatNumber(typeof v === "number" ? v : v == null ? null : Number(v), column.digits);
  if (v === null || v === undefined || v === "") return "—";
  return String(v);
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || v === "—";

function alignOf<T extends RowData>(column: DataTableColumn<T>) {
  return column.align ?? (column.type === "number" ? "right" : "left");
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

/**
 * ITEI DataTable（基于 TanStack Table，参考 tablecn）：
 * - 表头 surface-sunken + brand-navy 字 + 2px brand-sky 下边线；偶数行 surface-sunken；无竖线
 * - 数字列右对齐、等宽数字、千分位；编码列等宽字体；状态列放 Tag
 * - 加载、空数据、请求失败三种状态分开显示，失败不会被当成空数据
 * - 窄屏改为卡片列表，不缩小字号；卡片里不显示空的纯值字段
 */
export function DataTable<T extends RowData>({
  columns,
  data,
  getRowId,
  caption,
  loading,
  error,
  empty = "暂无数据",
  dense,
  fixedLayout,
  stickyFirstColumn,
  sorting: controlledSorting,
  onSortingChange,
  pagination,
  clientPagination,
  renderDetail,
  detailToggleLabel,
  className,
}: DataTableProps<T>) {
  const rawTableId = useId();
  const tableId = useMemo(() => {
    const clean = rawTableId.replace(/[^a-zA-Z0-9_-]/g, "");
    return clean || "dt";
  }, [rawTableId]);

  const [innerSorting, setInnerSorting] = useState<SortingState>([]);
  const sorting = controlledSorting ?? innerSorting;
  const manual = controlledSorting !== undefined;

  const useClientPagination = Boolean(clientPagination && !pagination);
  const initialPageSize =
    clientPagination?.defaultPageSize ??
    clientPagination?.pageSizeOptions?.[0] ??
    DEFAULT_CLIENT_PAGE_SIZE;
  const [clientPage, setClientPage] = useState(0);
  const [clientPageSize, setClientPageSize] = useState(initialPageSize);

  const resetDeps = clientPagination?.resetDeps ?? EMPTY_RESET_DEPS;
  const currentSortKey = sortingKey(sorting);
  const [resetTracker, setResetTracker] = useState<{ deps: readonly unknown[]; sortKey: string }>(() => ({
    deps: [...resetDeps],
    sortKey: currentSortKey,
  }));

  let effectiveClientPage = clientPage;
  if (
    useClientPagination &&
    (!shallowArrayEqual(resetTracker.deps, resetDeps) || resetTracker.sortKey !== currentSortKey)
  ) {
    setResetTracker({ deps: [...resetDeps], sortKey: currentSortKey });
    if (clientPage !== 0) {
      setClientPage(0);
    }
    effectiveClientPage = 0;
  }

  const normalizedPageSizeOptions = useMemo(() => {
    const base =
      clientPagination?.pageSizeOptions && clientPagination.pageSizeOptions.length > 0
        ? [...clientPagination.pageSizeOptions]
        : [...DEFAULT_CLIENT_PAGE_SIZE_OPTIONS];
    if (!base.includes(clientPageSize)) {
      base.push(clientPageSize);
    }
    return Array.from(new Set(base)).sort((a, b) => a - b);
  }, [clientPagination?.pageSizeOptions, clientPageSize]);

  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());
  const toggleRow = useCallback((rowId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }, []);

  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return columns.map((col) =>
      helper.accessor((row: T) => readValue(col, row), {
        id: col.key,
        header: col.title,
        enableSorting: Boolean(col.sortable),
        sortFn: col.type === "number" ? "basic" : "alphanumeric",
      }),
    );
  }, [columns]);

  const table = useTable({
    features,
    columns: defs,
    data: data as T[],
    getRowId: getRowId ? (row: T, index: number) => getRowId(row, index) : undefined,
    state: { sorting },
    manualSorting: manual,
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (!manual) setInnerSorting(next);
      onSortingChange?.(next);
    },
  });

  const allRows = table.getRowModel().rows;
  const clientTotalPages = Math.max(1, Math.ceil(allRows.length / clientPageSize));
  const safeClientPage = Math.min(effectiveClientPage, clientTotalPages - 1);
  const rows = useClientPagination
    ? allRows.slice(safeClientPage * clientPageSize, (safeClientPage + 1) * clientPageSize)
    : allRows;

  const hasDetail = Boolean(renderDetail);
  const totalColumns = columns.length + (hasDetail ? 1 : 0);

  const byKey = new Map(columns.map((c) => [c.key, c]));
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const status: "loading" | "error" | "empty" | "ready" = loading
    ? "loading"
    : error
      ? "error"
      : allRows.length === 0
        ? "empty"
        : "ready";

  const stateMessage =
    status === "error" ? (
      <div role="alert" className="flex items-start gap-2 text-danger">
        <IconAlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-semibold">错误：</span>
          {error}
        </span>
      </div>
    ) : (
      <span className="text-ink-muted">{empty}</span>
    );

  return (
    <div className={cn("grid min-w-0 gap-3", className)}>
      {/* 桌面：表格 */}
      <div className="hidden min-w-0 md:block">
        <Table dense={dense} className={cn(fixedLayout && "table-fixed")} aria-busy={loading || undefined}>
          <TableCaption className="sr-only">{caption}</TableCaption>
          {fixedLayout && (
            <colgroup>
              {columns.map((col) => (
                <col key={col.key} className={col.colClassName} />
              ))}
              {hasDetail && <col className="w-20" />}
            </colgroup>
          )}
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header, i) => {
                  const col = byKey.get(header.column.id)!;
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  const SortIcon = sorted === "asc" ? IconSortAscending : sorted === "desc" ? IconSortDescending : IconArrowsSort;
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined}
                      className={cn(ALIGN[alignOf(col)], stickyFirstColumn && i === 0 && "sticky left-0 z-1")}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 focus-ring",
                            alignOf(col) === "right" && "flex-row-reverse",
                          )}
                        >
                          {col.title}
                          <SortIcon className={cn("size-4", sorted ? "text-brand-navy" : "text-ink-muted")} aria-hidden="true" />
                        </button>
                      ) : (
                        col.title
                      )}
                    </TableHead>
                  );
                })}
                {hasDetail && <TableHead className="w-20 text-right">详情</TableHead>}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody manualStripe>
            {status === "loading" &&
              Array.from({ length: 5 }, (_, r) => (
                <TableRow key={`skeleton-${r}`} data-skeleton="">
                  {columns.map((col) => (
                    <TableCell key={col.key}>
                      <Skeleton className={cn("h-4", alignOf(col) === "right" ? "ml-auto w-16" : "w-3/4")} />
                    </TableCell>
                  ))}
                  {hasDetail && (
                    <TableCell className="w-20 text-right">
                      <Skeleton className="ml-auto h-4 w-10" />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            {(status === "error" || status === "empty") && (
              <TableRow>
                <TableCell colSpan={totalColumns} className="py-8 text-center">
                  <div className="inline-flex">{stateMessage}</div>
                </TableCell>
              </TableRow>
            )}
            {status === "ready" &&
              rows.map((row, rowIndex) => {
                const parity = rowIndex % 2 === 1 ? "even" : "odd";
                const isExpanded = hasDetail && expandedIds.has(row.id);
                const safeRowId = sanitizeDomIdPart(row.id);
                const desktopDetailId = `${tableId}-desktop-detail-${safeRowId}`;
                const toggleLabel = detailToggleLabel
                  ? detailToggleLabel(row.original)
                  : isExpanded
                    ? "收起详情"
                    : "展开详情";
                return (
                  <Fragment key={row.id}>
                    <TableRow
                      data-row-parity={parity}
                      className="group/row data-[row-parity=even]:bg-surface-sunken"
                    >
                      {columns.map((col, i) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            ALIGN[alignOf(col)],
                            col.type === "number" && "whitespace-nowrap tabular-nums",
                            col.type === "code" && "code whitespace-nowrap",
                            stickyFirstColumn &&
                              i === 0 &&
                              "sticky left-0 z-1 bg-surface group-data-[row-parity=even]/row:bg-surface-sunken",
                          )}
                        >
                          {renderCell(col, row.original)}
                        </TableCell>
                      ))}
                      {hasDetail && (
                        <TableCell className="w-20 text-right whitespace-nowrap">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={desktopDetailId}
                            aria-label={toggleLabel}
                            onClick={() => toggleRow(row.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
                          >
                            <span>{isExpanded ? "收起" : "详情"}</span>
                            <IconChevronDown
                              size={14}
                              aria-hidden="true"
                              className={cn(
                                "shrink-0 transition-transform duration-150 ease-out",
                                isExpanded && "rotate-180",
                              )}
                            />
                          </button>
                        </TableCell>
                      )}
                    </TableRow>
                    {hasDetail && isExpanded && (
                      <TableRow data-detail-row="true" className="bg-surface">
                        <TableCell colSpan={totalColumns} className="p-0">
                          <div
                            id={desktopDetailId}
                            data-slot="table-detail-panel"
                            className="border-l-2 border-l-brand-navy bg-surface-raised px-4 py-3.5"
                          >
                            {renderDetail!(row.original)}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
          </TableBody>
        </Table>
      </div>

      {/* 窄屏：开放式横线列表（无四边框卡片墙） */}
      <div className="min-w-0 md:hidden" aria-busy={loading || undefined}>
        <p className="sr-only">{caption}</p>
        {status === "loading" && (
          <ul className="divide-y divide-border border-y border-border">
            {Array.from({ length: 3 }, (_, r) => (
              <li key={r} className="grid gap-2 py-3.5">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-2/3" />
              </li>
            ))}
          </ul>
        )}
        {(status === "error" || status === "empty") && (
          <div className="border-y border-border py-4 body">{stateMessage}</div>
        )}
        {status === "ready" && (
          <ul className="divide-y divide-border border-y border-border">
            {rows.map((row) => {
              const isExpanded = hasDetail && expandedIds.has(row.id);
              const safeRowId = sanitizeDomIdPart(row.id);
              const mobileDetailId = `${tableId}-mobile-detail-${safeRowId}`;
              const toggleLabel = detailToggleLabel
                ? detailToggleLabel(row.original)
                : isExpanded
                  ? "收起详情"
                  : "展开详情";
              return (
                <li key={row.id} className="grid min-w-0 gap-2.5 py-3.5">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div
                      className={cn(
                        "min-w-0 flex-1 title-nav break-words text-brand-navy",
                        primary.type === "code" && "code font-bold",
                      )}
                    >
                      {renderCell(primary, row.original)}
                    </div>
                    {hasDetail && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={mobileDetailId}
                        aria-label={toggleLabel}
                        onClick={() => toggleRow(row.id)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 py-1 caption font-semibold text-brand-navy transition-colors hover:border-brand-navy focus-ring"
                      >
                        <span>{isExpanded ? "收起" : "详情"}</span>
                        <IconChevronDown
                          size={14}
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 transition-transform duration-150 ease-out",
                            isExpanded && "rotate-180",
                          )}
                        />
                      </button>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {columns
                      .filter((c) => c !== primary && !c.hideOnCard && (c.cell || !isEmpty(readValue(c, row.original))))
                      .map((col) => (
                        <div key={col.key} className="grid min-w-0 content-start gap-0.5">
                          <dt className="caption text-ink-muted">{col.title}</dt>
                          <dd
                            className={cn(
                              "min-w-0 body break-words text-ink",
                              col.type === "number" && "tabular-nums",
                              col.type === "code" && "code",
                            )}
                          >
                            {renderCell(col, row.original)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {hasDetail && isExpanded && (
                    <div
                      id={mobileDetailId}
                      data-slot="table-detail-panel"
                      className="min-w-0 max-w-full border border-border border-l-2 border-l-brand-navy bg-surface-sunken p-3 body-sm break-words text-ink"
                    >
                      {renderDetail!(row.original)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {pagination ? (
        <Pager {...pagination} disabled={loading} />
      ) : (
        useClientPagination &&
        status === "ready" && (
          <Pager
            page={safeClientPage}
            pageSize={clientPageSize}
            total={allRows.length}
            onPageChange={setClientPage}
            pageSizeOptions={normalizedPageSizeOptions}
            onPageSizeChange={(nextSize) => {
              setClientPageSize(nextSize);
              setClientPage(0);
            }}
            disabled={loading}
          />
        )
      )}
    </div>
  );
}

type PagerProps = DataTablePagination & {
  disabled?: boolean;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
};

function Pager({
  page,
  pageSize,
  total,
  onPageChange,
  disabled,
  pageSizeOptions,
  onPageSizeChange,
}: PagerProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="分页" className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="body-sm text-ink-muted tabular-nums">
          共 {formatNumber(total)} 条 · 第 {formatNumber(Math.min(page + 1, pages))} / {formatNumber(pages)} 页
        </span>
        {pageSizeOptions && pageSizeOptions.length > 0 && onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5 body-sm text-ink-muted">
            <span>每页</span>
            <select
              aria-label="每页显示条数"
              value={String(pageSize)}
              disabled={disabled}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) {
                  onPageSizeChange(parsed);
                }
              }}
              className="h-8 rounded-sm border border-border-strong bg-surface px-2 body-sm text-ink tabular-nums focus-ring"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={String(size)}>
                  {size} 条
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={disabled || page <= 0} onClick={() => onPageChange(page - 1)}>
          <IconChevronLeft aria-hidden="true" />
          上一页
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || page + 1 >= pages} onClick={() => onPageChange(page + 1)}>
          下一页
          <IconChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
