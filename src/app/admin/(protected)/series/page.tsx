import type { Metadata } from "next";
import { SeriesManager } from "@/components/admin/series-manager";

export const metadata: Metadata = { title: "系列与大类" };
export default function SeriesPage() { return <SeriesManager />; }
