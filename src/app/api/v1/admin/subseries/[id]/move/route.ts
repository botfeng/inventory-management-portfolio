import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { moveSubseries } from "@/lib/catalog-move";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";
import { subseriesMoveSchema } from "@/lib/schemas";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    return NextResponse.json(
      await moveSubseries(id, subseriesMoveSchema.parse(await request.json()), {
        actorId: user.id,
        ...requestContext(request),
      }),
    );
  } catch (error) {
    return apiError(error);
  }
}
