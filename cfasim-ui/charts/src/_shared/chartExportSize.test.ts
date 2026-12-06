import { afterEach, describe, expect, it, vi } from "vitest";
import { CHART_EXPORT_SIZE_STORAGE_KEY } from "./chartExportSize.js";

// The size is module state read from storage once, so each case loads a
// fresh copy of the module.
async function loadExportSize() {
  vi.resetModules();
  return await import("./chartExportSize.js");
}

const stored = () => localStorage.getItem(CHART_EXPORT_SIZE_STORAGE_KEY);

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("useChartExportSize", () => {
  it("restores the stored size, shares it, and clamps and persists changes", async () => {
    localStorage.setItem(
      CHART_EXPORT_SIZE_STORAGE_KEY,
      JSON.stringify({ width: 1200, height: 800 }),
    );
    const { useChartExportSize } = await loadExportSize();
    const first = useChartExportSize();
    const second = useChartExportSize();
    expect(second.exportSize.value).toEqual({ width: 1200, height: 800 });

    first.setExportSize({ width: 640.4, height: 99999 });
    expect(second.exportSize.value).toEqual({ width: 640, height: 4000 });
    expect(JSON.parse(stored()!)).toEqual({ width: 640, height: 4000 });

    first.setExportSize(null);
    expect(second.exportSize.value).toBeNull();
    expect(stored()).toBeNull();
  });

  it("starts unset on a malformed entry and works without storage", async () => {
    for (const entry of ["{nope", JSON.stringify({ width: "wide" })]) {
      localStorage.setItem(CHART_EXPORT_SIZE_STORAGE_KEY, entry);
      const { useChartExportSize } = await loadExportSize();
      expect(useChartExportSize().exportSize.value).toBeNull();
    }

    // Where storage is blocked, touching it throws.
    const blocked = vi.fn(() => {
      throw new Error("storage is blocked");
    });
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    const { useChartExportSize } = await loadExportSize();
    const { exportSize, setExportSize } = useChartExportSize();
    expect(exportSize.value).toBeNull();
    setExportSize({ width: 800, height: 600 });
    expect(exportSize.value).toEqual({ width: 800, height: 600 });
    expect(blocked).toHaveBeenCalledTimes(2);
  });
});
