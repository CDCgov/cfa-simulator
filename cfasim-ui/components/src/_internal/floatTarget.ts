import { inject } from "vue";
import { floatTargetKey } from "@cfasim-ui/shared";

/** The `to` of a portal: undefined for the page body. */
export function useFloatTarget() {
  return inject(floatTargetKey, undefined);
}
