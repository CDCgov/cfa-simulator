import { describe, it, expect, vi, afterEach } from "vitest";
import { DOMWrapper, mount, type VueWrapper } from "@vue/test-utils";
import { h, nextTick } from "vue";
import ChartMenu from "./ChartMenu.vue";
import ChartSizeControls from "./ChartSizeControls.vue";
import * as download from "./download.js";
import { useChartExportSize } from "../_shared/chartExportSize.js";
import { isTouchDevice } from "../_shared/touch.js";

vi.mock("../_shared/touch.js", () => ({ isTouchDevice: vi.fn(() => false) }));

const wrappers: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
});

function mountMenu(
  props: Partial<InstanceType<typeof ChartMenu>["$props"]> = {},
) {
  const items = [
    { label: "Fullscreen", action: vi.fn() },
    { label: "Save SVG", action: vi.fn() },
    { label: "Download CSV", action: vi.fn() },
  ];
  const wrapper = mount(ChartMenu, {
    props: { items, ...props },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  return { wrapper, items };
}

const trigger = (wrapper: VueWrapper) =>
  wrapper.find('[aria-label="Chart options"]');
const menu = () => new DOMWrapper(document.querySelector('[role="menu"]'));
const itemEls = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).map(
    (el) => new DOMWrapper(el),
  );

describe("ChartMenu", () => {
  it("handles empty, single-item, and fullscreen close states", async () => {
    const empty = mount(ChartMenu, { props: { items: [] } });
    const fullscreen = mount(ChartMenu, {
      props: { items: [], isFullscreen: true },
    });
    const action = vi.fn();
    const single = mount(ChartMenu, {
      props: { items: [{ label: "Save PNG", action }] },
    });
    wrappers.push(empty, fullscreen, single);

    expect(empty.find(".chart-menu-trigger-area").exists()).toBe(false);
    await fullscreen.find('[aria-label="Collapse"]').trigger("click");
    expect(fullscreen.emitted("close")).toHaveLength(1);
    await single.find('[aria-label="Save PNG"]').trigger("click");
    expect(action).toHaveBeenCalledOnce();
  });

  it("opens, runs actions, handles keyboard/outside-click close, flips above bottom edge, and cleans up listeners", async () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    // happy-dom has no Popover API, without which the menu is not placed
    // from the trigger's rect (LineChart.spec.ts covers that fallback).
    const showPopover = vi.fn();
    Object.assign(HTMLElement.prototype, { showPopover });
    const { wrapper, items } = mountMenu();
    const button = trigger(wrapper);

    await button.trigger("click");
    expect(button.attributes("aria-expanded")).toBe("true");
    // Beside its trigger, where it inherits the host's theme, and shown in
    // the top layer rather than teleported.
    expect(menu().element.parentElement).toBe(button.element.parentElement);
    expect(menu().attributes("popover")).toBe("manual");
    expect(showPopover).toHaveBeenCalledOnce();
    expect(add).toHaveBeenCalledWith("pointerdown", expect.any(Function), true);
    // A parent re-render that hands over an equal list leaves the menu open.
    await wrapper.setProps({ items: [...items] });
    expect(menu().exists()).toBe(true);
    await itemEls()[1].trigger("click");
    expect(items[1].action).toHaveBeenCalledOnce();
    expect(menu().exists()).toBe(false);
    expect(document.activeElement).toBe(button.element);
    expect(remove).toHaveBeenCalledWith(
      "pointerdown",
      expect.any(Function),
      true,
    );

    await button.trigger("keydown", { key: "ArrowDown" });
    await nextTick();
    expect(document.activeElement).toBe(itemEls()[0].element);
    await menu().trigger("keydown", { key: "ArrowUp" });
    expect(document.activeElement).toBe(itemEls()[2].element);
    await menu().trigger("keydown", { key: "Escape" });
    expect(menu().exists()).toBe(false);

    const bottom = window.innerHeight - 10;
    (button.element as HTMLElement).getBoundingClientRect = () =>
      ({ top: bottom - 28, bottom, right: 500 }) as DOMRect;
    await button.trigger("click");
    const menuEl = menu().element as HTMLElement;
    menuEl.getBoundingClientRect = () =>
      ({ width: 140, height: 80 }) as DOMRect;
    window.dispatchEvent(new Event("resize"));
    await nextTick();
    expect(menuEl.style.top).toBe(`${bottom - 28 - 4 - 80}px`);

    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    await nextTick();
    expect(menu().exists()).toBe(false);
  });

  it("keeps the menu while expanded and sets the shared size from its fields", async () => {
    const { exportSize, setExportSize } = useChartExportSize();
    const toolbar = () =>
      h(ChartSizeControls, { size: { width: 1216.4, height: 712 } });
    const mountExpanded = (
      items = [
        { label: "Save PNG", action: vi.fn() },
        { label: "Save SVG", action: vi.fn() },
      ],
    ) => {
      const expanded = mount(ChartMenu, {
        props: { items, isFullscreen: true },
        slots: { toolbar },
        attachTo: document.body,
      });
      wrappers.push(expanded);
      return expanded;
    };
    const wrapper = mountExpanded();
    const field = (dimension: "Width" | "Height") =>
      wrapper.find<HTMLInputElement>(`[aria-label="${dimension} in pixels"]`);
    const enter = async (dimension: "Width" | "Height", value: string) => {
      field(dimension).element.value = value;
      await field(dimension).trigger("change");
    };
    const fit = wrapper.find<HTMLButtonElement>(".chart-size-fit");

    expect(trigger(wrapper).exists()).toBe(true);
    expect(wrapper.find('[aria-label="Collapse"]').exists()).toBe(true);
    expect(field("Width").element.value).toBe("1216");
    expect(fit.element.disabled).toBe(true);

    // One field pins the other at the size the chart has now.
    await enter("Width", "800");
    expect(exportSize.value).toEqual({ width: 800, height: 712 });
    await enter("Height", "99999");
    expect(exportSize.value).toEqual({ width: 800, height: 4000 });
    expect(field("Height").element.value).toBe("4000");
    await enter("Width", "");
    expect(field("Width").element.value).toBe("800");

    await fit.trigger("click");
    expect(exportSize.value).toBeNull();
    expect(field("Width").element.value).toBe("1216");

    // No fields without exports to size, or on a touch screen.
    const closeOnly = mountExpanded([]);
    vi.mocked(isTouchDevice).mockReturnValue(true);
    const touch = mountExpanded();
    expect(closeOnly.find(".chart-size-controls").exists()).toBe(false);
    expect(touch.find(".chart-size-controls").exists()).toBe(false);
    expect(trigger(touch).exists()).toBe(true);

    vi.mocked(isTouchDevice).mockReturnValue(false);
    setExportSize(null);
  });

  it("reveals clipboard items after mount only when clipboard is available", async () => {
    const items = [
      { label: "Save PNG", action: vi.fn() },
      { label: "Copy PNG", action: vi.fn(), needsClipboard: true },
    ];
    const supported = mount(ChartMenu, { props: { items } });
    wrappers.push(supported);
    expect(supported.find(".chart-menu-single").exists()).toBe(true);
    await nextTick();
    expect(trigger(supported).exists()).toBe(true);

    vi.spyOn(download, "canCopyToClipboard").mockReturnValue(false);
    const unsupported = mount(ChartMenu, { props: { items } });
    wrappers.push(unsupported);
    await nextTick();
    expect(
      unsupported.find(".chart-menu-single").attributes("aria-label"),
    ).toBe("Save PNG");
  });
});
