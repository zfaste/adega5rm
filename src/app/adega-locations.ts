// Locais físicos oficiais do estoque. "Localização a confirmar" é apenas um estado temporário da importação, não uma quarta adega.
export const ADEGA_LOCATIONS = ["Adega 1", "Adega 2", "Adega 5º B Sup"] as const;
export const PENDING_LOCATION = "Localização a confirmar";

export function isAdegaLocation(value: string): value is (typeof ADEGA_LOCATIONS)[number] {
  return ADEGA_LOCATIONS.some((location) => location === value);
}

/** Cor de cada adega, a mesma em todas as telas. */
export const locationTone = (location: string) =>
  location === "Adega 1" ? "primary" as const : location === "Adega 2" ? "amber" as const : location === "Adega 5º B Sup" ? "green" as const : "red" as const;
export const DEPOT = "Adega 5º B Sup";
/** Nome curto para etiquetas e botões. */
export const shortLocation = (location: string) => (location === DEPOT ? "5º B Sup" : location === PENDING_LOCATION ? "Sem adega" : location);
