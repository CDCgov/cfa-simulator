import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import ChartTooltip from "./ChartTooltip.vue";

const wrappers: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
});

describe("ChartTooltip", () => {
  it("renders positioned content in hover mode and dismisses on outside click or Escape in click mode", () => {
    const hover = mount(ChartTooltip, {
      props: { x: 40, y: 20, open: true, sideOffset: 10 },
      slots: { default: "Hello" },
    });
    wrappers.push(hover);
    const hoverEl = hover.find<HTMLElement>(".chart-tooltip-content");
    expect(hoverEl.text()).toBe("Hello");
    expect(hoverEl.element.style.left).toBe("50px");
    expect(hoverEl.element.style.top).toBe("20px");

    const onClose = vi.fn();
    const click = mount(ChartTooltip, {
      props: { x: 10, y: 10, open: true, mode: "click", onClose },
      slots: { default: "<button>Inside</button>" },
      attachTo: document.body,
    });
    wrappers.push(click);

    click
      .find("button")
      .element.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      );
    expect(onClose).not.toHaveBeenCalled();

    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).toHaveBeenCalledTimes(2);

    click.unmount();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
