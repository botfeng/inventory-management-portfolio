import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { customerAiEnabled } from "@/lib/ai/config";
import { hashIdentifier } from "@/lib/ai/service";
import { db } from "@/lib/db";
import { leadSchema } from "@/lib/schemas";

export async function POST(request: NextRequest) {
  try {
    if (!customerAiEnabled()) return NextResponse.json({ error: "智能客服尚未开放" }, { status: 503 });
    const input = leadSchema.parse(await request.json());
    const token = request.cookies.get("portfolio_ai_session")?.value;
    const conversation = input.conversationId && token ? await db.aiConversation.findFirst({ where: { id: input.conversationId, sessionHash: hashIdentifier(token), audience: "CUSTOMER" } }) : null;
    const lead = await db.salesLead.create({ data: { conversationId: conversation?.id, name: input.name, contactType: input.contactType, contact: input.contact, storeType: input.storeType, requirementSummary: input.requirementSummary, consentAt: new Date() } });
    return NextResponse.json({ id: lead.id }, { status: 201 });
  } catch (error) { return apiError(error); }
}
