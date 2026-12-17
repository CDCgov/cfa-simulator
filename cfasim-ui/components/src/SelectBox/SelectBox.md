---
keywords:
  [
    select,
    dropdown,
    autocomplete,
    combobox,
    filter,
    search,
    typeahead,
    group,
    optgroup,
  ]
---

# SelectBox

A single-select dropdown built on reka-ui. Set `autocomplete` to turn it into a
filterable single-select combobox: type to narrow the options, just like
[MultiSelect](./multi-select) but bound to a single `string`.

## Examples

<script setup>
import { ref } from 'vue'
const interval = ref('weekly')
const state = ref('')
const frequency = ref('daily')
const region = ref('')
const jurisdiction = ref('or')
const location = ref('')
const groupedOptions = [
  { value: 'us', label: 'United States' },
  {
    label: 'West',
    options: [
      { value: 'ca', label: 'California' },
      { value: 'or', label: 'Oregon' },
      { value: 'wa', label: 'Washington' },
    ],
  },
  {
    label: 'Northeast',
    options: [
      { value: 'ma', label: 'Massachusetts' },
      { value: 'ny', label: 'New York' },
      { value: 'vt', label: 'Vermont' },
    ],
  },
]
</script>

<ComponentDemo>
  <div style="width: 200px">
    <SelectBox
      v-model="interval"
      label="Interval"
      :options="[
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
        { value: 'monthly', label: 'Monthly' },
      ]"
    />
  </div>

<template #code>

```vue
<script setup>
import { ref } from "vue";
const interval = ref("weekly");
</script>

<SelectBox
  v-model="interval"
  label="Interval"
  :options="[
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ]"
/>
```

  </template>
</ComponentDemo>

### Hidden label

Use `hide-label` to visually hide the label while keeping it available to
screen readers. Prefer this over `aria-label` whenever you have label text,
since a real `<label>` is translated by browsers and keeps the naming in the
DOM.

<ComponentDemo>
  <div style="width: 200px">
    <SelectBox
      v-model="interval"
      label="Interval"
      hide-label
      :options="[
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
        { value: 'monthly', label: 'Monthly' },
      ]"
    />
  </div>

<template #code>

```vue
<SelectBox
  v-model="interval"
  label="Interval"
  hide-label
  :options="[
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ]"
/>
```

  </template>
</ComponentDemo>

### An "All" or "None" option

An option's `value` can be `""`, for a choice that stands for no filter.
Without such an option, `""` shows the placeholder.

<ComponentDemo>
  <div style="width: 200px">
    <SelectBox
      v-model="region"
      label="Region"
      :options="[
        { value: '', label: 'All regions' },
        { value: 'north', label: 'North' },
        { value: 'south', label: 'South' },
      ]"
    />
  </div>
  <p>Selected: "{{ region }}"</p>

<template #code>

```vue
<script setup>
import { ref } from "vue";
const region = ref("");
</script>

<SelectBox
  v-model="region"
  label="Region"
  :options="[
    { value: '', label: 'All regions' },
    { value: 'north', label: 'North' },
    { value: 'south', label: 'South' },
  ]"
/>
```

  </template>
</ComponentDemo>

### Groups

An entry in `options` can be a group: a `label` and its own `options`. Groups
and plain options can be mixed, and render in the order given. `v-model` is
still the selected option's `value`; group labels are headings and can't be
selected.

<ComponentDemo>
  <div style="width: 200px">
    <SelectBox
      v-model="jurisdiction"
      label="Jurisdiction"
      :options="groupedOptions"
    />
  </div>

<template #code>

```vue
<script setup>
import { ref } from "vue";
const jurisdiction = ref("or");
const options = [
  { value: "us", label: "United States" },
  {
    label: "West",
    options: [
      { value: "ca", label: "California" },
      { value: "or", label: "Oregon" },
      { value: "wa", label: "Washington" },
    ],
  },
  {
    label: "Northeast",
    options: [
      { value: "ma", label: "Massachusetts" },
      { value: "ny", label: "New York" },
      { value: "vt", label: "Vermont" },
    ],
  },
];
</script>

<SelectBox v-model="jurisdiction" label="Jurisdiction" :options="options" />
```

  </template>
</ComponentDemo>

Groups also work with `autocomplete`. Filtering matches option labels, and a
group with no matching options is hidden along with its heading.

<ComponentDemo>
  <div style="width: 240px">
    <SelectBox
      v-model="location"
      autocomplete
      label="Location"
      placeholder="Search…"
      :options="groupedOptions"
    />
  </div>

<template #code>

```vue
<SelectBox
  v-model="location"
  autocomplete
  label="Location"
  placeholder="Search…"
  :options="options"
/>
```

  </template>
</ComponentDemo>

### Autocomplete

Add `autocomplete` to make the field filterable. Type to narrow the list; the
selected option's label fills the input. `v-model` is still a single `string`.
To clear the selection, press the × button or delete the input's text; either
sets `v-model` to `""`.

<ComponentDemo>
  <div style="width: 240px">
    <SelectBox
      v-model="state"
      autocomplete
      label="State"
      placeholder="Search states…"
      :options="[
        { value: 'ca', label: 'California' },
        { value: 'ny', label: 'New York' },
        { value: 'tx', label: 'Texas' },
        { value: 'wa', label: 'Washington' },
        { value: 'fl', label: 'Florida' },
      ]"
    />
  </div>

<template #code>

```vue
<script setup>
import { ref } from "vue";
const state = ref("");
</script>

<SelectBox
  v-model="state"
  autocomplete
  label="State"
  placeholder="Search states…"
  :options="[
    { value: 'ca', label: 'California' },
    { value: 'ny', label: 'New York' },
    { value: 'tx', label: 'Texas' },
    { value: 'wa', label: 'Washington' },
    { value: 'fl', label: 'Florida' },
  ]"
/>
```

  </template>
</ComponentDemo>

### Required value

Add `required` when the field must always hold a value. The × is hidden and
deleting the text no longer clears the selection: the selected label comes
back when the field closes.

<ComponentDemo>
  <div style="width: 240px">
    <SelectBox
      v-model="frequency"
      autocomplete
      required
      label="Frequency"
      :options="[
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
        { value: 'monthly', label: 'Monthly' },
      ]"
    />
  </div>

<template #code>

```vue
<SelectBox
  v-model="frequency"
  autocomplete
  required
  label="Frequency"
  :options="[
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ]"
/>
```

  </template>
</ComponentDemo>

### Compact

`compact` makes a smaller field, the same height and text size as the other
compact controls; see [`ToggleGroup`](./toggle-group#compact) for them in a row.
The open menu keeps its size.

<ComponentDemo>
  <div data-testid="select-compact" style="display: flex; flex-wrap: wrap; align-items: center; gap: 1rem">
    <SelectBox
      v-model="interval"
      compact
      aria-label="Compact interval"
      :options="[
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
      ]"
    />
    <SelectBox
      v-model="interval"
      compact
      autocomplete
      aria-label="Compact interval search"
      :options="[
        { value: 'daily', label: 'Daily' },
        { value: 'weekly', label: 'Weekly' },
      ]"
    />
  </div>

<template #code>

```vue
<SelectBox
  v-model="interval"
  compact
  aria-label="Interval"
  :options="options"
/>
<SelectBox
  v-model="interval"
  compact
  autocomplete
  aria-label="Interval"
  :options="options"
/>
```

  </template>
</ComponentDemo>

## Accessibility

In the default mode the field is a reka-ui Select; with `autocomplete` it's a
reka-ui Combobox following the
[ARIA combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/):

- The input has `role="combobox"` with `aria-expanded`, `aria-controls`, and
  `aria-autocomplete="list"`; the popup is a `role="listbox"` and each option a
  `role="option"` that reflects its state via `aria-selected`.
- A group renders as a `role="group"` named by its heading. Headings are
  skipped by keyboard navigation.
- Keyboard support is handled for you: type to filter, ↑/↓ to move through the
  list, Enter to select the highlighted option, and Escape to close.
- Pass `label` so the field is named by a real `<label>`. In autocomplete mode
  the label is also wired to the input via `for`/`id`, so clicking it focuses
  the field; use `hide-label` to keep the label for screen readers while hiding
  it visually, or `aria-label` when there's no visible label text.
- The chevron is a labelled toggle (`aria-label="Toggle options"`) and the ×
  a labelled `Clear` button, both kept out of the tab order (keyboard users
  clear by deleting the text), and native browser autofill is disabled so it
  can't cover the option list.
- `required` sets `aria-required` on the input (or the trigger without
  `autocomplete`).

<!--@include: ./_api/select-box.md-->

### SelectOption

```ts
interface SelectOption {
  value: string;
  label: string;
}
```

### SelectOptionGroup

```ts
interface SelectOptionGroup {
  label: string;
  options: SelectOption[];
}
```
