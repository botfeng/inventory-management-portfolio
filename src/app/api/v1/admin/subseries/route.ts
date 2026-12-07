import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createSubseries } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";
import { subseriesSchema } from "@/lib/schemas";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const input = subseriesSchema.parse(await request.json());
    const subseries = await createSubseries(input, { actorId: user.id, ...requestContext(request) });
    return NextResponse.json({ subseries }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
