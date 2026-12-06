import { ref, type Ref } from "vue";

/** A size in CSS pixels for the expanded chart, and so for its exports. */
export interface ChartExportSize {
  width: number;
  height: number;
}

export const CHART_EXPORT_SIZE_STORAGE_KEY = "cfasim-ui:chart-export-size";
export const MIN_EXPORT_DIMENSION = 100;
/** A PNG is rasterized at twice this, which stays inside canvas limits. */
export const MAX_EXPORT_DIMENSION = 4000;

// One size for every chart on the page: the size set on one chart is the
// size the next one expands to.
const exportSize = ref<ChartExportSize | null>(null);
let loadedFromStorage = false;

function clampDimension(value: number): number {
  const rounded = Math.round(value);
  return Math.min(
    MAX_EXPORT_DIMENSION,
    Math.max(MIN_EXPORT_DIMENSION, rounded),
  );
}

function normalize(size: unknown): ChartExportSize | null {
  const { width, height } = (size ?? {}) as Partial<ChartExportSize>;
  // Anything but a finite number fails, a stored string included.
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return { width: clampDimension(width!), height: clampDimension(height!) };
}

// Touching `localStorage` throws where storage is blocked (a sandboxed
// iframe, some privacy modes), and writes throw when it is full. The size
// then lasts for the page only.
function readStored(): ChartExportSize | null {
  try {
    const raw = localStorage.getItem(CHART_EXPORT_SIZE_STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeStored(size: ChartExportSize | null) {
  try {
    if (size) {
      localStorage.setItem(CHART_EXPORT_SIZE_STORAGE_KEY, JSON.stringify(size));
    } else {
      localStorage.removeItem(CHART_EXPORT_SIZE_STORAGE_KEY);
    }
  } catch {
    // Not persisted.
  }
}

/**
 * The size expanded charts draw at, shared across charts and remembered in
 * `localStorage`. `null` means a chart fills the window.
 */
export function useChartExportSize() {
  // Read on first use in the browser, not at import: the module has to load
  // during SSR and stay free of side effects.
  if (!loadedFromStorage && typeof window !== "undefined") {
    loadedFromStorage = true;
    exportSize.value = readStored();
  }

  /** Sets the size, clamped to the supported range, or clears it with `null`. */
  function setExportSize(size: ChartExportSize | null) {
    const next = size && normalize(size);
    exportSize.value = next;
    writeStored(next);
  }

  return {
    exportSize: exportSize as Readonly<Ref<ChartExportSize | null>>,
    setExportSize,
  };
}
