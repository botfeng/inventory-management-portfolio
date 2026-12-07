import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { removeSubseries, updateSubseries } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";
import { subseriesSchema } from "@/lib/schemas";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    const subseries = await updateSubseries(
      id,
      subseriesSchema.parse(await request.json()),
      { actorId: user.id, ...requestContext(request) },
    );
    return NextResponse.json({ subseries });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    return NextResponse.json(
      await removeSubseries(id, {
        actorId: user.id,
        ...requestContext(request),
      }),
    );
  } catch (error) {
    return apiError(error);
  }
}
