import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type PublicCatalogProduct = {
  id: string;
  sku: string;
  series: { id: string; name: string; slug: string };
  subseries: { id: string; name: string } | null;
  category: {
    id: string;
    name: string;
    description: string;
    images: string[];
  };
  model: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange: string;
  retailPriceCents: number;
  stockStatus: "IN_STOCK" | "OUT_OF_STOCK";
};

function publicProduct(product: {
  id: string;
  sku: string;
  model: string;
  specification: string;
  refrigeratedRange: string;
  frozenRange: string;
  highTemperatureRange: string;
  retailPriceCents: number;
  series: { id: string; name: string; slug: string };
  subseries: { id: string; name: string } | null;
  category: {
    id: string;
    name: string;
    description: string;
    images: Array<{ url: string }>;
  };
  balances: Array<{ quantity: number }>;
}): PublicCatalogProduct {
  return {
    id: product.id,
    sku: product.sku,
    series: product.series,
    subseries: product.subseries,
    category: {
      id: product.category.id,
      name: product.category.name,
      description: product.category.description,
      images: product.category.images.map((image) => image.url),
    },
    model: product.model,
    specification: product.specification,
    refrigeratedRange: product.refrigeratedRange,
    frozenRange: product.frozenRange,
    highTemperatureRange: product.highTemperatureRange,
    retailPriceCents: product.retailPriceCents,
    stockStatus: product.balances.some((balance) => balance.quantity > 0)
      ? "IN_STOCK"
      : "OUT_OF_STOCK",
  };
}

export async function listPublicSeries() {
  return db.catalogSeries.findMany({
    where: { status: "ACTIVE", products: { some: { status: "ACTIVE" } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      subseries: {
        where: { products: { some: { status: "ACTIVE" } } },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      },
      _count: { select: { products: { where: { status: "ACTIVE" } } } },
    },
  });
}

export async function listPublicProducts(input: {
  query?: string;
  series?: string;
  subseriesId?: string;
  categoryId?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const page = Math.max(1, input.page || 1);
  const pageSize = Math.min(120, Math.max(1, input.pageSize || 120));
  const query = input.query?.trim();
  const where: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    series: { status: "ACTIVE", ...(input.series ? { slug: input.series } : {}) },
    category: { status: "ACTIVE", ...(input.categoryId ? { id: input.categoryId } : {}) },
    ...(input.subseriesId ? { subseriesId: input.subseriesId } : {}),
    ...(query
      ? {
          OR: [
            { model: { contains: query } },
            { sku: { contains: query } },
            { specification: { contains: query } },
            { refrigeratedRange: { contains: query } },
            { frozenRange: { contains: query } },
            { highTemperatureRange: { contains: query } },
            { category: { name: { contains: query } } },
          ],
        }
      : {}),
  };

  const [total, products] = await db.$transaction([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [{ series: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        series: { select: { id: true, name: true, slug: true } },
        subseries: { select: { id: true, name: true } },
        category: {
          select: {
            id: true,
            name: true,
            description: true,
            images: { orderBy: { sortOrder: "asc" }, select: { url: true } },
          },
        },
        balances: { select: { quantity: true } },
      },
    }),
  ]);

  return { total, page, pageSize, products: products.map(publicProduct) };
}

export async function getPublicProduct(id: string) {
  const product = await db.product.findFirst({
    where: { id, status: "ACTIVE", series: { status: "ACTIVE" }, category: { status: "ACTIVE" } },
    include: {
      series: { select: { id: true, name: true, slug: true } },
      subseries: { select: { id: true, name: true } },
      category: {
        select: {
          id: true,
          name: true,
          description: true,
          images: { orderBy: { sortOrder: "asc" }, select: { url: true } },
        },
      },
      balances: { select: { quantity: true } },
    },
  });
  return product ? publicProduct(product) : null;
}

export async function listAdminProducts(input: { query?: string; seriesId?: string } = {}) {
  const query = input.query?.trim();
  const products = await db.product.findMany({
    where: {
      ...(input.seriesId ? { seriesId: input.seriesId } : {}),
      ...(query
        ? { OR: [{ model: { contains: query } }, { sku: { contains: query } }] }
        : {}),
    },
    orderBy: [
      { series: { sortOrder: "asc" } },
      { subseries: { sortOrder: "asc" } },
      { category: { sortOrder: "asc" } },
      { sortOrder: "asc" },
      { model: "asc" },
    ],
    include: {
      series: true,
      subseries: true,
      category: { include: { images: { orderBy: { sortOrder: "asc" } } } },
      balances: { include: { warehouse: true } },
    },
  });
  return products.map((product) => ({
    ...product,
    quantity: product.balances.reduce((sum, balance) => sum + balance.quantity, 0),
  }));
}

export async function getDashboardData() {
  const [products, documents, audits] = await Promise.all([
    listAdminProducts(),
    db.stockDocument.findMany({
      take: 8,
      where: {
        type: { not: "REVERSAL" },
        reversal: { is: null },
      },
      orderBy: { postedAt: "desc" },
      include: {
        createdBy: { select: { displayName: true } },
        items: {
          include: { product: { select: { model: true, sku: true } } },
        },
      },
    }),
    db.auditLog.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { displayName: true } } },
    }),
  ]);
  const activeProducts = products.filter((product) => product.status === "ACTIVE");
  return {
    productCount: activeProducts.length,
    totalQuantity: activeProducts.reduce((sum, product) => sum + product.quantity, 0),
    lowStockCount: activeProducts.filter((product) => product.quantity <= product.lowStockThreshold).length,
    inventoryValueCents: activeProducts.reduce(
      (sum, product) => sum + product.quantity * product.purchasePriceCents,
      0,
    ),
    documents,
    audits,
  };
}
