import "server-only";

import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { createSessionToken, hashToken } from "@/lib/security";
import type { PermissionKey } from "@/lib/permissions";

export const SESSION_COOKIE = "portfolio_session";
const SESSION_HOURS = 8;

export type AuthUser = {
  id: string;
  username: string;
  displayName: string;
  mustChangePassword: boolean;
  roles: Array<{ key: string; name: string }>;
  permissions: string[];
};

export async function createSession(
  userId: string,
  context: { ip?: string; userAgent?: string } = {},
): Promise<void> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      ip: context.ip,
      userAgent: context.userAgent,
    },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.SESSION_COOKIE_SECURE === "true",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.active) {
    if (session) await db.session.delete({ where: { id: session.id } });
    return null;
  }

  const permissionSet = new Set<string>();
  const roles = session.user.roles.map(({ role }) => {
    role.permissions.forEach(({ permission }) => permissionSet.add(permission.key));
    return { key: role.key, name: role.name };
  });
  return {
    id: session.user.id,
    username: session.user.username,
    displayName: session.user.displayName,
    mustChangePassword: session.user.mustChangePassword,
    roles,
    permissions: [...permissionSet],
  };
}

export function hasPermission(user: AuthUser, permission: PermissionKey): boolean {
  return user.permissions.includes(permission);
}

export async function requirePermission(permission: PermissionKey): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthenticationError();
  if (!hasPermission(user, permission)) throw new AuthorizationError();
  return user;
}

export class AuthenticationError extends Error {
  status = 401;
  constructor() {
    super("请先登录管理后台");
  }
}

export class AuthorizationError extends Error {
  status = 403;
  constructor() {
    super("当前账号没有执行此操作的权限");
  }
}
