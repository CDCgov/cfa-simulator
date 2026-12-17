<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useSlots,
  watch,
  type CSSProperties,
} from "vue";
import { isTouchDevice } from "../_shared/touch.js";
import { canCopyToClipboard } from "./download.js";
import ChartMenuItemIcon, { type ChartMenuIcon } from "./ChartMenuItemIcon.vue";

export type { ChartMenuIcon };

export interface ChartMenuItem {
  label: string;
  action: () => void;
  /** Icon drawn before the label. */
  icon?: ChartMenuIcon;
  /** Only offered once mounted, where the clipboard is available. */
  needsClipboard?: boolean;
}

const props = withDefaults(
  defineProps<{
    items: ChartMenuItem[];
    /**
     * When the chart is expanded, the trigger stays visible and is joined
     * by a persistent close (✕) button that emits `close`.
     */
    isFullscreen?: boolean;
    /**
     * The result of a clipboard copy, shown beside the trigger for as long
     * as it is set. The chart's live region announces the same text.
     */
    status?: string;
  }>(),
  { isFullscreen: false, status: "" },
);

const emit = defineEmits<{ (e: "close"): void }>();

defineSlots<{
  /**
   * Leads the expanded toolbar on desktop: charts put their size fields
   * (ChartSizeControls) here. A slot, so a menu that never expands
   * (DataTable) does not bundle them.
   */
  toolbar?: () => unknown;
}>();
const slots = useSlots();

// Checked here, not by the chart: after mount so the server and the hydrating
// client render the same trigger, and the update stays inside this component
// instead of re-rendering the whole chart.
const canCopy = ref(false);
onMounted(() => {
  canCopy.value = canCopyToClipboard();
});
// Returns props.items itself when nothing is hidden, so a menu with no
// clipboard items does not update when canCopy flips.
const visibleItems = computed(() => {
  if (canCopy.value || !props.items.some((item) => item.needsClipboard)) {
    return props.items;
  }
  return props.items.filter((item) => !item.needsClipboard);
});

const useDropdown = () => visibleItems.value.length > 1;

// The toolbar slot sizes the exports, so it needs something in the menu.
// Touch screens leave it out: the expanded chart always fills them.
const showToolbar = computed(
  () =>
    props.isFullscreen &&
    slots.toolbar !== undefined &&
    visibleItems.value.length > 0 &&
    !isTouchDevice(),
);

// A hand-rolled menu button (WAI-ARIA menu pattern) rather than a popover
// library, so chart consumers do not bundle one. The menu stays beside its
// trigger in the DOM, so it inherits the host's theme tokens and sits inside
// the expanded chart's modal dialog, and is shown as a manual popover: the
// browser draws it in the top layer, above every stacking context and
// positioned against the viewport whatever the ancestors do. It is placed
// from the trigger's bounding rect: one anchor, one placement (below,
// right-aligned, flipped above when out of room).
const open = ref(false);
// Without the Popover API there is no top layer, and an ancestor's transform
// (the pinned toolbar's) would throw off viewport coordinates: the menu
// hangs under its trigger instead.
const anchored = ref(false);
const triggerRef = ref<HTMLButtonElement | null>(null);
const menuRef = ref<HTMLElement | null>(null);
const triggerId = useId();
const menuId = useId();

const MENU_OFFSET = 4;
const VIEWPORT_MARGIN = 4;
const menuStyle = ref<CSSProperties>({});

function positionMenu() {
  const trigger = triggerRef.value;
  const menu = menuRef.value;
  if (!trigger || !menu || anchored.value) return;
  const anchor = trigger.getBoundingClientRect();
  const { width, height } = menu.getBoundingClientRect();
  let top = anchor.bottom + MENU_OFFSET;
  if (
    top + height > window.innerHeight - VIEWPORT_MARGIN &&
    anchor.top - MENU_OFFSET - height >= VIEWPORT_MARGIN
  ) {
    top = anchor.top - MENU_OFFSET - height;
  }
  const left = Math.max(VIEWPORT_MARGIN, anchor.right - width);
  menuStyle.value = { top: `${top}px`, left: `${left}px` };
}

function contains(target: EventTarget | null): boolean {
  return (
    target instanceof Node &&
    (triggerRef.value?.contains(target) === true ||
      menuRef.value?.contains(target) === true)
  );
}

function menuItems(): HTMLElement[] {
  return menuRef.value
    ? Array.from(
        menuRef.value.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      )
    : [];
}

function focusItem(index: number) {
  const els = menuItems();
  if (els.length === 0) return;
  els[((index % els.length) + els.length) % els.length].focus();
}

// `focus` is the item to focus once open; `null` focuses the menu itself
// (pointer opens, so no item shows a focus ring until the keyboard is used).
async function openMenu(focus: number | null) {
  anchored.value = typeof HTMLElement.prototype.showPopover !== "function";
  open.value = true;
  await nextTick();
  if (!anchored.value) menuRef.value?.showPopover();
  positionMenu();
  if (focus === null) menuRef.value?.focus();
  else focusItem(focus);
}

function closeMenu(restoreFocus = true) {
  if (!open.value) return;
  open.value = false;
  if (restoreFocus) triggerRef.value?.focus();
}

function onTriggerClick() {
  if (open.value) closeMenu();
  else void openMenu(null);
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    void openMenu(0);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    void openMenu(-1);
  }
}

function onMenuKeydown(event: KeyboardEvent) {
  const current = menuItems().indexOf(document.activeElement as HTMLElement);
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      focusItem(current + 1);
      break;
    case "ArrowUp":
      event.preventDefault();
      focusItem(current < 0 ? -1 : current - 1);
      break;
    case "Home":
      event.preventDefault();
      focusItem(0);
      break;
    case "End":
      event.preventDefault();
      focusItem(-1);
      break;
    case "Escape":
      event.preventDefault();
      closeMenu();
      break;
    case "Tab":
      // Put focus back on the trigger before the default Tab action runs,
      // so it moves on from the trigger rather than through the items.
      closeMenu();
      break;
  }
}

function onItemClick(item: ChartMenuItem) {
  closeMenu();
  item.action();
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!contains(event.target)) closeMenu(false);
}

function onFocusOut(event: FocusEvent) {
  // A null relatedTarget is a blur with no new focus target: Safari and
  // Firefox on macOS do not focus buttons on mousedown, so clicking the
  // trigger to close the menu looks like this. The document pointerdown
  // listener handles real outside clicks.
  if (event.relatedTarget !== null && !contains(event.relatedTarget)) {
    closeMenu(false);
  }
}

// Scrolling any ancestor moves the trigger; capture on document sees them all.
function listen() {
  document.addEventListener("pointerdown", onDocumentPointerDown, true);
  document.addEventListener("scroll", positionMenu, true);
  window.addEventListener("resize", positionMenu);
}

function unlisten() {
  document.removeEventListener("pointerdown", onDocumentPointerDown, true);
  document.removeEventListener("scroll", positionMenu, true);
  window.removeEventListener("resize", positionMenu);
}

watch(open, (isOpen) => (isOpen ? listen() : unlisten()));

onBeforeUnmount(unlisten);

// Dropping to a single item or no items unmounts the menu, and expanding or
// collapsing moves the trigger out from under it.
// Separate sources, compared by value: a single getter returning an array
// would fire on every new `items` list and close an open menu.
watch(
  [
    () => useDropdown() && visibleItems.value.length > 0,
    () => props.isFullscreen,
  ],
  () => (open.value = false),
);
</script>

<template>
  <!-- menuItems or the clipboard check can leave nothing to offer. -->
  <div
    v-if="isFullscreen || visibleItems.length > 0"
    class="chart-menu-trigger-area"
    :class="{
      'chart-menu-trigger-area--expanded': isFullscreen,
      'chart-menu-trigger-area--pinned': showToolbar,
    }"
    @focusout="onFocusOut"
  >
    <!-- Seen, not read out: the chart's live region announces it. -->
    <span v-if="status" class="chart-menu-status" aria-hidden="true">
      {{ status }}
    </span>
    <slot v-if="showToolbar" name="toolbar" />
    <!-- Single item: plain button -->
    <button
      v-if="visibleItems.length > 0 && !useDropdown()"
      type="button"
      class="chart-menu-button chart-menu-single"
      :aria-label="visibleItems[0].label"
      :title="visibleItems[0].label"
      @click="visibleItems[0].action"
    >
      <ChartMenuItemIcon
        :icon="visibleItems[0].icon ?? 'download'"
        :size="14"
      />
    </button>
    <!-- Multiple items: dropdown menu -->
    <template v-else-if="visibleItems.length > 0">
      <button
        :id="triggerId"
        ref="triggerRef"
        type="button"
        class="chart-menu-button"
        aria-label="Chart options"
        aria-haspopup="menu"
        :aria-expanded="open"
        :aria-controls="open ? menuId : undefined"
        :data-state="open ? 'open' : 'closed'"
        @click="onTriggerClick"
        @keydown="onTriggerKeydown"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      <div
        v-if="open"
        :id="menuId"
        ref="menuRef"
        class="chart-menu-content"
        :class="{ 'chart-menu-content--anchored': anchored }"
        :popover.attr="anchored ? null : 'manual'"
        role="menu"
        :aria-labelledby="triggerId"
        tabindex="-1"
        :style="menuStyle"
        @keydown="onMenuKeydown"
      >
        <button
          v-for="item in visibleItems"
          :key="item.label"
          type="button"
          class="chart-menu-item"
          role="menuitem"
          tabindex="-1"
          @click="onItemClick(item)"
        >
          <ChartMenuItemIcon
            v-if="item.icon"
            class="chart-menu-item-icon"
            :icon="item.icon"
          />
          {{ item.label }}
        </button>
      </div>
    </template>
    <!-- Expanded: the way back to the inline chart -->
    <button
      v-if="isFullscreen"
      type="button"
      class="chart-menu-button chart-close-button"
      aria-label="Collapse"
      @click="emit('close')"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.chart-menu-trigger-area {
  position: absolute;
  top: 0.5em;
  right: 0.5em;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 0.5em;
}

/* In fullscreen the toolbar anchors to the viewport corner (the wrapper's
   content padding doesn't move an absolutely-positioned child), so inset it
   further for modal-style breathing room. */
.chart-menu-trigger-area--expanded {
  top: 1.25em;
  right: 1.25em;
}

/* A chart sized past the window scrolls its wrapper, so the toolbar is
   fixed to the wrapper's box (useChartFullscreen sets the variables) to
   stay in reach. Above the legend toggles, which scroll under it. */
.chart-menu-trigger-area--pinned {
  position: fixed;
  top: calc(var(--chart-fullscreen-top, 0px) + 1.25em);
  right: auto;
  left: calc(
    var(--chart-fullscreen-left, 0px) + var(--chart-fullscreen-width, 100vw) -
      1.25em
  );
  transform: translateX(-100%);
  z-index: 2;
}

.chart-menu-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 0.375em;
  background: var(--color-bg-0, #fff);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
  color: var(--color-text-secondary, #555);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}

.chart-menu-button[data-state="open"] {
  opacity: 1;
}

/* The toolbar is always visible while the chart is expanded. */
.chart-menu-trigger-area--expanded .chart-menu-button {
  opacity: 1;
}

.chart-menu-button:hover {
  background: var(--color-bg-1, rgba(0, 0, 0, 0.05));
  color: var(--color-text, #212529);
}

/* Every token has a fallback, so the menu is legible on a host page that
   defines none of them. `inset` and `margin` undo the popover defaults,
   which would center it; the inline top and left place it. */
.chart-menu-content {
  position: fixed;
  inset: auto;
  z-index: 100;
  min-width: 180px;
  margin: 0;
  padding: 0.375em;
  background: var(--color-bg-0, #fff);
  /* Set with the background, so an unthemed host page's own text color
     (white on a dark band, say) cannot land on the white fallback. */
  color: var(--color-text, #212529);
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 0.5em;
  box-shadow:
    0 8px 16px -4px rgba(0, 0, 0, 0.15),
    0 2px 4px -2px rgba(0, 0, 0, 0.1);
  outline: none;
  overflow: visible;
}

.chart-menu-content--anchored {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
}

.chart-menu-status {
  padding: 0.25em 0.625em;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 0.375em;
  background: var(--color-bg-0, #fff);
  color: var(--color-text, #212529);
  font-size: var(--font-size-sm, 0.875rem);
  line-height: 1.4;
  white-space: nowrap;
}

.chart-menu-item {
  display: flex;
  align-items: center;
  gap: 0.625em;
  width: 100%;
  min-height: 2em;
  padding: 0.25em 0.875em 0.25em 0.75em;
  border: none;
  border-radius: 0.375em;
  background: none;
  color: inherit;
  font: inherit;
  font-size: var(--font-size-sm, 0.875rem);
  text-align: left;
  cursor: pointer;
  user-select: none;
  outline: none;
  white-space: nowrap;
}

.chart-menu-item:hover,
.chart-menu-item:focus {
  background: var(--color-primary, #0057b7);
  color: white;
}

/* Forced colors replaces the background that marks the focused item. */
@media (forced-colors: active) {
  .chart-menu-item:focus {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}

/* The menu is a control for the screen, with nothing to say on paper. */
@media print {
  .chart-menu-trigger-area {
    display: none;
  }
}

.chart-menu-item-icon {
  flex: none;
}
</style>

<style>
.chart-wrapper {
  position: relative;
  width: 100%;
}

/* Reveal the menu button when the user hovers/focuses anywhere in the
   chart. In fullscreen the toolbar is always visible, so no rule is
   needed there. */
.chart-wrapper:hover .chart-menu-button,
.chart-wrapper:focus-within .chart-menu-button,
.chart-facets:is(:hover, :focus-within)
  > .chart-menu-trigger-area
  .chart-menu-button {
  opacity: 1;
}

.chart-download-link {
  display: block;
  text-align: right;
  font-size: var(--font-size-sm);
  margin-top: 0.25em;
}

.chart-download-button {
  display: inline-flex;
  align-items: center;
  margin-top: 0.5em;
  padding: 0.5em 1em;
  border: 1px solid var(--color-border);
  border-radius: 0.25em;
  background: var(--color-bg-0, #fff);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.chart-download-button:hover {
  background: var(--color-bg-1, rgba(0, 0, 0, 0.05));
}

.chart-download-button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.legend-dim {
  transition: opacity 120ms ease;
}

.legend-hoverable {
  cursor: pointer;
}

/* Expanded at a set size: mark the box an export captures. An outline, so
   it is on the page only, not in the exported image. */
.is-export-sized > svg,
.is-export-sized > :is(.heatmap-frame, .chart-facets-frame) {
  outline: 1px dashed var(--color-border, #d1d5db);
}

/* Visually-hidden live region used by each chart wrapper to announce
   expansion. Lives here so it ships once with the shared menu. */
.chart-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
