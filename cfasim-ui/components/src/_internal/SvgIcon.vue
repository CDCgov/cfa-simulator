<script setup lang="ts">
import type { Component, CSSProperties } from "vue";
import { computed } from "vue";
import "./icon.css";

const props = withDefaults(
  defineProps<{
    svg: Component;
    size?: "sm" | "md" | "lg" | "xl" | number;
  }>(),
  { size: "md" },
);

const sizePreset = computed(() =>
  typeof props.size === "string" ? props.size : undefined,
);

const inlineStyle = computed<CSSProperties>(() =>
  typeof props.size === "number"
    ? { width: `${props.size}px`, height: `${props.size}px` }
    : {},
);
</script>

<template>
  <span
    class="Icon"
    :data-size="sizePreset"
    :style="inlineStyle"
    aria-hidden="true"
  >
    <component :is="svg" />
  </span>
</template>
