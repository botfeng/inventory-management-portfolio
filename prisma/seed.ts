import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/security";
import { PERMISSION_DEFINITIONS, PERMISSIONS } from "../src/lib/permissions";
import { postStockDocument } from "../src/lib/inventory";

type SeedData = {
  sourceWorkbook: string;
  series: Array<{ name: string; slug: string; sortOrder: number }>;
  categories: Array<{
    code: string;
    seriesName: string;
    subseriesName: string;
    name: string;
    description: string;
    sortOrder: number;
    images: string[];
  }>;
  products: Array<{
    sku: string;
    legacyNumber: number;
    seriesName: string;
    subseriesName: string;
    categoryCode: string;
    model: string;
    specification: string;
    refrigeratedRange: string;
    frozenRange: string;
    highTemperatureRange?: string;
    purchasePriceCents: number;
    wholesalePriceCents: number;
    retailPriceCents: number;
    sortOrder: number;
    lowStockThreshold: number;
    openingQuantity: number;
  }>;
};

const prisma = new PrismaClient();
const dataPath = path.join(process.cwd(), "prisma", "seed-data.json");

const roleDefinitions = [
  {
    key: "SUPER_ADMIN",
    name: "超级管理员",
    description: "拥有系统全部权限",
    permissions: PERMISSION_DEFINITIONS.map((permission) => permission.key),
  },
  {
    key: "CATALOG_ADMIN",
    name: "商品价格管理员",
    description: "维护系列、类别、型号、图片和价格",
    permissions: [
      PERMISSIONS.CATALOG_READ,
      PERMISSIONS.CATALOG_WRITE,
      PERMISSIONS.PRICE_READ,
      PERMISSIONS.PRICE_WRITE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.EXCEL_IMPORT,
      PERMISSIONS.EXCEL_EXPORT,
    ],
  },
  {
    key: "INVENTORY_ADMIN",
    name: "库存管理员",
    description: "查看商品和价格，执行库存业务",
    permissions: [
      PERMISSIONS.CATALOG_READ,
      PERMISSIONS.PRICE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_WRITE,
      PERMISSIONS.EXCEL_EXPORT,
    ],
  },
];

async function main() {
  const username = process.env.SEED_ADMIN_USERNAME;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!username || !password || password.length < 12) {
    throw new Error("Set a local demo username and a password of at least 12 characters.");
  }
  if (await prisma.user.count()) {
    throw new Error("Use a fresh demo database. This seed will not reset existing accounts or inventory.");
  }
  const seedData = JSON.parse(await fs.readFile(dataPath, "utf8")) as SeedData;
  const permissionByKey = new Map<string, string>();
  for (const definition of PERMISSION_DEFINITIONS) {
    const permission = await prisma.permission.upsert({
      where: { key: definition.key },
      update: { name: definition.name, description: definition.description },
      create: definition,
    });
    permissionByKey.set(permission.key, permission.id);
  }

  const roleByKey = new Map<string, string>();
  for (const definition of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { key: definition.key },
      update: { name: definition.name, description: definition.description, system: true },
      create: {
        key: definition.key,
        name: definition.name,
        description: definition.description,
        system: true,
      },
    });
    roleByKey.set(role.key, role.id);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: definition.permissions.map((key) => ({
        roleId: role.id,
        permissionId: permissionByKey.get(key)!,
      })),
    });
  }

  const admin = await prisma.user.upsert({
    where: { username },
    update: {
      displayName: "演示管理员",
      passwordHash: hashPassword(password),
      active: true,
    },
    create: {
      username,
      displayName: "演示管理员",
      passwordHash: hashPassword(password),
      mustChangePassword: false,
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: { userId: admin.id, roleId: roleByKey.get("SUPER_ADMIN")! },
    },
    update: {},
    create: { userId: admin.id, roleId: roleByKey.get("SUPER_ADMIN")! },
  });

  const warehouse = await prisma.warehouse.upsert({
    where: { code: "MAIN" },
    update: { name: "默认仓库", active: true },
    create: { code: "MAIN", name: "默认仓库" },
  });

  await Promise.all([
    prisma.systemSetting.upsert({
      where: { key: "wholesaleMarkup" },
      update: { value: "0.10" },
      create: { key: "wholesaleMarkup", value: "0.10" },
    }),
    prisma.systemSetting.upsert({
      where: { key: "retailMarkup" },
      update: { value: "0.25" },
      create: { key: "retailMarkup", value: "0.25" },
    }),
    prisma.systemSetting.upsert({
      where: { key: "priceRoundingCents" },
      update: { value: "5000" },
      create: { key: "priceRoundingCents", value: "5000" },
    }),
  ]);

  const seriesByName = new Map<string, string>();
  for (const item of seedData.series) {
    const series = await prisma.catalogSeries.upsert({
      where: { name: item.name },
      update: { slug: item.slug, sortOrder: item.sortOrder, status: "ACTIVE" },
      create: { ...item, status: "ACTIVE" },
    });
    seriesByName.set(series.name, series.id);
  }

  const subseriesByKey = new Map<string, string>();
  const subseriesRows = Array.from(
    new Map(
      seedData.products.map((product) => [
        `${product.seriesName}::${product.subseriesName}`,
        { seriesName: product.seriesName, name: product.subseriesName, sortOrder: product.sortOrder },
      ]),
    ).values(),
  );
  for (const item of subseriesRows) {
    const seriesId = seriesByName.get(item.seriesName)!;
    const subseries = await prisma.subseries.upsert({
      where: { seriesId_name: { seriesId, name: item.name } },
      update: { sortOrder: item.sortOrder },
      create: { seriesId, name: item.name, sortOrder: item.sortOrder },
    });
    subseriesByKey.set(`${item.seriesName}::${item.name}`, subseries.id);
  }

  const categoryByCode = new Map<string, string>();
  for (const item of seedData.categories) {
    const seriesId = seriesByName.get(item.seriesName)!;
    const subseriesId = subseriesByKey.get(`${item.seriesName}::${item.subseriesName}`);
    const category = await prisma.productCategory.upsert({
      where: { code: item.code },
      update: {
        seriesId,
        subseriesId,
        name: item.name,
        description: item.description,
        sortOrder: item.sortOrder,
        status: "ACTIVE",
      },
      create: {
        code: item.code,
        seriesId,
        subseriesId,
        name: item.name,
        description: item.description,
        sortOrder: item.sortOrder,
      },
    });
    categoryByCode.set(item.code, category.id);
    await prisma.categoryImage.deleteMany({ where: { categoryId: category.id } });
    if (item.images.length) {
      await prisma.categoryImage.createMany({
        data: item.images.map((url, index) => ({
          categoryId: category.id,
          url,
          altText: item.name,
          sortOrder: index,
          primary: index === 0,
        })),
      });
    }
  }

  const openingItems: Array<{ productId: string; quantity: number }> = [];
  for (const item of seedData.products) {
    const seriesId = seriesByName.get(item.seriesName)!;
    const subseriesId = subseriesByKey.get(`${item.seriesName}::${item.subseriesName}`);
    const categoryId = categoryByCode.get(item.categoryCode)!;
    const product = await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        legacyNumber: item.legacyNumber,
        seriesId,
        subseriesId,
        categoryId,
        model: item.model,
        specification: item.specification,
        refrigeratedRange: item.refrigeratedRange,
        frozenRange: item.frozenRange,
        highTemperatureRange: item.highTemperatureRange || "",
        purchasePriceCents: item.purchasePriceCents,
        wholesalePriceCents: item.wholesalePriceCents,
        retailPriceCents: item.retailPriceCents,
        lowStockThreshold: item.lowStockThreshold,
        sortOrder: item.sortOrder,
        status: "ACTIVE",
        archivedAt: null,
      },
      create: {
        sku: item.sku,
        legacyNumber: item.legacyNumber,
        seriesId,
        subseriesId,
        categoryId,
        model: item.model,
        specification: item.specification,
        refrigeratedRange: item.refrigeratedRange,
        frozenRange: item.frozenRange,
        highTemperatureRange: item.highTemperatureRange || "",
        purchasePriceCents: item.purchasePriceCents,
        wholesalePriceCents: item.wholesalePriceCents,
        retailPriceCents: item.retailPriceCents,
        lowStockThreshold: item.lowStockThreshold,
        sortOrder: item.sortOrder,
      },
    });
    await prisma.inventoryBalance.upsert({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
      update: {},
      create: { productId: product.id, warehouseId: warehouse.id, quantity: 0 },
    });
    if (item.openingQuantity > 0) {
      openingItems.push({ productId: product.id, quantity: item.openingQuantity });
    }
    const historyCount = await prisma.priceHistory.count({ where: { productId: product.id } });
    if (historyCount === 0) {
      await prisma.priceHistory.create({
        data: {
          productId: product.id,
          changedById: admin.id,
          purchasePriceCents: item.purchasePriceCents,
          wholesalePriceCents: item.wholesalePriceCents,
          retailPriceCents: item.retailPriceCents,
          reason: `首次导入：${seedData.sourceWorkbook}`,
        },
      });
    }
  }

  await postStockDocument({
    type: "IN",
    reasonCode: "PURCHASE",
    warehouseId: warehouse.id,
    reference: "DEMO-OPENING",
    note: "虚构期初库存",
    items: openingItems,
  }, admin);
  await postStockDocument({
    type: "OUT",
    reasonCode: "SALE",
    warehouseId: warehouse.id,
    reference: "DEMO-SALE",
    note: "虚构成交记录",
    items: [{ productId: openingItems[0].productId, quantity: 1, actualUnitPriceCents: 188800 }],
  }, admin);

  const importAudit = await prisma.auditLog.findFirst({
    where: { action: "IMPORT_INITIAL_CATALOG", entityType: "Workbook" },
  });
  if (!importAudit) {
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "IMPORT_INITIAL_CATALOG",
        entityType: "Workbook",
        entityId: seedData.sourceWorkbook,
        afterJson: JSON.stringify({
          series: seedData.series.length,
          categories: seedData.categories.length,
          products: seedData.products.length,
        }),
        note: "从价格表导入初始商品目录，库存数量等待期初盘点",
      },
    });
  }

  console.log({
    users: await prisma.user.count(),
    roles: await prisma.role.count(),
    series: await prisma.catalogSeries.count(),
    categories: await prisma.productCategory.count(),
    products: await prisma.product.count(),
    categoryImages: await prisma.categoryImage.count(),
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
