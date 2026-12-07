import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { updateRole } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { roleSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.ROLE_MANAGE);
    const { id } = await context.params;
    const role = await updateRole(id, roleSchema.parse(await request.json()), {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ role });
  } catch (error) {
    return apiError(error);
  }
}
