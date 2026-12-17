<script setup lang="ts">
import {
  ComboboxAnchor,
  ComboboxCancel,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from "reka-ui";
import { useFloatTarget } from "../_internal/floatTarget";
import { computed, ref } from "vue";
import CheckSvg from "@material-symbols/svg-400/outlined/check.svg?component";
import CloseSvg from "@material-symbols/svg-400/outlined/close.svg?component";
import ArrowDownSvg from "@material-symbols/svg-400/outlined/keyboard_arrow_down.svg?component";
import SvgIcon from "../_internal/SvgIcon.vue";
import FieldLabel from "../_internal/FieldLabel.vue";
import { useField, type FieldProps } from "../_internal/field";
import "../_internal/compact.css";
import "../_internal/input.css";
import "../_internal/listbox.css";

export interface SelectOption {
  /**
   * The model value for this option. `""` is allowed outside autocomplete
   * mode, for an "All" or "None" choice.
   */
  value: string;
  label: string;
}

export interface SelectOptionGroup {
  /** Heading shown above the group's options. */
  label: string;
  options: SelectOption[];
}

const model = defineModel<string>();

interface Props extends FieldProps {
  /** Options, or groups of options under a heading. The two can be mixed. */
  options: (SelectOption | SelectOptionGroup)[];
  placeholder?: string;
  /** Turn the field into a filterable single-select autocomplete (combobox). */
  autocomplete?: boolean;
  /**
   * A value is required. In autocomplete mode there is no clear button, and
   * deleting the text restores the selected label on close.
   */
  required?: boolean;
  /**
   * A smaller field with text one size down, for a toolbar or chart header.
   * The open menu keeps its size.
   */
  compact?: boolean;
}

const props = defineProps<Props>();

const { id, labelId, ariaProps } = useField(props);

function isGroup(
  entry: SelectOption | SelectOptionGroup,
): entry is SelectOptionGroup {
  return "options" in entry;
}

function entryKey(entry: SelectOption | SelectOptionGroup) {
  return isGroup(entry) ? `group:${entry.label}` : `option:${entry.value}`;
}

// reka's Select keeps `""` for "nothing selected" and throws on an item with
// that value, so an option whose value is `""` travels as this stand-in.
const EMPTY_VALUE = "\u0000empty";
const toItemValue = (value: string) => (value === "" ? EMPTY_VALUE : value);
const flatOptions = computed(() => {
  const flat: SelectOption[] = [];
  for (const entry of props.options) {
    if (isGroup(entry)) flat.push(...entry.options);
    else flat.push(entry);
  }
  return flat;
});
const hasEmptyOption = computed(() =>
  flatOptions.value.some((o) => o.value === ""),
);
const selectValue = computed({
  get: () =>
    model.value === "" && hasEmptyOption.value ? EMPTY_VALUE : model.value,
  set: (value) => {
    model.value = value === EMPTY_VALUE ? "" : value;
  },
});

// Shows the selected option's label in the combobox input when not filtering.
function displayValue(value: string) {
  return flatOptions.value.find((o) => o.value === value)?.label ?? "";
}

// Text typed since the list opened. Not a v-model on ComboboxInput: reka
// re-emits its stale prop a tick after setting the label, which blanks it.
const searchTerm = ref("");

// reka refills the input with the selected label on close, so deleting the
// text would never clear the value. Clear it as soon as the input is emptied.
function onInput(event: Event) {
  searchTerm.value = (event.target as HTMLInputElement).value;
  if (searchTerm.value === "" && model.value && !props.required) {
    model.value = "";
  }
}

function onOpenChange(open: boolean) {
  if (!open) searchTerm.value = "";
}

// ComboboxCancel empties the DOM input and refocuses it; the value and our
// copy of the search term are ours to reset.
function clear() {
  model.value = "";
  searchTerm.value = "";
}

const floatTarget = useFloatTarget();
</script>

<template>
  <div :class="['select-box', { 'cfasim-compact': compact }]">
    <FieldLabel
      class="select-label"
      :label="label"
      :label-id="labelId"
      :hide-label="hideLabel"
      :hint="hint"
      :html-for="autocomplete ? `${id}-input` : undefined"
    />

    <ComboboxRoot
      v-if="autocomplete"
      v-model="model"
      open-on-click
      class="select-combobox-root"
      @update:open="onOpenChange"
    >
      <ComboboxAnchor class="select-anchor cfasim-input-box">
        <ComboboxInput
          :id="`${id}-input`"
          class="select-input"
          :display-value="displayValue"
          :placeholder="placeholder"
          :aria-required="required || undefined"
          v-bind="ariaProps"
          @input="onInput"
        />
        <ComboboxCancel
          v-if="!required && (model || searchTerm)"
          class="select-clear"
          aria-label="Clear"
          @click="clear"
        >
          <span class="select-icon" aria-hidden="true">
            <SvgIcon :svg="CloseSvg" :size="16" />
          </span>
        </ComboboxCancel>
        <ComboboxTrigger class="select-icon-button" aria-label="Toggle options">
          <span class="select-icon" aria-hidden="true">
            <SvgIcon :svg="ArrowDownSvg" :size="16" />
          </span>
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal :to="floatTarget">
        <ComboboxContent
          class="cfasim-listbox-content cfasim-listbox-content-combobox"
          position="popper"
          :side-offset="4"
          :body-lock="false"
        >
          <ComboboxViewport class="cfasim-listbox-viewport">
            <ComboboxEmpty class="cfasim-listbox-empty">
              No matches
            </ComboboxEmpty>
            <template v-for="entry in options" :key="entryKey(entry)">
              <ComboboxGroup v-if="isGroup(entry)" class="cfasim-listbox-group">
                <ComboboxLabel class="cfasim-listbox-group-label">
                  {{ entry.label }}
                </ComboboxLabel>
                <ComboboxItem
                  v-for="opt in entry.options"
                  :key="opt.value"
                  :value="opt.value"
                  class="cfasim-listbox-item"
                >
                  <span>{{ opt.label }}</span>
                  <ComboboxItemIndicator class="cfasim-listbox-indicator">
                    <SvgIcon :svg="CheckSvg" :size="14" />
                  </ComboboxItemIndicator>
                </ComboboxItem>
              </ComboboxGroup>
              <ComboboxItem
                v-else
                :value="entry.value"
                class="cfasim-listbox-item"
              >
                <span>{{ entry.label }}</span>
                <ComboboxItemIndicator class="cfasim-listbox-indicator">
                  <SvgIcon :svg="CheckSvg" :size="14" />
                </ComboboxItemIndicator>
              </ComboboxItem>
            </template>
          </ComboboxViewport>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>

    <SelectRoot v-else v-model="selectValue">
      <SelectTrigger
        class="select-trigger"
        :aria-required="required || undefined"
        v-bind="ariaProps"
      >
        <SelectValue :placeholder="placeholder" />
        <span class="select-icon" aria-hidden="true">
          <SvgIcon :svg="ArrowDownSvg" :size="16" />
        </span>
      </SelectTrigger>
      <SelectPortal :to="floatTarget">
        <SelectContent
          class="cfasim-listbox-content select-content"
          position="popper"
          :side-offset="4"
          :body-lock="false"
        >
          <SelectViewport class="cfasim-listbox-viewport">
            <template v-for="entry in options" :key="entryKey(entry)">
              <SelectGroup v-if="isGroup(entry)" class="cfasim-listbox-group">
                <SelectLabel class="cfasim-listbox-group-label">
                  {{ entry.label }}
                </SelectLabel>
                <SelectItem
                  v-for="opt in entry.options"
                  :key="opt.value"
                  :value="toItemValue(opt.value)"
                  class="cfasim-listbox-item"
                >
                  <SelectItemText>{{ opt.label }}</SelectItemText>
                  <SelectItemIndicator class="cfasim-listbox-indicator">
                    <SvgIcon :svg="CheckSvg" :size="14" />
                  </SelectItemIndicator>
                </SelectItem>
              </SelectGroup>
              <SelectItem
                v-else
                :value="toItemValue(entry.value)"
                class="cfasim-listbox-item"
              >
                <SelectItemText>{{ entry.label }}</SelectItemText>
                <SelectItemIndicator class="cfasim-listbox-indicator">
                  <SvgIcon :svg="CheckSvg" :size="14" />
                </SelectItemIndicator>
              </SelectItem>
            </template>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </div>
</template>

<style scoped>
.select-box {
  display: flex;
  flex-direction: column;
  gap: 0.25em;
}

.select-label {
  font-size: var(--font-size-sm);
}

.select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5em;
  font-size: var(--font-size-sm);
  height: var(--input-height, 2.5em);
  padding: 0 0.5em 0 0.75em;
  border: 1px solid var(--color-border);
  border-radius: 0.375em;
  background: var(--color-bg-0);
  cursor: pointer;
  width: auto;
  font-family: inherit;
  color: inherit;
  line-height: 1.4;
}

.select-trigger:hover {
  border-color: var(--color-border-hover);
}

.select-trigger:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -1px;
}

.select-trigger[data-placeholder] {
  color: var(--color-text-secondary);
}

/* Autocomplete (combobox) field */
.select-anchor {
  height: var(--input-height, 2.5em);
  padding: 0 0.5em 0 0.75em;
}

.select-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
}

.select-input:focus {
  outline: none;
}

.select-input::placeholder {
  color: var(--color-text-secondary);
}

.cfasim-compact .select-label,
.cfasim-compact .select-trigger,
.cfasim-compact .select-anchor {
  font-size: var(--compact-font-size);
}

.cfasim-compact .select-trigger,
.cfasim-compact .select-anchor {
  height: var(--compact-height);
}

.select-icon-button,
.select-clear {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  cursor: pointer;
}

.select-clear {
  color: var(--color-text-secondary);
}

.select-clear:hover {
  color: inherit;
}

.select-icon {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
</style>

<style>
/* Sizing only — the dropdown skin (and Combobox sizing) lives in
 * _internal/listbox.css. */
.select-content {
  min-width: var(--reka-select-trigger-width);
  max-height: var(--reka-select-content-available-height);
}
</style>
