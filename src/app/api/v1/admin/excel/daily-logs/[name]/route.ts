import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { readDailyExcelFile } from "@/lib/daily-excel";
import { PERMISSIONS } from "@/lib/permissions";

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  try {
    await requirePermission(PERMISSIONS.EXCEL_EXPORT);
    await requirePermission(PERMISSIONS.PRICE_READ);
    await requirePermission(PERMISSIONS.INVENTORY_READ);
    const { name } = await context.params;
    const buffer = await readDailyExcelFile(name);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`演示每日库存日志_${name.replace(/^portfolio-daily-inventory-/, "")}`)}`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
