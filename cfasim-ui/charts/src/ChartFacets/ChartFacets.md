---
keywords:
  [
    facet,
    facets,
    small multiples,
    trellis,
    panel,
    grid of charts,
    shared axis,
    shared scale,
    overlay,
  ]
---

<script setup>
import { computed, ref } from "vue";
import { groupSeries } from "@cfasim-ui/charts";

// New infections per 1,000 people each week, from a small SIR model whose
// transmission drops by 35% once an intervention starts.
const weeks = Array.from({ length: 31 }, (_, week) => week);
function simulate(startWeek) {
  const stepsPerWeek = 7;
  let susceptible = 999;
  let infected = 1;
  return weeks.map((week) => {
    let newInfections = 0;
    for (let step = 0; step < stepsPerWeek; step++) {
      const transmission = week >= startWeek ? 0.156 : 0.24;
      const infections = (transmission * susceptible * infected) / 1000;
      susceptible -= infections;
      infected += infections - 0.12 * infected;
      newInfections += infections;
    }
    return newInfections;
  });
}
const scaled = (values, factor) => values.map((v) => v * factor);
const noIntervention = simulate(Infinity);
const scenarios = [4, 6, 8, 10].map((startWeek) => {
  const infections = simulate(startWeek);
  return {
    label: `From week ${startWeek}`,
    series: [
      { x: weeks, y: noIntervention, color: "#868e96", dashed: true, legend: "No intervention" },
      { x: weeks, y: infections, color: "#1098ad", strokeWidth: 2, legend: "Intervention" },
    ],
    areas: [
      { x: weeks, upper: scaled(infections, 1.2), lower: scaled(infections, 0.8), color: "#1098ad", legend: "Intervention", showInLegend: false, showInTooltip: false },
    ],
    annotations: [
      {
        x: startWeek, y: 0, text: "", offset: { x: 0, y: 0 }, pointer: "ruleX", lineDash: "2 2", outlineWidth: 0,
      },
    ],
  };
});

// Long-format rows: one per region and week.
const regions = ["North", "South", "East", "West"];
const rows = regions.flatMap((region, r) =>
  Array.from({ length: 30 }, (_, week) => ({
    region,
    week,
    cases: Math.round([420, 260, 340, 150][r] * Math.exp(-((week - 10 - r * 3) ** 2) / (30 + r * 14))),
  })),
);
const regionSeries = groupSeries({
  x: rows.map((row) => row.week),
  y: rows.map((row) => row.cases),
  group: rows.map((row) => row.region),
});
const view = ref("facets");
const viewOptions = [
  { value: "facets", label: "Facets" },
  { value: "overlay", label: "Overlay" },
];

const months = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const admissions = [
  { region: "North", last: [12, 25, 58, 71, 40, 18], current: [15, 34, 82, 64, 31, 14] },
  { region: "South", last: [8, 14, 30, 46, 33, 15], current: [7, 19, 51, 42, 25, 10] },
  { region: "East", last: [10, 21, 44, 60, 37, 16], current: [13, 29, 61, 55, 26, 12] },
];
const vaccines = ["Measles", "Polio", "Pertussis", "Varicella"];
const coverage = [
  { region: "North", percent: [94, 93, 91, 88] },
  { region: "South", percent: [89, 90, 86, 81] },
  { region: "East", percent: [96, 95, 93, 92] },
];
</script>

<style scoped>
.facets-demo-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5em;
  margin-bottom: 0.5em;
}
</style>

# ChartFacets

Small multiples: one chart per facet (age group, region, scenario) on shared
axes, so the panels can be compared at a glance. `ChartFacets` lays the panels
out and works out the shared ranges. What goes in each panel is an ordinary
[`LineChart`](./line-chart) or [`BarChart`](./bar-chart), with all of its
props.

## Examples

### Panels on shared axes

Pass one entry per panel as `facets`, and draw each in the default slot, which
gets the entry as `facet` and its position as `index`. Every plot is the same
size, and the y axis is labeled on the first panel of each row only. Here each
panel is a simulated epidemic with an intervention starting in a different
week, against the same epidemic without one (dashed). The y tick labels sit
[above the grid lines](./line-chart#tick-labels-above-the-grid-lines), which
leaves more of a small panel to its plot.

<ComponentDemo>
  <ChartFacets
    :facets="scenarios"
    :min-panel-width="130"
    title="Starting an intervention earlier lowers the peak"
    subtitle="New infections per 1,000 people each week, by the week the intervention starts"
    note="Simulated epidemics. The intervention cuts transmission by 35% from the dotted line on. Bands show 20% either side."
    filename="intervention-start"
    data-testid="facets-shared"
  >
    <template #default="{ facet }">
      <LineChart
        :title="facet.label"
        :series="facet.series"
        :areas="facet.areas"
        :annotations="facet.annotations"
        :x-ticks="[0, 15, 30]"
        curve="monotone"
        :height="200"
        y-tick-label-position="above"
        tooltip-trigger="hover"
        :tooltip-title="(week) => `Week ${week}`"
        legend-toggle
        y-grid
      />
    </template>
  </ChartFacets>

<template #code>

```vue
<script setup>
import { ChartFacets, LineChart } from "@cfasim-ui/charts";

const scenarios = [4, 6, 8, 10].map((startWeek) => {
  const { infections, low, high } = simulate(startWeek);
  return {
    label: `From week ${startWeek}`,
    series: [
      {
        x: weeks,
        y: noIntervention,
        color: "#868e96",
        dashed: true,
        legend: "No intervention",
      },
      {
        x: weeks,
        y: infections,
        color: "#1098ad",
        strokeWidth: 2,
        legend: "Intervention",
      },
    ],
    // The same legend label, so the band hides with its line.
    areas: [
      {
        x: weeks,
        upper: high,
        lower: low,
        color: "#1098ad",
        legend: "Intervention",
        showInLegend: false,
        showInTooltip: false,
      },
    ],
    // A dotted line where the intervention starts.
    annotations: [
      {
        x: startWeek,
        y: 0,
        text: "",
        offset: { x: 0, y: 0 },
        pointer: "ruleX",
        lineDash: "2 2",
        outlineWidth: 0,
      },
    ],
  };
});
</script>

<template>
  <ChartFacets
    :facets="scenarios"
    :min-panel-width="130"
    title="Starting an intervention earlier lowers the peak"
    subtitle="New infections per 1,000 people each week, by the week the intervention starts"
    note="Simulated epidemics. The intervention cuts transmission by 35% from the dotted line on. Bands show 20% either side."
    filename="intervention-start"
  >
    <template #default="{ facet }">
      <LineChart
        :title="facet.label"
        :series="facet.series"
        :areas="facet.areas"
        :annotations="facet.annotations"
        :x-ticks="[0, 15, 30]"
        curve="monotone"
        :height="200"
        y-tick-label-position="above"
        tooltip-trigger="hover"
        :tooltip-title="(week) => `Week ${week}`"
        legend-toggle
        y-grid
      />
    </template>
  </ChartFacets>
</template>
```

  </template>
</ComponentDemo>

### Shared legend

The group draws one legend for all of its panels. Marks with the same `legend`
label share an item, taking its look from the first panel that has it, and the
charts' `legend-position`, `legend-layout`, `legend-toggle` and
`legend-highlight` apply to it: in the demo above, clicking an item hides that
series in every panel. Set `:shared-legend="false"` to give each panel a
legend, or `show-legend="expanded"` on the charts for none. Items that describe
one panel's data, such as a color scale, stay in that panel. `legend-gap` sets
the space between the legend and the panels.

### Title, subtitle and note

`title` and `subtitle` go over the legend, and `note` under the panels. They
wrap to the group's width, and `\n` forces a line break. `titleStyle`,
`subtitleStyle` and `noteStyle` take the same
[`TitleStyle`](./line-chart) as a chart's. Each chart keeps its `title` as the
heading of its panel. `note-gap` sets the space over the note. `show-title="expanded"` leaves the title off the page and
draws it in the expanded view and the saved images, for a page that states it
itself, as in the next example.

### Menu and export

The group has one menu. Fullscreen expands all of the panels together, Save PNG
and Save SVG make one image of the group as it is drawn, and Download CSV
stacks the panels' data under one header, with a `facet` column holding each
chart's `title`. Set `csv` for other content, `menu-items` to offer fewer
items, or `:menu="false"` for no menu.

The charts inside have no menu while the group has one. Give them `menu` to
offer both: a panel expanded or saved through its menu has the y axis and the
legend it otherwise leaves to the group.

### Switch between facets and an overlay

Facets show each group's shape, and one chart with every group on it compares
their values. To offer both, keep one series per group: the overlay takes the
whole array, and the facets take it as `facets`, one series to a panel.
[`groupSeries`](./line-chart#color-by-group) makes that array from long-format
columns, and gives each group the same color in both views. The axes cover
the same ranges too, so a line keeps its values when the view changes.

<ComponentDemo>
  <div data-testid="facets-toggle" style="width: 100%">
    <div class="facets-demo-header">
      <strong>Weekly cases by region</strong>
      <ToggleGroup
        v-model="view"
        compact
        label="View"
        hide-label
        required
        variant="neutral"
        :options="viewOptions"
      />
    </div>
    <LineChart
      v-if="view === 'overlay'"
      :series="regionSeries"
      title="Weekly cases by region"
      show-title="expanded"
      y-tick-label-position="above"
      :height="220"
      y-grid
    />
    <ChartFacets v-else :facets="regionSeries" :min-panel-width="140" title="Weekly cases by region" show-title="expanded">
      <template #default="{ facet }">
        <LineChart
          :title="facet.legend"
          :series="[facet]"
          show-legend="expanded"
          y-tick-label-position="above"
          :height="220"
          y-grid
        />
      </template>
    </ChartFacets>
  </div>

<template #code>

```vue
<script setup>
import { ref } from "vue";
import { ChartFacets, LineChart, groupSeries } from "@cfasim-ui/charts";
import { ToggleGroup } from "@cfasim-ui/components";

const series = groupSeries({
  x: columns.week,
  y: columns.cases,
  group: columns.region,
});
const view = ref("facets");
const viewOptions = [
  { value: "facets", label: "Facets" },
  { value: "overlay", label: "Overlay" },
];
</script>

<template>
  <div class="header">
    <strong>Weekly cases by region</strong>
    <ToggleGroup
      v-model="view"
      compact
      label="View"
      hide-label
      required
      variant="neutral"
      :options="viewOptions"
    />
  </div>
  <!-- The page states the title; the expanded view and exports draw it. -->
  <LineChart
    v-if="view === 'overlay'"
    :series="series"
    title="Weekly cases by region"
    show-title="expanded"
    y-tick-label-position="above"
    y-grid
  />
  <ChartFacets
    v-else
    :facets="series"
    :min-panel-width="140"
    title="Weekly cases by region"
    show-title="expanded"
  >
    <template #default="{ facet }">
      <LineChart
        :title="facet.legend"
        :series="[facet]"
        show-legend="expanded"
        y-tick-label-position="above"
        y-grid
      />
    </template>
  </ChartFacets>
</template>

<style scoped>
.header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5em;
  margin-bottom: 0.5em;
}
</style>
```

  </template>
</ComponentDemo>

An overlay tells its lines apart by color alone unless you give each series a
`dash` as well. It also runs out of room sooner: with several series in every
facet, or more than about six groups, facets stay readable for longer.

### Bar charts

`BarChart` panels share their axes, legend and zoom in the same way.

<ComponentDemo>
  <ChartFacets
    :facets="admissions"
    title="Admissions peaked earlier this season"
    subtitle="Hospital admissions per 100,000 people"
    note="Made-up data."
    data-testid="facets-bars"
  >
    <template #default="{ facet }">
      <BarChart
        :title="facet.region"
        :categories="months"
        :series="[
          { y: facet.last, legend: 'Last season', color: '#adb5bd' },
          { y: facet.current, legend: 'This season', color: '#1098ad' },
        ]"
        :height="200"
        y-tick-label-position="above"
        legend-toggle
        tooltip-trigger="hover"
      />
    </template>
  </ChartFacets>

<template #code>

```vue
<ChartFacets
  :facets="regions"
  title="Admissions peaked earlier this season"
  subtitle="Hospital admissions per 100,000 people"
>
  <template #default="{ facet }">
    <BarChart
      :title="facet.region"
      :categories="months"
      :series="[
        { y: facet.last, legend: 'Last season', color: '#adb5bd' },
        { y: facet.current, legend: 'This season', color: '#1098ad' },
      ]"
      y-tick-label-position="above"
      legend-toggle
      tooltip-trigger="hover"
    />
  </template>
</ChartFacets>
```

  </template>
</ComponentDemo>

Horizontal bars have their values on the x axis, so `shared-x` covers the
values, and the categories are labeled on the first panel of each row. Give
every panel the same `categories` in the same order: when they differ, each
panel labels its own.

<ComponentDemo>
  <ChartFacets
    :facets="coverage"
    title="Vaccination coverage by region"
    subtitle="Percent of children vaccinated by age 2"
    note="Made-up data."
    data-testid="facets-bars-horizontal"
  >
    <template #default="{ facet }">
      <BarChart
        :title="facet.region"
        orientation="horizontal"
        :categories="vaccines"
        :y="facet.percent"
        :value-max="100"
        :value-ticks="50"
        category-align="start"
        :chart-padding="{ right: 8 }"
        bar-labels
        :height="180"
      />
    </template>
  </ChartFacets>

<template #code>

```vue
<ChartFacets
  :facets="regions"
  title="Vaccination coverage by region"
  subtitle="Percent of children vaccinated by age 2"
>
  <template #default="{ facet }">
    <BarChart
      :title="facet.region"
      orientation="horizontal"
      :categories="vaccines"
      :y="facet.percent"
      :value-max="100"
      :value-ticks="50"
      category-align="start"
      :chart-padding="{ right: 8 }"
      bar-labels
    />
  </template>
</ChartFacets>
```

  </template>
</ComponentDemo>

### Rows and panel width

The panels share one row while each has at least `min-panel-width` pixels
(default 160), and wrap to more rows when they do not. Set `columns` for a
fixed number per row instead.

<ComponentDemo>
  <ChartFacets :facets="regionSeries" :columns="2" aria-label="Cases by region, two per row" data-testid="facets-columns">
    <template #default="{ facet }">
      <LineChart :title="facet.legend" :series="[facet]" show-legend="expanded" :height="160" y-grid />
    </template>
  </ChartFacets>

<template #code>

```vue
<ChartFacets :facets="series" :columns="2">
  <template #default="{ facet }">
    <LineChart
      :title="facet.legend"
      :series="[facet]"
      show-legend="expanded"
      y-grid
    />
  </template>
</ChartFacets>
```

  </template>
</ComponentDemo>

### Independent axes

`:shared-y="false"` gives every panel a y axis fitted to its data, for groups
whose shapes matter more than their sizes. `:shared-x="false"` does the same
for the x axis.

<ComponentDemo>
  <ChartFacets :facets="regionSeries" :columns="2" :shared-y="false" aria-label="Cases by region, independent y axes" data-testid="facets-independent">
    <template #default="{ facet }">
      <LineChart :title="facet.legend" :series="[facet]" show-legend="expanded" :height="180" y-grid />
    </template>
  </ChartFacets>

<template #code>

```vue
<ChartFacets :facets="series" :columns="2" :shared-y="false">
  <template #default="{ facet }">
    <LineChart
      :title="facet.legend"
      :series="[facet]"
      show-legend="expanded"
      y-grid
    />
  </template>
</ChartFacets>
```

  </template>
</ComponentDemo>

## Notes

- A faceted Vega-Lite spec draws its panels this way: see
  [`VegaLiteChart`](./vega-lite-chart#facets).
- `LineChart` and `BarChart` read the shared axes. Other charts are laid out
  in the panels, and keep their axes and their menus to themselves. The
  group's CSV leaves them out, and with a `ChoroplethMap` or a `DataTable`
  inside, the group offers no image to save or copy.
- A shared range covers every panel's data, and the limits set on the charts
  (`y-min`, `value-max`). Categories are not merged: each panel draws the ones
  it is given. Hiding a series from one panel's legend refits all of them.
- With [`zoom`](./line-chart#zoom) on the charts, zooming one panel zooms
  every panel along the axes they share.

<!-- @include: ./_api/chart-facets.md -->
