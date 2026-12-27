"use client";

import { ClipboardCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ADEGA_LOCATIONS, shortLocation } from "../adega-locations";
import { Badge, Button, cx, Empty, Input, Modal, SearchInput, Segmented } from "../../components/ui";
import { send } from "../../lib/api-client";
import { labels, matches, wineName } from "../../lib/format";
import { BottlePhoto } from "./bottle-parts";
import { useAction, usePanel } from "./context";

/** O saldo é guardado junto com a contagem para perceber se alguém mexeu no estoque nesse meio-tempo. */
type Count = { counted: string; expected: number };

export function StockCount() {
  const { wines } = usePanel();
  const { busy, run } = useAction();
  const [location, setLocation] = useState<string>(ADEGA_LOCATIONS[0]);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState<Record<string, Count>>({});
  const [confirming, setConfirming] = useState(false);

  const own = wines.filter((wine) => wine.location === location);
  const shown = own.filter((wine) => matches(wineName(wine), query));
  const done = own.flatMap((wine) => {
    const count = counts[wine.id];
    return count && /^\d+$/.test(count.counted) ? [{ wine, counted: Number(count.counted), expected: count.expected }] : [];
  });
  const different = done.filter((item) => item.counted !== item.expected);

  const setCount = (wineId: string, stock: number, counted: string) =>
    setCounts((current) => {
      const next = { ...current, [wineId]: { counted, expected: stock } };
      if (!counted) delete next[wineId];
      return next;
    });
  const confirm = async () => {
    await run(async () => {
      const result = await send<{ adjusted: string[]; problems: string[] }>("/api/wines", {
        action: "count",
        items: different.map((item) => ({ wineId: item.wine.id, expected: item.expected, counted: item.counted })),
      });
      result.problems.forEach((problem) => toast.warning(problem, { duration: 12000 }));
      if (result.adjusted.length) toast.success(`Estoque acertado em ${labels(result.adjusted.length)}.`);
      setCounts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !done.some((item) => item.wine.id === id))));
      setConfirming(false);
    });
  };

  return (
    <div className="space-y-4 pb-20">
      <p className="text-sm text-muted-foreground">Conte as garrafas na adega e digite o que encontrou. O que ficar em branco não muda.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Adega" value={location} onChange={setLocation} options={ADEGA_LOCATIONS.map((item) => ({ value: item as string, label: shortLocation(item), count: wines.filter((wine) => wine.location === item).length }))} />
        <SearchInput label="Buscar garrafa" value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-52 flex-1" />
      </div>
      {shown.length ? (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-3 sm:px-4">
          {shown.map((wine) => {
            const count = counts[wine.id];
            const item = done.find((entry) => entry.wine.id === wine.id);
            const difference = item ? item.counted - item.expected : 0;
            return (
              <li key={wine.id} className="flex items-center gap-3 py-2.5 text-sm">
                <BottlePhoto wine={wine} className="h-12 w-9" />
                <span className="mr-auto min-w-0">
                  <span className="block font-medium [overflow-wrap:anywhere]">{wineName(wine)}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">No sistema: {count?.expected ?? wine.current_stock}</span>
                </span>
                {item && <Badge tone={difference ? "amber" : "green"}>{difference ? `${difference > 0 ? "+" : "−"}${Math.abs(difference)}` : "Confere"}</Badge>}
                <Input type="number" inputMode="numeric" min={0} step={1} aria-label={`Contagem de ${wineName(wine)}`} placeholder="Qtd." value={count?.counted ?? ""} onChange={(event) => setCount(wine.id, wine.current_stock, event.target.value)} className="no-spin !w-24 shrink-0 text-center" />
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={ClipboardCheck} title={own.length ? "Nenhuma garrafa encontrada" : "Nenhuma garrafa cadastrada nesta adega"} />
      )}
      {done.length > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-border bg-card p-3 pl-5 shadow-xl md:left-64">
          <p className="mr-auto text-sm">
            <span className="block font-semibold">{done.length} de {own.length} conferidos</span>
            <span className={cx(different.length ? "text-amber-800" : "text-muted-foreground")}>{different.length ? `${labels(different.length)} com diferença` : "Tudo confere até aqui"}</span>
          </p>
          <Button disabled={!different.length} onClick={() => setConfirming(true)}>Acertar estoque</Button>
        </div>
      )}
      {confirming && (
        <Modal
          title={`Acertar o estoque da ${location}`}
          description="Cada diferença fica registrada em Movimentações como ajuste."
          onClose={() => setConfirming(false)}
          footer={<><Button variant="ghost" onClick={() => setConfirming(false)}>Voltar</Button><Button onClick={confirm} disabled={busy}>{busy ? "Acertando..." : "Confirmar ajustes"}</Button></>}
        >
          <ul className="divide-y divide-border text-sm">
            {different.map((item) => (
              <li key={item.wine.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 font-medium">{wineName(item.wine)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">de {item.expected} para <b className="text-foreground">{item.counted}</b></span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
