export type FinancePeriod = "today" | "week" | "month" | "all";

export const FINANCE_EXPENSE_LABELS: Record<string, string> = {
  LABOR: "人工",
  FREIGHT: "运费",
  WATER: "水费",
  ELECTRICITY: "电费",
  ACCIDENTAL_LOSS: "意外损耗",
  OTHER: "其他",
};

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

function fromShanghaiParts(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day) - SHANGHAI_OFFSET_MS);
}

function shanghaiParts(date: Date) {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

export function financePeriodRange(period: FinancePeriod, now = new Date()) {
  if (period === "all") return {};
  const parts = shanghaiParts(now);
  let start: Date;
  let end: Date;
  if (period === "today") {
    start = fromShanghaiParts(parts.year, parts.month, parts.day);
    end = fromShanghaiParts(parts.year, parts.month, parts.day + 1);
  } else if (period === "week") {
    const daysFromMonday = (parts.weekday + 6) % 7;
    start = fromShanghaiParts(parts.year, parts.month, parts.day - daysFromMonday);
    end = fromShanghaiParts(parts.year, parts.month, parts.day - daysFromMonday + 7);
  } else {
    start = fromShanghaiParts(parts.year, parts.month, 1);
    end = fromShanghaiParts(parts.year, parts.month + 1, 1);
  }
  return { gte: start, lt: end };
}

export function parseShanghaiDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("发生日期格式不正确");
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = fromShanghaiParts(year, month, day);
  const verified = shanghaiParts(date);
  if (verified.year !== year || verified.month !== month || verified.day !== day) {
    throw new Error("发生日期不存在");
  }
  return date;
}

export function calculateSaleAmounts(unitSaleCents: number, unitPurchaseCents: number, quantity: number) {
  if (!Number.isInteger(unitSaleCents) || unitSaleCents <= 0) throw new Error("实际成交单价必须大于零");
  if (!Number.isInteger(unitPurchaseCents) || unitPurchaseCents <= 0) throw new Error("进货价必须大于零");
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error("销售数量必须大于零");
  const revenueCents = unitSaleCents * quantity;
  const costOfGoodsCents = unitPurchaseCents * quantity;
  return { revenueCents, costOfGoodsCents, grossProfitCents: revenueCents - costOfGoodsCents };
}
