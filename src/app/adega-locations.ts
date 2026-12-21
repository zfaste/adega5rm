// Locais físicos oficiais do estoque. "Localização a confirmar" é apenas um estado temporário da importação, não uma quarta adega.
export const ADEGA_LOCATIONS = ["Adega 1", "Adega 2", "Adega 5º B Sup"] as const;
export const PENDING_LOCATION = "Localização a confirmar";

export function isAdegaLocation(value: string): value is (typeof ADEGA_LOCATIONS)[number] {
  return ADEGA_LOCATIONS.some((location) => location === value);
}
