import { computed, nextTick, ref, type ComputedRef } from "vue";

/**
 * When a chart draws one of its parts (its title, its legend): `"always"`,
 * or only `"expanded"`, meaning in the expanded view and in the images the
 * menu saves or copies.
 */
export type ChartPartVisibility = "always" | "expanded";

type Mode = () => ChartPartVisibility | undefined;

/**
 * Backs `showTitle` and `showLegend`. A page that states a chart's title
 * or legend itself sets the prop to `"expanded"`: the chart on the page
 * goes without that part and still carries it where it stands alone.
 */
export function useChartPartVisibility(
  options: {
    /** Whether the chart draws itself differently for an export anyway. */
    redrawsForExport?: () => boolean;
  } = {},
) {
  const expanded = ref(false);
  // Counted, so exports that overlap each get the parts.
  const exportsRunning = ref(0);
  const exporting = computed(() => exportsRunning.value > 0);
  const modes: Mode[] = [];

  /** Whether a part with this mode is drawn now. */
  function shown(mode: Mode): ComputedRef<boolean> {
    modes.push(mode);
    return computed(
      () => mode() !== "expanded" || expanded.value || exporting.value,
    );
  }

  /**
   * Draws the `"expanded"` parts for an export of the chart as it is on
   * the page. Resolves once the DOM has them, with a function that takes
   * them out again. The export reads the chart synchronously and nothing
   * here waits longer than a microtask, so the browser never paints the
   * change. Returns nothing when there is nothing to add.
   */
  function showForExport(): Promise<() => void> | undefined {
    if (expanded.value) return undefined;
    const addsParts = modes.some((mode) => mode() === "expanded");
    if (!addsParts && !options.redrawsForExport?.()) return undefined;
    exportsRunning.value++;
    const done = () => {
      exportsRunning.value--;
    };
    return nextTick().then(
      () => done,
      (error: unknown) => {
        // A failed render must not leave the parts on the page.
        done();
        throw error;
      },
    );
  }

  return { expanded, exporting, shown, showForExport };
}
