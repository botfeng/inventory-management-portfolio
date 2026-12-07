import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createRole } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { roleSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.ROLE_MANAGE);
    const [roles, permissions] = await Promise.all([
      db.role.findMany({
        orderBy: [{ system: "desc" }, { name: "asc" }],
        include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
      }),
      db.permission.findMany({ orderBy: { key: "asc" } }),
    ]);
    return NextResponse.json({ roles, permissions });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.ROLE_MANAGE);
    const role = await createRole(roleSchema.parse(await request.json()), {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
