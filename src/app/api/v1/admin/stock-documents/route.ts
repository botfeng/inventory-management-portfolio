import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { hasPermission, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { postStockDocument } from "@/lib/inventory";
import { PERMISSIONS } from "@/lib/permissions";
import { stockDocumentSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export async function GET() {
  try {
    const user = await requirePermission(PERMISSIONS.INVENTORY_READ);
    const canReadFinance = hasPermission(user, PERMISSIONS.FINANCE_READ);
    const documents = await db.stockDocument.findMany({
      take: 200,
      orderBy: { postedAt: "desc" },
      include: {
        warehouse: true,
        createdBy: { select: { id: true, displayName: true } },
        items: {
          select: {
            id: true,
            requestedQuantity: true,
            delta: true,
            beforeQuantity: true,
            afterQuantity: true,
            ...(canReadFinance ? { actualUnitPriceCents: true, purchaseUnitPriceCents: true } : {}),
            product: { select: { id: true, model: true, sku: true } },
          },
        },
        reversal: { select: { id: true, number: true } },
      },
    });
    return NextResponse.json({ documents });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.INVENTORY_WRITE);
    const input = stockDocumentSchema.parse(await request.json());
    const document = await postStockDocument(input, user, requestContext(request));
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
