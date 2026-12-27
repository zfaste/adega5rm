"use client";

import { Archive, Pencil, PackagePlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, Modal, Stepper } from "../../components/ui";
import { send } from "../../lib/api-client";
import { bottles, formatDateTime, money, plain, wineName, winePrice } from "../../lib/format";
import { kindLabel } from "../../lib/movements";
import type { Wine } from "../../lib/types";
import { BottleForm } from "./bottle-form";
import { BottlePhoto, CartControl, LocationBadge, StockText } from "./bottle-parts";
import { useAction, usePanel } from "./context";

export function BottleDialog({ wine, onClose }: { wine: Wine; onClose: () => void }) {
  const { wines, entries, canOperate, role, openWine, setQuantity } = usePanel();
  const { busy, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [entering, setEntering] = useState(false);
  const [quantity, setEntryQuantity] = useState(1);
  const [note, setNote] = useState("");
  const elsewhere = wines.filter((other) => other.id !== wine.id && plain(other.name) === plain(wine.name) && other.vintage === wine.vintage);
  const history = entries.flatMap((entry) => entry.items.filter((item) => item.wine?.id === wine.id).map((item) => ({ entry, item })));

  if (editing) return <BottleForm wine={wine} onClose={() => setEditing(false)} />;

  const enter = async (event: FormEvent) => {
    event.preventDefault();
    const done = await run(() => send("/api/wines", { action: "entry", wineId: wine.id, quantity, note }), `Entrada de ${bottles(quantity)} registrada.`);
    if (!done) return;
    setEntering(false);
    setEntryQuantity(1);
    setNote("");
  };
  const archive = async () => {
    if (!window.confirm(`Arquivar "${wineName(wine)}"? Ela sai do estoque, mas o histórico fica guardado.`)) return;
    const done = await run(() => send("/api/wines", { action: "archive", wineId: wine.id }), "Garrafa arquivada.");
    if (!done) return;
    setQuantity(wine.id, 0);
    onClose();
  };
  const facts = [
    ["Tipo", wine.wine_type || "Não informado"],
    ["Volume", wine.volume_ml ? `${wine.volume_ml} ml` : "Não informado"],
    ["Preço de referência", winePrice(wine) !== null ? money(winePrice(wine)!) : "Não informado"],
    ["Avisar quando chegar a", wine.minimum_stock ? bottles(wine.minimum_stock) : "Sem aviso"],
  ];

  return (
    <Modal
      title={wineName(wine)}
      onClose={onClose}
      footer={
        canOperate && (
          <>
            {role === "admin" && (
              <Button variant="danger" className="mr-auto" onClick={archive} disabled={busy}>
                <Archive />
                Arquivar
              </Button>
            )}
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil />
              Editar
            </Button>
            {!entering && (
              <Button variant="outline" onClick={() => setEntering(true)}>
                <PackagePlus />
                Registrar entrada
              </Button>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-5 sm:flex-row">
        <BottlePhoto wine={wine} className="h-64 w-full sm:w-44" />
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <LocationBadge location={wine.location} />
            <span className="text-lg"><StockText wine={wine} /></span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {elsewhere.length > 0 && (
            <div className="text-sm">
              <p className="mb-1.5 text-xs text-muted-foreground">Mesmo rótulo em outro lote ou adega</p>
              <div className="flex flex-wrap gap-2">
                {elsewhere.map((other) => (
                  <Button key={other.id} variant="outline" size="sm" onClick={() => openWine(other.id)}>
                    {other.location}: {other.current_stock}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {canOperate && !entering && <CartControl wine={wine} className="w-full" />}
          {entering && (
            <form onSubmit={enter} className="space-y-3 rounded-xl bg-muted p-3">
              <div className="flex items-center justify-between gap-3 text-sm font-medium">
                Quantas garrafas entraram?
                <Stepper value={quantity} onChange={setEntryQuantity} label="quantidade da entrada" />
              </div>
              <Field label="Observação">
                <Input value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder="Opcional. Ex.: compra, doação" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEntering(false)}>Cancelar</Button>
                <Button type="submit" disabled={busy}>{busy ? "Registrando..." : "Registrar entrada"}</Button>
              </div>
            </form>
          )}
        </div>
      </div>
      {wine.history_notes && (
        <section className="mt-5 text-sm">
          <h3 className="font-semibold">Observações</h3>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{wine.history_notes}</p>
        </section>
      )}
      <section className="mt-5 text-sm">
        <h3 className="font-semibold">Histórico</h3>
        {history.length ? (
          <ul className="mt-1 divide-y divide-border">
            {history.slice(0, 30).map(({ entry, item }) => (
              <li key={entry.anchor} className="flex items-baseline gap-3 py-2">
                <time className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatDateTime(entry.occurredAt)}</time>
                <span className="mr-auto min-w-0 [overflow-wrap:anywhere]">
                  {kindLabel[entry.kind]}
                  {entry.kind === "saida" || entry.kind === "transferencia" ? ` para ${entry.title}` : entry.note ? ` · ${entry.note}` : ""}
                </span>
                <b className="tabular-nums">{item.direction === "entrada" ? "+" : "−"}{item.quantity}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted-foreground">Nenhuma movimentação desde o cadastro.</p>
        )}
      </section>
    </Modal>
  );
}
