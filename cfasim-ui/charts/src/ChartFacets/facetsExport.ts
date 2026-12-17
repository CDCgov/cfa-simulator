import { prepareSvgForExport } from "../ChartMenu/download.js";
import { escapeCsvField } from "../_shared/seriesCsv.js";

/**
 * One standalone svg of everything drawn as svg inside `frame` (the group's
 * text, its legend and each panel's chart), each where the page has it.
 * Icons of buttons, menus and controls are left out.
 */
export function composeFacetsSvg(frame: HTMLElement): SVGSVGElement {
  const frameBox = frame.getBoundingClientRect();
  const composed = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg",
  );
  const width = Math.round(frameBox.width);
  const height = Math.round(frameBox.height);
  composed.setAttribute("width", String(width));
  composed.setAttribute("height", String(height));
  composed.setAttribute("viewBox", `0 0 ${width} ${height}`);
  for (const svg of frame.querySelectorAll("svg")) {
    if (
      svg.parentElement?.closest(
        "svg, button, .chart-menu-trigger-area, .chart-controls",
      )
    ) {
      continue;
    }
    const box = svg.getBoundingClientRect();
    const copy = prepareSvgForExport(svg);
    copy.setAttribute("x", String(box.left - frameBox.left));
    copy.setAttribute("y", String(box.top - frameBox.top));
    copy.setAttribute("overflow", getComputedStyle(svg).overflow || "hidden");
    composed.appendChild(copy);
  }
  return composed;
}

/** One field, still escaped, and the separator after it. */
const CSV_FIELD = /("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/y;

/** The rows of a CSV, with every field left as it is written. */
function csvRows(csv: string): string[][] {
  const rows: string[][] = [[]];
  CSV_FIELD.lastIndex = 0;
  let match = CSV_FIELD.exec(csv);
  while (match) {
    const [, field, separator] = match;
    rows[rows.length - 1].push(field);
    if (!separator) break;
    if (separator !== ",") rows.push([]);
    match = CSV_FIELD.exec(csv);
  }
  const last = rows[rows.length - 1];
  if (last.length === 1 && last[0] === "") rows.pop();
  return rows;
}

/**
 * Stacks the panels' CSVs under one header, with a leading `facet` column
 * naming the panel. Columns are matched by name, and a panel without one
 * leaves it blank.
 */
export function mergeFacetCsvs(
  panels: readonly { label: string; csv: string }[],
): string {
  const header: string[] = [];
  const columnIndex = new Map<string, number>();
  const body: string[][] = [];
  for (const { label, csv } of panels) {
    const [names, ...rows] = csvRows(csv);
    if (!names) continue;
    const seen = new Map<string, number>();
    const columns = names.map((name) => {
      // A custom CSV can repeat a name: its copies stay apart.
      const copy = seen.get(name) ?? 0;
      seen.set(name, copy + 1);
      const key = `${copy} ${name}`;
      let column = columnIndex.get(key);
      if (column === undefined) {
        column = header.length;
        columnIndex.set(key, column);
        header.push(name);
      }
      return column;
    });
    for (const row of rows) {
      const cells = [escapeCsvField(label)];
      columns.forEach((column, i) => (cells[column + 1] = row[i] ?? ""));
      body.push(cells);
    }
  }
  if (header.length === 0) return "";
  const lines = [["facet", ...header].join(",")];
  for (const cells of body) {
    lines.push(
      Array.from({ length: header.length + 1 }, (_, i) => cells[i] ?? "").join(
        ",",
      ),
    );
  }
  return lines.join("\n");
}
