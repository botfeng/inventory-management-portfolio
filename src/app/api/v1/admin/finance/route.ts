import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { getFinanceOverview } from "@/lib/finance";
import { PERMISSIONS } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.FINANCE_READ);
    const period = z.enum(["today", "week", "month", "all"]).catch("month").parse(request.nextUrl.searchParams.get("period"));
    return NextResponse.json(await getFinanceOverview(period));
  } catch (error) {
    return apiError(error);
  }
}
