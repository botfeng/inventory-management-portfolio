import { describe, expect, it } from "vitest";
import { calculateStockDelta, defaultStockReason, isStockReasonAllowed } from "@/lib/inventory";

describe("stock document delta", () => {
  it("calculates inbound, outbound, count and adjustment deltas", () => {
    expect(calculateStockDelta("IN", 3, 5)).toBe(3);
    expect(calculateStockDelta("OUT", 3, 5)).toBe(-3);
    expect(calculateStockDelta("COUNT", 3, 5)).toBe(-2);
    expect(calculateStockDelta("ADJUST", -2, 5)).toBe(-2);
  });

  it("assigns safe default business reasons", () => {
    expect(defaultStockReason("IN")).toBe("PURCHASE");
    expect(defaultStockReason("OUT")).toBe("SALE");
    expect(defaultStockReason("COUNT")).toBe("COUNT");
    expect(defaultStockReason("ADJUST")).toBe("CORRECTION");
  });

  it("keeps stock document types and business reasons compatible", () => {
    expect(isStockReasonAllowed("OUT", "SALE")).toBe(true);
    expect(isStockReasonAllowed("OUT", "DAMAGE")).toBe(true);
    expect(isStockReasonAllowed("OUT", "PURCHASE")).toBe(false);
    expect(isStockReasonAllowed("IN", "SALE")).toBe(false);
  });

  it("rejects invalid requested quantities", () => {
    expect(() => calculateStockDelta("IN", 0, 0)).toThrow();
    expect(() => calculateStockDelta("OUT", -1, 0)).toThrow();
    expect(() => calculateStockDelta("COUNT", -1, 0)).toThrow();
    expect(() => calculateStockDelta("ADJUST", 0, 0)).toThrow();
    expect(() => calculateStockDelta("IN", 1.5, 0)).toThrow();
  });
});
