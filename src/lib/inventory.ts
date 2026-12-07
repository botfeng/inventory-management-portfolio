import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { calculateSaleAmounts } from "@/lib/finance-calculations";

export type StockDocumentType = "IN" | "OUT" | "ADJUST" | "COUNT";

export type StockDocumentInput = {
  type: StockDocumentType;
  reasonCode?: string;
  warehouseId?: string;
  reference?: string;
  note?: string;
  items: Array<{ productId: string; quantity: number; actualUnitPriceCents?: number }>;
};

export function calculateStockDelta(type: StockDocumentType, requested: number, current: number) {
  if (!Number.isInteger(requested)) throw new Error("库存数量必须是整数");
  if ((type === "IN" || type === "OUT") && requested <= 0) {
    throw new Error("入库和出库数量必须大于零");
  }
  if (type === "ADJUST" && requested === 0) throw new Error("调整数量不能为零");
  if (type === "COUNT" && requested < 0) throw new Error("盘点数量不能小于零");
  if (type === "IN") return requested;
  if (type === "OUT") return -requested;
  if (type === "COUNT") return requested - current;
  return requested;
}

function documentNumber(type: string) {
  const time = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  return `${type}-${time}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export const STOCK_REASON_LABELS: Record<string, string> = {
  PURCHASE: "采购", SALE: "销售", CUSTOMER_RETURN: "客户退货", SUPPLIER_RETURN: "退供应商",
  DAMAGE: "报损", SAMPLE: "样机", INTERNAL_USE: "内部领用", COUNT: "盘点", CORRECTION: "纠错", OTHER: "其他",
};

export function defaultStockReason(type: StockDocumentType) {
  return type === "IN" ? "PURCHASE" : type === "OUT" ? "SALE" : type === "COUNT" ? "COUNT" : "CORRECTION";
}

export function isStockReasonAllowed(type: StockDocumentType, reasonCode: string) {
  const allowedReasons: Record<StockDocumentType, string[]> = {
    IN: ["PURCHASE", "CUSTOMER_RETURN", "OTHER"],
    OUT: ["SALE", "SUPPLIER_RETURN", "DAMAGE", "SAMPLE", "INTERNAL_USE", "OTHER"],
    COUNT: ["COUNT"],
    ADJUST: ["CORRECTION", "OTHER"],
  };
  return allowedReasons[type].includes(reasonCode);
}

export async function postStockDocument(
  input: StockDocumentInput,
  actor: { id: string },
  context: { ip?: string; userAgent?: string } = {},
) {
  const productIds = input.items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) throw new Error("同一单据不能重复添加相同型号");

  return db.$transaction(
    async (tx) => {
      const warehouse = input.warehouseId
        ? await tx.warehouse.findFirst({ where: { id: input.warehouseId, active: true } })
        : await tx.warehouse.findFirst({ where: { code: "MAIN", active: true } });
      if (!warehouse) throw new Error("默认仓库不存在");

      const products = await tx.product.findMany({ where: { id: { in: productIds } } });
      if (products.length !== productIds.length) throw new Error("单据中包含不存在的型号");
      if (products.some((product) => product.status === "ARCHIVED")) throw new Error("归档型号不能发生库存业务");
      const productById = new Map(products.map((product) => [product.id, product]));
      const reasonCode = input.reasonCode || defaultStockReason(input.type);
      if (!isStockReasonAllowed(input.type, reasonCode)) throw new Error("业务类型与业务原因不匹配");
      const isSale = input.type === "OUT" && reasonCode === "SALE";
      if (isSale && input.items.some((item) => !item.actualUnitPriceCents || item.actualUnitPriceCents <= 0)) {
        throw new Error("销售出库必须为每个型号填写实际成交单价");
      }
      if (!isSale && input.items.some((item) => item.actualUnitPriceCents !== undefined)) {
        throw new Error("只有销售出库可以填写实际成交单价");
      }

      const lines: Array<{
        productId: string;
        requestedQuantity: number;
        delta: number;
        beforeQuantity: number;
        afterQuantity: number;
        actualUnitPriceCents?: number;
        purchaseUnitPriceCents?: number;
      }> = [];

      for (const item of input.items) {
        const balance = await tx.inventoryBalance.upsert({
          where: { productId_warehouseId: { productId: item.productId, warehouseId: warehouse.id } },
          update: {},
          create: { productId: item.productId, warehouseId: warehouse.id, quantity: 0 },
        });
        const delta = calculateStockDelta(input.type, item.quantity, balance.quantity);
        const afterQuantity = balance.quantity + delta;
        if (afterQuantity < 0) throw new Error("库存不足，出库或冲销后不能出现负库存");
        const product = productById.get(item.productId)!;
        if (isSale) calculateSaleAmounts(item.actualUnitPriceCents!, product.purchasePriceCents, item.quantity);
        lines.push({
          productId: item.productId,
          requestedQuantity: item.quantity,
          delta,
          beforeQuantity: balance.quantity,
          afterQuantity,
          ...(isSale ? {
            actualUnitPriceCents: item.actualUnitPriceCents,
            purchaseUnitPriceCents: product.purchasePriceCents,
          } : {}),
        });
      }

      const document = await tx.stockDocument.create({
        data: {
          number: documentNumber(input.type),
          type: input.type,
          reasonCode,
          warehouseId: warehouse.id,
          reference: input.reference,
          note: input.note,
          createdById: actor.id,
          items: { create: lines },
        },
      });

      for (const line of lines) {
        await tx.inventoryBalance.update({
          where: { productId_warehouseId: { productId: line.productId, warehouseId: warehouse.id } },
          data: { quantity: line.afterQuantity },
        });
      }

      await recordAudit(tx, {
        actorId: actor.id,
        action: `STOCK_${input.type}`,
        entityType: "StockDocument",
        entityId: document.id,
        after: { number: document.number, warehouseId: warehouse.id, reasonCode, lines },
        note: input.note,
        ...context,
      });
      return tx.stockDocument.findUnique({
        where: { id: document.id },
        include: { items: true, warehouse: true, createdBy: { select: { displayName: true } } },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function reverseStockDocument(
  documentId: string,
  actor: { id: string },
  context: { ip?: string; userAgent?: string; note?: string } = {},
) {
  return db.$transaction(
    async (tx) => {
      const original = await tx.stockDocument.findUnique({
        where: { id: documentId },
        include: { items: true, reversal: true },
      });
      if (!original) throw new Error("原库存单据不存在");
      if (original.type === "REVERSAL") throw new Error("冲销单不能再次冲销");
      if (original.reversal) throw new Error("该单据已经冲销");

      const lines = [];
      for (const item of original.items) {
        const balance = await tx.inventoryBalance.findUnique({
          where: { productId_warehouseId: { productId: item.productId, warehouseId: original.warehouseId } },
        });
        if (!balance) throw new Error("库存余额不存在");
        const delta = -item.delta;
        const afterQuantity = balance.quantity + delta;
        if (afterQuantity < 0) throw new Error("当前库存不足，无法冲销该入库单");
        lines.push({
          productId: item.productId,
          requestedQuantity: item.requestedQuantity,
          delta,
          beforeQuantity: balance.quantity,
          afterQuantity,
        });
      }

      const reversal = await tx.stockDocument.create({
        data: {
          number: documentNumber("REV"),
          type: "REVERSAL",
          reasonCode: "CORRECTION",
          warehouseId: original.warehouseId,
          reference: original.number,
          note: context.note || `冲销 ${original.number}`,
          reversedDocumentId: original.id,
          createdById: actor.id,
          items: { create: lines },
        },
      });
      for (const line of lines) {
        await tx.inventoryBalance.update({
          where: {
            productId_warehouseId: {
              productId: line.productId,
              warehouseId: original.warehouseId,
            },
          },
          data: { quantity: line.afterQuantity },
        });
      }
      await recordAudit(tx, {
        actorId: actor.id,
        action: "STOCK_REVERSE",
        entityType: "StockDocument",
        entityId: reversal.id,
        before: { originalId: original.id, number: original.number },
        after: { reversalNumber: reversal.number, lines },
        note: context.note,
        ip: context.ip,
        userAgent: context.userAgent,
      });
      return reversal;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
