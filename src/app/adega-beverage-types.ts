export const BEVERAGE_TYPES = ["Tinto", "Branco", "Rosé", "Espumante", "Destilado", "Fortificado"] as const;

export type BeverageType = typeof BEVERAGE_TYPES[number];

export const BEVERAGE_FILTERS: Array<{ value: "all" | Lowercase<BeverageType>; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "tinto", label: "Tintos" },
  { value: "branco", label: "Brancos" },
  { value: "rosé", label: "Rosés" },
  { value: "espumante", label: "Espumantes" },
  { value: "destilado", label: "Destilados" },
  { value: "fortificado", label: "Fortificados" },
];
