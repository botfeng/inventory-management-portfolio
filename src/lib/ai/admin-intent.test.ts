import { describe, expect, it } from "vitest";
import { extractProductDescription, parseAdminStockIntent } from "@/lib/ai/admin-intent";

describe("parseAdminStockIntent", () => {
  it("understands a colloquial inbound instruction", () => {
    expect(parseAdminStockIntent("AX-D110加一台库存")).toEqual({
      type: "IN",
      quantity: 1,
      modelHint: "AX-D110",
      lengthMm: undefined,
    });
  });

  it("understands sales and Arabic quantities", () => {
    expect(parseAdminStockIntent("今天卖了 BXQ-40N 2台")).toMatchObject({
      type: "OUT",
      quantity: 2,
      modelHint: "BXQ-40N",
    });
  });

  it("leaves genuinely missing fields empty", () => {
    expect(parseAdminStockIntent("我让你加库存啊")).toEqual({
      type: "IN",
      quantity: undefined,
      modelHint: undefined,
      lengthMm: undefined,
    });
  });

  it("recognizes a sales question so the service can route it as a query", () => {
    expect(parseAdminStockIntent("今天卖了哪些设备？")).toMatchObject({
      type: "OUT",
      quantity: undefined,
      modelHint: undefined,
    });
  });

  it("extracts a category description from an inventory instruction", () => {
    expect(extractProductDescription("我要双温点菜柜加一个库存")).toBe("双温点菜柜");
    expect(extractProductDescription("三温啊")).toBe("三温");
    expect(parseAdminStockIntent("双温点菜柜加一个库存")).toMatchObject({ type: "IN", quantity: 1 });
  });

  it("understands common length expressions in follow-up messages", () => {
    expect(parseAdminStockIntent("1.2m").lengthMm).toBe(1200);
    expect(parseAdminStockIntent("1米2").lengthMm).toBe(1200);
    expect(parseAdminStockIntent("1200mm").lengthMm).toBe(1200);
  });
});
