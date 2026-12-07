import { describe, expect, it } from "vitest";
import { temperatureColumnsForProducts } from "@/lib/temperature";

const product = (overrides: Partial<Record<"refrigeratedRange" | "frozenRange" | "highTemperatureRange", string>> = {}) => ({
  refrigeratedRange: "",
  frozenRange: "",
  highTemperatureRange: "",
  ...overrides,
});

describe("temperatureColumnsForProducts", () => {
  it("keeps the legacy cold columns for refrigeration products", () => {
    expect(temperatureColumnsForProducts([product({ refrigeratedRange: "0～10℃" })]).map((column) => column.label)).toEqual(["冷藏", "冷冻"]);
  });

  it("exports only high temperature for a sterilizer-only series", () => {
    expect(temperatureColumnsForProducts([product({ highTemperatureRange: "≥125℃" })]).map((column) => column.label)).toEqual(["高温"]);
  });

  it("exports all three columns for a mixed series", () => {
    expect(temperatureColumnsForProducts([
      product({ frozenRange: "≤-18℃" }),
      product({ highTemperatureRange: "50～100℃" }),
    ]).map((column) => column.label)).toEqual(["冷藏", "冷冻", "高温"]);
  });

  it("keeps legacy columns for an empty series", () => {
    expect(temperatureColumnsForProducts([]).map((column) => column.label)).toEqual(["冷藏", "冷冻"]);
  });
});
