export type TemperatureField =
  | "refrigeratedRange"
  | "frozenRange"
  | "highTemperatureRange";

export type TemperatureColumn = {
  field: TemperatureField;
  label: "冷藏" | "冷冻" | "高温";
};

type TemperatureProduct = Record<TemperatureField, string>;

const COLD_COLUMNS: TemperatureColumn[] = [
  { field: "refrigeratedRange", label: "冷藏" },
  { field: "frozenRange", label: "冷冻" },
];
const HIGH_COLUMN: TemperatureColumn = {
  field: "highTemperatureRange",
  label: "高温",
};

export function temperatureColumnsForProducts(
  products: TemperatureProduct[],
): TemperatureColumn[] {
  const hasColdTemperature = products.some(
    (product) => product.refrigeratedRange || product.frozenRange,
  );
  const hasHighTemperature = products.some(
    (product) => product.highTemperatureRange,
  );

  if (!hasColdTemperature && hasHighTemperature) return [HIGH_COLUMN];
  return hasHighTemperature ? [...COLD_COLUMNS, HIGH_COLUMN] : COLD_COLUMNS;
}
