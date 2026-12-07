import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { createFinancialExpense } from "@/lib/finance";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";
import { financialExpenseSchema } from "@/lib/schemas";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.FINANCE_WRITE);
    const input = financialExpenseSchema.parse(await request.json());
    const expense = await createFinancialExpense(input, user, requestContext(request));
    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
