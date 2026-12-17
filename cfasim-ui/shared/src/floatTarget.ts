import type { ComputedRef, InjectionKey } from "vue";

/**
 * Injected where floats (menus, popovers, tooltips) cannot open on the page
 * body: an expanded chart is a modal dialog, and covers anything outside it.
 */
// A string, so it matches between bundles that each have a copy.
export const floatTargetKey =
  "cfasim-ui:chart-float-target" as unknown as InjectionKey<
    ComputedRef<string | HTMLElement>
  >;
