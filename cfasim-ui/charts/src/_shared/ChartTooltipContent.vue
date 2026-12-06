<script setup lang="ts">
import { computed } from "vue";
import { formatTick } from "./axes.js";
import type { ChartTooltipInterval, ChartTooltipValue } from "./chartProps.js";

export interface ChartTooltipContentProps {
  title?: string;
  values: ChartTooltipValue[];
  /** Named bands at the hovered position (LineChart `areas`). */
  areas?: ChartTooltipInterval[];
  intervals?: ChartTooltipInterval[];
  format?: (value: number) => string;
  /** Names a row's `colorValue` (the color scale's `label`). */
  colorLabel?: string;
  /** Formats a row's `colorValue`; defaults to `format`. */
  colorFormat?: (value: number) => string;
  /** Keep rows whose value is `NaN` (shown as `—`), e.g. an empty heatmap cell. */
  showMissing?: boolean;
}

const props = defineProps<ChartTooltipContentProps>();

const fmt = (v: number) =>
  isFinite(v) ? (props.format ?? formatTick)(v) : "—";

// Rows with nothing to show at the hovered x drop out, and once any row
// is named, so do unnamed ones (e.g. fan trajectories).
const rows = computed(() => {
  const finite = props.showMissing
    ? props.values
    : props.values.filter((v) => isFinite(v.value) || v.lower !== undefined);
  return finite.some((v) => v.label) ? finite.filter((v) => v.label) : finite;
});

/**
 * The statistics listed under a box series' row. A named series' median
 * moves here too, so its number is not read as the series' one value.
 */
function boxStatRows(v: ChartTooltipValue): { name: string; text: string }[] {
  const box = v.box;
  if (!box) return [];
  const stats = v.label ? [{ name: "Median", text: fmt(box.median) }] : [];
  stats.push({ name: "Q1–Q3", text: `${fmt(box.q1)}–${fmt(box.q3)}` });
  if (isFinite(box.lower) && isFinite(box.upper)) {
    stats.push({
      name: "Whiskers",
      text: `${fmt(box.lower)}–${fmt(box.upper)}`,
    });
  }
  const outlierCount = box.outliers?.length ?? 0;
  if (outlierCount > 0) {
    stats.push({ name: "Outliers", text: String(outlierCount) });
  }
  return stats;
}
</script>

<template>
  <div class="chart-tooltip-body">
    <div v-if="title" class="chart-tooltip-label">{{ title }}</div>
    <template v-for="v in rows" :key="v.seriesIndex">
      <template v-if="v.box">
        <div class="chart-tooltip-row is-named">
          <span class="chart-tooltip-swatch" :style="{ background: v.color }" />
          <span class="chart-tooltip-name">{{ v.label || "Median" }}</span>
          <span v-if="!v.label" class="chart-tooltip-value">
            {{ fmt(v.value) }}
          </span>
        </div>
        <div
          v-for="stat in boxStatRows(v)"
          :key="stat.name"
          class="chart-tooltip-row chart-tooltip-stat is-named"
        >
          <span class="chart-tooltip-name">{{ stat.name }}</span>
          <span class="chart-tooltip-value">{{ stat.text }}</span>
        </div>
      </template>
      <div v-else class="chart-tooltip-row" :class="{ 'is-named': v.label }">
        <span class="chart-tooltip-swatch" :style="{ background: v.color }" />
        <span v-if="v.label" class="chart-tooltip-name">{{ v.label }}</span>
        <span class="chart-tooltip-value">
          {{ fmt(v.value) }}
          <span
            v-if="v.lower !== undefined && v.upper !== undefined"
            class="chart-tooltip-range"
          >
            ({{ fmt(v.lower) }}–{{ fmt(v.upper) }})
          </span>
          <span
            v-if="v.colorValue !== undefined"
            class="chart-tooltip-range chart-tooltip-color-value"
          >
            · {{ colorLabel ? colorLabel + " " : ""
            }}{{ (colorFormat ?? fmt)(v.colorValue) }}
          </span>
        </span>
      </div>
    </template>
    <div
      v-for="(a, i) in areas"
      :key="'a' + i"
      class="chart-tooltip-row"
      :class="{ 'is-named': a.label }"
    >
      <span
        class="chart-tooltip-swatch is-area"
        :style="{ background: a.color }"
      />
      <span v-if="a.label" class="chart-tooltip-name">{{ a.label }}</span>
      <span class="chart-tooltip-value">
        <template v-if="a.value !== undefined">{{ fmt(a.value) }}</template>
        <template v-else>{{ fmt(a.lower) }}–{{ fmt(a.upper) }}</template>
      </span>
    </div>
    <div
      v-for="(iv, i) in intervals"
      :key="'iv' + i"
      class="chart-tooltip-row"
      :class="{ 'is-named': iv.label }"
    >
      <span class="chart-tooltip-swatch" :style="{ background: iv.color }" />
      <span v-if="iv.label" class="chart-tooltip-name">{{ iv.label }}</span>
      <span class="chart-tooltip-value">
        <template v-if="iv.value !== undefined">
          {{ fmt(iv.value) }}
          <span class="chart-tooltip-range">
            ({{ fmt(iv.lower) }}–{{ fmt(iv.upper) }})
          </span>
        </template>
        <template v-else>{{ fmt(iv.lower) }}–{{ fmt(iv.upper) }}</template>
      </span>
    </div>
  </div>
</template>

<style scoped>
.chart-tooltip-label {
  font-weight: 600;
  margin-bottom: 0.25em;
}

.chart-tooltip-row {
  display: flex;
  align-items: center;
  gap: 0.375em;
}

.chart-tooltip-row.is-named .chart-tooltip-value {
  margin-left: auto;
  padding-left: 1em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.chart-tooltip-range {
  opacity: 0.7;
}

/* Indented past the swatch, under the series' row. */
.chart-tooltip-stat {
  padding-left: 1em;
}

.chart-tooltip-stat .chart-tooltip-name {
  opacity: 0.7;
}

.chart-tooltip-swatch {
  display: inline-block;
  width: 0.625em;
  height: 0.625em;
  border-radius: 50%;
  flex-shrink: 0;
}

.chart-tooltip-swatch.is-area {
  border-radius: 2px;
  opacity: 0.6;
}
</style>
