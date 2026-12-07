import type { Metadata } from "next";
import { PasswordPanel } from "@/components/admin/password-panel";

export const metadata: Metadata = { title: "账号设置" };
export default function ProfilePage() { return <PasswordPanel />; }
