import type { Metadata } from "next";
import { FinanceManager } from "@/components/admin/finance-manager";

export const metadata: Metadata = { title: "记账财务" };
export default function FinancePage() { return <FinanceManager />; }
