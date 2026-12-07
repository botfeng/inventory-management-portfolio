import type { Metadata } from "next";
import { DashboardView } from "@/components/admin/dashboard-view";

export const metadata: Metadata = { title: "库存总览" };
export default function AdminDashboardPage() { return <DashboardView />; }
