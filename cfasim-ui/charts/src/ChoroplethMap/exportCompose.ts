const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * What the page draws around the map's svg, to be drawn into a standalone
 * copy of it: the overlay svg holding state labels, points, cities and
 * annotations, the HTML header holding the title, subtitle and legend, and
 * the HTML note under the map.
 */
export interface MapExportParts {
  /** Shares the map svg's box and viewBox. */
  overlay: SVGSVGElement | null;
  header: HTMLElement | null;
  footer: HTMLElement | null;
  /** Colors of a continuous legend's bar, evenly spaced left to right. */
  gradientStops: string[];
}

/** Presentation the stylesheet gives the overlay, which a standalone file
 *  has to carry inline. */
const OVERLAY_STYLE_PROPS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-linejoin",
  "paint-order",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
] as const;

const TEXT_STYLE_PROPS = ["font-family", "font-size", "font-weight"] as const;

function svgEl<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

/**
 * Write the computed styles of every element under `live` onto its
 * counterpart under `copy`, a deep clone of it.
 */
function inlineStyles(live: Element, copy: Element) {
  // cloneNode keeps the tree shape, so the two lists line up by index.
  const sources = live.querySelectorAll<SVGElement>("*");
  copy.querySelectorAll<SVGElement>("*").forEach((target, i) => {
    // Pointer targets only, with nothing to draw.
    if (target.classList.contains("choropleth-state-label-hit")) {
      target.remove();
      return;
    }
    // A saved image has no keyboard stops.
    target.removeAttribute("tabindex");
    const computed = window.getComputedStyle(sources[i]);
    const style = OVERLAY_STYLE_PROPS.map((prop) => {
      const value = computed.getPropertyValue(prop);
      return value ? `${prop}: ${value}` : "";
    }).filter(Boolean);
    if (style.length) target.setAttribute("style", style.join("; "));
  });
}

/** A copy of the overlay's marks with their computed styles inline. */
function cloneOverlay(overlay: SVGSVGElement): SVGGElement {
  const group = svgEl("g", {});
  for (const child of Array.from(overlay.children)) {
    group.appendChild(child.cloneNode(true));
  }
  inlineStyles(overlay, group);
  return group;
}

/**
 * Each line of text a node draws, with the box the page gave it. Measured
 * word by word, so a wrapped title comes out as the lines it wrapped into.
 */
function textLines(node: Text): { text: string; box: DOMRect }[] {
  const lines: { words: string[]; box: DOMRect }[] = [];
  const range = document.createRange();
  for (const word of node.data.matchAll(/\S+/g)) {
    range.setStart(node, word.index);
    range.setEnd(node, word.index + word[0].length);
    const box = range.getBoundingClientRect();
    if (box.width === 0) continue;
    const line = lines[lines.length - 1];
    // Words on one line overlap vertically; the next line starts below.
    if (line && box.top < line.box.bottom - line.box.height / 2) {
      line.words.push(word[0]);
      line.box = new DOMRect(
        line.box.left,
        Math.min(line.box.top, box.top),
        box.right - line.box.left,
        Math.max(line.box.height, box.height),
      );
    } else {
      lines.push({ words: [word[0]], box });
    }
  }
  return lines.map((line) => ({ text: line.words.join(" "), box: line.box }));
}

/** The opacity `el` is drawn at: its own and each ancestor's up to `root`. */
function opacityWithin(el: Element, root: Element): number {
  let opacity = 1;
  for (
    let current: Element | null = el;
    current && current !== root.parentElement;
    current = current.parentElement
  ) {
    opacity *= Number(window.getComputedStyle(current).opacity);
  }
  return opacity;
}

type Origin = { left: number; top: number };

/** `box` in the copy's coordinates, `origin` being its top-left on the page. */
function place(box: DOMRect, origin: Origin) {
  return {
    x: box.left - origin.left,
    y: box.top - origin.top,
    width: box.width,
    height: box.height,
  };
}

/** Draw every line of text under `root` into `group`, where the page has it. */
function drawText(group: SVGGElement, root: HTMLElement, origin: Origin) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent) continue;
    const style = window.getComputedStyle(parent);
    const opacity = opacityWithin(parent, root);
    for (const { text, box } of textLines(node as Text)) {
      const { x, y, height } = place(box, origin);
      const el = svgEl("text", {
        x,
        y: y + height / 2,
        "dominant-baseline": "central",
        fill: style.color,
        style: TEXT_STYLE_PROPS.map(
          (prop) => `${prop}: ${style.getPropertyValue(prop)}`,
        ).join("; "),
      });
      if (opacity < 1) el.setAttribute("opacity", String(opacity));
      el.textContent = text;
      group.appendChild(el);
    }
  }
}

/**
 * Draw the header's title, subtitle and legend as svg, laid out where the
 * page has them. `origin` is the page position of the copy's top-left
 * corner.
 */
function drawHeader(
  header: HTMLElement,
  origin: Origin,
  gradientStops: string[],
): SVGGElement {
  const group = svgEl("g", {});

  for (const swatch of header.querySelectorAll<HTMLElement>(
    ".choropleth-legend-swatch",
  )) {
    const style = window.getComputedStyle(swatch);
    const box = place(swatch.getBoundingClientRect(), origin);
    group.appendChild(
      svgEl("rect", {
        ...box,
        rx: parseFloat(style.borderTopLeftRadius) || 0,
        fill: style.backgroundColor,
      }),
    );
    // A hatched swatch draws its lines in an svg of its own.
    const hatch = swatch.querySelector("svg");
    if (hatch) {
      const lines = hatch.cloneNode(true) as SVGSVGElement;
      for (const [key, value] of Object.entries(box)) {
        lines.setAttribute(key, String(value));
      }
      group.appendChild(lines);
    }
  }

  // The dots and size rings of a points legend, each an svg of its own.
  for (const symbol of header.querySelectorAll<SVGSVGElement>(
    ".choropleth-legend-symbol",
  )) {
    const copy = symbol.cloneNode(true) as SVGSVGElement;
    inlineStyles(symbol, copy);
    const box = place(symbol.getBoundingClientRect(), origin);
    for (const [key, value] of Object.entries(box)) {
      copy.setAttribute(key, String(value));
    }
    group.appendChild(copy);
  }

  const bar = header.querySelector<HTMLElement>(".choropleth-legend-gradient");
  if (bar && gradientStops.length > 1) {
    // Unique, so two exported maps pasted into one page keep their own.
    const id = `choropleth-gradient-${Math.random().toString(36).slice(2, 8)}`;
    const gradient = svgEl("linearGradient", { id });
    gradientStops.forEach((color, i) => {
      gradient.appendChild(
        svgEl("stop", {
          offset: i / (gradientStops.length - 1),
          "stop-color": color,
        }),
      );
    });
    const defs = svgEl("defs", {});
    defs.appendChild(gradient);
    group.appendChild(defs);
    group.appendChild(
      svgEl("rect", {
        ...place(bar.getBoundingClientRect(), origin),
        fill: `url(#${id})`,
      }),
    );
  }

  drawText(group, header, origin);
  return group;
}

/**
 * Rename the hatch patterns in `clone` and repoint the fills that use them,
 * so two exported maps pasted into one page keep their own.
 */
export function renameHatchPatterns(clone: SVGSVGElement) {
  const patterns = Array.from(clone.querySelectorAll("pattern"));
  if (patterns.length === 0) return;
  const suffix = Math.random().toString(36).slice(2, 8);
  const renamed = new Map<string, string>();
  for (const pattern of patterns) {
    renamed.set(`url(#${pattern.id})`, `url(#${pattern.id}-${suffix})`);
    pattern.id = `${pattern.id}-${suffix}`;
  }
  for (const path of clone.querySelectorAll("path[fill]")) {
    const fill = renamed.get(path.getAttribute("fill") ?? "");
    if (fill) path.setAttribute("fill", fill);
  }
}

/**
 * Add the map's overlay, header and footer to `clone`, a standalone copy of
 * `live` that so far holds the map alone. The copy becomes a frame in page
 * pixels with the header on top, the map, in its own viewBox, under it, and
 * the footer below that, so a saved image reads like the map on the page.
 * Left untouched when there is no part to add.
 */
export function composeMapExport(
  clone: SVGSVGElement,
  live: SVGSVGElement,
  parts: MapExportParts,
) {
  const { overlay, header, footer, gradientStops } = parts;
  const hasOverlay = overlay !== null && overlay.childElementCount > 0;
  if (!hasOverlay && !header && !footer) return;

  const mapBox = live.getBoundingClientRect();
  const headerBox = header?.getBoundingClientRect();
  const footerBox = footer?.getBoundingClientRect();
  // The header sits above the map and the footer below it. Controls between
  // the header and the map stay out, with the room they take.
  const headerHeight = headerBox
    ? Math.min(headerBox.height, Math.max(0, mapBox.top - headerBox.top))
    : 0;
  const footerHeight = footerBox
    ? Math.max(0, footerBox.bottom - mapBox.bottom)
    : 0;
  const width = mapBox.width;
  const height = headerHeight + mapBox.height + footerHeight;
  const origin = { left: mapBox.left, top: mapBox.top - headerHeight };

  // The map keeps its own coordinate system inside the frame.
  const map = svgEl("svg", {
    x: 0,
    y: headerHeight,
    width: mapBox.width,
    height: mapBox.height,
  });
  for (const name of ["viewBox", "preserveAspectRatio"]) {
    const value = clone.getAttribute(name);
    if (value) map.setAttribute(name, value);
  }
  while (clone.firstChild) map.appendChild(clone.firstChild);
  if (hasOverlay) map.appendChild(cloneOverlay(overlay));
  clone.appendChild(map);

  if (header && headerBox) {
    const headerOrigin = { left: origin.left, top: headerBox.top };
    clone.appendChild(drawHeader(header, headerOrigin, gradientStops));
  }
  if (footer) {
    const group = svgEl("g", {});
    drawText(group, footer, origin);
    clone.appendChild(group);
  }

  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.removeAttribute("preserveAspectRatio");
  // The live svg's box is set in CSS, which would override the frame's size.
  clone.style.removeProperty("width");
  clone.style.removeProperty("height");
  clone.style.removeProperty("flex");
}
