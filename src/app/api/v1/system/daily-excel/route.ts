import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { generateDailyExcel, getDailyExcelConfig } from "@/lib/daily-excel";
import { db } from "@/lib/db";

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
    const config = await getDailyExcelConfig();
    if (!config.enabled) return NextResponse.json({ ok: true, skipped: true });
    const file = await generateDailyExcel(config);
    await db.auditLog.create({
      data: {
        action: "SYSTEM_DAILY_EXCEL_GENERATE",
        entityType: "DailyExcelLog",
        entityId: file.name,
        afterJson: JSON.stringify(file),
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "scheduler",
      },
    });
    return NextResponse.json({ ok: true, file });
  } catch (error) {
    return apiError(error);
  }
}
