import type { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";

type ActorContext = {
  actorId: string;
  ip?: string;
  userAgent?: string;
};

async function assertNoModelConflicts(
  tx: Prisma.TransactionClient,
  targetSeriesId: string,
  products: Array<{ id: string; model: string }>,
) {
  if (!products.length) return;
  const conflicts = await tx.product.findMany({
    where: {
      seriesId: targetSeriesId,
      model: { in: [...new Set(products.map((product) => product.model))] },
      id: { notIn: products.map((product) => product.id) },
    },
    select: { model: true },
    orderBy: { model: "asc" },
  });
  if (conflicts.length) {
    const models = [...new Set(conflicts.map((product) => product.model))];
    throw new Error(`目标系列中已存在以下型号：${models.join("、")}`);
  }
}

export async function moveSubseries(
  id: string,
  input: { targetSeriesId: string },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const source = await tx.subseries.findUnique({
      where: { id },
      include: {
        series: { select: { id: true, name: true } },
        categories: { select: { id: true, name: true } },
        products: { select: { id: true, model: true } },
      },
    });
    if (!source) throw new Error("产品子系列不存在");
    if (source.seriesId === input.targetSeriesId)
      throw new Error("请选择其他大系列");
    const targetSeries = await tx.catalogSeries.findFirst({
      where: { id: input.targetSeriesId, status: "ACTIVE" },
      select: { id: true, name: true },
    });
    if (!targetSeries) throw new Error("目标大系列不存在或已隐藏");
    const duplicate = await tx.subseries.findUnique({
      where: {
        seriesId_name: { seriesId: targetSeries.id, name: source.name },
      },
    });
    if (duplicate)
      throw new Error(`目标大系列中已存在同名产品子系列“${source.name}”`);
    await assertNoModelConflicts(tx, targetSeries.id, source.products);
    const targetSubseries = await tx.subseries.findMany({
      where: { seriesId: targetSeries.id },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    const sortOrder = targetSubseries.length + 1;

    await tx.product.updateMany({
      where: { subseriesId: id },
      data: { seriesId: targetSeries.id },
    });
    await tx.productCategory.updateMany({
      where: { subseriesId: id },
      data: { seriesId: targetSeries.id },
    });
    const moved = await tx.subseries.update({
      where: { id },
      data: { seriesId: targetSeries.id, sortOrder },
    });
    await Promise.all(
      targetSubseries.map((item, index) =>
        tx.subseries.update({
          where: { id: item.id },
          data: { sortOrder: index + 1 },
        }),
      ),
    );
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SUBSERIES_MOVE",
      entityType: "Subseries",
      entityId: id,
      before: {
        series: source.series,
        name: source.name,
        sortOrder: source.sortOrder,
        categories: source.categories.length,
        products: source.products.length,
      },
      after: {
        series: targetSeries,
        name: moved.name,
        sortOrder: moved.sortOrder,
        categories: source.categories.length,
        products: source.products.length,
      },
      note: `整体转移 ${source.categories.length} 个类别、${source.products.length} 个型号`,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return {
      moved: true,
      categories: source.categories.length,
      products: source.products.length,
      targetSeries,
    };
  });
}

export async function moveCategory(
  id: string,
  input: { targetSubseriesId: string },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const source = await tx.productCategory.findUnique({
      where: { id },
      include: {
        series: { select: { id: true, name: true } },
        subseries: { select: { id: true, name: true } },
        products: { select: { id: true, model: true } },
      },
    });
    if (!source) throw new Error("类别不存在");
    if (source.subseriesId === input.targetSubseriesId)
      throw new Error("请选择其他产品子系列");
    const targetSubseries = await tx.subseries.findUnique({
      where: { id: input.targetSubseriesId },
      include: { series: { select: { id: true, name: true, status: true } } },
    });
    if (!targetSubseries || targetSubseries.series.status !== "ACTIVE") {
      throw new Error("目标产品子系列不存在或所属大系列已隐藏");
    }
    const duplicate = await tx.productCategory.findFirst({
      where: {
        subseriesId: targetSubseries.id,
        name: source.name,
        id: { not: id },
      },
    });
    if (duplicate)
      throw new Error(`目标产品子系列中已存在同名类别“${source.name}”`);
    await assertNoModelConflicts(tx, targetSubseries.seriesId, source.products);
    const targetOrder = await tx.productCategory.aggregate({
      where: { subseriesId: targetSubseries.id },
      _max: { sortOrder: true },
    });
    const sortOrder = (targetOrder._max.sortOrder ?? 0) + 1;

    await tx.product.updateMany({
      where: { categoryId: id },
      data: {
        seriesId: targetSubseries.seriesId,
        subseriesId: targetSubseries.id,
      },
    });
    const moved = await tx.productCategory.update({
      where: { id },
      data: {
        seriesId: targetSubseries.seriesId,
        subseriesId: targetSubseries.id,
        sortOrder,
      },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "CATEGORY_MOVE",
      entityType: "ProductCategory",
      entityId: id,
      before: {
        series: source.series,
        subseries: source.subseries,
        name: source.name,
        sortOrder: source.sortOrder,
        products: source.products.length,
      },
      after: {
        series: targetSubseries.series,
        subseries: { id: targetSubseries.id, name: targetSubseries.name },
        name: moved.name,
        sortOrder: moved.sortOrder,
        products: source.products.length,
      },
      note: `整体转移 ${source.products.length} 个型号，原目录保留并由管理员手动删除`,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return { moved: true, products: source.products.length };
  });
}

export async function moveProduct(
  id: string,
  input: { targetCategoryId: string },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const source = await tx.product.findUnique({
      where: { id },
      include: {
        series: { select: { id: true, name: true } },
        subseries: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
      },
    });
    if (!source) throw new Error("型号不存在");
    if (source.categoryId === input.targetCategoryId)
      throw new Error("请选择其他类别");
    const targetCategory = await tx.productCategory.findFirst({
      where: {
        id: input.targetCategoryId,
        status: "ACTIVE",
        subseriesId: { not: null },
      },
      include: {
        series: { select: { id: true, name: true, status: true } },
        subseries: { select: { id: true, name: true } },
      },
    });
    if (
      !targetCategory ||
      !targetCategory.subseries ||
      targetCategory.series.status !== "ACTIVE"
    ) {
      throw new Error("目标类别不存在、已隐藏或尚未归入产品子系列");
    }
    await assertNoModelConflicts(tx, targetCategory.seriesId, [
      { id: source.id, model: source.model },
    ]);
    const targetOrder = await tx.product.aggregate({
      where: { categoryId: targetCategory.id },
      _max: { sortOrder: true },
    });
    const sortOrder = (targetOrder._max.sortOrder ?? 0) + 1;

    const moved = await tx.product.update({
      where: { id },
      data: {
        seriesId: targetCategory.seriesId,
        subseriesId: targetCategory.subseriesId,
        categoryId: targetCategory.id,
        sortOrder,
      },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "PRODUCT_MOVE",
      entityType: "Product",
      entityId: id,
      before: {
        series: source.series,
        subseries: source.subseries,
        category: source.category,
        model: source.model,
        sortOrder: source.sortOrder,
      },
      after: {
        series: targetCategory.series,
        subseries: targetCategory.subseries,
        category: { id: targetCategory.id, name: targetCategory.name },
        model: moved.model,
        sortOrder: moved.sortOrder,
      },
      note: "型号层级转移，原目录保留并由管理员手动删除",
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return { moved: true };
  });
}
