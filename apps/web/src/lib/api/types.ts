/** 接口数据类型来自 packages/shared，前后端共用 */
export type {
  ApiErrorBody,
  CatalogDetailResponse,
  CatalogKind,
  CatalogPage,
  CatalogQuery,
  CatalogRecord,
  ChartTypeId,
  CitationStyle,
  ClinicalActivationItem,
  Cluster,
  ClusterStats,
  ConcentrationMetrics,
  CsvWriteMode,
  EntityRelation,
  GlobalSearchResult,
  Health,
  ImportBatch,
  ImportBatchSummary,
  ImportResult,
  ImportStatus,
  Indicator,
  IndicatorListItem,
  MethodologyBreak,
  MetricModeKey,
  MetricModeSpec,
  ModelParameterItem,
  Observation,
  ObservationPage,
  ObservationQuery,
  ObservationSearchHit,
  ObsStatus,
  Phase,
  ProjectedPoint,
  ProjectedSeries,
  ProjectedStatisticView,
  ProjectedTableRow,
  ReferenceLineSpec,
  RegCategoryStageCount,
  RegChannelSummary,
  RegChannelType,
  RegDocType,
  RegErrorCode,
  RegFieldValidationError,
  RegImportCounts,
  RegImportErrorItem,
  RegImportPayload,
  RegImportResponse,
  RegImportTarget,
  RegIndicatorId,
  RegRegionStageCount,
  RegReviewStage,
  RegSearchEntryKind,
  RegSearchHit,
  RegSourceDocSummary,
  RegSourceDocument,
  RegSpecialReview,
  RegSpecialReviewDetail,
  RegSpecialReviewListItem,
  RegSpecialReviewListResponse,
  RegStageCounts,
  RegSummaryResponse,
  RegUdiItem,
  RegUdiListResponse,
  RegUdiSummary,
  RegV3Seq,
  RegYearCount,
  ReportChapterSpec,
  RowError,
  Statistic,
  StatisticDataset,
  StatisticDetailResponse,
  StatisticDimensionMeta,
  StatisticListItem,
  StatisticListPage,
  StatisticListQuery,
  StatisticSeries,
  StatisticSourceRef,
  StatisticSummaryKpi,
  StatisticVersionEntry,
  StatisticVersionsResponse,
  StatisticViewState,
  Stats,
  TemplateType,
  TradeBatchListItem,
  TradeCategoryStat,
  TradeCoverageCell,
  TradeCoverageCellStatus,
  TradeCoverageMatrixResponse,
  TradeCoverageMonthSummary,
  TradeFlow,
  TradeGrouping,
  TradeHsItemStat,
  TradeImportCoverage,
  TradeImportManifest,
  TradeImportResponse,
  TradeOverviewEmpty,
  TradeOverviewPublished,
  TradeOverviewResponse,
  TradePartnerStat,
  TradePublishStatus,
  TradeRegimeStat,
  TradeRegionStat,
  TradeSourceBatchRef,
  TradeTrendPoint,
  UdiPackageSpec,
  UnifiedSearchHit,
} from "@mdes/shared";

import type { RegChannelType, RegReviewStage } from "@mdes/shared";

export type RegSpecialReviewQuery = {
  channel?: RegChannelType;
  stage?: RegReviewStage;
  category?: string;
  region?: string;
  apply_year?: number;
  approval_year?: number;
  enterprise_slug?: string;
  has_review_report?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
};

export type RegUdiQuery = {
  reg_no?: string;
  enterprise_slug?: string;
  model_slug?: string;
  category_code?: string;
  q?: string;
  limit?: number;
  offset?: number;
};
