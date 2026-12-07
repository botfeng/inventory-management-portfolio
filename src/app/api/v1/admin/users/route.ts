import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createAdminUser } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { userSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.USER_MANAGE);
    const users = await db.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        username: true,
        displayName: true,
        active: true,
        mustChangePassword: true,
        lockedUntil: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { include: { role: true } },
      },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.USER_MANAGE);
    const input = userSchema.parse(await request.json());
    const created = await createAdminUser(input, { actorId: user.id, ...requestContext(request) });
    return NextResponse.json({ user: created }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
