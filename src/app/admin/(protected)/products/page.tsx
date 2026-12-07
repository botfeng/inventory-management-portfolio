import type { Metadata } from "next";
import { ProductManager } from "@/components/admin/product-manager";

export const metadata: Metadata = { title: "商品与价格" };
export default function ProductsPage() { return <ProductManager />; }
