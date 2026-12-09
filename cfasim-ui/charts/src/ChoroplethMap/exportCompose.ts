const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * What the page draws around the map's svg, to be drawn into a standalone
 * copy of it: the overlay svg holding state labels and cities, and the HTML
 * header holding the title and legend.
 */
export interface MapExportParts {
  /** Shares the map svg's box and viewBox. */
  overlay: SVGSVGElement | null;
  header: HTMLElement | null;
  /** Colors of a continuous legend's bar, evenly spaced left to right. */
  gradientStops: string[];
}

/** Presentation the stylesheet gives the overlay, which a standalone file
 *  has to carry inline. */
const OVERLAY_STYLE_PROPS = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linejoin",
  "paint-order",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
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

/** A copy of the overlay's marks with their computed styles inline. */
function cloneOverlay(overlay: SVGSVGElement): SVGGElement {
  const group = svgEl("g", {});
  for (const child of Array.from(overlay.children)) {
    group.appendChild(child.cloneNode(true));
  }
  // cloneNode keeps the tree shape, so the two lists line up by index.
  const live = overlay.querySelectorAll<SVGElement>("*");
  group.querySelectorAll<SVGElement>("*").forEach((target, i) => {
    // Pointer targets only, with nothing to draw.
    if (target.classList.contains("choropleth-state-label-hit")) {
      target.remove();
      return;
    }
    const computed = window.getComputedStyle(live[i]);
    const style = OVERLAY_STYLE_PROPS.map((prop) => {
      const value = computed.getPropertyValue(prop);
      return value ? `${prop}: ${value}` : "";
    }).filter(Boolean);
    if (style.length) target.setAttribute("style", style.join("; "));
  });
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

/**
 * Draw the header's title and legend as svg, laid out where the page has
 * them. `origin` is the page position of the copy's top-left corner.
 */
function drawHeader(
  header: HTMLElement,
  origin: { left: number; top: number },
  gradientStops: string[],
): SVGGElement {
  const group = svgEl("g", {});
  const place = (box: DOMRect) => ({
    x: box.left - origin.left,
    y: box.top - origin.top,
    width: box.width,
    height: box.height,
  });

  for (const swatch of header.querySelectorAll<HTMLElement>(
    ".choropleth-legend-swatch",
  )) {
    const style = window.getComputedStyle(swatch);
    group.appendChild(
      svgEl("rect", {
        ...place(swatch.getBoundingClientRect()),
        rx: parseFloat(style.borderTopLeftRadius) || 0,
        fill: style.backgroundColor,
      }),
    );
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
        ...place(bar.getBoundingClientRect()),
        fill: `url(#${id})`,
      }),
    );
  }

  const walker = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent) continue;
    const style = window.getComputedStyle(parent);
    const opacity = opacityWithin(parent, header);
    for (const { text, box } of textLines(node as Text)) {
      const { x, y, height } = place(box);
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
  return group;
}

/**
 * Add the map's overlay and header to `clone`, a standalone copy of `live`
 * that so far holds the map alone. The copy becomes a frame in page pixels
 * with the header on top and the map, in its own viewBox, under it, so a
 * saved image reads like the map on the page. Left untouched when there is
 * neither part to add.
 */
export function composeMapExport(
  clone: SVGSVGElement,
  live: SVGSVGElement,
  parts: MapExportParts,
) {
  const { overlay, header, gradientStops } = parts;
  const hasOverlay = overlay !== null && overlay.childElementCount > 0;
  if (!hasOverlay && !header) return;

  const mapBox = live.getBoundingClientRect();
  const headerBox = header?.getBoundingClientRect();
  // The header sits above the map; whatever is between them comes along.
  const headerHeight = headerBox ? Math.max(0, mapBox.top - headerBox.top) : 0;
  const width = mapBox.width;
  const height = headerHeight + mapBox.height;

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
    clone.appendChild(
      drawHeader(
        header,
        { left: mapBox.left, top: mapBox.top - headerHeight },
        gradientStops,
      ),
    );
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
