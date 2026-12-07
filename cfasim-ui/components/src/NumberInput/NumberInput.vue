<script setup lang="ts">
import {
  ref,
  watch,
  computed,
  onMounted,
  onBeforeUnmount,
  getCurrentInstance,
} from "vue";
import {
  SliderRoot,
  SliderTrack,
  SliderRange,
  SliderThumb,
  useId,
} from "reka-ui";
import { formatNumber, type NumberFormat } from "@cfasim-ui/shared";
import FieldLabel from "../_internal/FieldLabel.vue";
import { layoutSliderLabels } from "./sliderLabels";
import type { FieldProps } from "../_internal/field";
import "../_internal/input.css";

export type NumberRange = [number, number];

// A named stretch of the slider track, e.g. "Low" up to 33%.
export interface NumberBand {
  // Upper edge in model units, inclusive. Bands are laid end to end from the
  // track's min, each starting where the one before ends. Without `to`, a
  // band runs to the track's max.
  to?: number;
  // Shown in a tooltip under a handle that sits in the band, and announced
  // after the handle's value.
  label?: string;
  // Any CSS color. Defaults to a ramp of --color-primary, lightest first.
  color?: string;
}

// The default `v-model` is always a scalar number. For range mode, bind
// `v-model:range` (a tuple) and/or the split `v-model:lower`/`v-model:upper`.
// Mode is auto-detected from which v-model bindings the parent provides;
// no explicit toggle prop. Precedence on read: lower/upper > range >
// slider defaults.
const model = defineModel<number>();
const range = defineModel<NumberRange>("range");
const lower = defineModel<number>("lower");
const upper = defineModel<number>("upper");
// Multi-handle mode: an arbitrary-length array of handle positions.
const values = defineModel<number[]>("values");

interface Props extends FieldProps {
  placeholder?: string;
  step?: number;
  min?: number;
  max?: number;
  percent?: boolean;
  slider?: boolean;
  live?: boolean;
  // How the track is filled. "range" (default) fills between the outermost
  // handles (min to the handle in single mode); "segments" paints one band
  // per handle — min to the first, first to the second, and so on, leaving
  // the track past the last handle empty; "none" paints no fill at all.
  // With `bands` the default is "none", since a fill would cover them.
  bar?: "range" | "segments" | "none";
  // Fixed bands painted on the track, such as low / typical / high. They
  // don't restrict the handles. Each handle names the band it is in.
  bands?: NumberBand[];
  // Per-segment colors for `bar="segments"`, cycled if shorter than the
  // segment count. Defaults to a ramp of --color-primary.
  segmentColors?: string[];
  // Per-handle colors, cycled like `segmentColors`. Defaults to
  // --color-primary. Works with any `bar` mode.
  handleColors?: string[];
  // Intervals of the track the handles can't land in, left out of the drawn
  // track. Edges stay selectable unless they are the track's own min/max, so
  // [[0, 20]] on a 0 to 100 track allows 20 to 100. Drags snap to the nearest
  // allowed value; keyboard steps jump across a blocked interval.
  disabledRanges?: NumberRange[];
  numberType?: "integer" | "float";
  required?: boolean;
  decimals?: number;
  // Custom formatter for the displayed value. Accepts a NumberFormat
  // (preset name, printf string, or function) — see `formatNumber` in
  // `@cfasim-ui/shared`. When set, overrides the default percent/decimal
  // formatting for both the text input value and slider thumb/min/max
  // labels. The model stays a raw number; only the display changes. Note
  // that formats which add suffixes or scale the value (e.g.
  // `"percent:1"`) may not round-trip through the text input — use
  // `percent: true` for value scaling and `format` for display shaping.
  format?: NumberFormat;
  /** @deprecated Use `format` instead. Still honored for slider labels
   * when `format` is unset, but will be removed in a future release. */
  sliderDisplay?: (value: number) => string;
}

const props = defineProps<Props>();

const id = useId();
const inputId = `${id}-input`;
const errorId = `${id}-error`;
const inputRef = ref<HTMLInputElement | null>(null);

function isRangeValue(v: unknown): v is NumberRange {
  return Array.isArray(v) && v.length === 2;
}

// Auto-detect range mode from the parent's v-model bindings. We check both
// the listener (which Vue attaches as `onUpdate:<name>` on the vnode) and
// the initial value — that way one-way `:range="x"` bindings also work.
// Determined once at setup; mode doesn't change for the component's life.
const instance = getCurrentInstance();
const vnodeProps = instance?.vnode.props;
const isMulti =
  !!vnodeProps?.["onUpdate:values"] || Array.isArray(values.value);
const hasRangeBinding =
  !!vnodeProps?.["onUpdate:range"] ||
  !!vnodeProps?.["onUpdate:lower"] ||
  !!vnodeProps?.["onUpdate:upper"] ||
  range.value !== undefined ||
  lower.value !== undefined ||
  upper.value !== undefined;
const isRange = !isMulti && hasRangeBinding;

// Range and multi both imply slider — several handles have no sensible
// text-input form.
const isSlider = computed(() => !!props.slider || isRange || isMulti);

// Warn if the parent bound a v-model that will never receive updates in the
// mode it selected — almost always a bug.
onMounted(() => {
  if ((isRange || isMulti) && !!vnodeProps?.["onUpdate:modelValue"]) {
    console.warn(
      `[NumberInput] In ${isMulti ? "multi-handle" : "range"} mode, the default \`v-model\` is unused. Bind \`v-model:${isMulti ? "values" : "range"}\` instead.`,
    );
  }
  if (isMulti && hasRangeBinding) {
    console.warn(
      "[NumberInput] `v-model:values` takes precedence — the range bindings are unused.",
    );
  }
});

const sliderMin = computed(() => props.min ?? 0);
const sliderMax = computed(() => props.max ?? (props.percent ? 1 : 100));
const sliderStep = computed(() => props.step ?? (props.percent ? 0.01 : 1));

// `disabledRanges` clamped to the track, ordered, and merged where they
// touch or overlap.
const blockedRanges = computed<NumberRange[]>(() => {
  const lo = sliderMin.value;
  const hi = sliderMax.value;
  const ranges = (props.disabledRanges ?? [])
    .map(([a, b]): NumberRange => [
      Math.max(lo, Math.min(a, b)),
      Math.min(hi, Math.max(a, b)),
    ])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const merged: NumberRange[] = [];
  for (const [a, b] of ranges) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
});

function blockedRangeAt(v: number): NumberRange | undefined {
  return blockedRanges.value.find(
    ([a, b]) =>
      (v > a || (v === a && a <= sliderMin.value)) &&
      (v < b || (v === b && b >= sliderMax.value)),
  );
}

// The selectable stretches between blocked ranges, shrunk onto the step grid
// so a snapped handle never lands between steps.
const allowedRanges = computed<NumberRange[]>(() => {
  const lo = sliderMin.value;
  const hi = sliderMax.value;
  const step = sliderStep.value;
  const d = Math.max(countDecimals(step), countDecimals(lo));
  const toGrid = (v: number, round: (x: number) => number) =>
    roundToDecimals(round((v - lo) / step) * step + lo, d);
  const gaps: NumberRange[] = [];
  let cursor = lo;
  for (const [a, b] of blockedRanges.value) {
    if (a > cursor) gaps.push([cursor, a]);
    cursor = b;
  }
  if (hi > cursor) gaps.push([cursor, hi]);
  return gaps
    .map(([a, b]): NumberRange => [
      toGrid(a, (x) => Math.ceil(x - 1e-9)),
      toGrid(b, (x) => Math.floor(x + 1e-9)),
    ])
    .filter(([a, b]) => b >= a);
});

// Moves `v` out of a blocked range: in the direction of travel when there is
// an allowed value that way, otherwise to the nearest one.
function snapToAllowed(v: number, direction: number): number {
  const ranges = allowedRanges.value;
  if (blockedRanges.value.length === 0 || ranges.length === 0) return v;
  if (ranges.some(([a, b]) => v >= a && v <= b)) return v;
  if (direction > 0) {
    const next = ranges.find(([a]) => a > v);
    if (next) return next[0];
  } else if (direction < 0) {
    for (let i = ranges.length - 1; i >= 0; i--) {
      if (ranges[i][1] < v) return ranges[i][1];
    }
  }
  let best = v;
  let bestDistance = Infinity;
  for (const [a, b] of ranges) {
    const candidate = Math.min(b, Math.max(a, v));
    const distance = Math.abs(candidate - v);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

// Count fractional digits in a finite number's decimal representation.
// Uses toPrecision + parseFloat to mask float-multiplication artifacts
// (e.g. 0.007 * 100 === 0.7000000000000001 would otherwise return 16).
function countDecimals(n: number): number {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const s = parseFloat(Math.abs(n).toPrecision(12)).toString();
  const dot = s.indexOf(".");
  if (dot !== -1) return s.length - dot - 1;
  const eNeg = s.indexOf("e-");
  if (eNeg !== -1) return Number(s.slice(eNeg + 2));
  return 0;
}

const inputStep = computed(() => {
  if (props.step != null) return props.percent ? props.step * 100 : props.step;
  return 1;
});

const inputMin = computed(() => {
  if (props.min != null) return props.percent ? props.min * 100 : props.min;
  return props.percent ? 0 : undefined;
});
const inputMax = computed(() => {
  if (props.max != null) return props.percent ? props.max * 100 : props.max;
  return props.percent ? 100 : undefined;
});

// Display precision: explicit `decimals` wins; otherwise inferred from the
// input step (which is already in display units — see `inputStep`). Integer
// mode always collapses to 0.
const displayDecimals = computed(() => {
  if (props.numberType === "integer") return 0;
  if (props.decimals != null) return Math.max(0, props.decimals);
  return countDecimals(inputStep.value);
});

function roundToDecimals(v: number, d: number): number {
  const factor = Math.pow(10, d);
  return Math.round(v * factor) / factor;
}

function formatSliderValue(v: number | undefined) {
  if (v == null) return "";
  // sliderDisplay (deprecated) is a function — i.e. already a valid
  // NumberFormat — so route it through formatNumber. `format` wins when
  // both are set.
  const fmt = props.format ?? props.sliderDisplay;
  if (fmt !== undefined) return formatNumber(v, fmt);
  const d = displayDecimals.value;
  if (props.percent) return (v * 100).toFixed(d) + "%";
  return v.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}

function toDisplay(v: number | undefined) {
  if (v == null) return v;
  if (!props.percent) return v;
  // Round in display units to hide float-multiplication artifacts like
  // 0.1 * 100 === 10.000000000000002. Precision follows displayDecimals.
  return roundToDecimals(v * 100, displayDecimals.value);
}

function fromDisplay(v: number) {
  return props.percent ? v / 100 : v;
}

function coerceInteger(v: number): number {
  if (props.numberType !== "integer") return v;
  // Truncate the display value to an integer, then convert back
  const display = toDisplay(v);
  if (display == null) return v;
  return fromDisplay(Math.trunc(display));
}

function formatWithCommas(v: number | undefined): string {
  if (v == null) return "";
  return v.toLocaleString("en-US");
}

function formatForDisplay(v: number | undefined): string {
  if (v == null) return "";
  if (props.format !== undefined) return formatNumber(v, props.format);
  const d = displayDecimals.value;
  if (d > 0) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }
  const s = formatWithCommas(v);
  if (props.numberType === "float" && Number.isInteger(v)) {
    return s + ".0";
  }
  return s;
}

function stripCommas(s: string): string {
  return s.replace(/,/g, "");
}

// Resolve the current value across all bindings:
// - In multi-handle mode: the `values` array.
// - In range mode: lower/upper take precedence; falls back per-side to
//   `range`; finally to slider min/max. The default `v-model` is
//   unused in this mode.
// - In single mode: just the default `v-model`.
function effectiveValue(): number | number[] | undefined {
  if (isMulti) return values.value;
  if (isRange) {
    const tuple = range.value;
    const lo = lower.value ?? tuple?.[0];
    const hi = upper.value ?? tuple?.[1];
    if (lo !== undefined || hi !== undefined) {
      return [lo ?? sliderMin.value, hi ?? sliderMax.value];
    }
    return undefined;
  }
  return model.value;
}

// Initial single-value display string. The text input isn't rendered in
// range mode, so `local` is only consulted in single mode.
const initialEffective = effectiveValue();
const initialSingle =
  typeof initialEffective === "number" ? initialEffective : undefined;
const local = ref(formatForDisplay(toDisplay(initialSingle)));

// Slider state is always an array, even in single mode (reka-ui's API).
// In multi mode it holds every handle; in range mode [low, high]; in single
// mode [value].
function modelToSliderArray(v: number | number[] | undefined): number[] {
  if (isMulti) {
    // Sorted on the way in: thumb order, `handle N of M` labels and the
    // segment bands all index the same array, and reka-ui hands values back
    // sorted anyway. An empty or unbound array still needs one handle to be
    // draggable.
    if (Array.isArray(v) && v.length > 0) return [...v].sort((a, b) => a - b);
    return [sliderMin.value];
  }
  if (isRange) {
    if (isRangeValue(v)) return [v[0], v[1]];
    return [sliderMin.value, sliderMax.value];
  }
  if (typeof v === "number") return [v];
  return [sliderMin.value];
}
const sliderArrayLocal = ref<number[]>(modelToSliderArray(initialEffective));
const validationError = ref<string>();

// Deep: `values`/`range` are arrays the parent may mutate in place, and a
// ref source alone only fires when the whole array is replaced.
watch(
  [model, range, lower, upper, values],
  () => {
    const v = effectiveValue();
    if (!isRange && !isMulti && !Array.isArray(v)) {
      local.value = formatForDisplay(toDisplay(v));
    }
    sliderArrayLocal.value = modelToSliderArray(v);
    validationError.value = validate(v);
  },
  { deep: true },
);

// Characters that can appear in a valid JS number literal: digits, thousands
// separators (commas), decimal point, sign, and scientific-notation exponent.
// Anything else is stripped when the value is committed.
const INVALID_NUMBER_CHARS = /[^0-9,.\-+eE]/g;

function reformatInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const raw = stripCommas(input.value);
  if (raw === "" || raw === "-") return;
  if (raw.endsWith(".") || (raw.includes(".") && raw.endsWith("0"))) return;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) return;

  const formatted = formatWithCommas(parsed);
  if (formatted === input.value) return;

  const cursorPos = input.selectionStart ?? 0;
  const commasBefore = (input.value.slice(0, cursorPos).match(/,/g) || [])
    .length;
  local.value = formatted;

  requestAnimationFrame(() => {
    const rawPos = cursorPos - commasBefore;
    let newPos = 0;
    let rawCount = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (formatted[i] !== ",") rawCount++;
      if (rawCount >= rawPos) {
        newPos = i + 1;
        break;
      }
    }
    if (rawCount < rawPos) newPos = formatted.length;
    input.setSelectionRange(newPos, newPos);
  });
}

function onBlur() {
  commit();
  if (local.value.trim() === "") return;
  const parsed = Number(stripCommas(local.value));
  if (!Number.isNaN(parsed)) {
    local.value = formatForDisplay(parsed);
  }
}

let liveTimeout: ReturnType<typeof setTimeout> | null = null;
function onInputEvent() {
  if (!props.live || isSlider.value) return;
  if (liveTimeout) clearTimeout(liveTimeout);
  liveTimeout = setTimeout(commit, 300);
}
function onChangeEvent() {
  if (!props.live || isSlider.value) return;
  if (liveTimeout) clearTimeout(liveTimeout);
  commit();
}

function validateScalar(v: number): string | undefined {
  const display = toDisplay(v) as number;
  if (inputMin.value != null && display < inputMin.value) {
    return `Min ${inputMin.value}${props.percent ? "%" : ""}`;
  }
  if (inputMax.value != null && display > inputMax.value) {
    return `Max ${inputMax.value}${props.percent ? "%" : ""}`;
  }
  const blocked = blockedRangeAt(v);
  if (blocked) {
    return `Unavailable: ${formatSliderValue(blocked[0])}–${formatSliderValue(blocked[1])}`;
  }
  return undefined;
}

// Single source of truth for required / min / max errors — used on commit,
// programmatic updates, and arrow-key stepping. With several handles,
// returns the first failing handle's error, suffixed with which one it is.
function validate(v: number | number[] | undefined): string | undefined {
  if (v == null || (Array.isArray(v) && v.length === 0)) {
    return props.required ? "Required" : undefined;
  }
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const error = validateScalar(v[i]);
      if (error) return `${error} (${handleName(i, v.length)})`;
    }
    return undefined;
  }
  return validateScalar(v);
}

function commit() {
  // commit() is only reachable when !isSlider (only text-input events call
  // it). Default `v-model` is scalar-only.
  const current = model.value;
  if (local.value.trim() === "") {
    validationError.value = validate(undefined);
    // Like a min/max error, a required field keeps its last value.
    if (validationError.value) return;
    model.value = undefined;
    sliderArrayLocal.value = modelToSliderArray(undefined);
    return;
  }
  // Strip any characters that can't be part of a valid number literal.
  // People are free to type anything while editing; we clean it up on commit.
  const cleaned = local.value.replace(INVALID_NUMBER_CHARS, "");
  // Require at least one digit. Otherwise Number("") === 0 would silently
  // turn pure garbage ("abc") into 0. Reset to the current model value so
  // invalid input doesn't linger in the field.
  if (!/\d/.test(cleaned)) {
    local.value = formatForDisplay(toDisplay(current));
    validationError.value = validate(current);
    return;
  }
  if (cleaned !== local.value) {
    local.value = cleaned;
  }
  let parsed = Number(stripCommas(cleaned));
  if (Number.isNaN(parsed)) return;

  if (props.numberType === "integer") {
    parsed = Math.trunc(parsed);
    local.value = formatForDisplay(parsed);
  }

  const next = fromDisplay(parsed);
  const error = validate(next);
  validationError.value = error;
  if (error) return;

  model.value = next;
  sliderArrayLocal.value = [next];
}

// Handle positions when the current key press started. Keyboard steps snap
// in their direction of travel relative to these (ArrowRight at the lower
// edge of a blocked range would otherwise snap straight back); pointer moves
// snap to the nearest allowed value. reka emits both `valueCommit` and
// `update:modelValue` for one key press, so both must see the same origin.
let keyOrigin: number[] | null = null;

function onSliderKeydown(e: KeyboardEvent) {
  keyOrigin = [...sliderArrayLocal.value];
  // Escape dismisses a band tooltip; any other key brings it back.
  if (interaction.value !== "drag") {
    interaction.value = e.key === "Escape" ? "quiet" : undefined;
  }
}

function snapSliderArray(v: number[]): number[] {
  if (blockedRanges.value.length === 0) return v;
  const origin = keyOrigin;
  const snapped = v.map((x, i) =>
    snapToAllowed(x, origin?.[i] !== undefined ? Math.sign(x - origin[i]) : 0),
  );
  return snapped.length > 1 ? snapped.sort((a, b) => a - b) : snapped;
}

function commitSliderArray(v: number[], asModel: boolean): void {
  const coerced = snapSliderArray(v.map(coerceInteger));
  sliderArrayLocal.value = coerced;
  if (!isRange && !isMulti) {
    local.value = formatForDisplay(toDisplay(coerced[0]));
  }
  if (asModel) {
    if (isMulti) {
      values.value = coerced;
    } else if (isRange) {
      // Emit to all range sinks; consumers without a matching v-model just
      // ignore their `update:*` event. The default `v-model` is unused in
      // range mode.
      range.value = [coerced[0], coerced[1]] as NumberRange;
      lower.value = coerced[0];
      upper.value = coerced[1];
    } else {
      model.value = coerced[0];
    }
  }
}

// Names a handle for aria-labels and validation errors: "lower"/"upper" for
// a two-handle range, "handle N of M" for anything wider.
function handleName(i: number, count: number): string {
  if (isRange) return i === 0 ? "lower" : "upper";
  return `handle ${i + 1} of ${count}`;
}

// The field's accessible name. Falls back to `ariaLabel` when the label is
// not rendered, so thumbs never drop to reka-ui's generic "Value 1 of 3".
const fieldName = computed(() => props.label || props.ariaLabel);

function thumbAriaLabel(i: number): string | undefined {
  const name = fieldName.value;
  if (!name) return undefined;
  if (!isRange && !isMulti) return name;
  return `${name} (${handleName(i, sliderArrayLocal.value.length)})`;
}

// aria-valuenow carries the raw number, which is meaningless once `percent`
// or `format` reshapes it (0.5 for "50%", an epoch for "Mar 1"). valuetext
// announces what's actually on screen.
function thumbValueText(v: number): string | undefined {
  const text = formatSliderValue(v);
  const band = bandLabel(v);
  if (band) return `${text}, ${band}`;
  return text === String(v) ? undefined : text;
}

// Which handle tripped min/max, so the error can be pinned to that thumb
// rather than the whole slider.
function handleIsInvalid(i: number): true | undefined {
  const v = sliderArrayLocal.value[i];
  return v !== undefined && validateScalar(v) ? true : undefined;
}

// A slider with several thumbs is a group of sliders (WAI-ARIA multi-thumb
// pattern), so it needs its own name.
const isMultiHandle = computed(() => sliderArrayLocal.value.length > 1);

const barMode = computed(
  () => props.bar ?? (props.bands?.length ? "none" : "range"),
);

function segmentColor(i: number, count: number): string {
  const custom = props.segmentColors;
  if (custom && custom.length > 0) return custom[i % custom.length];
  if (count <= 1) return "var(--color-primary)";
  // Ramp from full primary down to 45%, mixed toward the track color so the
  // lighter bands stay opaque against whatever sits behind the slider.
  const weight = Math.round(100 - (i * 55) / (count - 1));
  return `color-mix(in srgb, var(--color-primary) ${weight}%, var(--color-bg-3))`;
}

function handleStyle(i: number) {
  const custom = props.handleColors;
  if (!custom || custom.length === 0) return undefined;
  return { "--handle-color": custom[i % custom.length] };
}

function trackPercent(v: number): number {
  const span = sliderMax.value - sliderMin.value;
  return Math.min(100, Math.max(0, ((v - sliderMin.value) / span) * 100));
}

// One band per handle: min → first, first → second, …, leaving the track
// past the last handle empty.
const segments = computed(() => {
  if (!(sliderMax.value - sliderMin.value > 0)) return [];
  const stops = [sliderMin.value, ...sliderArrayLocal.value];
  return stops.slice(1).map((_, i) => {
    const start = trackPercent(stops[i]);
    return {
      left: start,
      width: Math.max(0, trackPercent(stops[i + 1]) - start),
      color: segmentColor(i, stops.length - 1),
    };
  });
});

// Lightest first, so a darker band reads as more.
function bandColor(i: number, count: number): string {
  if (count <= 1) return "var(--color-primary)";
  const weight = Math.round(30 + (i * 70) / (count - 1));
  return `color-mix(in srgb, var(--color-primary) ${weight}%, var(--color-bg-3))`;
}

const BAND_GAP_PX = 2;

// Where a handle at `v` is centered, as an offset from one end of the track.
// reka keeps handles inside the track, so the center is inset from the plain
// percentage by up to half a handle (1em wide) at either end. Band edges sit
// on the same scale, or a handle would name one band while over another.
function bandEdge(v: number, from: "left" | "right"): string {
  const percent = trackPercent(v);
  const fromLeft = from === "left";
  const inset = roundToDecimals(
    (fromLeft ? 50 - percent : percent - 50) / 100,
    4,
  );
  return `calc(${fromLeft ? percent : 100 - percent}% + ${inset}em + ${BAND_GAP_PX / 2}px)`;
}

// `bands` laid end to end across the track, with a gap at each boundary.
// A band that ends at or before the one ahead of it has nothing to cover and
// is dropped. A stretch left after the last band gets the plain track color.
const trackBands = computed(() => {
  const bands = props.bands ?? [];
  const max = sliderMax.value;
  if (bands.length === 0 || !(max - sliderMin.value > 0)) return [];
  const spans: { start: number; end: number; label?: string; color: string }[] =
    [];
  let start = sliderMin.value;
  for (const [i, band] of bands.entries()) {
    const end = Math.min(max, band.to ?? max);
    if (!(end > start)) continue;
    const color = band.color ?? bandColor(i, bands.length);
    spans.push({ start, end, label: band.label, color });
    start = end;
  }
  if (start < max) {
    spans.push({ start, end: max, color: "var(--color-bg-3)" });
  }
  return spans.map((span, i) => ({
    ...span,
    left: i === 0 ? "0px" : bandEdge(span.start, "left"),
    right: i === spans.length - 1 ? "0px" : bandEdge(span.end, "right"),
  }));
});

function bandLabel(v: number): string | undefined {
  // A handle past the max is drawn at the max. The slack is for values that
  // float arithmetic leaves a hair past an edge.
  const drawn = Math.min(v, sliderMax.value);
  const slack = sliderStep.value * 1e-6;
  return trackBands.value.find((band) => drawn <= band.end + slack)?.label;
}

// Cuts the blocked stretches out of the track, range fill included, so they
// read as gaps.
const trackMask = computed(() => {
  if (blockedRanges.value.length === 0) return undefined;
  const holes = blockedRanges.value.map(([a, b]) => {
    const left = trackPercent(a);
    const right = trackPercent(b);
    return `#000 ${left}%, transparent ${left}% ${right}%, #000 ${right}%`;
  });
  const mask = `linear-gradient(90deg, #000 0%, ${holes.join(", ")}, #000 100%)`;
  return { maskImage: mask, webkitMaskImage: mask };
});

const blockedBands = computed(() =>
  blockedRanges.value.map(([a, b]) => {
    const left = trackPercent(a);
    return { left, width: Math.max(0, trackPercent(b) - left) };
  }),
);

// reka-ui binds aria-valuemin/max to the track's min/max after our attrs, so
// the reachable bounds are written onto the thumbs after each render.
const sliderContainer = ref<HTMLElement>();
const ariaBounds = computed<NumberRange>(() => {
  const ranges = allowedRanges.value;
  if (blockedRanges.value.length === 0 || ranges.length === 0) {
    return [sliderMin.value, sliderMax.value];
  }
  return [ranges[0][0], ranges[ranges.length - 1][1]];
});

function applyAriaBounds() {
  const [lo, hi] = ariaBounds.value;
  sliderContainer.value?.querySelectorAll('[role="slider"]').forEach((el) => {
    el.setAttribute("aria-valuemin", String(lo));
    el.setAttribute("aria-valuemax", String(hi));
  });
}

onMounted(applyAriaBounds);
watch([ariaBounds, () => sliderArrayLocal.value.length], applyAriaBounds, {
  flush: "post",
});

// Value labels are laid out from measured sizes (kept inside the container,
// spread apart or stacked into rows when they collide) and written as CSS
// variables, so a drag never re-renders for them. During a pointer drag the
// row count is frozen, so the track never moves under the pointer; a label
// that needs a new row overlaps until the release.
let labelRows = 0;

// "drag" during a press or drag. "quiet" once the pointer is released or
// Escape is pressed: a focused handle then keeps its band tooltip hidden.
// Undefined after any other key press, when :focus-visible decides. The
// tooltip cannot rely on :focus-visible alone, because reka focuses a
// pressed handle from script, which can match it just as the keyboard does.
const interaction = ref<"drag" | "quiet">();
const LABEL_ROW_GAP_PX = 2;

function layoutLabels() {
  const container = sliderContainer.value;
  if (!container) return;
  // All reads before any writes, so a drag costs one layout.
  const box = container.getBoundingClientRect();
  const items: { el: HTMLElement; center: number; width: number }[] = [];
  const tips: { el: HTMLElement; dx: number }[] = [];
  container.querySelectorAll<HTMLElement>(".slider-thumb").forEach((thumb) => {
    const el = thumb.querySelector<HTMLElement>(".slider-current");
    if (!el) return;
    observeLabelSize(thumb);
    const r = thumb.getBoundingClientRect();
    const center = r.left + r.width / 2 - box.left;
    items.push({ el, center, width: el.getBoundingClientRect().width });
    // A band tooltip is centered under its thumb, shifted only as far as it
    // takes to stay inside the container.
    const tip = thumb.querySelector<HTMLElement>(".slider-band-tip");
    if (!tip) return;
    const width = tip.getBoundingClientRect().width;
    const centered = center - width / 2;
    const left = Math.max(0, Math.min(box.width - width, centered));
    tips.push({ el: tip, dx: left - centered });
  });
  const rowHeight = items[0]?.el.offsetHeight ?? 0;
  const placements = layoutSliderLabels(items, box.width, {
    maxRows: interaction.value === "drag" ? labelRows + 1 : undefined,
  });
  let rows = 0;
  items.forEach(({ el, center, width }, i) => {
    const { left, row } = placements[i];
    el.style.setProperty("--label-dx", `${left - (center - width / 2)}px`);
    el.style.setProperty("--label-row", String(row));
    rows = Math.max(rows, row);
  });
  for (const { el, dx } of tips) el.style.setProperty("--tip-dx", `${dx}px`);
  if (interaction.value !== "drag") labelRows = rows;
  container.style.setProperty(
    "--label-extra",
    `${labelRows * (rowHeight + LABEL_ROW_GAP_PX)}px`,
  );
}

function onSliderPointerdown(e: PointerEvent) {
  keyOrigin = null;
  if (e.button !== 0) {
    // reka moves and focuses the nearest handle on any button, but only the
    // primary one starts a drag here.
    if (interaction.value !== "drag") interaction.value = "quiet";
    return;
  }
  interaction.value = "drag";
  window.addEventListener("pointerup", onLabelDragEnd);
  window.addEventListener("pointercancel", onLabelDragEnd);
}

function stopLabelDrag() {
  if (interaction.value === "drag") interaction.value = "quiet";
  window.removeEventListener("pointerup", onLabelDragEnd);
  window.removeEventListener("pointercancel", onLabelDragEnd);
}

// Tab is pressed on the element focus leaves, so a handle reached with it
// only sees the key being released.
function onSliderTabKeyup() {
  if (interaction.value === "quiet") interaction.value = undefined;
}

function onLabelDragEnd() {
  stopLabelDrag();
  layoutLabels();
}

// Observes the container and every thumb: reka sizes thumbs after mount and
// offsets them by that size, which moves them without a value change.
let labelResize: ResizeObserver | undefined;
const observedThumbs = new WeakSet<Element>();
function observeLabelSize(el: Element) {
  if (!labelResize || observedThumbs.has(el)) return;
  observedThumbs.add(el);
  labelResize.observe(el);
}

watch(
  sliderContainer,
  (el) => {
    labelResize?.disconnect();
    labelResize = undefined;
    if (!el) return;
    if (typeof ResizeObserver !== "undefined") {
      labelResize = new ResizeObserver(() => layoutLabels());
      labelResize.observe(el);
    }
    layoutLabels();
  },
  { flush: "post" },
);
onMounted(() => {
  document.fonts?.ready.then(() => layoutLabels());
});
onBeforeUnmount(() => {
  labelResize?.disconnect();
  stopLabelDrag();
});
// Raw values and bounds as well as the text: a format coarser than the step,
// or a new min/max, moves thumbs without changing any label.
watch(
  () => [
    ...sliderArrayLocal.value,
    sliderMin.value,
    sliderMax.value,
    ...sliderArrayLocal.value.map((v) => formatSliderValue(v)),
    ...sliderArrayLocal.value.map((v) => bandLabel(v)),
  ],
  layoutLabels,
  { flush: "post" },
);

function onSliderUpdate(v: number[] | undefined) {
  if (!v) return;
  commitSliderArray(v, !!props.live);
}

function onSliderCommit(v: number[] | undefined) {
  if (!v) return;
  commitSliderArray(v, true);
}

function onArrowStep(event: KeyboardEvent, direction: 1 | -1) {
  event.preventDefault();
  const parsed = Number(stripCommas(local.value));
  const current = Number.isNaN(parsed) ? 0 : parsed;
  const step = inputStep.value * (event.shiftKey ? 10 : 1);
  let next = current + step * direction;
  if (props.numberType === "integer") next = Math.trunc(next);
  if (inputMin.value != null) next = Math.max(next, inputMin.value);
  if (inputMax.value != null) next = Math.min(next, inputMax.value);
  const nextModel = snapToAllowed(fromDisplay(next), direction);
  local.value = formatForDisplay(toDisplay(nextModel));
  model.value = nextModel;
  sliderArrayLocal.value = [nextModel];
}
</script>

<template>
  <div :class="props.label ? 'cfasim-input-label' : undefined">
    <!-- Not a wrapping <label>: see FieldLabel. Slider thumbs carry their
         own aria-label. -->
    <FieldLabel
      class="cfasim-input-label-row"
      :label="props.label"
      :hide-label="props.hideLabel"
      :hint="props.hint"
      :html-for="isSlider ? undefined : inputId"
    />
    <span v-if="!isSlider" class="input-wrapper" @click="inputRef?.focus()">
      <input
        :id="inputId"
        ref="inputRef"
        type="text"
        class="cfasim-input"
        :inputmode="props.numberType === 'integer' ? 'numeric' : 'decimal'"
        v-model="local"
        :placeholder="props.placeholder"
        :aria-label="!props.label ? props.ariaLabel : undefined"
        :aria-invalid="!!validationError"
        :aria-describedby="validationError ? errorId : undefined"
        :aria-required="props.required || undefined"
        :required="props.required"
        @blur="onBlur"
        @keydown.enter="commit"
        @keydown.up="onArrowStep($event, 1)"
        @keydown.down="onArrowStep($event, -1)"
        @input="
          reformatInput($event);
          onInputEvent();
        "
        @change="onChangeEvent"
      />
      <span v-if="props.percent" class="input-suffix">%</span>
    </span>
    <span v-if="validationError" :id="errorId" class="input-error" role="alert">
      {{ validationError }}
    </span>
    <div
      v-if="isSlider"
      ref="sliderContainer"
      class="slider-container"
      :data-interaction="interaction"
      @keyup.tab="onSliderTabKeyup"
      @keydown.capture="onSliderKeydown"
      @pointerdown.capture="onSliderPointerdown"
    >
      <SliderRoot
        class="slider-root"
        :role="isMultiHandle ? 'group' : undefined"
        :aria-label="isMultiHandle ? fieldName : undefined"
        :model-value="sliderArrayLocal"
        :min="sliderMin"
        :max="sliderMax"
        :step="sliderStep"
        @update:model-value="onSliderUpdate"
        @value-commit="onSliderCommit"
      >
        <SliderTrack
          class="slider-track"
          :style="trackMask"
          :class="{
            'slider-track-segmented': barMode === 'segments',
            'slider-track-banded': trackBands.length > 0,
          }"
        >
          <span
            v-for="(band, i) in trackBands"
            :key="`band-${i}`"
            class="slider-band"
            aria-hidden="true"
            :style="{
              left: band.left,
              right: band.right,
              '--band-color': band.color,
            }"
          />
          <SliderRange v-if="barMode === 'range'" class="slider-range" />
          <span
            v-for="(segment, i) in barMode === 'segments' ? segments : []"
            :key="i"
            class="slider-segment"
            aria-hidden="true"
            :style="{
              left: `${segment.left}%`,
              width: `${segment.width}%`,
              '--segment-color': segment.color,
            }"
          />
        </SliderTrack>
        <span
          v-for="(band, i) in blockedBands"
          :key="`blocked-${i}`"
          class="slider-blocked"
          aria-hidden="true"
          :style="{ left: `${band.left}%`, width: `${band.width}%` }"
        />
        <SliderThumb
          v-for="(v, i) in sliderArrayLocal"
          :key="i"
          class="slider-thumb"
          :class="{
            'slider-thumb-custom': handleColors?.length,
            'slider-thumb-banded': bandLabel(v),
          }"
          :style="handleStyle(i)"
          :aria-label="thumbAriaLabel(i)"
          :aria-valuetext="thumbValueText(v)"
          :aria-invalid="handleIsInvalid(i)"
          :aria-describedby="validationError ? errorId : undefined"
        >
          <span class="slider-current">
            {{ formatSliderValue(v) }}
          </span>
          <!-- aria-valuetext already carries the band name. -->
          <span v-if="bandLabel(v)" class="slider-band-tip" aria-hidden="true">
            {{ bandLabel(v) }}
          </span>
        </SliderThumb>
      </SliderRoot>
      <div class="slider-labels">
        <span>{{ formatSliderValue(sliderMin) }}</span>
        <span>{{ formatSliderValue(sliderMax) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.input-wrapper {
  display: flex;
  align-items: center;
  gap: 0.25em;
}

.input-wrapper .cfasim-input {
  flex: 1;
  min-width: 0;
}

.input-suffix {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  flex-shrink: 0;
}

.input-error {
  color: var(--color-error);
  font-size: var(--font-size-xs);
}

.slider-container {
  display: flex;
  flex-direction: column;
  gap: 0.25em;
  padding-top: calc(0.875em + var(--label-extra, 0px));
}

.slider-current {
  position: absolute;
  bottom: 100%;
  left: 50%;
  /* --label-dx / --label-row come from layoutLabels(); a row is the label's
     own height (line-height 1) plus the 2px gap. */
  transform: translate(
    calc(-50% + var(--label-dx, 0px)),
    calc(var(--label-row, 0) * (-1em - 2px))
  );
  margin-bottom: 2px;
  font-size: var(--font-size-xs);
  line-height: 1;
  color: var(--color-text-secondary);
  white-space: nowrap;
  pointer-events: none;
}

.slider-root {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  height: 1.5em;
  touch-action: none;
  user-select: none;
}

.slider-track {
  position: relative;
  flex-grow: 1;
  height: 3px;
  background-color: var(--color-bg-3);
  border-radius: var(--radius-full);
}

.slider-range {
  position: absolute;
  height: 100%;
  background-color: var(--color-primary);
  border-radius: var(--radius-full);
}

/* Each gap the track mask cuts out gets a dotted line. Centered by layout,
   not a transform, so the 1px dots land on whole pixels. */
.slider-blocked {
  position: absolute;
  inset-block: 0;
  height: 3px;
  margin-block: auto;
  background-image: linear-gradient(
    90deg,
    var(--color-border-hover) 1px,
    transparent 1px
  );
  background-size: 3px 1px;
  background-repeat: repeat-x;
  background-position: 0 center;
  pointer-events: none;
}

/* Clip square-cornered segments to the track's rounded ends. */
.slider-track-segmented {
  overflow: hidden;
}

.slider-segment {
  position: absolute;
  top: 0;
  height: 100%;
  background-color: var(--segment-color, var(--color-primary));
}

/* The gaps between bands show what is behind the slider, not the track. */
.slider-track-banded {
  height: 5px;
  background-color: transparent;
  overflow: hidden;
}

.slider-band {
  position: absolute;
  top: 0;
  height: 100%;
  background-color: var(--band-color);
}

/* Windows High Contrast forces every background to the system palette, so
   the shade ramp collapses to one block — keep the divisions as hairlines. */
@media (forced-colors: active) {
  .slider-segment {
    background-color: Highlight;
    border-inline-end: 1px solid CanvasText;
  }

  .slider-range {
    background-color: Highlight;
  }

  .slider-band {
    background-color: GrayText;
  }

  .slider-blocked {
    background-image: linear-gradient(90deg, GrayText 1px, transparent 1px);
  }
}

.slider-thumb {
  --handle-fill: var(--handle-color, var(--color-primary));
  position: relative;
  display: block;
  width: 1em;
  height: 1em;
  background-color: var(--handle-fill);
  border-radius: var(--radius-full);
  cursor: pointer;
}

.slider-thumb:hover {
  background-color: var(--color-primary-hover);
}

/* Mixed toward the text color so custom handles darken in light mode and
   lighten in dark mode, like --color-primary-hover. */
.slider-thumb-custom:hover {
  background-color: color-mix(
    in srgb,
    var(--handle-color) 85%,
    var(--color-text)
  );
}

.slider-thumb:active,
.slider-thumb:focus-visible {
  outline: none;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--handle-fill) 25%, transparent);
}

/* Names the band under the handle: hidden, not removed, so layoutLabels()
   can measure it and set --tip-dx. Styled like the Hint tooltip. */
.slider-band-tip {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translate(calc(-50% + var(--tip-dx, 0px)), 9px);
  padding: 0.35em 0.6em;
  font-size: var(--font-size-xs);
  line-height: 1.2;
  white-space: nowrap;
  color: var(--color-bg-0);
  background-color: var(--color-text);
  /* Invisible until forced colors paints it. */
  border: 1px solid transparent;
  border-radius: 0.25em;
  box-shadow: var(--shadow-md);
  pointer-events: none;
  visibility: hidden;
}

.slider-band-tip::before {
  content: "";
  position: absolute;
  bottom: 100%;
  left: calc(50% - var(--tip-dx, 0px));
  transform: translateX(-50%);
  border: 5px solid transparent;
  border-top-width: 0;
  border-bottom-color: var(--color-text);
}

/* Shown on a hovered, dragged or keyboard-focused handle. During a drag the
   focused handle is the dragged one and hover is ignored: a press on the
   track drags the nearest handle without the pointer on it, and a handle
   dragged past another swaps places with it, leaving hover on the other. */
.slider-container:not([data-interaction="drag"])
  .slider-thumb:hover
  .slider-band-tip,
.slider-container[data-interaction="drag"] .slider-thumb:focus .slider-band-tip,
.slider-container:not([data-interaction])
  .slider-thumb:focus-visible
  .slider-band-tip {
  visibility: visible;
}

/* The thumb is its own stacking context, so it is what has to rise for the
   tooltip to clear whatever follows the slider. */
.slider-thumb-banded:hover,
.slider-thumb-banded:focus {
  z-index: 1;
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  margin-top: -0.5em;
}
</style>
