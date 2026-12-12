import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import ParamEditorImpl from "./ParamEditorImpl.vue";
import SelectBox from "../SelectBox/SelectBox.vue";

const wrappers: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
});

describe("ParamEditorImpl", () => {
  it("loads YAML on initial format and round-trips JSON -> YAML -> TOML without clobbering edits", async () => {
    const yamlEditor = mount(ParamEditorImpl, {
      props: { value: { beta: 0.5, gamma: 0.1 }, format: "yaml" },
      attachTo: document.body,
    });
    wrappers.push(yamlEditor);

    await vi.waitFor(() => {
      expect(yamlEditor.find(".cm-content").text()).toContain("beta: 0.5");
    });
    await yamlEditor
      .findAll("button")
      .find((b) => b.text() === "Apply")!
      .trigger("click");
    expect(yamlEditor.emitted("apply")?.[0]).toEqual([
      { beta: 0.5, gamma: 0.1 },
    ]);

    const editor = mount(ParamEditorImpl, {
      props: { value: { beta: 0.5, count: 10 }, format: "json" },
      attachTo: document.body,
    });
    wrappers.push(editor);
    expect(editor.find(".cm-content").text()).toContain('"beta": 0.5');

    const select = editor.findComponent(SelectBox);
    select.vm.$emit("update:modelValue", "yaml");
    await vi.waitFor(() => {
      expect(editor.find(".cm-content").text()).toContain("beta: 0.5");
    });

    select.vm.$emit("update:modelValue", "toml");
    await vi.waitFor(() => {
      expect(editor.find(".cm-content").text()).toContain("beta = 0.5");
    });

    // Re-rendering with an equal parent value must not reset format/state.
    await editor.setProps({ value: { beta: 0.5, count: 10 } });
    await editor
      .findAll("button")
      .find((b) => b.text() === "Apply")!
      .trigger("click");
    expect(editor.emitted("apply")?.[0]).toEqual([{ beta: 0.5, count: 10 }]);
  });
});
