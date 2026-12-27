import type { Wine } from "./types";

const timeZone = "America/Sao_Paulo";
export const formatDateTime = (value: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(value));
export const isoDate = (value: string | Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
export const brDate = (value: string) => value.split("-").reverse().join("/");
export const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const number = (value: number) => value.toLocaleString("pt-BR");
export const plural = (count: number, one: string, many = `${one}s`) => `${number(count)} ${count === 1 ? one : many}`;
export const bottles = (count: number) => plural(count, "garrafa");
export const labels = (count: number) => plural(count, "rótulo");

/** Texto sem acento e em minúsculas, para a busca encontrar "rose" e "Rosé". */
export const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const matches = (text: string, query: string) => {
  const target = plain(text);
  return plain(query).split(/\s+/).filter(Boolean).every((term) => target.includes(term));
};

export const wineName = (wine: Pick<Wine, "name" | "vintage">) =>
  wine.vintage && !wine.name.includes(String(wine.vintage)) ? `${wine.name} ${wine.vintage}` : wine.name;
export const winePrice = (wine: Wine) => wine.reference_price ?? wine.unit_value;
export const wineImage = (wine: Wine) =>
  wine.image_path ? `/api/wine-image?path=${encodeURIComponent(wine.image_path)}` : wine.image_url ? `/api/wine-image?url=${encodeURIComponent(wine.image_url)}` : null;
export const isSpirit = (wine: Wine) => plain(wine.wine_type ?? "") === "destilado";
/** Mínimo zero significa "sem aviso"; o item esgotado é tratado à parte. */
export const isLow = (wine: Wine) => wine.current_stock > 0 && wine.minimum_stock > 0 && wine.current_stock <= wine.minimum_stock;
export const sum = <T,>(list: T[], pick: (item: T) => number) => list.reduce((total, item) => total + pick(item), 0);
