import type { Metadata } from "next";
import { UserRoleManager } from "@/components/admin/user-role-manager";

export const metadata: Metadata = { title: "账号与角色" };
export default function UsersPage() { return <UserRoleManager />; }
