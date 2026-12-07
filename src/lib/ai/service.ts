import "server-only";
/* eslint-disable @typescript-eslint/no-explicit-any -- DeepSeek tool payloads are validated with Zod before use. */

import { createHash, randomBytes } from "node:crypto";
import OpenAI from "openai";
import { z } from "zod";
import { db } from "@/lib/db";
import { AI_MODEL, AI_MONTHLY_BUDGET_CENTS } from "@/lib/ai/config";
import { extractProductDescription, parseAdminStockIntent } from "@/lib/ai/admin-intent";
import { extractModelToken, rankSimilarModels } from "@/lib/ai/model-match";
import { defaultStockReason } from "@/lib/inventory";

const customerSearchSchema = z.object({
  query: z.string().max(100).default(""),
  maxLengthMm: z.number().int().positive().optional(),
  budgetYuan: z.number().positive().optional(),
  useCase: z.string().max(100).optional(),
});
const inventorySearchSchema = z.object({ query: z.string().trim().min(1).max(100) });
const inventorySummarySchema = z.object({
  query: z.string().trim().max(100).default(""),
  groupBy: z.enum(["NONE", "SERIES", "CATEGORY"]).default("NONE"),
});
const salesSchema = z.object({ days: z.number().int().min(1).max(90).default(1) });
const draftSchema = z.object({
  type: z.enum(["IN", "OUT", "ADJUST", "COUNT"]),
  reasonCode: z.enum(["PURCHASE", "SALE", "CUSTOMER_RETURN", "SUPPLIER_RETURN", "DAMAGE", "SAMPLE", "INTERNAL_USE", "COUNT", "CORRECTION", "OTHER"]).optional(),
  note: z.string().max(500).optional(),
  items: z.array(z.object({ model: z.string().min(1).max(200), quantity: z.number().int() })).min(1).max(50),
});

function client() {
  if (!process.env.DEEPSEEK_API_KEY) throw new Error("DeepSeek API 尚未配置");
  return new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com" });
}

export function hashIdentifier(value: string) {
  return createHash("sha256").update(`${process.env.AI_HASH_SALT || "portfolio-ai"}:${value}`).digest("hex");
}

function monthStart() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

async function guardBudget() {
  const usage = await db.aiUsageLog.aggregate({ where: { createdAt: { gte: monthStart() } }, _sum: { estimatedCostMicros: true } });
  if ((usage._sum.estimatedCostMicros || 0) >= AI_MONTHLY_BUDGET_CENTS * 10000) throw new Error("本月 AI 预算已用完，库存系统仍可正常使用");
}

export async function guardRate(input: { audience: "CUSTOMER" | "ADMIN"; ipHash?: string; userId?: string; conversationId?: string }) {
  const now = Date.now();
  if (input.audience === "CUSTOMER") {
    const [minute, day, conversation] = await Promise.all([
      db.aiUsageLog.count({ where: { ipHash: input.ipHash, createdAt: { gte: new Date(now - 60000) } } }),
      db.aiUsageLog.count({ where: { ipHash: input.ipHash, createdAt: { gte: new Date(now - 86400000) } } }),
      input.conversationId ? db.aiMessage.count({ where: { conversationId: input.conversationId, role: "USER" } }) : 0,
    ]);
    if (minute >= 5 || day >= 60 || conversation >= 30) throw new Error("消息发送过于频繁，请稍后再试");
  } else {
    const day = await db.aiUsageLog.count({ where: { userId: input.userId, createdAt: { gte: new Date(now - 86400000) } } });
    if (day >= 300) throw new Error("今日管理员 AI 调用次数已达上限");
  }
  await guardBudget();
}

export async function getConversation(input: { id?: string; audience: "CUSTOMER" | "ADMIN"; sessionHash?: string; userId?: string }) {
  if (input.id) {
    const found = await db.aiConversation.findFirst({ where: { id: input.id, audience: input.audience, ...(input.userId ? { userId: input.userId } : { sessionHash: input.sessionHash }) } });
    if (found) return found;
  }
  return db.aiConversation.create({ data: { audience: input.audience, sessionHash: input.sessionHash, userId: input.userId, model: AI_MODEL, expiresAt: input.audience === "CUSTOMER" ? new Date(Date.now() + 90 * 86400000) : null } });
}

async function publicProductSearch(raw: unknown) {
  const input = customerSearchSchema.parse(raw);
  const products = await db.product.findMany({
    where: {
      status: "ACTIVE",
      retailPriceCents: input.budgetYuan ? { lte: Math.round(input.budgetYuan * 100) } : undefined,
      lengthMm: input.maxLengthMm ? { lte: input.maxLengthMm } : undefined,
      OR: input.query || input.useCase ? [
        { model: { contains: input.query || input.useCase } }, { specification: { contains: input.query || input.useCase } },
        { refrigeratedRange: { contains: input.query || input.useCase } }, { frozenRange: { contains: input.query || input.useCase } },
        { highTemperatureRange: { contains: input.query || input.useCase } },
        { category: { name: { contains: input.query || input.useCase } } }, { category: { useCasesJson: { contains: input.useCase || input.query } } },
        { category: { recommendationTagsJson: { contains: input.useCase || input.query } } },
      ] : undefined,
    },
    take: 3,
    orderBy: [{ retailPriceCents: "asc" }, { sortOrder: "asc" }],
    include: { category: true, balances: { select: { quantity: true } } },
  });
  return products.map((p) => ({ id: p.id, model: p.model, specification: p.specification, refrigeratedRange: p.refrigeratedRange, frozenRange: p.frozenRange, highTemperatureRange: p.highTemperatureRange, lengthMm: p.lengthMm, depthMm: p.depthMm, heightMm: p.heightMm, retailPriceCents: p.retailPriceCents, stockStatus: p.balances.some((b) => b.quantity > 0) ? "有货" : "缺货", category: p.category.name, recommendationNotes: p.category.recommendationNotes }));
}

async function inventorySearch(raw: unknown, canReadPrices = false) {
  const { query } = inventorySearchSchema.parse(raw);
  const products = await db.product.findMany({
    where: { status: { not: "ARCHIVED" }, OR: [
      { model: { contains: query } }, { sku: { contains: query } }, { specification: { contains: query } },
      { refrigeratedRange: { contains: query } }, { frozenRange: { contains: query } }, { highTemperatureRange: { contains: query } },
      { category: { name: { contains: query } } }, { category: { description: { contains: query } } }, { series: { name: { contains: query } } },
    ] },
    take: 20,
    include: { balances: true, category: { select: { name: true } }, series: { select: { name: true } } },
  });
  const direct = products.map((p) => ({
    id: p.id, model: p.model, sku: p.sku, series: p.series.name, category: p.category.name,
    specification: p.specification, lengthMm: p.lengthMm, depthMm: p.depthMm, heightMm: p.heightMm,
    refrigeratedRange: p.refrigeratedRange, frozenRange: p.frozenRange, highTemperatureRange: p.highTemperatureRange,
    quantity: p.balances.reduce((n, b) => n + b.quantity, 0),
    ...(canReadPrices ? { purchasePriceCents: p.purchasePriceCents, wholesalePriceCents: p.wholesalePriceCents, retailPriceCents: p.retailPriceCents } : {}),
  }));
  const descriptive = await productChoices(query, "", undefined, canReadPrices);
  const combined = [...direct];
  for (const choice of descriptive) {
    if (!combined.some((product) => product.model === choice.model)) combined.push(choice);
  }
  if (!combined.length) {
    const token = extractModelToken(query);
    if (token) {
      const fuzzy = await similarModelProducts(token);
      for (const match of fuzzy) {
        const product = match.product;
        combined.push({
          id: product.id,
          model: product.model,
          sku: product.sku,
          series: product.series.name,
          category: product.category.name,
          specification: product.specification,
          lengthMm: product.lengthMm,
          depthMm: product.depthMm,
          heightMm: product.heightMm,
          refrigeratedRange: product.refrigeratedRange,
          frozenRange: product.frozenRange,
          highTemperatureRange: product.highTemperatureRange,
          quantity: match.quantity,
          ...(canReadPrices ? { purchasePriceCents: product.purchasePriceCents, wholesalePriceCents: product.wholesalePriceCents, retailPriceCents: product.retailPriceCents } : {}),
        });
      }
    }
  }
  return combined.slice(0, 20);
}

async function inventorySummary(raw: unknown, canReadPrices = false) {
  const input = inventorySummarySchema.parse(raw);
  const products = await db.product.findMany({
    where: { status: "ACTIVE" },
    include: { balances: true, series: { select: { name: true } }, category: { select: { name: true } } },
  });
  const query = input.query.replace(/\s+/g, "").toLowerCase();
  const groups = new Map<string, { name: string; productCount: number; totalQuantity: number; purchaseValueCents: number; wholesaleValueCents: number; retailValueCents: number; zeroPriceProductCount: number }>();
  for (const product of products) {
    const searchable = `${product.model}${product.sku}${product.series.name}${product.category.name}${product.specification}`.replace(/\s+/g, "").toLowerCase();
    if (query && !searchable.includes(query)) continue;
    const currentQuantity = product.balances.reduce((total, balance) => total + balance.quantity, 0);
    if (currentQuantity <= 0) continue;
    const name = input.groupBy === "SERIES" ? product.series.name : input.groupBy === "CATEGORY" ? `${product.series.name} / ${product.category.name}` : "全部在库商品";
    const group = groups.get(name) || { name, productCount: 0, totalQuantity: 0, purchaseValueCents: 0, wholesaleValueCents: 0, retailValueCents: 0, zeroPriceProductCount: 0 };
    group.productCount += 1;
    group.totalQuantity += currentQuantity;
    group.purchaseValueCents += currentQuantity * product.purchasePriceCents;
    group.wholesaleValueCents += currentQuantity * product.wholesalePriceCents;
    group.retailValueCents += currentQuantity * product.retailPriceCents;
    if (!product.purchasePriceCents || !product.wholesalePriceCents || !product.retailPriceCents) group.zeroPriceProductCount += 1;
    groups.set(name, group);
  }
  const rows = [...groups.values()].sort((left, right) => right.purchaseValueCents - left.purchaseValueCents);
  const safeRows = canReadPrices ? rows : rows.map(({ name, productCount, totalQuantity }) => ({ name, productCount, totalQuantity }));
  const summaryText = rows.length
    ? rows.map((row) => canReadPrices
      ? `${row.name}：${row.productCount} 个型号，共 ${row.totalQuantity} 台；按进货价 ¥${(row.purchaseValueCents / 100).toFixed(2)}，按批发价 ¥${(row.wholesaleValueCents / 100).toFixed(2)}，按建议零售价 ¥${(row.retailValueCents / 100).toFixed(2)}。`
      : `${row.name}：${row.productCount} 个型号，共 ${row.totalQuantity} 台。`).join("\n")
    : "没有符合条件的在库商品。";
  return { appliedFilter: input.query || "全部在库商品", rows: safeRows, priceFieldsIncluded: canReadPrices, summaryText };
}

async function salesSummary(raw: unknown) {
  const { days } = salesSchema.parse(raw);
  const docs = await db.stockDocument.findMany({ where: { type: "OUT", reasonCode: "SALE", reversal: { is: null }, postedAt: { gte: new Date(Date.now() - days * 86400000) } }, include: { items: { include: { product: { select: { model: true, sku: true } } } } } });
  return docs.flatMap((d) => d.items.map((i) => ({ document: d.number, model: i.product.model, sku: i.product.sku, quantity: Math.abs(i.delta), time: d.postedAt })));
}

async function prepareDraft(raw: unknown, conversationId: string, actorId: string) {
  const input = draftSchema.parse(raw);
  const resolved = [];
  for (const item of input.items) {
    const matches = await db.product.findMany({ where: { status: { not: "ARCHIVED" }, model: { contains: item.model } }, take: 5, include: { balances: true } });
    const exact = matches.filter((p) => p.model.toLowerCase() === item.model.toLowerCase());
    const candidates = exact.length ? exact : matches;
    if (candidates.length !== 1) return { error: `型号“${item.model}”${candidates.length ? "存在歧义" : "不存在"}`, candidates: candidates.map((p) => p.model) };
    const p = candidates[0];
    const currentQuantity = p.balances.reduce((n, b) => n + b.quantity, 0);
    const afterQuantity = input.type === "IN" ? currentQuantity + item.quantity : input.type === "OUT" ? currentQuantity - item.quantity : input.type === "COUNT" ? item.quantity : currentQuantity + item.quantity;
    if (afterQuantity < 0) return { error: `${p.model} 库存不足`, currentQuantity };
    resolved.push({ productId: p.id, model: p.model, quantity: item.quantity, currentQuantity, afterQuantity });
  }
  const reasonCode = input.reasonCode || defaultStockReason(input.type);
  const draft = await db.aiActionDraft.create({ data: { conversationId, actorId, type: input.type, reasonCode, payloadJson: JSON.stringify({ note: input.note || "AI 库存助手草案", items: resolved }), summary: resolved.map((i) => `${i.model} ${i.currentQuantity}→${i.afterQuantity}`).join("；"), expiresAt: new Date(Date.now() + 10 * 60000) } });
  return { draftId: draft.id, type: draft.type, reasonCode, status: draft.status, expiresAt: draft.expiresAt, items: resolved };
}

function stockActionName(type: "IN" | "OUT" | "ADJUST" | "COUNT") {
  return type === "IN" ? "入库" : type === "OUT" ? "出库" : type === "COUNT" ? "盘点" : "调整";
}

async function productChoices(message: string, fallbackDescription = "", lengthMm?: number, canReadPrices = false) {
  const currentDescription = extractProductDescription(message);
  const description = currentDescription.length >= 2 ? currentDescription : fallbackDescription;
  if (description.length < 2) return [];
  const dualTemperature = /(双温|二温)/.test(description);
  const tripleTemperature = /三温/.test(description);
  const coreDescription = description.replace(/(双温|二温|三温|单温|冷藏|冷冻|高温)/g, "");
  const searchTerms = [...new Set([description, coreDescription].filter((term) => term.length >= 2))];
  const products = await db.product.findMany({
    where: { status: { not: "ARCHIVED" } },
    orderBy: [{ series: { sortOrder: "asc" } }, { category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    include: { category: true, series: true, balances: true },
  });
  return products.filter((product) => {
    const searchable = `${product.series.name}${product.category.name}${product.category.description}${product.model}${product.specification}`.replace(/\s+/g, "");
    if (!searchTerms.some((term) => searchable.includes(term))) return false;
    if (dualTemperature && (!product.refrigeratedRange || !product.frozenRange || /三温/.test(searchable))) return false;
    if (tripleTemperature && !/三温/.test(searchable)) return false;
    if (lengthMm && product.lengthMm !== lengthMm) return false;
    return true;
  }).slice(0, 15).map((product) => ({
    id: product.id,
    model: product.model,
    sku: product.sku,
    series: product.series.name,
    category: product.category.name,
    specification: product.specification,
    dimensions: product.specification || [product.lengthMm, product.depthMm, product.heightMm].filter(Boolean).join("×"),
    lengthMm: product.lengthMm,
    depthMm: product.depthMm,
    heightMm: product.heightMm,
    refrigeratedRange: product.refrigeratedRange,
    frozenRange: product.frozenRange,
    highTemperatureRange: product.highTemperatureRange,
    quantity: product.balances.reduce((total, balance) => total + balance.quantity, 0),
    ...(canReadPrices ? { purchasePriceCents: product.purchasePriceCents, wholesalePriceCents: product.wholesalePriceCents, retailPriceCents: product.retailPriceCents } : {}),
  }));
}

async function similarModelProducts(query: string) {
  const products = await db.product.findMany({
    where: { status: { not: "ARCHIVED" } },
    include: { category: true, series: true, balances: true },
  });
  return rankSimilarModels(query, products).map((match) => ({
    ...match,
    quantity: match.product.balances.reduce((total, balance) => total + balance.quantity, 0),
  }));
}

function modelChoice(match: Awaited<ReturnType<typeof similarModelProducts>>[number], value: string) {
  return {
    model: match.product.model,
    label: match.product.model,
    specification: match.product.specification,
    category: match.product.category.name,
    quantity: match.quantity,
    value,
  };
}

async function exactModelMentionedIn(message: string) {
  const compact = message.toUpperCase().replace(/\s+/g, "");
  const products = await db.product.findMany({
    where: { status: { not: "ARCHIVED" } },
    select: { model: true },
  });
  return products
    .filter((product) => compact.includes(product.model.toUpperCase().replace(/\s+/g, "")))
    .sort((left, right) => right.model.length - left.model.length)[0]?.model;
}

function selectedChoiceIndex(message: string) {
  const compact = message.replace(/\s+/g, "");
  const match = compact.match(/第([一二三四五12345])(?:个|款|台)?/);
  if (!match) return -1;
  return ({ 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4 } as Record<string, number>)[match[1]] ?? -1;
}

async function directAdminInventoryQuery(message: string) {
  if (!/(还有多少|多少台|有几台|几台库存|库存多少|查.*库存|剩余多少)/.test(message.replace(/\s+/g, ""))) return null;
  const token = extractModelToken(message);
  if (!token) return null;
  const matches = await similarModelProducts(token);
  const exact = matches.filter((match) => match.exact);
  if (exact.length === 1) {
    const match = exact[0];
    return { message: `数据库型号：${match.product.model}\n类别：${match.product.category.name}\n规格：${match.product.specification || "未录入"}\n当前库存：${match.quantity} 台`, choices: [] };
  }
  if (!matches.length) return { message: `商品数据库中没有找到与“${token}”相近的型号。请检查后重新输入完整型号。`, choices: [] };
  const choices = matches.map((match) => modelChoice(match, `${match.product.model}还有多少台库存？`));
  const lines = choices.map((choice) => `- ${choice.model}｜${choice.specification || "尺寸未录入"}｜${choice.category}｜当前库存 ${choice.quantity} 台`);
  return { message: `数据库中没有完全一致的型号“${token}”，以下型号最相近，请选择：\n${lines.join("\n")}`, choices };
}

async function directAdminStockDraft(input: {
  message: string;
  recentUserMessages: string[];
  recentChoices: Array<{ model: string }>;
  conversationId: string;
  actorId: string;
}) {
  const current = parseAdminStockIntent(input.message);
  const currentModelToken = extractModelToken(input.message);
  const explicitModel = await exactModelMentionedIn(input.message);
  const choiceIndex = selectedChoiceIndex(input.message);
  const selectedModel = choiceIndex >= 0 ? input.recentChoices[choiceIndex]?.model : undefined;
  const recentContext = input.recentUserMessages.slice(-4).join("\n");
  const context = parseAdminStockIntent(recentContext);
  const currentDescription = extractProductDescription(input.message);
  const hasNewDescription = currentDescription.length >= 2;
  const startsNewSelection = Boolean(current.type && hasNewDescription);
  const isQuery = /(多少|哪些|记录|情况|查询|查一下|还有|剩余)/.test(input.message);
  if (isQuery) return null;

  const type = current.type ?? ((explicitModel || selectedModel || current.modelHint || currentModelToken || current.quantity !== undefined || current.lengthMm !== undefined || hasNewDescription) ? context.type : undefined);
  if (!type) return null;
  const contextualQuantity = startsNewSelection ? undefined : context.quantity;
  const inferredQuantity = current.quantity === undefined && contextualQuantity === undefined && (type === "IN" || type === "OUT");
  const quantity = current.quantity ?? contextualQuantity ?? (inferredQuantity ? 1 : undefined);
  let contextualModelHint: string | undefined;
  const priorUserMessages = input.recentUserMessages.slice(0, -1);
  for (let index = priorUserMessages.length - 1; index >= 0; index--) {
    const priorMessage = priorUserMessages[index];
    const prior = parseAdminStockIntent(priorMessage);
    const priorExplicitModel = await exactModelMentionedIn(priorMessage);
    if (priorExplicitModel) {
      contextualModelHint = priorExplicitModel;
      break;
    }
    const priorModelToken = extractModelToken(priorMessage);
    if (priorModelToken) {
      const priorMatches = await similarModelProducts(priorModelToken);
      const priorExact = priorMatches.filter((match) => match.exact);
      if (priorExact.length === 1) contextualModelHint = priorExact[0].product.model;
      break;
    }
    if (prior.modelHint) {
      contextualModelHint = prior.modelHint;
      break;
    }
    if (extractProductDescription(priorMessage).length >= 2) break;
  }
  let modelHint = explicitModel ?? selectedModel ?? current.modelHint ?? (!hasNewDescription ? contextualModelHint : undefined);
  const lengthMm = current.lengthMm ?? (startsNewSelection ? undefined : context.lengthMm);
  const action = stockActionName(type);

  if (!modelHint) {
    if (currentModelToken) {
      const similar = await similarModelProducts(currentModelToken);
      const exact = similar.filter((match) => match.exact);
      if (exact.length === 1) modelHint = exact[0].product.model;
      else if (similar.length) {
        const choices = similar.map((match) => modelChoice(match, `${match.product.model} ${action} ${quantity ?? 1} 台`));
        const lines = choices.map((choice) => `- ${choice.model}｜${choice.specification || "尺寸未录入"}｜${choice.category}｜当前库存 ${choice.quantity} 台`);
        return { message: `“${currentModelToken}”对应多个相似型号，请选择：\n${lines.join("\n")}`, choices };
      }
    }
  }

  if (!modelHint) {
    const fallbackDescription = [...input.recentUserMessages].reverse().map(extractProductDescription).find((description) => description.length >= 2) || "";
    const choices = await productChoices(input.message, fallbackDescription, lengthMm);
    if (choices.length) {
      if (choices.length === 1) modelHint = choices[0].model;
      else {
      const lines: string[] = [];
      let category = "";
      for (const choice of choices) {
        if (choice.category !== category) {
          category = choice.category;
          lines.push(`\n${category}`);
        }
        lines.push(`- ${choice.model}｜${choice.dimensions || "尺寸未录入"}｜当前库存 ${choice.quantity} 台`);
      }
        const remembered = quantity === undefined ? "" : `，已记住本次数量为 ${quantity} 台`;
        const length = lengthMm ? `，并按长度 ${lengthMm}mm 筛选` : "";
        return { message: `数据库中找到以下相关型号${remembered}${length}。请直接回复要操作的型号：\n${lines.join("\n")}` };
      }
    }
    if (!modelHint) return { message: `要给哪个型号${action}？${quantity === undefined ? "还需要几台。" : `我已记下数量是 ${quantity} 台。`}例如：AX-D110 ${action} ${quantity ?? 1} 台。` };
  }

  const matches = await db.product.findMany({
    where: { status: { not: "ARCHIVED" }, OR: [{ model: { equals: modelHint } }, { model: { contains: modelHint } }, { sku: { equals: modelHint } }] },
    take: 6,
    include: { category: true, balances: true },
  });
  const exact = matches.filter((product) => product.model.toLowerCase() === modelHint.toLowerCase());
  const candidates = exact.length ? exact : matches;
  if (!candidates.length) return { message: `没有找到型号“${modelHint}”。请检查型号是否写对，或者先问我“有哪些包含 ${modelHint} 的型号”。` };
  if (candidates.length > 1) {
    const choices = candidates.map((product) => ({
      model: product.model,
      label: product.model,
      specification: product.specification || "",
      category: product.category.name,
      quantity: product.balances.reduce((total, balance) => total + balance.quantity, 0),
      value: `${product.model} ${action} ${quantity ?? 1} 台`,
    }));
    return { message: `“${modelHint}”对应多个型号，请点击选择，也可以回复“第一个”或“第二个”。`, choices };
  }
  if (quantity === undefined) return { message: `${candidates[0].model} 要${action}多少台？例如回复“${action} 1 台”即可。` };
  if ((type === "IN" || type === "OUT") && quantity <= 0) return { message: `${action}数量需要大于 0，请告诉我具体台数。` };

  const draft = await prepareDraft({ type, items: [{ model: candidates[0].model, quantity }] }, input.conversationId, input.actorId);
  if (draft.error) return { message: draft.error, draft: null };
  const inference = inferredQuantity ? "你没有说明数量，我先按常见情况推断为 1 台；" : "";
  return { message: `${inference}已识别：${candidates[0].model} ${action} ${quantity} 台。请核对下方操作前后库存，确认无误后再点“确认生效”。`, draft };
}

async function directAdminReversalDraft(input: { message: string; conversationId: string; actorId: string }) {
  if (!/(撤回|撤销|冲销|退回).*(上一次|上一笔|刚才|刚刚|操作|库存)?/.test(input.message)) return null;
  if (/草案/.test(input.message)) return { message: "如果草案还没有确认，请直接点击草案上的“取消”；取消草案不会改变库存。" };

  const confirmedDrafts = await db.aiActionDraft.findMany({
    where: { actorId: input.actorId, status: "CONFIRMED", type: { not: "REVERSE" }, stockDocumentId: { not: null } },
    orderBy: { confirmedAt: "desc" },
    take: 10,
  });
  let original = null;
  for (const confirmed of confirmedDrafts) {
    if (!confirmed.stockDocumentId) continue;
    const document = await db.stockDocument.findUnique({
      where: { id: confirmed.stockDocumentId },
      include: { reversal: { select: { id: true } }, items: { include: { product: { include: { balances: true } } } } },
    });
    if (document && !document.reversal && document.type !== "REVERSAL") {
      original = document;
      break;
    }
  }
  if (!original) return { message: "没有找到当前账号最近可撤回的 AI 库存操作。已撤回的单据不会再次撤回。" };

  const items = original.items.map((item) => {
    const currentQuantity = item.product.balances.find((balance) => balance.warehouseId === original.warehouseId)?.quantity ?? 0;
    return { productId: item.productId, model: item.product.model, quantity: Math.abs(item.delta), currentQuantity, afterQuantity: currentQuantity - item.delta };
  });
  if (items.some((item) => item.afterQuantity < 0)) return { message: `单据 ${original.number} 当前无法撤回，因为撤回后会出现负库存。` };

  const draft = await db.aiActionDraft.create({
    data: {
      conversationId: input.conversationId,
      actorId: input.actorId,
      type: "REVERSE",
      reasonCode: "CORRECTION",
      payloadJson: JSON.stringify({ stockDocumentId: original.id, note: `AI 助手撤回 ${original.number}`, items }),
      summary: `撤回 ${original.number}：${items.map((item) => `${item.model} ${item.currentQuantity}→${item.afterQuantity}`).join("；")}`,
      expiresAt: new Date(Date.now() + 10 * 60000),
    },
  });
  return {
    message: `已找到当前账号最近一次已生效的 AI 库存单据 ${original.number}。下面是撤回后的库存，请核对后再确认。`,
    draft: { draftId: draft.id, type: draft.type, reasonCode: draft.reasonCode, status: draft.status, expiresAt: draft.expiresAt, items },
  };
}

async function directAdminDraftStatusCommand(input: { message: string; conversationId: string; actorId: string }) {
  const compact = input.message.replace(/\s+/g, "").replace(/[。！!？?]+$/g, "");
  const isConfirm = /^(确认|确认执行|执行|执行任务|执行这个任务|确认生效|生效|同意|可以执行|就这样执行)$/.test(compact);
  const isCancel = /^(取消|取消任务|取消草案|不要执行|不执行了)$/.test(compact);
  if (!isConfirm && !isCancel) return null;

  const draft = await db.aiActionDraft.findFirst({
    where: { conversationId: input.conversationId, actorId: input.actorId },
    orderBy: { createdAt: "desc" },
  });
  if (!draft) return { message: "当前对话没有库存草案，因此没有执行任何库存操作。" };

  if (draft.status === "PENDING" && draft.expiresAt <= new Date()) {
    await db.aiActionDraft.update({ where: { id: draft.id }, data: { status: "EXPIRED" } });
    return { message: "最近的库存草案已超过10分钟并过期，没有执行，库存未变化。请重新生成草案。" };
  }
  if (draft.status === "CANCELLED") return { message: "最近的库存草案已经取消，没有执行，库存未变化。需要操作时请重新生成草案。" };
  if (draft.status === "EXPIRED") return { message: "最近的库存草案已经过期，没有执行，库存未变化。请重新生成草案。" };
  if (draft.status === "CONFIRMED") {
    if (!draft.stockDocumentId) return { message: "该草案显示为已确认，但没有关联到库存单据。请到库存流水核对，未核对前不要视为已执行。" };
    const document = await db.stockDocument.findUnique({ where: { id: draft.stockDocumentId }, select: { number: true } });
    return document
      ? { message: `该草案已经执行并生成库存单据 ${document.number}，无需重复执行。` }
      : { message: "该草案显示为已确认，但对应库存单据不存在。请到库存流水核对。" };
  }
  if (draft.status === "CONFIRMING") return { message: "该草案正在提交，请稍后查看库存流水，不要重复操作。" };
  if (draft.status === "PENDING") {
    return isCancel
      ? { message: "该草案仍在有效期内。请点击草案卡片上的“取消”；聊天文字不会取消或修改库存。" }
      : { message: "该草案仍在有效期内。请点击草案卡片上的“确认生效”；仅发送“确认”不会执行库存操作。" };
  }
  return { message: `该草案当前状态为 ${draft.status}，系统没有执行新的库存操作。` };
}

const customerTools = [{ type: "function", function: { name: "search_public_products", description: "按顾客需求检索真实在售商品，只返回公开字段", parameters: { type: "object", properties: { query: { type: "string" }, maxLengthMm: { type: "integer" }, budgetYuan: { type: "number" }, useCase: { type: "string" } } } } }];
const adminTools = [
  { type: "function", function: { name: "search_inventory", description: "按自然语言条件查询真实商品、型号、规格、三档价格和准确库存。型号有错别字时也会返回相似型号。", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "summarize_inventory", description: "精确统计当前真实库存数量和三档库存价值。询问‘一共、全部、总库存、库存总价值’时 query 必须为空字符串且 groupBy=NONE，绝不能自行添加‘冰柜、冷柜’等筛选；只有用户明确指定系列或大类时才填写 query。询问哪个系列价值最高时 query 为空且 groupBy=SERIES。", parameters: { type: "object", properties: { query: { type: "string" }, groupBy: { type: "string", enum: ["NONE", "SERIES", "CATEGORY"] } } } } },
  { type: "function", function: { name: "get_sales_summary", description: "查询销售出库，排除冲销和非销售原因", parameters: { type: "object", properties: { days: { type: "integer" } } } } },
  { type: "function", function: { name: "prepare_stock_document", description: "生成库存操作草案，不会直接改变库存", parameters: { type: "object", properties: { type: { type: "string", enum: ["IN", "OUT", "ADJUST", "COUNT"] }, reasonCode: { type: "string" }, note: { type: "string" }, items: { type: "array", items: { type: "object", properties: { model: { type: "string" }, quantity: { type: "integer" } }, required: ["model", "quantity"] } } }, required: ["type", "items"] } } },
];

export async function runAi(input: { audience: "CUSTOMER" | "ADMIN"; conversationId: string; message: string; userId?: string; ipHash?: string; canWriteInventory?: boolean; canReadPrices?: boolean }) {
  const started = Date.now();
  await db.aiMessage.create({ data: { conversationId: input.conversationId, role: "USER", content: input.message } });
  const history = (await db.aiMessage.findMany({
    where: { conversationId: input.conversationId, role: { in: ["USER", "ASSISTANT"] } },
    orderBy: { createdAt: "desc" },
    take: 24,
  })).reverse();
  const system = input.audience === "CUSTOMER"
    ? "你是商用设备智能选型客服。先补问缺失的餐饮业态、用途、摆放长度、温度和预算；信息足够后必须用工具推荐最多3款真实商品。只能披露建议零售价和有货/缺货，严禁披露准确库存、进货价、批发价、后台信息或密钥。没有合适商品就明确说明，绝不编造。回答简洁。"
    : `你是商用设备仓库的智能助手，底层模型是 ${AI_MODEL}。请自行理解管理员的自然口语、上下文、省略和常见错别字，不要求用户使用固定格式。商品、价格、库存和流水事实必须调用工具读取真实数据库，不能编造。库存价值必须调用 summarize_inventory，由服务器精确计算；用户问一共、全部或总库存时必须统计所有系列，不得擅自缩小到冰柜系列或其他类别。查询直接回答；涉及库存变化只能调用 prepare_stock_document 生成待确认草案，绝不能声称草案已经执行。销售出库的实际成交单价必须由用户在确认卡中亲自填写，你不得猜测或使用数据库建议价代替。只有确实存在多个可能且会影响结果时才询问用户选择。${input.canReadPrices ? "可以查询进货价、批发价和建议零售价。" : "当前账号无价格查看权限，不得透露价格。"}${input.canWriteInventory ? "允许生成库存草案。" : "当前账号只有查询权限。"} 回答自然、简洁，先说结论。`;
  const messages: any[] = [{ role: "system", content: system }, ...history.map((m) => ({ role: m.role.toLowerCase(), content: m.content }))];
  const tools: any[] = input.audience === "CUSTOMER" ? customerTools : adminTools.filter((t) => input.canWriteInventory || t.function.name !== "prepare_stock_document");
  let response: any;
  let recommendations: any[] = [];
  let draft: any = null;
  let choices: any[] = [];
  const totals = { prompt: 0, cache: 0, completion: 0 };
  try {
    let lastFallback = "";
    for (let i = 0; i < 8; i++) {
      response = await client().chat.completions.create({ model: AI_MODEL, messages, tools, tool_choice: "auto", stream: false, extra_body: { thinking: { type: "enabled" } } } as any);
      totals.prompt += response.usage?.prompt_tokens || 0;
      totals.cache += response.usage?.prompt_cache_hit_tokens || 0;
      totals.completion += response.usage?.completion_tokens || 0;
      const message = response.choices[0]?.message;
      if (!message?.tool_calls?.length) break;
      messages.push(message);
      for (const call of message.tool_calls) {
        let result: any;
        try {
          const args = JSON.parse(call.function.arguments || "{}");
          if (call.function.name === "search_public_products") { result = await publicProductSearch(args); recommendations = result; }
          else if (call.function.name === "search_inventory") {
            result = await inventorySearch(args, Boolean(input.canReadPrices));
            const parsed = inventorySearchSchema.safeParse(args);
            const modelToken = parsed.success ? extractModelToken(parsed.data.query) : undefined;
            if (modelToken && Array.isArray(result) && result.length > 1) choices = result.slice(0, 5).map((product) => ({ model: product.model, label: product.model, specification: product.specification || product.dimensions || "", category: product.category || "", quantity: product.quantity, value: `我选择 ${product.model}` }));
          }
          else if (call.function.name === "summarize_inventory") {
            result = await inventorySummary(args, Boolean(input.canReadPrices));
            lastFallback = result.summaryText;
          }
          else if (call.function.name === "get_sales_summary") result = await salesSummary(args);
          else if (call.function.name === "prepare_stock_document" && input.userId) { result = await prepareDraft(args, input.conversationId, input.userId); if (result.draftId) draft = result; }
          else result = { error: "工具不可用" };
        } catch (error) {
          result = { error: "工具参数不完整或格式不正确", details: error instanceof z.ZodError ? error.issues : undefined };
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    let text = response?.choices[0]?.message?.content || "";
    if (!text) {
      const finalResponse = await client().chat.completions.create({ model: AI_MODEL, messages: [...messages, { role: "system", content: "停止调用工具，请根据已经返回的真实数据直接给出最终答案。" }], tools, tool_choice: "none", stream: false, extra_body: { thinking: { type: "enabled" } } } as any);
      totals.prompt += finalResponse.usage?.prompt_tokens || 0;
      totals.cache += (finalResponse.usage as any)?.prompt_cache_hit_tokens || 0;
      totals.completion += finalResponse.usage?.completion_tokens || 0;
      text = finalResponse.choices[0]?.message?.content || lastFallback;
    }
    if (!text) text = "没有得到完整结果，请再试一次。";
    await db.$transaction([
      db.aiMessage.create({ data: { conversationId: input.conversationId, role: "ASSISTANT", content: text, toolPayload: choices.length ? JSON.stringify({ choices }) : null } }),
      db.aiConversation.update({ where: { id: input.conversationId }, data: { messageCount: { increment: 2 }, lastActiveAt: new Date() } }),
    ]);
    const inputMicrosPerM = Number(process.env.AI_INPUT_YUAN_PER_MILLION || 1) * 1000000;
    const outputMicrosPerM = Number(process.env.AI_OUTPUT_YUAN_PER_MILLION || 2) * 1000000;
    const cost = Math.ceil((totals.prompt * inputMicrosPerM + totals.completion * outputMicrosPerM) / 1000000);
    await db.aiUsageLog.create({ data: { audience: input.audience, userId: input.userId, ipHash: input.ipHash, model: AI_MODEL, promptTokens: totals.prompt, cacheHitTokens: totals.cache, completionTokens: totals.completion, estimatedCostMicros: cost, latencyMs: Date.now() - started } });
    return { conversationId: input.conversationId, message: text, recommendations, draft, choices };
  } catch (error) {
    await db.aiUsageLog.create({ data: { audience: input.audience, userId: input.userId, ipHash: input.ipHash, model: AI_MODEL, status: "ERROR", latencyMs: Date.now() - started } });
    throw error;
  }
}

export function newCustomerToken() { return randomBytes(24).toString("base64url"); }
