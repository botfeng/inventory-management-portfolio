import { describe, expect, it } from "vitest";
import { roundPriceUp, suggestPrices } from "@/lib/pricing";

describe("price suggestions", () => {
  it("rounds wholesale and retail prices up to 50 yuan", () => {
    expect(suggestPrices(100_000)).toEqual({
      wholesalePriceCents: 110_000,
      retailPriceCents: 125_000,
    });
    expect(suggestPrices(123_400)).toEqual({
      wholesalePriceCents: 140_000,
      retailPriceCents: 155_000,
    });
  });

  it("rejects negative prices", () => {
    expect(() => roundPriceUp(-1)).toThrow("价格必须是非负数");
  });
});
