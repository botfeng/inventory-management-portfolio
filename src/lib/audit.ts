import type { Prisma } from "@prisma/client";

type AuditInput = {
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  note?: string;
  ip?: string;
  userAgent?: string;
};

function auditJson(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return JSON.stringify(value, (_key, item) => (item instanceof Date ? item.toISOString() : item));
}

export async function recordAudit(tx: Prisma.TransactionClient, input: AuditInput) {
  return tx.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeJson: auditJson(input.before),
      afterJson: auditJson(input.after),
      note: input.note,
      ip: input.ip,
      userAgent: input.userAgent,
    },
  });
}
