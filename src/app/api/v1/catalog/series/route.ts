import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { listPublicSeries } from "@/lib/catalog";

export async function GET() {
  try {
    return NextResponse.json({ series: await listPublicSeries() });
  } catch (error) {
    return apiError(error);
  }
}
