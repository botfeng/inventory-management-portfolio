import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createCategory } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { categorySchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.CATALOG_READ);
    const categories = await db.productCategory.findMany({
      where: request.nextUrl.searchParams.get("seriesId")
        ? { seriesId: request.nextUrl.searchParams.get("seriesId")! }
        : undefined,
      orderBy: [{ series: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      include: {
        series: true,
        subseries: true,
        images: { orderBy: { sortOrder: "asc" } },
        _count: { select: { products: true } },
      },
    });
    return NextResponse.json({ categories });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const input = categorySchema.parse(await request.json());
    const category = await createCategory(input, { actorId: user.id, ...requestContext(request) });
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
