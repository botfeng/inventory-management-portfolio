import { NextResponse } from "next/server";
import { customerAiStatus } from "@/lib/ai/config";

export async function GET() { return NextResponse.json(customerAiStatus()); }
