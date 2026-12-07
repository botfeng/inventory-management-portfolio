import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createSeries } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { seriesSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CATALOG_READ);
    const series = await db.catalogSeries.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        subseries: {
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          include: { _count: { select: { categories: true, products: true } } },
        },
        categories: {
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          include: {
            images: { orderBy: { sortOrder: "asc" } },
            _count: { select: { products: true } },
          },
        },
        _count: { select: { products: true } },
      },
    });
    return NextResponse.json({ series });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const input = seriesSchema.parse(await request.json());
    const series = await createSeries(input, {
      actorId: user.id,
      ...requestContext(request),
    });
    return NextResponse.json({ series }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
