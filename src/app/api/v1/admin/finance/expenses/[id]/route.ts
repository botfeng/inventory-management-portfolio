import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { deleteFinancialExpense } from "@/lib/finance";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.FINANCE_WRITE);
    const { id } = await context.params;
    const expense = await deleteFinancialExpense(id, user, requestContext(request));
    return NextResponse.json({ expense });
  } catch (error) {
    return apiError(error);
  }
}
