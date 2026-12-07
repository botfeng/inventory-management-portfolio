import { describe, expect, it } from "vitest";
import { calculateSaleAmounts, financePeriodRange, parseShanghaiDate } from "@/lib/finance-calculations";
import { financialExpenseSchema, stockDocumentSchema } from "@/lib/schemas";

describe("finance calculations", () => {
  it("calculates revenue, cost and gross profit from one unit price", () => {
    expect(calculateSaleAmounts(250_000, 180_000, 2)).toEqual({
      revenueCents: 500_000,
      costOfGoodsCents: 360_000,
      grossProfitCents: 140_000,
    });
  });

  it("supports negative gross profit but rejects incomplete inputs", () => {
    expect(calculateSaleAmounts(100_000, 120_000, 1).grossProfitCents).toBe(-20_000);
    expect(() => calculateSaleAmounts(0, 120_000, 1)).toThrow("实际成交单价必须大于零");
    expect(() => calculateSaleAmounts(100_000, 0, 1)).toThrow("进货价必须大于零");
  });

  it("uses Shanghai calendar boundaries and Monday as week start", () => {
    const now = new Date("2026-09-02T01:00:00.000Z");
    expect(financePeriodRange("today", now)).toEqual({
      gte: new Date("2026-09-01T16:00:00.000Z"),
      lt: new Date("2026-09-02T16:00:00.000Z"),
    });
    expect(financePeriodRange("week", now)).toEqual({
      gte: new Date("2026-08-30T16:00:00.000Z"),
      lt: new Date("2026-09-06T16:00:00.000Z"),
    });
    expect(financePeriodRange("month", now)).toEqual({
      gte: new Date("2026-08-31T16:00:00.000Z"),
      lt: new Date("2026-09-30T16:00:00.000Z"),
    });
  });

  it("parses a business date at Shanghai midnight", () => {
    expect(parseShanghaiDate("2026-09-02").toISOString()).toBe("2026-09-01T16:00:00.000Z");
    expect(() => parseShanghaiDate("2026-02-30")).toThrow("发生日期不存在");
  });
});

describe("finance input validation", () => {
  it("requires a positive unit price only for sale outbound documents", () => {
    const base = { items: [{ productId: "product-1", quantity: 2 }] };
    expect(stockDocumentSchema.safeParse({ ...base, type: "OUT", reasonCode: "SALE" }).success).toBe(false);
    expect(stockDocumentSchema.safeParse({ ...base, type: "OUT", reasonCode: "SALE", items: [{ ...base.items[0], actualUnitPriceCents: 100_000 }] }).success).toBe(true);
    expect(stockDocumentSchema.safeParse({ ...base, type: "OUT", reasonCode: "DAMAGE" }).success).toBe(true);
    expect(stockDocumentSchema.safeParse({ ...base, type: "IN", items: [{ ...base.items[0], actualUnitPriceCents: 100_000 }] }).success).toBe(false);
  });

  it("rejects business reasons that do not belong to the document type", () => {
    const items = [{ productId: "product-1", quantity: 1 }];
    expect(stockDocumentSchema.safeParse({ type: "OUT", reasonCode: "PURCHASE", items }).success).toBe(false);
    expect(stockDocumentSchema.safeParse({ type: "OUT", reasonCode: "DAMAGE", items }).success).toBe(true);
    expect(stockDocumentSchema.safeParse({ type: "IN", reasonCode: "SALE", items }).success).toBe(false);
  });

  it("requires a note for other expenses", () => {
    const base = { category: "OTHER", amountCents: 1000, occurredDate: "2026-09-02", note: "" };
    expect(financialExpenseSchema.safeParse(base).success).toBe(false);
    expect(financialExpenseSchema.safeParse({ ...base, note: "临时维修" }).success).toBe(true);
  });
});
