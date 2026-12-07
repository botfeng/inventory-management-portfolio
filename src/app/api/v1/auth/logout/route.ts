import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { destroySession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/request-context";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
