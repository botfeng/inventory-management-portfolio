import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin } from "@/lib/request-context";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request); const user = await requirePermission(PERMISSIONS.INVENTORY_WRITE); const { id } = await context.params;
    const draft = await db.aiActionDraft.findFirst({ where: { id, actorId: user.id, status: "PENDING" } });
    if (!draft) throw new Error("草案不存在或已经处理");
    const result = await db.aiActionDraft.updateMany({ where: { id, actorId: user.id, status: "PENDING" }, data: { status: "CANCELLED" } });
    if (!result.count) throw new Error("草案不存在或已经处理");
    const message = "草案已取消，没有改变库存。";
    await db.$transaction([
      db.aiMessage.create({ data: { conversationId: draft.conversationId, role: "ASSISTANT", content: message } }),
      db.aiConversation.update({ where: { id: draft.conversationId }, data: { messageCount: { increment: 1 }, lastActiveAt: new Date() } }),
    ]);
    return NextResponse.json({ cancelled: true, message });
  } catch (error) { return apiError(error); }
}
