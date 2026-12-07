import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { updateAdminUser } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

const schema = z.object({
  displayName: z.string().trim().min(2).max(50).optional(),
  active: z.boolean().optional(),
  roleIds: z.array(z.string()).min(1).optional(),
  password: z.string().min(8).max(128).optional(),
});

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.USER_MANAGE);
    const { id } = await context.params;
    const updated = await updateAdminUser(id, schema.parse(await request.json()), {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ user: updated });
  } catch (error) {
    return apiError(error);
  }
}
