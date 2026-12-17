<script setup lang="ts">
import ChartColorScaleLegend from "./ChartColorScaleLegend.vue";
import {
  isMarkItem,
  type InlineLegendItem,
  type PlacedLegendItem,
} from "./inlineLegend.js";
import { dotShapePath } from "./lineMark.js";
import {
  INLINE_LEGEND_ROW_HEIGHT,
  type resolveLabelStyle,
} from "./useChartPadding.js";

/** The legend strip of a chart, or of a group of facets, as svg. */
const props = defineProps<{
  items: readonly PlacedLegendItem[];
  isHidden: (label: string) => boolean;
  /** Report hover and clicks; with toggle buttons over it, those do. */
  hoverable: boolean;
  labelStyle: ReturnType<typeof resolveLabelStyle>;
  /** Fill of a color scale's ramp, a gradient `url(#…)`. */
  rampFill?: string;
}>();

const emit = defineEmits<{
  (e: "hover", label: string | null): void;
  (e: "click", label: string): void;
}>();

function isItemHidden(item: InlineLegendItem): boolean {
  return isMarkItem(item) && props.isHidden(item.label);
}

function isItemHoverable(item: InlineLegendItem): boolean {
  return props.hoverable && isMarkItem(item);
}
</script>

<template>
  <g>
    <g
      v-for="(item, i) in items"
      :key="'ileg' + i"
      :opacity="isItemHidden(item) ? 0.4 : undefined"
      :class="{ 'legend-hoverable': isItemHoverable(item) }"
      @mouseenter="isItemHoverable(item) && emit('hover', item.label)"
      @mouseleave="isItemHoverable(item) && emit('hover', null)"
      @click="isItemHoverable(item) && emit('click', item.label)"
    >
      <rect
        v-if="isItemHoverable(item)"
        class="legend-hit"
        :x="item.x - 4"
        :y="item.y - INLINE_LEGEND_ROW_HEIGHT / 2"
        :width="item.width + 8"
        :height="INLINE_LEGEND_ROW_HEIGHT"
        fill="transparent"
      />
      <!-- series indicator: line and/or dot -->
      <template v-if="item.type === 'series'">
        <rect
          v-if="item.line && item.ramp"
          :x="item.x"
          :y="item.y - 1"
          width="12"
          height="2"
          :fill="item.color"
        />
        <line
          v-else-if="item.line"
          :x1="item.x"
          :y1="item.y"
          :x2="item.x + 12"
          :y2="item.y"
          :stroke="item.color"
          stroke-width="2"
          :stroke-dasharray="item.dash"
        />
        <path
          v-if="item.dot && item.dot.shape && item.dot.shape !== 'circle'"
          data-testid="legend-dot"
          :d="dotShapePath(item.dot.shape, item.x + 6, item.y, item.dot.r)"
          :fill="item.dot.fill"
          :fill-opacity="item.dot.opacity"
          :stroke="item.dot.stroke"
        />
        <circle
          v-else-if="item.dot"
          data-testid="legend-dot"
          :cx="item.x + 6"
          :cy="item.y"
          :r="item.dot.r"
          :fill="item.dot.fill"
          :fill-opacity="item.dot.opacity"
          :stroke="item.dot.stroke"
        />
      </template>
      <!-- color scale: title, min, ramp, max -->
      <ChartColorScaleLegend
        v-else-if="item.scale"
        :layout="item.scale"
        :x="item.x"
        :y="item.y"
        :fill="rampFill"
        :font-size="labelStyle.fontSize"
        :text-fill="labelStyle.fill"
        :font-weight="labelStyle.fontWeight"
      />
      <!-- bar, box, area and section indicator: filled swatch -->
      <rect
        v-else-if="item.type === 'bar'"
        :x="item.x"
        :y="item.y - 5"
        width="12"
        height="10"
        :fill="item.color"
        :fill-opacity="item.fillOpacity"
        :stroke="item.fillOpacity === undefined ? undefined : item.color"
      />
      <rect
        v-else
        :x="item.x"
        :y="item.y - 4"
        width="12"
        height="8"
        :fill="item.color"
        :fill-opacity="item.fillOpacity"
        :stroke="item.color"
        stroke-width="1.5"
      />
      <text
        v-if="!item.scale"
        :x="item.x + 18"
        :y="item.y + 4"
        :font-size="labelStyle.fontSize"
        :fill="labelStyle.fill"
        :font-weight="labelStyle.fontWeight"
        :text-decoration="isItemHidden(item) ? 'line-through' : undefined"
      >
        {{ item.label }}
      </text>
    </g>
  </g>
</template>
