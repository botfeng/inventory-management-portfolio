export const DEFAULT_WHOLESALE_MARKUP = 0.1;
export const DEFAULT_RETAIL_MARKUP = 0.25;
export const DEFAULT_ROUNDING_CENTS = 5_000;

export function roundPriceUp(valueCents: number, stepCents = DEFAULT_ROUNDING_CENTS): number {
  if (!Number.isFinite(valueCents) || valueCents < 0) {
    throw new Error("价格必须是非负数");
  }
  return Math.ceil(valueCents / stepCents) * stepCents;
}

export function suggestPrices(
  purchasePriceCents: number,
  options: {
    wholesaleMarkup?: number;
    retailMarkup?: number;
    roundingCents?: number;
  } = {},
) {
  const wholesaleMarkup = options.wholesaleMarkup ?? DEFAULT_WHOLESALE_MARKUP;
  const retailMarkup = options.retailMarkup ?? DEFAULT_RETAIL_MARKUP;
  const roundingCents = options.roundingCents ?? DEFAULT_ROUNDING_CENTS;
  return {
    wholesalePriceCents: roundPriceUp(
      Math.round(purchasePriceCents * (1 + wholesaleMarkup)),
      roundingCents,
    ),
    retailPriceCents: roundPriceUp(
      Math.round(purchasePriceCents * (1 + retailMarkup)),
      roundingCents,
    ),
  };
}

export function formatYuan(valueCents: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 0,
  }).format(valueCents / 100);
}
