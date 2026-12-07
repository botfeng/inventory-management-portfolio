import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { PwaRegister } from "@/components/pwa-register";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  return <AdminShell user={user}><PwaRegister />{children}</AdminShell>;
}
