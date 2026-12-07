import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { removeSeries, updateSeries } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { seriesSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    const series = await updateSeries(id, seriesSchema.parse(await request.json()), {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ series });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    return NextResponse.json(await removeSeries(id, { actorId: user.id, ...requestContext(request) }));
  } catch (error) {
    return apiError(error);
  }
}
