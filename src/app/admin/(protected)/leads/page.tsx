import type { Metadata } from "next";
import { LeadManager } from "@/components/admin/lead-manager";
export const metadata: Metadata = { title: "客户线索" };
export default function Page() { return <LeadManager />; }
