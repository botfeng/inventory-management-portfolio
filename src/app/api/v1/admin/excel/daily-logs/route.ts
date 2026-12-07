import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import {
  dailyExcelConfigSchema,
  generateDailyExcel,
  getDailyExcelConfig,
  listDailyExcelFiles,
  saveDailyExcelConfig,
} from "@/lib/daily-excel";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

async function requireExcelPermissions() {
  const user = await requirePermission(PERMISSIONS.EXCEL_EXPORT);
  await requirePermission(PERMISSIONS.PRICE_READ);
  await requirePermission(PERMISSIONS.INVENTORY_READ);
  return user;
}

export async function GET() {
  try {
    await requireExcelPermissions();
    const [config, files] = await Promise.all([getDailyExcelConfig(), listDailyExcelFiles()]);
    return NextResponse.json({ config, files });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireExcelPermissions();
    const config = await saveDailyExcelConfig(dailyExcelConfigSchema.parse(await request.json()));
    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "DAILY_EXCEL_SETTINGS_UPDATE",
        entityType: "SystemSetting",
        entityId: "daily_excel_config",
        afterJson: JSON.stringify(config),
        ...requestContext(request),
      },
    });
    return NextResponse.json({ config, files: await listDailyExcelFiles() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireExcelPermissions();
    const config = await saveDailyExcelConfig(dailyExcelConfigSchema.parse(await request.json()));
    const file = await generateDailyExcel(config);
    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "DAILY_EXCEL_GENERATE",
        entityType: "DailyExcelLog",
        entityId: file.name,
        afterJson: JSON.stringify(file),
        ...requestContext(request),
      },
    });
    return NextResponse.json({ file, files: await listDailyExcelFiles() }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
