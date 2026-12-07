import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError } from "@/lib/api";
import { createSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/security";
import { loginSchema } from "@/lib/schemas";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = loginSchema.parse(await request.json());
    const context = requestContext(request);
    const user = await db.user.findUnique({ where: { username: input.username } });
    if (!user || !user.active) throw new Error("账号或密码不正确");
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new Error("登录失败次数过多，请稍后再试");
    }
    if (!verifyPassword(input.password, user.passwordHash)) {
      const failures = user.failedLoginAttempts + 1;
      await db.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: failures >= MAX_FAILURES ? 0 : failures,
          lockedUntil:
            failures >= MAX_FAILURES
              ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
              : null,
        },
      });
      await db.auditLog.create({
        data: {
          actorId: user.id,
          action: "LOGIN_FAILED",
          entityType: "Session",
          note: failures >= MAX_FAILURES ? "账号已临时锁定" : undefined,
          ...context,
        },
      });
      throw new Error("账号或密码不正确");
    }
    await db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await createSession(user.id, context);
    await db.auditLog.create({
      data: { actorId: user.id, action: "LOGIN_SUCCESS", entityType: "Session", ...context },
    });
    return NextResponse.json({ ok: true, mustChangePassword: user.mustChangePassword });
  } catch (error) {
    return apiError(error);
  }
}
