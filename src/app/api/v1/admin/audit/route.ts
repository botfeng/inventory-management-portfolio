import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.AUDIT_READ);
    const params = request.nextUrl.searchParams;
    const query = params.get("q")?.trim();
    const action = params.get("action")?.trim();
    const logs = await db.auditLog.findMany({
      take: 300,
      where: {
        ...(action ? { action } : {}),
        ...(query
          ? {
              OR: [
                { action: { contains: query } },
                { entityType: { contains: query } },
                { note: { contains: query } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { username: true, displayName: true } } },
    });
    return NextResponse.json({ logs });
  } catch (error) {
    return apiError(error);
  }
}
