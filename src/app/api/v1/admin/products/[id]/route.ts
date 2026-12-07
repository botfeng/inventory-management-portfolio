import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { removeProduct, updateProduct } from "@/lib/admin-data";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { productSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(PERMISSIONS.CATALOG_READ);
    await requirePermission(PERMISSIONS.PRICE_READ);
    const { id } = await context.params;
    const product = await db.product.findUnique({
      where: { id },
      include: {
        series: true,
        subseries: true,
        category: { include: { images: { orderBy: { sortOrder: "asc" } } } },
        balances: { include: { warehouse: true } },
        priceHistory: { orderBy: { createdAt: "desc" }, take: 30, include: { changedBy: true } },
      },
    });
    if (!product) return NextResponse.json({ error: "商品不存在" }, { status: 404 });
    return NextResponse.json({ product });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    await requirePermission(PERMISSIONS.PRICE_WRITE);
    const { id } = await context.params;
    const input = productSchema.parse(await request.json());
    const product = await updateProduct(id, input, { actorId: user.id, ...requestContext(request) });
    return NextResponse.json({ product });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const { id } = await context.params;
    return NextResponse.json(await removeProduct(id, { actorId: user.id, ...requestContext(request) }));
  } catch (error) {
    return apiError(error);
  }
}
