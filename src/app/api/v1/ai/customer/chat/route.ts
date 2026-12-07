import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { customerAiEnabled } from "@/lib/ai/config";
import { getConversation, guardRate, hashIdentifier, newCustomerToken, runAi } from "@/lib/ai/service";
import { customerAiChatSchema } from "@/lib/schemas";
import { requestContext } from "@/lib/request-context";
import { db } from "@/lib/db";

export const maxDuration = 45;
export async function POST(request: NextRequest) {
  try {
    if (!customerAiEnabled()) return NextResponse.json({ error: "智能客服尚未开放" }, { status: 503 });
    const input = customerAiChatSchema.parse(await request.json());
    const token = request.cookies.get("portfolio_ai_session")?.value || newCustomerToken();
    await db.aiConversation.deleteMany({ where: { audience: "CUSTOMER", expiresAt: { lt: new Date() } } });
    const sessionHash = hashIdentifier(token);
    const ipHash = hashIdentifier(requestContext(request).ip || "unknown");
    const conversation = await getConversation({ id: input.conversationId, audience: "CUSTOMER", sessionHash });
    await guardRate({ audience: "CUSTOMER", ipHash, conversationId: conversation.id });
    const result = await runAi({ audience: "CUSTOMER", conversationId: conversation.id, message: input.message, ipHash });
    const response = NextResponse.json(result);
    response.cookies.set("portfolio_ai_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.SESSION_COOKIE_SECURE === "true", maxAge: 90 * 86400, path: "/" });
    return response;
  } catch (error) { return apiError(error); }
}
