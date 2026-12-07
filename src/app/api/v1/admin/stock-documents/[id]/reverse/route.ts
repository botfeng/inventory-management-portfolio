import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { reverseStockDocument } from "@/lib/inventory";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.INVENTORY_WRITE);
    const { id } = await context.params;
    const body = z.object({ note: z.string().trim().max(500).optional() }).parse(await request.json());
    const document = await reverseStockDocument(id, user, { ...requestContext(request), note: body.note });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
