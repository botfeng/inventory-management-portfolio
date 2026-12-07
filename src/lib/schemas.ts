import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(50),
  password: z.string().min(8).max(128),
});

export const seriesSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  sortOrder: z.coerce.number().int().min(0).default(0),
  status: z.enum(["ACTIVE", "HIDDEN"]).default("ACTIVE"),
});

export const subseriesSchema = z.object({
  seriesId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const subseriesMoveSchema = z.object({
  targetSeriesId: z.string().min(1),
});

export const categoryMoveSchema = z.object({
  targetSubseriesId: z.string().min(1),
});

export const productMoveSchema = z.object({
  targetCategoryId: z.string().min(1),
});

export const productSchema = z.object({
  sku: z.string().trim().min(2).max(50),
  seriesId: z.string().min(1),
  subseriesId: z.string().optional(),
  categoryId: z.string().min(1),
  model: z.string().trim().min(1).max(200),
  specification: z.string().trim().max(200).default(""),
  refrigeratedRange: z.string().trim().max(100).default(""),
  frozenRange: z.string().trim().max(100).default(""),
  highTemperatureRange: z.string().trim().max(100).default(""),
  lengthMm: z.coerce
    .number()
    .int()
    .positive()
    .max(100000)
    .nullable()
    .optional(),
  depthMm: z.coerce.number().int().positive().max(100000).nullable().optional(),
  heightMm: z.coerce
    .number()
    .int()
    .positive()
    .max(100000)
    .nullable()
    .optional(),
  purchasePriceCents: z.coerce.number().int().min(0),
  wholesalePriceCents: z.coerce.number().int().min(0).optional(),
  retailPriceCents: z.coerce.number().int().min(0).optional(),
  wholesaleOverridden: z.boolean().default(false),
  retailOverridden: z.boolean().default(false),
  lowStockThreshold: z.coerce.number().int().min(0).default(2),
  status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]).default("ACTIVE"),
  sortOrder: z.coerce.number().int().min(0).default(0),
  reason: z.string().trim().max(300).default(""),
});

export const categorySchema = z.object({
  code: z.string().trim().min(2).max(50),
  seriesId: z.string().min(1),
  subseriesId: z.string().optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  useCases: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
  recommendationTags: z
    .array(z.string().trim().min(1).max(50))
    .max(30)
    .default([]),
  recommendationNotes: z.string().trim().max(1000).default(""),
  sortOrder: z.coerce.number().int().min(0).default(0),
  status: z.enum(["ACTIVE", "HIDDEN"]).default("ACTIVE"),
  imageUrls: z.array(z.string().min(1)).default([]),
});

export const stockDocumentSchema = z.object({
  type: z.enum(["IN", "OUT", "ADJUST", "COUNT"]),
  reasonCode: z
    .enum([
      "PURCHASE",
      "SALE",
      "CUSTOMER_RETURN",
      "SUPPLIER_RETURN",
      "DAMAGE",
      "SAMPLE",
      "INTERNAL_USE",
      "COUNT",
      "CORRECTION",
      "OTHER",
    ])
    .optional(),
  warehouseId: z.string().optional(),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int(),
        actualUnitPriceCents: z.coerce.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(500),
}).superRefine((value, context) => {
  const reasonCode = value.reasonCode || (value.type === "OUT" ? "SALE" : value.type === "IN" ? "PURCHASE" : value.type === "COUNT" ? "COUNT" : "CORRECTION");
  const allowedReasons: Record<typeof value.type, string[]> = {
    IN: ["PURCHASE", "CUSTOMER_RETURN", "OTHER"],
    OUT: ["SALE", "SUPPLIER_RETURN", "DAMAGE", "SAMPLE", "INTERNAL_USE", "OTHER"],
    COUNT: ["COUNT"],
    ADJUST: ["CORRECTION", "OTHER"],
  };
  if (!allowedReasons[value.type].includes(reasonCode)) {
    context.addIssue({ code: "custom", path: ["reasonCode"], message: "业务类型与业务原因不匹配" });
  }
  const isSale = value.type === "OUT" && reasonCode === "SALE";
  value.items.forEach((item, index) => {
    if (isSale && !item.actualUnitPriceCents) {
      context.addIssue({ code: "custom", path: ["items", index, "actualUnitPriceCents"], message: "销售出库必须填写实际成交单价" });
    }
    if (!isSale && item.actualUnitPriceCents !== undefined) {
      context.addIssue({ code: "custom", path: ["items", index, "actualUnitPriceCents"], message: "只有销售出库可以填写实际成交单价" });
    }
  });
});

export const financialExpenseSchema = z.object({
  category: z.enum(["LABOR", "FREIGHT", "WATER", "ELECTRICITY", "ACCIDENTAL_LOSS", "OTHER"]),
  amountCents: z.coerce.number().int().positive(),
  occurredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "发生日期格式不正确"),
  note: z.string().trim().max(500).default(""),
}).superRefine((value, context) => {
  if (value.category === "OTHER" && !value.note) {
    context.addIssue({ code: "custom", path: ["note"], message: "其他成本必须填写备注" });
  }
});

export const customerAiChatSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1).max(1000),
});

export const adminAiChatSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1).max(2000),
});

export const leadSchema = z.object({
  conversationId: z.string().optional(),
  name: z.string().trim().max(50).default(""),
  contactType: z.enum(["PHONE", "WECHAT"]),
  contact: z.string().trim().min(3).max(100),
  storeType: z.string().trim().max(100).default(""),
  requirementSummary: z.string().trim().max(1000).default(""),
  consent: z.literal(true),
});

export const userSchema = z.object({
  username: z.string().trim().min(2).max(50),
  displayName: z.string().trim().min(2).max(50),
  password: z.string().min(8).max(128),
  roleIds: z.array(z.string()).min(1),
});

export const roleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(200).default(""),
  permissionIds: z.array(z.string()),
});
