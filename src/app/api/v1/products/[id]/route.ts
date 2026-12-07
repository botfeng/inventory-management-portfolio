import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { getPublicProduct } from "@/lib/catalog";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const product = await getPublicProduct(id);
    if (!product) return NextResponse.json({ error: "商品不存在" }, { status: 404 });
    return NextResponse.json({ product });
  } catch (error) {
    return apiError(error);
  }
}
