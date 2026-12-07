import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { importInventoryWorkbook } from "@/lib/excel";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requirePermission(PERMISSIONS.EXCEL_IMPORT);
    await requirePermission(PERMISSIONS.CATALOG_WRITE);
    await requirePermission(PERMISSIONS.PRICE_WRITE);
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("请选择 Excel 文件");
    if (!/\.xlsx$/i.test(file.name)) throw new Error("仅支持 .xlsx 文件");
    if (file.size > 80 * 1024 * 1024) throw new Error("Excel 文件不能超过 80MB");
    const replaceImages = formData.get("replaceImages") === "true";
    const result = await importInventoryWorkbook(Buffer.from(await file.arrayBuffer()), user, {
      ...requestContext(request),
      replaceImages,
    });
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
