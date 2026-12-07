import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { suggestPrices } from "@/lib/pricing";
import { hashPassword } from "@/lib/security";

type ActorContext = {
  actorId: string;
  ip?: string;
  userAgent?: string;
};

type ProductInput = {
  sku: string;
  seriesId: string;
  subseriesId?: string;
  categoryId: string;
  model: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange: string;
  lengthMm?: number | null;
  depthMm?: number | null;
  heightMm?: number | null;
  purchasePriceCents: number;
  wholesalePriceCents?: number;
  retailPriceCents?: number;
  wholesaleOverridden: boolean;
  retailOverridden: boolean;
  lowStockThreshold: number;
  status: string;
  sortOrder: number;
  reason?: string;
};

type CategoryInput = {
  code: string;
  seriesId: string;
  subseriesId?: string;
  name: string;
  description: string;
  sortOrder: number;
  status: string;
  imageUrls: string[];
  useCases: string[];
  recommendationTags: string[];
  recommendationNotes: string;
};

async function assertProductRelations(
  tx: Prisma.TransactionClient,
  input: Pick<ProductInput, "seriesId" | "subseriesId" | "categoryId">,
) {
  const category = await tx.productCategory.findUnique({
    where: { id: input.categoryId },
  });
  if (!category || category.seriesId !== input.seriesId) {
    throw new Error("所选大类与系列不匹配");
  }
  if (
    (category.subseriesId || undefined) !== (input.subseriesId || undefined)
  ) {
    throw new Error("所选大类与子系列不匹配");
  }
}

function productPrices(input: ProductInput) {
  const suggestion = suggestPrices(input.purchasePriceCents);
  return {
    wholesalePriceCents:
      input.wholesalePriceCents ?? suggestion.wholesalePriceCents,
    retailPriceCents: input.retailPriceCents ?? suggestion.retailPriceCents,
    wholesaleOverridden:
      input.wholesaleOverridden ||
      (input.wholesalePriceCents !== undefined &&
        input.wholesalePriceCents !== suggestion.wholesalePriceCents),
    retailOverridden:
      input.retailOverridden ||
      (input.retailPriceCents !== undefined &&
        input.retailPriceCents !== suggestion.retailPriceCents),
  };
}

export async function createProduct(
  input: ProductInput,
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    await assertProductRelations(tx, input);
    const prices = productPrices(input);
    const product = await tx.product.create({
      data: {
        sku: input.sku,
        seriesId: input.seriesId,
        subseriesId: input.subseriesId || null,
        categoryId: input.categoryId,
        model: input.model,
        specification: input.specification,
        refrigeratedRange: input.refrigeratedRange,
        frozenRange: input.frozenRange,
        highTemperatureRange: input.highTemperatureRange,
        lengthMm: input.lengthMm ?? null,
        depthMm: input.depthMm ?? null,
        heightMm: input.heightMm ?? null,
        purchasePriceCents: input.purchasePriceCents,
        ...prices,
        lowStockThreshold: input.lowStockThreshold,
        status: input.status,
        sortOrder: input.sortOrder,
        balances: {
          create: {
            warehouse: { connect: { code: "MAIN" } },
            quantity: 0,
          },
        },
        priceHistory: {
          create: {
            changedById: context.actorId,
            purchasePriceCents: input.purchasePriceCents,
            wholesalePriceCents: prices.wholesalePriceCents,
            retailPriceCents: prices.retailPriceCents,
            reason: input.reason || "新建商品",
          },
        },
      },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "PRODUCT_CREATE",
      entityType: "Product",
      entityId: product.id,
      after: product,
      note: input.reason,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return product;
  });
}

export async function updateProduct(
  id: string,
  input: ProductInput,
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const before = await tx.product.findUnique({ where: { id } });
    if (!before) throw new Error("商品不存在");
    if (
      before.seriesId !== input.seriesId ||
      before.subseriesId !== (input.subseriesId || null) ||
      before.categoryId !== input.categoryId
    ) {
      throw new Error("型号归属请使用独立的转移功能修改");
    }
    await assertProductRelations(tx, input);
    const prices = productPrices(input);
    const product = await tx.product.update({
      where: { id },
      data: {
        sku: input.sku,
        seriesId: input.seriesId,
        subseriesId: input.subseriesId || null,
        categoryId: input.categoryId,
        model: input.model,
        specification: input.specification,
        refrigeratedRange: input.refrigeratedRange,
        frozenRange: input.frozenRange,
        highTemperatureRange: input.highTemperatureRange,
        lengthMm: input.lengthMm ?? null,
        depthMm: input.depthMm ?? null,
        heightMm: input.heightMm ?? null,
        purchasePriceCents: input.purchasePriceCents,
        ...prices,
        lowStockThreshold: input.lowStockThreshold,
        status: input.status,
        archivedAt:
          input.status === "ARCHIVED" ? before.archivedAt || new Date() : null,
        sortOrder: input.sortOrder,
      },
    });
    const priceChanged =
      before.purchasePriceCents !== product.purchasePriceCents ||
      before.wholesalePriceCents !== product.wholesalePriceCents ||
      before.retailPriceCents !== product.retailPriceCents;
    if (priceChanged) {
      await tx.priceHistory.create({
        data: {
          productId: id,
          changedById: context.actorId,
          purchasePriceCents: product.purchasePriceCents,
          wholesalePriceCents: product.wholesalePriceCents,
          retailPriceCents: product.retailPriceCents,
          reason: input.reason || "商品价格调整",
        },
      });
    }
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "PRODUCT_UPDATE",
      entityType: "Product",
      entityId: id,
      before,
      after: product,
      note: input.reason,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return product;
  });
}

export async function removeProduct(id: string, context: ActorContext) {
  return db.$transaction(async (tx) => {
    const before = await tx.product.findUnique({
      where: { id },
      include: {
        _count: { select: { stockItems: true } },
        balances: { select: { quantity: true } },
      },
    });
    if (!before) throw new Error("商品不存在");
    if (before._count.stockItems > 0)
      throw new Error("该型号已有库存流水，不能删除");
    if (before.balances.some((balance) => balance.quantity !== 0))
      throw new Error("该型号仍有库存，请先将库存处理为 0");
    await tx.inventoryBalance.deleteMany({ where: { productId: id } });
    await tx.product.delete({ where: { id } });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "PRODUCT_DELETE",
      entityType: "Product",
      entityId: id,
      before,
      after: null,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return { deleted: true };
  });
}

export async function createSeries(
  input: { name: string; slug: string; sortOrder: number; status: string },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const series = await tx.catalogSeries.create({ data: input });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SERIES_CREATE",
      entityType: "CatalogSeries",
      entityId: series.id,
      after: series,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return series;
  });
}

export async function updateSeries(
  id: string,
  input: { name: string; slug: string; sortOrder: number; status: string },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const before = await tx.catalogSeries.findUnique({ where: { id } });
    if (!before) throw new Error("系列不存在");
    const series = await tx.catalogSeries.update({
      where: { id },
      data: input,
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SERIES_UPDATE",
      entityType: "CatalogSeries",
      entityId: id,
      before,
      after: series,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return series;
  });
}

export async function removeSeries(id: string, context: ActorContext) {
  return db.$transaction(async (tx) => {
    const before = await tx.catalogSeries.findUnique({
      where: { id },
      include: { _count: { select: { products: true, categories: true } } },
    });
    if (!before) throw new Error("系列不存在");
    const canDelete =
      before._count.products === 0 && before._count.categories === 0;
    if (canDelete) await tx.catalogSeries.delete({ where: { id } });
    else
      await tx.catalogSeries.update({
        where: { id },
        data: { status: "HIDDEN" },
      });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: canDelete ? "SERIES_DELETE" : "SERIES_HIDE",
      entityType: "CatalogSeries",
      entityId: id,
      before,
      after: canDelete ? null : { status: "HIDDEN" },
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return { deleted: canDelete, hidden: !canDelete };
  });
}

export async function createSubseries(
  input: { seriesId: string; name: string; sortOrder: number },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const series = await tx.catalogSeries.findUnique({
      where: { id: input.seriesId },
    });
    if (!series) throw new Error("系列不存在");
    const existing = await tx.subseries.findUnique({
      where: { seriesId_name: { seriesId: input.seriesId, name: input.name } },
    });
    if (existing) return existing;
    const count = await tx.subseries.count({
      where: { seriesId: input.seriesId },
    });
    const subseries = await tx.subseries.create({
      data: { ...input, sortOrder: count + 1 },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SUBSERIES_CREATE",
      entityType: "Subseries",
      entityId: subseries.id,
      after: subseries,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return subseries;
  });
}

export async function updateSubseries(
  id: string,
  input: { seriesId: string; name: string; sortOrder: number },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const before = await tx.subseries.findUnique({ where: { id } });
    if (!before) throw new Error("产品子系列不存在");
    if (before.seriesId !== input.seriesId)
      throw new Error("产品子系列不能跨系列移动");
    const duplicate = await tx.subseries.findFirst({
      where: { seriesId: input.seriesId, name: input.name, id: { not: id } },
    });
    if (duplicate) throw new Error("当前系列中已存在同名产品子系列");
    const ordered = await tx.subseries.findMany({
      where: { seriesId: input.seriesId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
    });
    if (input.sortOrder < 1 || input.sortOrder > ordered.length) {
      throw new Error(`排序位置必须在 1 到 ${ordered.length} 之间`);
    }
    const currentIndex = ordered.findIndex((item) => item.id === id);
    const targetIndex = input.sortOrder - 1;
    if (currentIndex < 0) throw new Error("产品子系列不存在");
    const swappedWith =
      currentIndex === targetIndex ? null : ordered[targetIndex];
    [ordered[currentIndex], ordered[targetIndex]] = [
      ordered[targetIndex],
      ordered[currentIndex],
    ];
    await Promise.all(
      ordered.map((item, index) =>
        tx.subseries.update({
          where: { id: item.id },
          data: {
            sortOrder: index + 1,
            ...(item.id === id ? { name: input.name } : {}),
          },
        }),
      ),
    );
    const subseries = await tx.subseries.findUniqueOrThrow({ where: { id } });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SUBSERIES_UPDATE",
      entityType: "Subseries",
      entityId: id,
      before,
      after: {
        ...subseries,
        swappedWith: swappedWith
          ? {
              id: swappedWith.id,
              name: swappedWith.name,
              sortOrder: currentIndex + 1,
            }
          : null,
      },
      note: swappedWith
        ? `与产品子系列“${swappedWith.name}”自动调换排序序号`
        : undefined,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return {
      ...subseries,
      swappedWith: swappedWith
        ? { id: swappedWith.id, name: swappedWith.name }
        : null,
    };
  });
}

export async function removeSubseries(id: string, context: ActorContext) {
  return db.$transaction(async (tx) => {
    const before = await tx.subseries.findUnique({
      where: { id },
      include: { _count: { select: { categories: true, products: true } } },
    });
    if (!before) throw new Error("产品子系列不存在");
    if (before._count.categories > 0 || before._count.products > 0) {
      throw new Error(
        `该产品子系列下还有 ${before._count.categories} 个类别、${before._count.products} 个型号，请先移动或删除后再删除子系列`,
      );
    }
    await tx.subseries.delete({ where: { id } });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "SUBSERIES_DELETE",
      entityType: "Subseries",
      entityId: id,
      before,
      after: null,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return { deleted: true };
  });
}

async function assertCategoryRelations(
  tx: Prisma.TransactionClient,
  input: Pick<CategoryInput, "seriesId" | "subseriesId">,
) {
  const series = await tx.catalogSeries.findUnique({
    where: { id: input.seriesId },
  });
  if (!series) throw new Error("系列不存在");
  if (input.subseriesId) {
    const subseries = await tx.subseries.findUnique({
      where: { id: input.subseriesId },
    });
    if (!subseries || subseries.seriesId !== input.seriesId)
      throw new Error("子系列与系列不匹配");
  }
}

export async function createCategory(
  input: CategoryInput,
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    await assertCategoryRelations(tx, input);
    const category = await tx.productCategory.create({
      data: {
        code: input.code,
        seriesId: input.seriesId,
        subseriesId: input.subseriesId || null,
        name: input.name,
        description: input.description,
        useCasesJson: JSON.stringify(input.useCases),
        recommendationTagsJson: JSON.stringify(input.recommendationTags),
        recommendationNotes: input.recommendationNotes,
        sortOrder: input.sortOrder,
        status: input.status,
        images: {
          create: input.imageUrls.map((url, index) => ({
            url,
            altText: input.name,
            sortOrder: index,
            primary: index === 0,
          })),
        },
      },
      include: { images: true },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "CATEGORY_CREATE",
      entityType: "ProductCategory",
      entityId: category.id,
      after: category,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return category;
  });
}

export async function updateCategory(
  id: string,
  input: CategoryInput,
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const before = await tx.productCategory.findUnique({
      where: { id },
      include: { images: true },
    });
    if (!before) throw new Error("商品大类不存在");
    if (
      before.seriesId !== input.seriesId ||
      before.subseriesId !== (input.subseriesId || null)
    ) {
      throw new Error("类别归属请使用独立的转移功能修改");
    }
    await assertCategoryRelations(tx, input);
    await tx.categoryImage.deleteMany({ where: { categoryId: id } });
    const category = await tx.productCategory.update({
      where: { id },
      data: {
        code: input.code,
        seriesId: input.seriesId,
        subseriesId: input.subseriesId || null,
        name: input.name,
        description: input.description,
        useCasesJson: JSON.stringify(input.useCases),
        recommendationTagsJson: JSON.stringify(input.recommendationTags),
        recommendationNotes: input.recommendationNotes,
        sortOrder: input.sortOrder,
        status: input.status,
        images: {
          create: input.imageUrls.map((url, index) => ({
            url,
            altText: input.name,
            sortOrder: index,
            primary: index === 0,
          })),
        },
      },
      include: { images: true },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "CATEGORY_UPDATE",
      entityType: "ProductCategory",
      entityId: id,
      before,
      after: category,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return category;
  });
}

export async function removeCategory(id: string, context: ActorContext) {
  return db.$transaction(async (tx) => {
    const before = await tx.productCategory.findUnique({
      where: { id },
      include: {
        products: {
          select: {
            id: true,
            model: true,
            sku: true,
            balances: { select: { quantity: true } },
            _count: { select: { stockItems: true } },
          },
        },
      },
    });
    if (!before) throw new Error("商品大类不存在");
    const stockedProducts = before.products.filter((product) =>
      product.balances.some((balance) => balance.quantity !== 0),
    );
    if (stockedProducts.length > 0) {
      const models = stockedProducts
        .slice(0, 8)
        .map((product) => product.model)
        .join("、");
      const suffix =
        stockedProducts.length > 8
          ? ` 等 ${stockedProducts.length} 个型号`
          : "";
      throw new Error(`以下型号库存不为 0，不能删除：${models}${suffix}`);
    }
    const productIds = before.products.map((product) => product.id);
    const deletedStockItems = before.products.reduce(
      (sum, product) => sum + product._count.stockItems,
      0,
    );
    if (productIds.length > 0) {
      await tx.stockDocumentItem.deleteMany({
        where: { productId: { in: productIds } },
      });
      await tx.inventoryBalance.deleteMany({
        where: { productId: { in: productIds } },
      });
      await tx.product.deleteMany({ where: { id: { in: productIds } } });
    }
    await tx.productCategory.delete({ where: { id } });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "CATEGORY_DELETE",
      entityType: "ProductCategory",
      entityId: id,
      before,
      after: null,
      note: `同时删除 ${productIds.length} 个型号和 ${deletedStockItems} 条库存流水明细`,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return {
      deleted: true,
      deletedProducts: productIds.length,
      deletedStockItems,
    };
  });
}

export async function createAdminUser(
  input: {
    username: string;
    displayName: string;
    password: string;
    roleIds: string[];
  },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const roleCount = await tx.role.count({
      where: { id: { in: input.roleIds } },
    });
    if (roleCount !== input.roleIds.length) throw new Error("包含不存在的角色");
    const user = await tx.user.create({
      data: {
        username: input.username,
        displayName: input.displayName,
        passwordHash: hashPassword(input.password),
        mustChangePassword: true,
        roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        active: true,
        mustChangePassword: true,
      },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "USER_CREATE",
      entityType: "User",
      entityId: user.id,
      after: user,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return user;
  });
}

export async function updateAdminUser(
  id: string,
  input: {
    displayName?: string;
    active?: boolean;
    roleIds?: string[];
    password?: string;
  },
  context: ActorContext,
) {
  if (id === context.actorId && input.active === false)
    throw new Error("不能停用当前登录账号");
  return db.$transaction(async (tx) => {
    const before = await tx.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        displayName: true,
        active: true,
        roles: true,
      },
    });
    if (!before) throw new Error("管理员账号不存在");
    if (input.roleIds) {
      const roleCount = await tx.role.count({
        where: { id: { in: input.roleIds } },
      });
      if (roleCount !== input.roleIds.length || input.roleIds.length === 0)
        throw new Error("角色设置无效");
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({
        data: input.roleIds.map((roleId) => ({ userId: id, roleId })),
      });
    }
    const user = await tx.user.update({
      where: { id },
      data: {
        ...(input.displayName !== undefined
          ? { displayName: input.displayName }
          : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.password
          ? {
              passwordHash: hashPassword(input.password),
              mustChangePassword: true,
              failedLoginAttempts: 0,
              lockedUntil: null,
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        active: true,
        mustChangePassword: true,
      },
    });
    if (input.active === false || input.password)
      await tx.session.deleteMany({ where: { userId: id } });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: input.password ? "USER_PASSWORD_RESET" : "USER_UPDATE",
      entityType: "User",
      entityId: id,
      before,
      after: user,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return user;
  });
}

export async function createRole(
  input: { name: string; description: string; permissionIds: string[] },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const permissionCount = await tx.permission.count({
      where: { id: { in: input.permissionIds } },
    });
    if (permissionCount !== input.permissionIds.length)
      throw new Error("包含不存在的权限");
    const role = await tx.role.create({
      data: {
        key: `CUSTOM_${randomBytes(5).toString("hex").toUpperCase()}`,
        name: input.name,
        description: input.description,
        permissions: {
          create: input.permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
      include: { permissions: true },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "ROLE_CREATE",
      entityType: "Role",
      entityId: role.id,
      after: role,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return role;
  });
}

export async function updateRole(
  id: string,
  input: { name: string; description: string; permissionIds: string[] },
  context: ActorContext,
) {
  return db.$transaction(async (tx) => {
    const before = await tx.role.findUnique({
      where: { id },
      include: { permissions: true },
    });
    if (!before) throw new Error("角色不存在");
    const permissionCount = await tx.permission.count({
      where: { id: { in: input.permissionIds } },
    });
    if (permissionCount !== input.permissionIds.length)
      throw new Error("包含不存在的权限");
    await tx.rolePermission.deleteMany({ where: { roleId: id } });
    const role = await tx.role.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
        permissions: {
          create: input.permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
      include: { permissions: true },
    });
    await recordAudit(tx, {
      actorId: context.actorId,
      action: "ROLE_UPDATE",
      entityType: "Role",
      entityId: id,
      before,
      after: role,
      ip: context.ip,
      userAgent: context.userAgent,
    });
    return role;
  });
}
