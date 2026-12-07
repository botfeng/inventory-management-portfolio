import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { exportInventoryWorkbook } from "@/lib/excel";
import { PERMISSIONS } from "@/lib/permissions";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.EXCEL_EXPORT);
    await requirePermission(PERMISSIONS.PRICE_READ);
    await requirePermission(PERMISSIONS.INVENTORY_READ);
    const params = new URL(request.url).searchParams;
    const buffer = await exportInventoryWorkbook({
      includePurchasePrice: params.get("purchase") !== "0",
      includeWholesalePrice: params.get("wholesale") !== "0",
      includeRetailPrice: params.get("retail") !== "0",
      includeInventory: params.get("inventory") === "1",
    });
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`演示产品价格表_${date}.xlsx`)}`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
