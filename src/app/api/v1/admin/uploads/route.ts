import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin } from "@/lib/request-context";
import { saveUploadedImage } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requirePermission(PERMISSIONS.CATALOG_WRITE);
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("请选择图片文件");
    return NextResponse.json(await saveUploadedImage(file, "category"), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
