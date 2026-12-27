import { sum, wineName } from "./format";
import { COUNT_REFERENCE, TRANSFER_PREFIX, type MovementRecord, type OrderFields, type SupplyOrder, type Wine } from "./types";

export type EntryKind = "entrada" | "saida" | "transferencia" | "ajuste";
export type EntryItem = { wine: Wine | undefined; name: string; location: string; quantity: number; direction: "entrada" | "saida" };
/** Um lançamento: tudo o que foi registrado de uma vez só, mesmo com vários rótulos. */
export type Entry = {
  /** Movimento ao qual a ordem de fornecimento fica ligada: o menor id entre as saídas do lançamento. */
  anchor: string;
  kind: EntryKind;
  occurredAt: string;
  title: string;
  note: string | null;
  items: EntryItem[];
  quantity: number;
  order: SupplyOrder | undefined;
};

export const kindLabel: Record<EntryKind, string> = { entrada: "Entrada", saida: "Saída", transferencia: "Transferência", ajuste: "Ajuste" };

const kindOf = (movement: MovementRecord): EntryKind =>
  movement.guide_reference?.startsWith(TRANSFER_PREFIX) ? "transferencia" : movement.guide_reference === COUNT_REFERENCE ? "ajuste" : movement.kind;

export function groupMovements(movements: MovementRecord[], wines: Wine[], orders: SupplyOrder[]): Entry[] {
  const wineById = new Map(wines.map((wine) => [wine.id, wine]));
  const orderByMovement = new Map(orders.map((order) => [order.movement_id, order]));
  const groups = new Map<string, MovementRecord[]>();
  for (const movement of movements) {
    const kind = kindOf(movement);
    // O lote é gravado em uma única transação, então todos os itens têm exatamente o mesmo horário.
    const reference = movement.guide_reference || (movement.kind === "saida" ? movement.note : null);
    const key = kind === "entrada" || kind === "ajuste" || !reference ? movement.id : `${kind}:${reference}:${movement.occurred_at}`;
    const group = groups.get(key);
    if (group) group.push(movement);
    else groups.set(key, [movement]);
  }
  return [...groups.values()].map((group) => {
    const first = group[0];
    const kind = kindOf(first);
    // Na transferência cada garrafa gera uma saída e uma entrada; mostrar as duas dobraria o total.
    const shown = kind === "transferencia" ? group.filter((movement) => movement.kind === "saida") : group;
    const items = shown.map((movement) => {
      const wine = wineById.get(movement.wine_id);
      return { wine, name: wine ? wineName(wine) : "Garrafa removida", location: wine?.location ?? "", quantity: movement.quantity, direction: movement.kind };
    });
    const anchor = shown.map((movement) => movement.id).sort()[0] ?? first.id;
    const title =
      kind === "saida" ? first.guide_reference || first.note || "Saída sem destino"
      : kind === "transferencia" ? first.guide_reference!.slice(TRANSFER_PREFIX.length)
      : items[0].name;
    return {
      anchor,
      kind,
      occurredAt: first.occurred_at,
      title,
      note: kind === "saida" && !first.guide_reference ? null : first.note,
      items,
      quantity: sum(items, (item) => item.quantity),
      order: orderByMovement.get(anchor),
    };
  });
}

/** Só saídas e transferências retiram garrafas de uma adega e podem ter ordem de fornecimento. */
export const canHaveOrder = (entry: Entry) => entry.kind === "saida" || entry.kind === "transferencia";

export const sameOrderNumber = (a: string, b: string) => {
  const clean = (value: string) => value.trim().toLowerCase().replace(/^0+(?=\d)/, "");
  return clean(a) === clean(b);
};

export function nextOrderNumber(orders: Array<Pick<OrderFields, "order_number" | "order_year">>, year: number) {
  const used = orders.filter((order) => order.order_year === year).map((order) => Number.parseInt(order.order_number, 10)).filter(Number.isFinite);
  return String(Math.max(0, ...used) + 1).padStart(2, "0");
}

/** Itens da ordem: lotes do mesmo rótulo aparecem somados em uma linha só. */
export function orderItems(items: Array<{ name: string; quantity: number }>) {
  const merged = new Map<string, number>();
  for (const item of items) merged.set(item.name, (merged.get(item.name) ?? 0) + item.quantity);
  return [...merged].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
