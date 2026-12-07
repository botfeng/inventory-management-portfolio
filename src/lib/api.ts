import { NextResponse } from "next/server";
import { AuthenticationError, AuthorizationError } from "@/lib/auth";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";

export function apiError(error: unknown) {
  if (error instanceof AuthenticationError || error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "提交内容不完整或格式不正确", details: error.issues },
      { status: 400 },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json({ error: "型号、货号、名称或编码与现有数据重复" }, { status: 409 });
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "要操作的数据不存在" }, { status: 404 });
    }
  }
  const message = error instanceof Error ? error.message : "服务器处理失败";
  const status = /登录失败次数过多|请稍后再试/.test(message)
    ? 429
    : /账号或密码不正确|当前密码不正确/.test(message)
      ? 401
      : /不存在|找不到/.test(message)
        ? 404
        : /不足|不能|重复|校验|必须|不匹配|仅支持|请选择|格式错误|失败/.test(message)
          ? 400
          : 500;
  const safeMessage = status === 500 && process.env.NODE_ENV === "production" ? "服务器处理失败" : message;
  return NextResponse.json({ error: safeMessage }, { status });
}
