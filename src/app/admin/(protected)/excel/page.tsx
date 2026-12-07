import type { Metadata } from "next";
import { ExcelPanel } from "@/components/admin/excel-panel";

export const metadata: Metadata = { title: "Excel 导入导出" };
export default function ExcelPage() { return <ExcelPanel />; }
