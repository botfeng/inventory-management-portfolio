import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: { catalogSeries: { findMany } },
}));
vi.mock("@/lib/storage", () => ({
  imageBufferFromUrl: vi.fn(),
  saveImageBuffer: vi.fn(),
}));

import { exportInventoryWorkbook } from "@/lib/excel";

function series(
  name: string,
  temperatures: {
    refrigeratedRange?: string;
    frozenRange?: string;
    highTemperatureRange?: string;
  }[],
) {
  return {
    id: name,
    name,
    products: temperatures.map((temperature, index) => ({
      id: `${name}-${index}`,
      categoryId: `${name}-category`,
      model: `${name}-${index + 1}`,
      specification: "600×600×1800",
      refrigeratedRange: temperature.refrigeratedRange || "",
      frozenRange: temperature.frozenRange || "",
      highTemperatureRange: temperature.highTemperatureRange || "",
      purchasePriceCents: 10000,
      wholesalePriceCents: 12000,
      retailPriceCents: 15000,
      sortOrder: index,
      subseries: null,
      category: { name: "测试类别", sortOrder: 0, images: [] },
      balances: [],
    })),
  };
}

describe("Excel temperature columns", () => {
  beforeEach(() => findMany.mockReset());

  it("keeps cold sheets unchanged and adds high temperature only where used", async () => {
    findMany.mockResolvedValue([
      series("冷柜系列", [{ refrigeratedRange: "0～10℃", frozenRange: "≤-18℃" }]),
      series("消毒柜系列", [{ highTemperatureRange: "≥125℃" }]),
      series("混合系列", [{ frozenRange: "≤-18℃" }, { highTemperatureRange: "50～100℃" }]),
    ]);

    const exported = await exportInventoryWorkbook();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(exported as unknown as ExcelJS.Buffer);

    const cold = workbook.getWorksheet("冷柜系列")!;
    expect(cold.getCell("A1").value).toBe("商用设备产品供价表 · 虚构演示");
    expect([cold.getCell("G4").value, cold.getCell("H4").value, cold.getCell("I3").value]).toEqual(["冷藏", "冷冻", "进货价"]);
    expect([cold.getCell("G5").value, cold.getCell("H5").value]).toEqual(["0～10℃", "≤-18℃"]);

    const high = workbook.getWorksheet("消毒柜系列")!;
    expect([high.getCell("G4").value, high.getCell("H3").value]).toEqual(["高温", "进货价"]);
    expect(high.getCell("G5").value).toBe("≥125℃");

    const mixed = workbook.getWorksheet("混合系列")!;
    expect([mixed.getCell("G4").value, mixed.getCell("H4").value, mixed.getCell("I4").value, mixed.getCell("J3").value]).toEqual(["冷藏", "冷冻", "高温", "进货价"]);
  });
});
