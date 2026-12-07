import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { AI_MODEL, AI_MONTHLY_BUDGET_CENTS, adminAiEnabled } from "@/lib/ai/config";
import { PERMISSIONS } from "@/lib/permissions";
import { apiError } from "@/lib/api";

export async function GET() { try { await requirePermission(PERMISSIONS.INVENTORY_READ); const now = new Date(); const usage = await db.aiUsageLog.aggregate({ where: { createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) } }, _sum: { estimatedCostMicros: true, promptTokens: true, completionTokens: true }, _count: true }); const usedCents = (usage._sum.estimatedCostMicros || 0) / 10000; return NextResponse.json({ enabled: adminAiEnabled(), model: AI_MODEL, budgetCents: AI_MONTHLY_BUDGET_CENTS, usedCents, calls: usage._count, promptTokens: usage._sum.promptTokens || 0, completionTokens: usage._sum.completionTokens || 0, warningLevel: usedCents >= 4500 ? 45 : usedCents >= 3500 ? 35 : 0 }); } catch (error) { return apiError(error); } }
