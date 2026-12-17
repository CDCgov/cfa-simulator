export {
  default as LineChart,
  type LineChartData,
  type Series,
  type Area,
  type AreaSection,
  type AreaSectionLayout,
} from "./LineChart/LineChart.vue";
export {
  default as ChartFacets,
  type ChartFacetsProps,
} from "./ChartFacets/ChartFacets.vue";
export { sharedExtent } from "./_shared/extent.js";
export {
  stackAreas,
  type StackedAreaLayer,
  type StackAreasOptions,
} from "./LineChart/stackAreas.js";
export {
  groupSeries,
  type GroupKey,
  type GroupSeriesColumns,
  type GroupSeriesOptions,
} from "./LineChart/groupSeries.js";
export { SEQUENTIAL_COLORS, type ColorScale } from "./_shared/colorScale.js";
export { CATEGORICAL_COLORS } from "./_shared/palette.js";
export {
  default as BarChart,
  type BarBoxInput,
  type BarChartData,
  type BarChartXInput,
  type BarPeriod,
  type BarSeries,
  type BarSummaryLine,
} from "./BarChart/BarChart.vue";
// Re-exported so a histogram needs no direct @cfasim-ui/shared dependency.
export { binValues, type BinOptions, type Bins } from "@cfasim-ui/shared";
// Likewise for a box plot.
export {
  boxStats,
  type BoxStats,
  type BoxStatsOptions,
} from "@cfasim-ui/shared";
export {
  default as Heatmap,
  type HeatmapProps,
  type HeatmapCell,
  type HeatmapCellLabels,
  type HeatmapAxisItem,
  type HeatmapTooltipProps,
} from "./Heatmap/Heatmap.vue";
export {
  pivotCells,
  type HeatmapMatrix,
  type PivotCellsOptions,
} from "./Heatmap/heatmapLayout.js";
export {
  default as ChoroplethMap,
  type GeoType,
  type StateData,
  type ChoroplethColorScale,
  type ThresholdStop,
  type CategoricalStop,
  type HatchStyle,
  type FocusItem,
  type FocusValue,
  type FocusStyle,
  type RegionsSource,
  type HsaMapping,
  type MapProjection,
  type MapProjectionName,
  type PointPayload,
} from "./ChoroplethMap/ChoroplethMap.vue";
// The projections ChoroplethMap bundles, re-exported so a `projection`
// factory needs no d3-geo dependency of its own.
export {
  geoMercator,
  geoEquirectangular,
  geoEqualEarth,
  type GeoProjection,
} from "d3-geo";
export {
  geoAlbersUsa,
  geoAlbersUsaTerritories,
} from "./_shared/albersUsaTerritories.js";
export { default as ChartTooltip } from "./ChartTooltip/ChartTooltip.vue";
export {
  default as DataTable,
  type TableData,
  type TableRecord,
  type ColumnAlign,
  type ColumnConfig,
  type ColumnWidth,
  type CellSlotProps,
  type CellTemplateFn,
  type CellValue,
  type SortDirection,
  type TableSort,
} from "./DataTable/DataTable.vue";
export type { CityMarker, PlacedCity } from "./ChoroplethMap/cityLayout.js";
export type {
  MapPoint,
  PointCategory,
  PointSizeScale,
  PointStyle,
} from "./ChoroplethMap/pointLayout.js";
export {
  mapThemeDefaults,
  type MapTheme,
  type ResolvedMapTheme,
} from "./_shared/mapTheme.js";
export type { ChartAnnotation, MapAnnotation } from "./_shared/annotations.js";
export type { ChartInterval, IntervalStyle } from "./_shared/intervals.js";
export type { GridStyle, GridLineStyle } from "./_shared/grid.js";
export type {
  ChartMenuItemKey,
  ChartTooltipValue,
  ChartTooltipInterval,
  ChartTooltipBaseProps,
} from "./_shared/chartProps.js";
export { CHART_MENU_ITEM_KEYS } from "./_shared/chartProps.js";
export {
  provideChartDefaults,
  type ChartDefaults,
} from "./_shared/chartDefaults.js";
export type { ChartMarker, ChartMarkerDragPayload } from "./_shared/markers.js";
export type {
  BlendMode,
  LineMarkStyle,
  PerPoint,
  PointContext,
} from "./_shared/chartProps.js";
export type { DashPattern, DotShape } from "./_shared/lineMark.js";
export type { ChartControlsPosition } from "./_shared/chartControls.js";
export type { ChartPartVisibility } from "./_shared/useChartPartVisibility.js";
export type { LineCurve } from "./_shared/curve.js";
export {
  canCopyToClipboard,
  copyCanvasPng,
  copyPng,
  copySvg,
  downloadBlob,
  downloadCsv,
  prepareSvgForExport,
  saveCanvasPng,
  savePng,
  saveSvg,
  svgToPngBlob,
  svgToString,
  type PngExportOptions,
  type SvgExportOptions,
} from "./ChartMenu/download.js";
export {
  default as ChartTooltipContent,
  type ChartTooltipContentProps,
} from "./_shared/ChartTooltipContent.vue";
