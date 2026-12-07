import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiError } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/security";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

const schema = z.object({ currentPassword: z.string().min(8), newPassword: z.string().min(8).max(128) });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const current = await getCurrentUser();
    if (!current) return NextResponse.json({ error: "未登录" }, { status: 401 });
    const input = schema.parse(await request.json());
    const user = await db.user.findUnique({ where: { id: current.id } });
    if (!user || !verifyPassword(input.currentPassword, user.passwordHash)) throw new Error("当前密码不正确");
    if (input.currentPassword === input.newPassword) throw new Error("新密码不能与当前密码相同");
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(input.newPassword), mustChangePassword: false },
    });
    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "PASSWORD_CHANGE",
        entityType: "User",
        entityId: user.id,
        ...requestContext(request),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
