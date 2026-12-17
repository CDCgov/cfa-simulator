<script setup lang="ts">
import { computed } from "vue";
import type { TitleStyle } from "./chartProps.js";
import {
  alignedText,
  headerLayout,
  NOTE_BOTTOM_INSET,
  NOTE_DEFAULTS,
  SECONDARY_TEXT_OPACITY,
  SUBTITLE_DEFAULTS,
  TITLE_FONT_SIZE,
  TITLE_FONT_WEIGHT,
  type ChartBounds,
} from "./useChartPadding.js";

/**
 * The text around a cartesian chart's plot: the title (multi-line via
 * `\n`) with the subtitle under it at the top, and the note resting on the
 * svg's bottom edge. The subtitle and note come as the lines
 * `useChartPadding` wrapped them into. Each is aligned left/center/right
 * against the plot bounds.
 */
const props = defineProps<{
  title?: string;
  titleStyle?: TitleStyle;
  subtitleLines: readonly string[];
  subtitleStyle?: TitleStyle;
  noteLines: readonly string[];
  noteStyle?: TitleStyle;
  /** Ids for the subtitle's and note's text, for `aria-describedby`. */
  subtitleId?: string;
  noteId?: string;
  /** The plot's bounds in view (`useChartPadding().textBounds`). */
  bounds: ChartBounds;
  /** Moves the title and subtitle down. */
  top?: number;
  /** Height of the svg, whose bottom edge the note rests on. */
  height: number;
  /**
   * X used when text is left-aligned; defaults to the plot's left edge.
   * BarChart passes `headerLeftX` so start-aligned category labels and
   * the title share a left edge.
   */
  leftX?: number;
}>();

const blocks = computed(() => {
  const top = props.top ?? 0;
  const header = headerLayout({
    title: props.title,
    titleStyle: props.titleStyle,
    subtitleLines: props.subtitleLines,
    subtitleStyle: props.subtitleStyle,
  });
  const noteLineHeight =
    props.noteStyle?.lineHeight ?? NOTE_DEFAULTS.lineHeight;

  function block(
    name: string,
    lines: readonly string[],
    firstBaseline: number,
    lineHeight: number,
    style: TitleStyle | undefined,
    defaults: { fontSize: number; fontWeight: number | string },
    options: { align?: TitleStyle["align"]; dimmed?: boolean; id?: string },
  ) {
    return {
      name,
      id: options.id,
      lines,
      y: firstBaseline,
      lineHeight,
      fontSize: style?.fontSize ?? defaults.fontSize,
      fontWeight: style?.fontWeight ?? defaults.fontWeight,
      color: style?.color ?? "currentColor",
      // A custom color is drawn as given, without the default dimming.
      opacity:
        options.dimmed && style?.color == null
          ? SECONDARY_TEXT_OPACITY
          : undefined,
      ...alignedText(style?.align ?? options.align, props.bounds, props.leftX),
    };
  }

  const all = [
    block(
      "title",
      header.titleLines,
      top + header.titleLineHeight,
      header.titleLineHeight,
      props.titleStyle,
      { fontSize: TITLE_FONT_SIZE, fontWeight: TITLE_FONT_WEIGHT },
      {},
    ),
    block(
      "subtitle",
      props.subtitleLines,
      top + header.subtitleTop + header.subtitleLineHeight,
      header.subtitleLineHeight,
      props.subtitleStyle,
      SUBTITLE_DEFAULTS,
      { align: props.titleStyle?.align, dimmed: true, id: props.subtitleId },
    ),
    block(
      "note",
      props.noteLines,
      props.height -
        NOTE_BOTTOM_INSET -
        (props.noteLines.length - 1) * noteLineHeight,
      noteLineHeight,
      props.noteStyle,
      NOTE_DEFAULTS,
      { dimmed: true, id: props.noteId },
    ),
  ];
  return all.filter((entry) => entry.lines.length > 0);
});
</script>

<template>
  <template v-for="block in blocks" :key="block.name">
    <!-- The text unwrapped, so a description reads across the line breaks. -->
    <desc v-if="block.id" :id="block.id">{{ block.lines.join(" ") }}</desc>
    <text
      :data-testid="`chart-${block.name}`"
      :text-anchor="block.anchor"
      :font-size="block.fontSize"
      :font-weight="block.fontWeight"
      :fill="block.color"
      :fill-opacity="block.opacity"
    >
      <!-- An absolute y a line: an empty line's dy would move nothing. -->
      <tspan
        v-for="(line, i) in block.lines"
        :key="i"
        :x="block.x"
        :y="block.y + i * block.lineHeight"
      >
        {{ line }}
      </tspan>
    </text>
  </template>
</template>
