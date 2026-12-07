import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createProduct } from "@/lib/admin-data";
import { hasPermission, requirePermission } from "@/lib/auth";
import { listAdminProducts } from "@/lib/catalog";
import { PERMISSIONS } from "@/lib/permissions";
import { productSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission(PERMISSIONS.CATALOG_READ);
    const products = await listAdminProducts({
      query: request.nextUrl.searchParams.get("q") || undefined,
      seriesId: request.nextUrl.searchParams.get("seriesId") || undefined,
    });
    const canSeePrices = hasPermission(user, PERMISSIONS.PRICE_READ);
    const canSeeStock = hasPermission(user, PERMISSIONS.INVENTORY_READ);
    return NextResponse.json({
      products: products.map((product) => {
        const safe = { ...product } as Record<string, unknown>;
        if (!canSeePrices) {
          delete safe.purchasePriceCents;
          delete safe.wholesalePriceCents;
          delete safe.retailPriceCents;
          delete safe.priceHistory;
        }
        if (!canSeeStock) {
          delete safe.quantity;
          delete safe.balances;
        }
        return safe;
      }),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.CATALOG_WRITE);
    if (!(await requirePermission(PERMISSIONS.PRICE_WRITE))) throw new Error("无价格管理权限");
    const input = productSchema.parse(await request.json());
    const product = await createProduct(input, { actorId: user.id, ...requestContext(request) });
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
