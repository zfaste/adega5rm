"use client";

import { Plus, Wine as WineIcon } from "lucide-react";
import { locationTone, shortLocation } from "../adega-locations";
import { Badge, Button, cx, Stepper } from "../../components/ui";
import { isLow, number, wineImage, wineName } from "../../lib/format";
import type { Wine } from "../../lib/types";
import { usePanel } from "./context";

export function BottlePhoto({ wine, className }: { wine: Wine | undefined; className?: string }) {
  const source = wine && wineImage(wine);
  return (
    <span className={cx("flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted", className)}>
      {source ? (
        <img loading="lazy" decoding="async" src={source} alt="" className="size-full object-contain p-1 mix-blend-multiply" />
      ) : (
        <WineIcon className="size-1/3 max-h-10 min-h-4 min-w-4 max-w-10 text-muted-foreground/50" aria-hidden />
      )}
    </span>
  );
}

export const LocationBadge = ({ location }: { location: string }) => <Badge tone={locationTone(location)}>{shortLocation(location)}</Badge>;

export function StockText({ wine }: { wine: Wine }) {
  if (wine.current_stock === 0) return <span className="font-semibold text-destructive">Esgotada</span>;
  return (
    <span className={cx("font-semibold tabular-nums", isLow(wine) && "text-amber-700")}>
      {number(wine.current_stock)}
      <span className="font-normal text-muted-foreground"> em estoque</span>
    </span>
  );
}

/** Coloca a garrafa na saída; depois disso vira o controle de quantidade. */
export function CartControl({ wine, className }: { wine: Wine; className?: string }) {
  const { cart, setQuantity } = usePanel();
  const line = cart.find((item) => item.wine.id === wine.id);
  if (line)
    return (
      <div className={cx("flex flex-wrap items-center justify-between gap-1", className)}>
        <Stepper value={line.quantity} max={wine.current_stock} onChange={(value) => setQuantity(wine.id, value)} label={`quantidade de ${wineName(wine)}`} />
        <Button variant="ghost" size="sm" className="px-2" onClick={() => setQuantity(wine.id, 0)}>Tirar</Button>
      </div>
    );
  return (
    <Button variant="secondary" className={cx("!h-9 !px-2", className)} disabled={wine.current_stock === 0} onClick={() => setQuantity(wine.id, 1)} aria-label={`Adicionar ${wineName(wine)} à saída`}>
      <Plus />
      Pôr na saída
    </Button>
  );
}
