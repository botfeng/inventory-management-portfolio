import "server-only";

import { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  calculateSaleAmounts,
  financePeriodRange,
  FINANCE_EXPENSE_LABELS,
  type FinancePeriod,
  parseShanghaiDate,
} from "@/lib/finance-calculations";

export async function getFinanceOverview(period: FinancePeriod) {
  const range = financePeriodRange(period);
  const [sales, expenses] = await Promise.all([
    db.stockDocumentItem.findMany({
      where: {
        actualUnitPriceCents: { not: null },
        purchaseUnitPriceCents: { not: null },
        document: {
          type: "OUT",
          reasonCode: "SALE",
          ...(range.gte ? { postedAt: range } : {}),
        },
      },
      include: {
        product: { select: { id: true, model: true, sku: true } },
        document: {
          include: {
            createdBy: { select: { id: true, displayName: true } },
            reversal: { select: { id: true, number: true } },
          },
        },
      },
    }),
    db.financialExpense.findMany({
      where: range.gte ? { occurredAt: range } : {},
      include: {
        createdBy: { select: { id: true, displayName: true } },
        deletedBy: { select: { id: true, displayName: true } },
      },
    }),
  ]);

  let revenueCents = 0;
  let costOfGoodsCents = 0;
  let grossProfitCents = 0;
  let expenseCents = 0;

  const saleEntries = sales.map((item) => {
    const quantity = Math.abs(item.delta);
    const amounts = calculateSaleAmounts(item.actualUnitPriceCents!, item.purchaseUnitPriceCents!, quantity);
    const reversed = Boolean(item.document.reversal);
    if (!reversed) {
      revenueCents += amounts.revenueCents;
      costOfGoodsCents += amounts.costOfGoodsCents;
      grossProfitCents += amounts.grossProfitCents;
    }
    return {
      id: `sale:${item.id}`,
      kind: "SALE" as const,
      status: reversed ? "REVERSED" as const : "ACTIVE" as const,
      occurredAt: item.document.postedAt,
      sourceNumber: item.document.number,
      model: item.product.model,
      sku: item.product.sku,
      quantity,
      actualUnitPriceCents: item.actualUnitPriceCents!,
      purchaseUnitPriceCents: item.purchaseUnitPriceCents!,
      ...amounts,
      operator: item.document.createdBy.displayName,
    };
  });

  const expenseEntries = expenses.map((expense) => {
    const deleted = Boolean(expense.deletedAt);
    if (!deleted) expenseCents += expense.amountCents;
    return {
      id: expense.id,
      kind: "EXPENSE" as const,
      status: deleted ? "DELETED" as const : "ACTIVE" as const,
      occurredAt: expense.occurredAt,
      category: expense.category,
      categoryLabel: FINANCE_EXPENSE_LABELS[expense.category] || expense.category,
      amountCents: expense.amountCents,
      note: expense.note,
      operator: expense.createdBy.displayName,
      deletedBy: expense.deletedBy?.displayName || null,
      deletedAt: expense.deletedAt,
    };
  });

  return {
    period,
    summary: {
      revenueCents,
      costOfGoodsCents,
      grossProfitCents,
      expenseCents,
      netProfitCents: grossProfitCents - expenseCents,
    },
    entries: [...saleEntries, ...expenseEntries].sort(
      (left, right) => right.occurredAt.getTime() - left.occurredAt.getTime(),
    ),
  };
}

export async function createFinancialExpense(
  input: { category: string; amountCents: number; occurredDate: string; note: string },
  actor: { id: string },
  context: { ip?: string; userAgent?: string } = {},
) {
  const occurredAt = parseShanghaiDate(input.occurredDate);
  return db.$transaction(async (tx) => {
    const expense = await tx.financialExpense.create({
      data: {
        category: input.category,
        amountCents: input.amountCents,
        occurredAt,
        note: input.note,
        createdById: actor.id,
      },
    });
    await recordAudit(tx, {
      actorId: actor.id,
      action: "FINANCE_EXPENSE_CREATE",
      entityType: "FinancialExpense",
      entityId: expense.id,
      after: { category: input.category, amountCents: input.amountCents, occurredAt, note: input.note },
      note: input.note,
      ...context,
    });
    return expense;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function deleteFinancialExpense(
  id: string,
  actor: { id: string },
  context: { ip?: string; userAgent?: string } = {},
) {
  return db.$transaction(async (tx) => {
    const existing = await tx.financialExpense.findUnique({ where: { id } });
    if (!existing) throw new Error("成本记录不存在");
    if (existing.deletedAt) throw new Error("该成本记录已经删除");
    const deletedAt = new Date();
    const expense = await tx.financialExpense.update({
      where: { id },
      data: { deletedAt, deletedById: actor.id },
    });
    await recordAudit(tx, {
      actorId: actor.id,
      action: "FINANCE_EXPENSE_DELETE",
      entityType: "FinancialExpense",
      entityId: id,
      before: existing,
      after: { deletedAt, deletedById: actor.id },
      ...context,
    });
    return expense;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
