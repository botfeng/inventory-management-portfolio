import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { getDashboardData } from "@/lib/catalog";
import { PERMISSIONS } from "@/lib/permissions";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_READ);
    return NextResponse.json(await getDashboardData());
  } catch (error) {
    return apiError(error);
  }
}
