import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin } from "@/lib/request-context";

export async function GET() { try { await requirePermission(PERMISSIONS.CATALOG_READ); return NextResponse.json({ leads: await db.salesLead.findMany({ orderBy: { createdAt: "desc" }, take: 500 }) }); } catch (error) { return apiError(error); } }
export async function PATCH(request: NextRequest) { try { assertSameOrigin(request); await requirePermission(PERMISSIONS.CATALOG_WRITE); const body = await request.json(); const lead = await db.salesLead.update({ where: { id: String(body.id) }, data: { status: ["NEW", "CONTACTED", "CLOSED"].includes(body.status) ? body.status : "NEW" } }); return NextResponse.json({ lead }); } catch (error) { return apiError(error); } }
export async function DELETE(request: NextRequest) { try { assertSameOrigin(request); await requirePermission(PERMISSIONS.CATALOG_WRITE); const id = request.nextUrl.searchParams.get("id"); if (!id) throw new Error("缺少线索编号"); await db.salesLead.delete({ where: { id } }); return NextResponse.json({ deleted: true }); } catch (error) { return apiError(error); } }
