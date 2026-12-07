import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { db } from "@/lib/db";
import { exportInventoryWorkbook } from "@/lib/excel";

export const runtime = "nodejs";

function tokenMatches(value: string, expected: string) {
  const actualBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export async function GET(request: NextRequest) {
  try {
    const expected = process.env.BACKUP_JOB_TOKEN;
    if (!expected) return NextResponse.json({ error: "备份任务未配置" }, { status: 503 });
    const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
    if (!tokenMatches(provided, expected)) return NextResponse.json({ error: "备份任务认证失败" }, { status: 401 });
    const buffer = await exportInventoryWorkbook({ includeInventory: true });
    await db.auditLog.create({
      data: {
        action: "SYSTEM_EXCEL_BACKUP",
        entityType: "BackupJob",
        afterJson: JSON.stringify({ bytes: buffer.length }),
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local",
      },
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": "attachment; filename=portfolio-weekly-backup.xlsx",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
