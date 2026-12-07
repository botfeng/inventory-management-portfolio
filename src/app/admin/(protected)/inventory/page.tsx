import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryManager } from "@/components/admin/inventory-manager";

export const metadata: Metadata = { title: "库存作业" };
export default function InventoryPage() { return <Suspense fallback={null}><InventoryManager /></Suspense>; }
