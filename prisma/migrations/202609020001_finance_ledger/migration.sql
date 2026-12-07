ALTER TABLE "StockDocumentItem" ADD COLUMN "actualUnitPriceCents" INTEGER;
ALTER TABLE "StockDocumentItem" ADD COLUMN "purchaseUnitPriceCents" INTEGER;

CREATE TABLE "FinancialExpense" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "category" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT NOT NULL,
    "deletedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinancialExpense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FinancialExpense_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "FinancialExpense_occurredAt_idx" ON "FinancialExpense"("occurredAt");
CREATE INDEX "FinancialExpense_deletedAt_idx" ON "FinancialExpense"("deletedAt");

INSERT INTO "Permission" ("id", "key", "name", "description")
SELECT 'permission_finance_read', 'finance.read', '查看财务', '查看营收、成本和利润'
WHERE NOT EXISTS (SELECT 1 FROM "Permission" WHERE "key" = 'finance.read');

INSERT INTO "Permission" ("id", "key", "name", "description")
SELECT 'permission_finance_write', 'finance.write', '财务记账', '新增和删除手工成本'
WHERE NOT EXISTS (SELECT 1 FROM "Permission" WHERE "key" = 'finance.write');

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r, "Permission" p
WHERE r."key" = 'SUPER_ADMIN' AND p."key" = 'finance.read'
AND NOT EXISTS (
  SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id" AND rp."permissionId" = p."id"
);

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r, "Permission" p
WHERE r."key" = 'SUPER_ADMIN' AND p."key" = 'finance.write'
AND NOT EXISTS (
  SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id" AND rp."permissionId" = p."id"
);
