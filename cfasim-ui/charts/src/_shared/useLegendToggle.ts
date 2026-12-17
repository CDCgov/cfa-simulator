import { computed, ref, type Ref } from "vue";

export interface LegendToggleOptions {
  /** Controlled list of hidden legend labels; undefined = uncontrolled. */
  hidden: () => readonly string[] | undefined;
  onUpdate: (hidden: string[]) => void;
  /**
   * Whether the legend is drawn (`showLegend`). Without it nothing could
   * bring back a mark hidden from it, so the uncontrolled state is set
   * aside until the legend returns. A controlled list always applies.
   */
  legendShown?: () => boolean;
  /** Holds the uncontrolled state, for charts that share it. */
  state?: Ref<string[]>;
}

/**
 * Show/hide state for legend-toggled marks, keyed by legend label so
 * marks sharing a label toggle together. Works controlled (the `hidden`
 * getter returns an array) or uncontrolled (local state).
 */
export function useLegendToggle(opts: LegendToggleOptions) {
  const local = opts.state ?? ref<string[]>([]);
  const hiddenLabels = computed(() => {
    const controlled = opts.hidden();
    if (controlled) return controlled;
    return opts.legendShown?.() === false ? [] : local.value;
  });
  const hiddenSet = computed(() => new Set(hiddenLabels.value));

  function isHidden(label: string | undefined): boolean {
    return label != null && hiddenSet.value.has(label);
  }

  function setHidden(next: string[]) {
    local.value = next;
    opts.onUpdate(next);
  }

  function toggle(label: string) {
    setHidden(
      isHidden(label)
        ? hiddenLabels.value.filter((l) => l !== label)
        : [...hiddenLabels.value, label],
    );
  }

  /**
   * Show only `label` out of `labels`, or everything again when it is
   * already the only one showing.
   */
  function isolate(label: string, labels: readonly string[]) {
    const others = labels.filter((l) => l !== label);
    const alone = !isHidden(label) && others.every(isHidden);
    setHidden(alone ? [] : others);
  }

  return { isHidden, hiddenLabels, setHidden, toggle, isolate };
}
