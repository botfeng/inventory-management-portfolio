import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { assertSameOrigin, requestContext } from "@/lib/request-context";

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CATEGORY"), id: z.string(), useCases: z.array(z.string().trim().min(1).max(50)).max(30), recommendationTags: z.array(z.string().trim().min(1).max(50)).max(30), recommendationNotes: z.string().trim().max(1000) }),
  z.object({ kind: z.literal("PRODUCT"), id: z.string(), lengthMm: z.number().int().positive().nullable(), depthMm: z.number().int().positive().nullable(), heightMm: z.number().int().positive().nullable() }),
]);
function list(value: string) { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }

export async function GET() { try { await requirePermission(PERMISSIONS.CATALOG_READ); const [categories, products] = await Promise.all([db.productCategory.findMany({ orderBy: [{ series: { sortOrder: "asc" } }, { sortOrder: "asc" }], include: { series: { select: { name: true } } } }), db.product.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: [{ series: { sortOrder: "asc" } }, { sortOrder: "asc" }], select: { id: true, model: true, specification: true, lengthMm: true, depthMm: true, heightMm: true, category: { select: { name: true } } } })]); return NextResponse.json({ categories: categories.map((c) => ({ ...c, useCases: list(c.useCasesJson), recommendationTags: list(c.recommendationTagsJson) })), products }); } catch (error) { return apiError(error); } }
export async function PATCH(request: NextRequest) { try { assertSameOrigin(request); const user = await requirePermission(PERMISSIONS.CATALOG_WRITE); const input = schema.parse(await request.json()); const before = input.kind === "CATEGORY" ? await db.productCategory.findUnique({ where: { id: input.id } }) : await db.product.findUnique({ where: { id: input.id } }); if (!before) throw new Error("资料不存在"); const after = input.kind === "CATEGORY" ? await db.productCategory.update({ where: { id: input.id }, data: { useCasesJson: JSON.stringify(input.useCases), recommendationTagsJson: JSON.stringify(input.recommendationTags), recommendationNotes: input.recommendationNotes } }) : await db.product.update({ where: { id: input.id }, data: { lengthMm: input.lengthMm, depthMm: input.depthMm, heightMm: input.heightMm } }); await recordAudit(db, { actorId: user.id, action: "RECOMMENDATION_METADATA_UPDATE", entityType: input.kind === "CATEGORY" ? "ProductCategory" : "Product", entityId: input.id, before, after, ...requestContext(request) }); return NextResponse.json({ saved: true }); } catch (error) { return apiError(error); } }
