import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { listPublicProducts } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const result = await listPublicProducts({
      query: params.get("q") || undefined,
      series: params.get("series") || undefined,
      subseriesId: params.get("subseries") || undefined,
      categoryId: params.get("category") || undefined,
      page: Number(params.get("page") || 1),
      pageSize: Number(params.get("pageSize") || 120),
    });
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
