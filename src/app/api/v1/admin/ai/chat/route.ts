import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { adminAiEnabled } from "@/lib/ai/config";
import { getConversation, guardRate, runAi } from "@/lib/ai/service";
import { hasPermission, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { adminAiChatSchema } from "@/lib/schemas";
import { assertSameOrigin } from "@/lib/request-context";

export const maxDuration = 45;

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.INVENTORY_READ);
    const conversation = await db.aiConversation.findFirst({
      where: { audience: "ADMIN", userId: user.id },
      orderBy: { lastActiveAt: "desc" },
      include: {
        messages: { orderBy: { createdAt: "asc" }, take: 60 },
        drafts: { where: { status: "PENDING", expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: 3 },
      },
    });
    if (!conversation) return NextResponse.json({ conversationId: null, messages: [], drafts: [] });
    const drafts = conversation.drafts.map((draft) => {
      const payload = JSON.parse(draft.payloadJson) as { items?: Array<{ model: string; quantity: number; currentQuantity: number; afterQuantity: number }> };
      return { draftId: draft.id, type: draft.type, reasonCode: draft.reasonCode, status: draft.status, expiresAt: draft.expiresAt, items: payload.items || [] };
    });
    return NextResponse.json({
      conversationId: conversation.id,
      messages: conversation.messages.map((message) => {
        let choices: unknown[] = [];
        if (message.toolPayload) {
          try { choices = (JSON.parse(message.toolPayload) as { choices?: unknown[] }).choices || []; } catch { choices = []; }
        }
        return { role: message.role.toLowerCase(), text: message.content, choices };
      }),
      drafts,
    });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.INVENTORY_READ);
    if (!adminAiEnabled()) return NextResponse.json({ error: "管理员智能助手尚未配置" }, { status: 503 });
    const input = adminAiChatSchema.parse(await request.json());
    const conversation = await getConversation({ id: input.conversationId, audience: "ADMIN", userId: user.id });
    await guardRate({ audience: "ADMIN", userId: user.id, conversationId: conversation.id });
    return NextResponse.json(await runAi({
      audience: "ADMIN",
      conversationId: conversation.id,
      message: input.message,
      userId: user.id,
      canWriteInventory: hasPermission(user, PERMISSIONS.INVENTORY_WRITE),
      canReadPrices: hasPermission(user, PERMISSIONS.PRICE_READ),
    }));
  } catch (error) { return apiError(error); }
}
