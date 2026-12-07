import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { postStockDocument, reverseStockDocument } from "@/lib/inventory";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";
import { z } from "zod";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.INVENTORY_WRITE);
    const confirmation = z.object({
      prices: z.array(z.object({ productId: z.string().min(1), actualUnitPriceCents: z.coerce.number().int().positive() })).max(500).default([]),
    }).parse(await request.json());
    const draft = await db.aiActionDraft.findFirst({ where: { id, actorId: user.id } });
    if (!draft || draft.status !== "PENDING") throw new Error("草案不存在或已经处理");
    if (draft.expiresAt <= new Date()) { await db.aiActionDraft.update({ where: { id }, data: { status: "EXPIRED" } }); throw new Error("草案已过期，请重新生成"); }
    const locked = await db.aiActionDraft.updateMany({ where: { id, status: "PENDING" }, data: { status: "CONFIRMING" } });
    if (locked.count !== 1) throw new Error("草案正在处理，请勿重复确认");
    const payload = JSON.parse(draft.payloadJson) as { stockDocumentId?: string; note?: string; items: Array<{ productId: string; quantity: number }> };
    const isSale = draft.type === "OUT" && draft.reasonCode === "SALE";
    const priceByProduct = new Map(confirmation.prices.map((price) => [price.productId, price.actualUnitPriceCents]));
    if (isSale && payload.items.some((item) => !priceByProduct.has(item.productId))) throw new Error("请为销售草案中的每个型号填写实际成交单价");
    try {
      const document = draft.type === "REVERSE"
        ? await reverseStockDocument(payload.stockDocumentId || "", user, { ...requestContext(request), note: payload.note })
        : await postStockDocument({ type: draft.type as "IN" | "OUT" | "ADJUST" | "COUNT", reasonCode: draft.reasonCode, note: payload.note, items: payload.items.map((i) => ({ productId: i.productId, quantity: i.quantity, ...(isSale ? { actualUnitPriceCents: priceByProduct.get(i.productId) } : {}) })) }, user, requestContext(request));
      const message = draft.type === "REVERSE"
        ? `撤回操作已经由当前账号确认并生效，冲销单号：${document?.number}。`
        : `库存操作已经由当前账号确认并生效，单号：${document?.number}。`;
      await db.$transaction([
        db.aiActionDraft.update({ where: { id }, data: { status: "CONFIRMED", confirmedAt: new Date(), stockDocumentId: document?.id } }),
        db.aiMessage.create({ data: { conversationId: draft.conversationId, role: "ASSISTANT", content: message } }),
        db.aiConversation.update({ where: { id: draft.conversationId }, data: { messageCount: { increment: 1 }, lastActiveAt: new Date() } }),
      ]);
      return NextResponse.json({ document, message });
    } catch (error) { await db.aiActionDraft.update({ where: { id }, data: { status: "PENDING" } }); throw error; }
  } catch (error) { return apiError(error); }
}
