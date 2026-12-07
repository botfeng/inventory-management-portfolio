import "server-only";

import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import sharp from "sharp";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { suggestPrices } from "@/lib/pricing";
import { imageBufferFromUrl, saveImageBuffer } from "@/lib/storage";
import { temperatureColumnsForProducts } from "@/lib/temperature";

const TABLE_BORDER = { style: "thin" as const, color: { argb: "FF000000" } };
const SONG_FONT = { name: "宋体", family: 3, charset: 134 };

export type InventoryExportOptions = {
  includePurchasePrice?: boolean;
  includeWholesalePrice?: boolean;
  includeRetailPrice?: boolean;
  includeInventory?: boolean;
};

function centsToYuan(cents: number) {
  return cents / 100;
}

function safeSheetName(name: string) {
  return name.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "未命名系列";
}

export async function exportInventoryWorkbook(
  options: InventoryExportOptions = {},
) {
  const settings = {
    includePurchasePrice: options.includePurchasePrice !== false,
    includeWholesalePrice: options.includeWholesalePrice !== false,
    includeRetailPrice: options.includeRetailPrice !== false,
    includeInventory: options.includeInventory === true,
  };
  const seriesList = await db.catalogSeries.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      products: {
        include: {
          subseries: true,
          category: { include: { images: { orderBy: { sortOrder: "asc" } } } },
          balances: true,
        },
      },
    },
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "商用设备库存管理系统";
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const optionalColumns = [
    settings.includePurchasePrice
      ? {
          label: "进货价",
          value: (product: (typeof seriesList)[number]["products"][number]) =>
            centsToYuan(product.purchasePriceCents),
          width: 11,
        }
      : null,
    settings.includeWholesalePrice
      ? {
          label: "批发价",
          value: (product: (typeof seriesList)[number]["products"][number]) =>
            centsToYuan(product.wholesalePriceCents),
          width: 11,
        }
      : null,
    settings.includeRetailPrice
      ? {
          label: "建议零售价",
          value: (product: (typeof seriesList)[number]["products"][number]) =>
            centsToYuan(product.retailPriceCents),
          width: 13,
        }
      : null,
    settings.includeInventory
      ? {
          label: "库存数量",
          value: (product: (typeof seriesList)[number]["products"][number]) =>
            product.balances.reduce(
              (sum, balance) => sum + balance.quantity,
              0,
            ),
          width: 11,
        }
      : null,
  ].filter((column): column is NonNullable<typeof column> => Boolean(column));

  for (const series of seriesList) {
    const temperatureColumns = temperatureColumnsForProducts(series.products);
    const temperatureStartColumn = 7;
    const temperatureEndColumn =
      temperatureStartColumn + temperatureColumns.length - 1;
    const optionalStartColumn = temperatureEndColumn + 1;
    const columnCount = 6 + temperatureColumns.length + optionalColumns.length;
    const worksheet = workbook.addWorksheet(safeSheetName(series.name), {
      views: [{ state: "frozen", ySplit: 4 }],
      pageSetup: {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    worksheet.properties.defaultRowHeight = 24;
    worksheet.mergeCells(1, 1, 1, columnCount);
    const title = worksheet.getCell("A1");
    title.value = "商用设备产品供价表 · 虚构演示";
    title.font = { ...SONG_FONT, bold: true, size: 16 };
    title.alignment = { vertical: "middle", horizontal: "center" };
    worksheet.getRow(1).height = 30;

    worksheet.mergeCells(2, 1, 2, columnCount);
    const unit = worksheet.getCell("A2");
    unit.value = "单位：元";
    unit.font = { ...SONG_FONT, bold: true, size: 11 };
    unit.alignment = { vertical: "middle", horizontal: "right" };
    worksheet.getRow(2).height = 20;

    const verticalHeaders = [
      "产品系列",
      "序号",
      "产品图片",
      "类别",
      "型号",
      "规格(mm)",
    ];
    verticalHeaders.forEach((label, index) => {
      const column = index + 1;
      worksheet.mergeCells(3, column, 4, column);
      worksheet.getCell(3, column).value = label;
    });
    if (temperatureColumns.length > 1) {
      worksheet.mergeCells(
        3,
        temperatureStartColumn,
        3,
        temperatureEndColumn,
      );
    }
    worksheet.getCell(3, temperatureStartColumn).value = "温度范围℃";
    temperatureColumns.forEach((column, index) => {
      worksheet.getCell(4, temperatureStartColumn + index).value = column.label;
    });
    optionalColumns.forEach((column, index) => {
      const columnNumber = optionalStartColumn + index;
      worksheet.mergeCells(3, columnNumber, 4, columnNumber);
      worksheet.getCell(3, columnNumber).value = column.label;
    });
    worksheet.getRow(3).height = 24;
    worksheet.getRow(4).height = 24;

    const widths = [
      14.625,
      9,
      20.125,
      18,
      22,
      18,
      ...temperatureColumns.map(() => 9),
      ...optionalColumns.map((column) => column.width),
    ];
    widths.forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });

    let rowNumber = 5;
    let index = 1;
    const categoryRanges: Array<{
      start: number;
      end: number;
      name: string;
      images: Array<{ url: string }>;
    }> = [];
    const subseriesRows: Array<{ row: number; key: string }> = [];
    const grouped = new Map<string, typeof series.products>();
    const orderedProducts = [...series.products].sort((left, right) => {
      const subseriesOrder =
        (left.subseries?.sortOrder ?? Number.MAX_SAFE_INTEGER) -
        (right.subseries?.sortOrder ?? Number.MAX_SAFE_INTEGER);
      if (subseriesOrder !== 0) return subseriesOrder;
      const subseriesName = (left.subseries?.name || "").localeCompare(
        right.subseries?.name || "",
        "zh-CN",
        { numeric: true },
      );
      if (subseriesName !== 0) return subseriesName;
      const categoryOrder = left.category.sortOrder - right.category.sortOrder;
      if (categoryOrder !== 0) return categoryOrder;
      const categoryName = left.category.name.localeCompare(
        right.category.name,
        "zh-CN",
        { numeric: true },
      );
      if (categoryName !== 0) return categoryName;
      const productOrder = left.sortOrder - right.sortOrder;
      if (productOrder !== 0) return productOrder;
      return left.model.localeCompare(right.model, "zh-CN", { numeric: true });
    });
    for (const product of orderedProducts) {
      const list = grouped.get(product.categoryId) || [];
      list.push(product);
      grouped.set(product.categoryId, list);
    }
    for (const products of grouped.values()) {
      const start = rowNumber;
      for (const product of products) {
        const subseriesName = product.subseries?.name || "";
        const row = worksheet.addRow([
          subseriesName,
          index++,
          "",
          product.category.name,
          product.model,
          product.specification,
          ...temperatureColumns.map((column) => product[column.field]),
          ...optionalColumns.map((column) => column.value(product)),
        ]);
        row.height = 24;
        subseriesRows.push({ row: rowNumber, key: subseriesName });
        rowNumber += 1;
      }
      const end = rowNumber - 1;
      if (end > start) {
        worksheet.mergeCells(start, 3, end, 3);
        worksheet.mergeCells(start, 4, end, 4);
      }
      categoryRanges.push({
        start,
        end,
        name: products[0].category.name,
        images: products[0].category.images,
      });
    }

    let subseriesStart = 0;
    for (let cursor = 0; cursor <= subseriesRows.length; cursor += 1) {
      const current = subseriesRows[cursor];
      const start = subseriesRows[subseriesStart];
      if (!start) break;
      if (!current || current.key !== start.key) {
        const endRow = subseriesRows[cursor - 1].row;
        if (endRow > start.row) worksheet.mergeCells(start.row, 1, endRow, 1);
        subseriesStart = cursor;
      }
    }

    for (let row = 3; row <= worksheet.rowCount; row += 1) {
      worksheet.getRow(row).eachCell({ includeEmpty: true }, (cell) => {
        cell.border = {
          top: TABLE_BORDER,
          left: TABLE_BORDER,
          bottom: TABLE_BORDER,
          right: TABLE_BORDER,
        };
        const column = Number(cell.col);
        const isTemperatureColumn =
          column >= temperatureStartColumn && column <= temperatureEndColumn;
        cell.font = {
          ...SONG_FONT,
          size: row <= 4 ? 10 : isTemperatureColumn ? 8 : 10,
          bold: row <= 4,
        };
        cell.alignment = {
          vertical: "middle",
          horizontal:
            row <= 4 || column <= 4 || isTemperatureColumn
              ? "center"
              : column >= optionalStartColumn
                ? "right"
                : "left",
          wrapText: true,
        };
        if (row >= 5 && column >= optionalStartColumn) cell.numFmt = "#,##0";
      });
    }

    for (const range of categoryRanges) {
      const firstRowHeight = Math.max(
        24,
        Math.min(360, range.images.length * 54),
      );
      worksheet.getRow(range.start).height = firstRowHeight;
      for (const [imageIndex, categoryImage] of range.images.entries()) {
        try {
          const buffer = await imageBufferFromUrl(categoryImage.url);
          const exportBuffer = await sharp(buffer)
            .resize(132, 62, {
              fit: "contain",
              background: { r: 255, g: 255, b: 255, alpha: 0 },
            })
            .png()
            .toBuffer();
          const imageId = workbook.addImage({
            base64: exportBuffer.toString("base64"),
            extension: "png",
          });
          worksheet.addImage(imageId, {
            tl: {
              col: 2.08,
              row: range.start - 1 + (imageIndex * 54 + 4) / firstRowHeight,
            },
            ext: { width: 132, height: 62 },
            editAs: "oneCell",
          });
        } catch {
          worksheet.getCell(range.start, 3).value =
            `${range.name}（图片读取失败）`;
        }
      }
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("text" in value) return String(value.text || "").trim();
    if ("result" in value) return String(value.result || "").trim();
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
  }
  return String(value).trim();
}

function moneyToCents(value: ExcelJS.CellValue): number {
  const raw = cellText(value).replace(/[¥￥,\s]/g, "");
  if (!raw) return 0;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0)
    throw new Error(`价格格式错误：${cellText(value)}`);
  return Math.round(amount * 100);
}

function moneyOrDefault(value: ExcelJS.CellValue, fallback: number) {
  return cellText(value) === "" ? fallback : moneyToCents(value);
}

function stableCode(prefix: string, value: string) {
  return `${prefix}-${createHash("sha1").update(value).digest("hex").slice(0, 12)}`;
}

type ImportRow = {
  seriesName: string;
  seriesSlug: string;
  subseriesName: string;
  categoryName: string;
  categoryCode: string;
  sku: string;
  model: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange?: string;
  purchasePriceCents: number;
  wholesalePriceCents: number;
  retailPriceCents: number;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  rowNumber: number;
  sheetName: string;
};

type EmbeddedCategoryImage = {
  seriesName: string;
  categoryCode: string;
  buffer: Buffer;
  mimeType: string;
};

function findHeaderRow(worksheet: ExcelJS.Worksheet) {
  for (
    let rowNumber = 1;
    rowNumber <= Math.min(20, worksheet.rowCount);
    rowNumber += 1
  ) {
    const values = worksheet.getRow(rowNumber).values as ExcelJS.CellValue[];
    if (values.some((value) => cellText(value) === "型号")) return rowNumber;
  }
  return 0;
}

function headerMap(worksheet: ExcelJS.Worksheet, headerRow: number) {
  const map = new Map<string, number>();
  for (
    let rowNumber = headerRow;
    rowNumber <= Math.min(headerRow + 1, worksheet.rowCount);
    rowNumber += 1
  ) {
    worksheet.getRow(rowNumber).eachCell((cell, column) => {
      const label = cellText(cell.value);
      if (label && !map.has(label)) map.set(label, column);
    });
  }
  return map;
}

function optionalCellValue(
  row: ExcelJS.Row,
  column?: number,
): ExcelJS.CellValue {
  return column ? row.getCell(column).value : null;
}

export async function importInventoryWorkbook(
  input: Buffer,
  actor: { id: string },
  context: { ip?: string; userAgent?: string; replaceImages?: boolean } = {},
) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(input as unknown as ExcelJS.Buffer);
  const rows: ImportRow[] = [];
  const embeddedImages: EmbeddedCategoryImage[] = [];
  const duplicateKeys = new Set<string>();

  for (const worksheet of workbook.worksheets) {
    if (worksheet.name === "导入说明") continue;
    const headerRow = findHeaderRow(worksheet);
    if (!headerRow) continue;
    const headers = headerMap(worksheet, headerRow);
    const modelColumn = headers.get("型号");
    const categoryColumn =
      headers.get("大类") || headers.get("类别说明") || headers.get("类别");
    const purchaseColumn = headers.get("进货价");
    if (!modelColumn || !categoryColumn || !purchaseColumn) {
      throw new Error(`${worksheet.name} 缺少“型号”、“大类”或“进货价”列`);
    }
    const seriesName = worksheet.name.trim();
    const seriesSlug = stableCode("series", seriesName);
    let lastCategory = "";
    let lastSubseries = "";
    const rowCategoryCode = new Map<number, string>();
    let hasSecondHeaderRow = false;
    worksheet.getRow(headerRow + 1).eachCell((cell) => {
      if (["冷藏", "冷冻", "高温"].includes(cellText(cell.value)))
        hasSecondHeaderRow = true;
    });
    const firstDataRow = headerRow + (hasSecondHeaderRow ? 2 : 1);
    for (
      let rowNumber = firstDataRow;
      rowNumber <= worksheet.rowCount;
      rowNumber += 1
    ) {
      const row = worksheet.getRow(rowNumber);
      const model = cellText(row.getCell(modelColumn).value);
      const categoryValue = cellText(row.getCell(categoryColumn).value);
      const subseriesColumn = headers.get("子系列") || headers.get("产品系列");
      const subseriesValue = subseriesColumn
        ? cellText(row.getCell(subseriesColumn).value)
        : "";
      if (categoryValue) lastCategory = categoryValue;
      if (subseriesValue) lastSubseries = subseriesValue;
      if (lastCategory) {
        rowCategoryCode.set(
          rowNumber,
          stableCode(
            "category",
            `${seriesName}/${lastSubseries}/${lastCategory}`,
          ),
        );
      }
      if (!model) continue;
      if (!lastCategory)
        throw new Error(`${worksheet.name} 第 ${rowNumber} 行缺少大类`);
      const key = `${seriesName}\u0000${model}`;
      if (duplicateKeys.has(key))
        throw new Error(`同一系列存在重复型号：${seriesName} / ${model}`);
      duplicateKeys.add(key);
      const categoryCode = stableCode(
        "category",
        `${seriesName}/${lastSubseries}/${lastCategory}`,
      );
      const purchasePriceCents = moneyToCents(
        row.getCell(purchaseColumn).value,
      );
      const suggestion = suggestPrices(purchasePriceCents);
      const statusText = cellText(optionalCellValue(row, headers.get("状态")));
      rows.push({
        seriesName,
        seriesSlug,
        subseriesName: lastSubseries,
        categoryName: lastCategory,
        categoryCode,
        sku: cellText(
          optionalCellValue(row, headers.get("SKU") || headers.get("货号")),
        ),
        model,
        specification: cellText(
          optionalCellValue(
            row,
            headers.get("规格") || headers.get("规格(mm)"),
          ),
        ),
        refrigeratedRange: cellText(
          optionalCellValue(
            row,
            headers.get("冷藏温度") || headers.get("冷藏"),
          ),
        ),
        frozenRange: cellText(
          optionalCellValue(
            row,
            headers.get("冷冻温度") || headers.get("冷冻"),
          ),
        ),
        highTemperatureRange:
          headers.get("高温温度") || headers.get("高温")
            ? cellText(
                optionalCellValue(
                  row,
                  headers.get("高温温度") || headers.get("高温"),
                ),
              )
            : undefined,
        purchasePriceCents,
        wholesalePriceCents: headers.get("批发价")
          ? moneyOrDefault(
              row.getCell(headers.get("批发价")!).value,
              suggestion.wholesalePriceCents,
            )
          : suggestion.wholesalePriceCents,
        retailPriceCents: headers.get("建议零售价")
          ? moneyOrDefault(
              row.getCell(headers.get("建议零售价")!).value,
              suggestion.retailPriceCents,
            )
          : suggestion.retailPriceCents,
        status:
          statusText === "草稿"
            ? "DRAFT"
            : statusText === "归档"
              ? "ARCHIVED"
              : "ACTIVE",
        rowNumber,
        sheetName: worksheet.name,
      });
    }

    for (const placement of worksheet.getImages()) {
      const nativeRow = Math.floor(placement.range.tl.nativeRow) + 1;
      const categoryCode = rowCategoryCode.get(nativeRow);
      if (!categoryCode) continue;
      const image = workbook.getImage(Number(placement.imageId));
      if (!image || !("buffer" in image) || !image.buffer) continue;
      const extension = String(image.extension).toLowerCase();
      const mimeType = extension === "png" ? "image/png" : "image/jpeg";
      embeddedImages.push({
        seriesName,
        categoryCode,
        buffer: Buffer.from(image.buffer),
        mimeType,
      });
    }
  }
  if (!rows.length) throw new Error("没有找到可导入的型号行");

  const savedImages: Array<
    EmbeddedCategoryImage & { url: string; storageKey: string }
  > = [];
  if (context.replaceImages) {
    for (const image of embeddedImages) {
      const saved = await saveImageBuffer(
        image.buffer,
        image.mimeType,
        image.categoryCode,
      );
      savedImages.push({ ...image, ...saved });
    }
  }

  const result = await db.$transaction(
    async (tx) => {
      const seriesCache = new Map<string, string>();
      const subseriesCache = new Map<string, string>();
      const categoryCache = new Map<string, string>();
      let created = 0;
      let updated = 0;

      for (const [index, row] of rows.entries()) {
        let seriesId = seriesCache.get(row.seriesName);
        if (!seriesId) {
          const series = await tx.catalogSeries.upsert({
            where: { name: row.seriesName },
            update: { status: "ACTIVE" },
            create: {
              name: row.seriesName,
              slug: row.seriesSlug,
              sortOrder: seriesCache.size,
            },
          });
          seriesId = series.id;
          seriesCache.set(row.seriesName, seriesId);
        }
        let subseriesId: string | null = null;
        if (row.subseriesName) {
          const key = `${seriesId}/${row.subseriesName}`;
          subseriesId = subseriesCache.get(key) || null;
          if (!subseriesId) {
            const subseries = await tx.subseries.upsert({
              where: { seriesId_name: { seriesId, name: row.subseriesName } },
              update: {},
              create: {
                seriesId,
                name: row.subseriesName,
                sortOrder: subseriesCache.size,
              },
            });
            subseriesId = subseries.id;
            subseriesCache.set(key, subseriesId);
          }
        }
        let categoryId = categoryCache.get(row.categoryCode);
        if (!categoryId) {
          const existingCategory = await tx.productCategory.findFirst({
            where: { seriesId, subseriesId, name: row.categoryName },
          });
          const category = existingCategory
            ? await tx.productCategory.update({
                where: { id: existingCategory.id },
                data: { status: "ACTIVE" },
              })
            : await tx.productCategory.upsert({
                where: { code: row.categoryCode },
                update: { name: row.categoryName, status: "ACTIVE" },
                create: {
                  code: row.categoryCode,
                  seriesId,
                  subseriesId,
                  name: row.categoryName,
                  sortOrder: categoryCache.size,
                },
              });
          categoryId = category.id;
          categoryCache.set(row.categoryCode, categoryId);
        }
        const existing = await tx.product.findUnique({
          where: { seriesId_model: { seriesId, model: row.model } },
        });
        const data = {
          seriesId,
          subseriesId,
          categoryId,
          model: row.model,
          specification: row.specification,
          refrigeratedRange: row.refrigeratedRange,
          frozenRange: row.frozenRange,
          ...(row.highTemperatureRange !== undefined
            ? { highTemperatureRange: row.highTemperatureRange }
            : {}),
          purchasePriceCents: row.purchasePriceCents,
          wholesalePriceCents: row.wholesalePriceCents,
          retailPriceCents: row.retailPriceCents,
          wholesaleOverridden: true,
          retailOverridden: true,
          status: row.status,
          sortOrder: index,
        };
        const product = existing
          ? await tx.product.update({
              where: { id: existing.id },
              data: { ...data, ...(row.sku ? { sku: row.sku } : {}) },
            })
          : await tx.product.create({
              data: {
                ...data,
                sku:
                  row.sku ||
                  stableCode(
                    "SKU",
                    `${row.seriesName}\u0000${row.model}`,
                  ).toUpperCase(),
                balances: {
                  create: {
                    warehouse: { connect: { code: "MAIN" } },
                    quantity: 0,
                  },
                },
              },
            });
        if (existing) updated += 1;
        else created += 1;
        const priceChanged =
          !existing ||
          existing.purchasePriceCents !== product.purchasePriceCents ||
          existing.wholesalePriceCents !== product.wholesalePriceCents ||
          existing.retailPriceCents !== product.retailPriceCents;
        if (priceChanged) {
          await tx.priceHistory.create({
            data: {
              productId: product.id,
              changedById: actor.id,
              purchasePriceCents: product.purchasePriceCents,
              wholesalePriceCents: product.wholesalePriceCents,
              retailPriceCents: product.retailPriceCents,
              reason: "Excel 批量导入",
            },
          });
        }
      }

      if (context.replaceImages && savedImages.length) {
        for (const categoryCode of new Set(
          savedImages.map((image) => image.categoryCode),
        )) {
          const categoryId = categoryCache.get(categoryCode);
          if (!categoryId) continue;
          await tx.categoryImage.deleteMany({ where: { categoryId } });
          const images = savedImages.filter(
            (image) => image.categoryCode === categoryCode,
          );
          await tx.categoryImage.createMany({
            data: images.map((image, index) => ({
              categoryId,
              url: image.url,
              storageKey: image.storageKey,
              altText:
                rows.find((row) => row.categoryCode === categoryCode)
                  ?.categoryName || "商品大类",
              sortOrder: index,
              primary: index === 0,
            })),
          });
        }
      }

      await recordAudit(tx as Prisma.TransactionClient, {
        actorId: actor.id,
        action: "EXCEL_IMPORT",
        entityType: "ImportJob",
        after: {
          rows: rows.length,
          created,
          updated,
          images: savedImages.length,
        },
        ip: context.ip,
        userAgent: context.userAgent,
      });
      return {
        rows: rows.length,
        created,
        updated,
        images: savedImages.length,
      };
    },
    { maxWait: 10_000, timeout: 120_000 },
  );
  return result;
}
