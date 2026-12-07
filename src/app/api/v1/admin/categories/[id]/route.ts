import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { removeCategory, updateCategory } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { categorySchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    const category = await updateCategory(id, categorySchema.parse(await request.json()), {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ category });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    return NextResponse.json(await removeCategory(id, { actorId: user.id, ...requestContext(request) }));
  } catch (error) {
    return apiError(error);
  }
}
