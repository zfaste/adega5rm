"use client";

import { ArrowLeftRight, CircleCheckBig, FileDown, FileText, PackageMinus, PackageOpen, Trash2, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ADEGA_LOCATIONS, DEPOT } from "../adega-locations";
import { Button, cx, Empty, Field, Input, Panel, SearchInput, Segmented, Select, Stepper, Textarea } from "../../components/ui";
import { errorMessage, send } from "../../lib/api-client";
import { bottles, isoDate, isSpirit, labels, matches, sum, wineName } from "../../lib/format";
import { nextOrderNumber } from "../../lib/movements";
import { supplyOrderPdf } from "../../lib/pdf";
import type { OrderFields as Order, SupplyOrder } from "../../lib/types";
import { BottlePhoto, LocationBadge } from "./bottle-parts";
import { useAction, usePanel } from "./context";
import { NOTE_PLACEHOLDER, OrderFields } from "./order-fields";

type Finished = { title: string; total: number; order: SupplyOrder | null; items: Array<{ name: string; quantity: number }> };
export const openPdf = (order: Order, items: Finished["items"]) =>
  supplyOrderPdf(order, items).catch((error) => toast.error(`O PDF não foi gerado: ${errorMessage(error)}`));

function Toggle({ icon: Icon, label, hint, checked, onChange }: { icon: typeof Truck; label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span className="mr-auto">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
    </label>
  );
}

export function Checkout() {
  const { wines, cart, setQuantity, clearCart, orders, entries, go } = usePanel();
  const { busy, run } = useAction();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"saida" | "transferencia">("saida");
  const [destination, setDestination] = useState("");
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [wantsOrder, setWantsOrder] = useState<boolean | null>(null);
  const [orderEdits, setOrderEdits] = useState<Partial<Order>>({});
  const [wantsShipment, setWantsShipment] = useState(false);
  const [contact, setContact] = useState("");
  const [transport, setTransport] = useState("");
  const [finished, setFinished] = useState<Finished | null>(null);

  const total = sum(cart, (line) => line.quantity);
  const isTransfer = type === "transferencia";
  // O que sai do 5º B Sup precisa da ordem assinada; nas outras adegas ela é opcional.
  const makesOrder = wantsOrder ?? cart.some((line) => line.wine.location === DEPOT);
  const today = isoDate();
  const year = orderEdits.order_year ?? Number(today.slice(0, 4));
  const order: Order = {
    order_number: nextOrderNumber(orders, year),
    order_year: year,
    request_date: today,
    requesting_unit: "5ª RM",
    destination_unit: isTransfer ? "5ª RM" : destination,
    transport_unit: "5ª RM",
    destination_ug: "",
    observations: [isTransfer && target && `Transferência para ${target}.`, note].filter(Boolean).join(" "),
    model: cart.length > 12 ? "two" : "one",
    ...orderEdits,
  };
  const found = query.trim() ? wines.filter((wine) => wine.current_stock > 0 && !cart.some((line) => line.wine.id === wine.id) && matches(`${wineName(wine)} ${wine.wine_type ?? ""} ${wine.location}`, query)).slice(0, 8) : [];
  const alreadyThere = isTransfer ? cart.filter((line) => line.wine.location === target) : [];
  const destinations = [...new Set(entries.filter((entry) => entry.kind === "saida").map((entry) => entry.title))].slice(0, 50);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (alreadyThere.length) return toast.error(`${wineName(alreadyThere[0].wine)} já está na ${target}. Tire da lista para continuar.`);
    const items = cart.map((line) => ({ name: wineName(line.wine), quantity: line.quantity }));
    let result: Finished | null = null;
    const spirits = sum(cart.filter((line) => isSpirit(line.wine)), (line) => line.quantity);
    await run(async () => {
      const response = await send<{ order: SupplyOrder | null; warnings: string[] }>("/api/wines", {
        action: "issue",
        type,
        destination,
        target,
        note,
        items: cart.map((line) => ({ wineId: line.wine.id, quantity: line.quantity })),
        order: makesOrder ? order : null,
        shipment: !isTransfer && wantsShipment ? { destination, contact, transport, notes: "", status: "Em tratativas", wine_quantity: total - spirits, spirit_quantity: spirits } : null,
      });
      response.warnings.forEach((warning) => toast.warning(warning, { duration: 12000 }));
      result = { title: isTransfer ? `Transferência para ${target}` : destination, total, order: response.order, items };
    });
    if (!result) return;
    const done: Finished = result;
    setFinished(done);
    clearCart();
    setDestination("");
    setTarget("");
    setNote("");
    setWantsOrder(null);
    setOrderEdits({});
    setWantsShipment(false);
    setContact("");
    setTransport("");
    window.scrollTo(0, 0);
    if (done.order) await openPdf(done.order, done.items);
  };

  if (finished)
    return (
      <Panel className="mx-auto max-w-xl py-10 text-center sm:py-12">
        <CircleCheckBig className="mx-auto size-10 text-emerald-700" aria-hidden />
        <h2 className="mt-4 text-lg font-semibold">Estoque atualizado</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {finished.title} · {bottles(finished.total)}
          {finished.order && ` · Ordem nº ${finished.order.order_number}/${finished.order.order_year}`}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {finished.order && (
            <Button variant="outline" onClick={() => void openPdf(finished.order!, finished.items)}>
              <FileDown />
              Baixar a ordem de novo
            </Button>
          )}
          <Button variant="outline" onClick={() => go("movimentacoes")}>Ver movimentações</Button>
          <Button onClick={() => setFinished(null)}>Fazer outra saída</Button>
        </div>
      </Panel>
    );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <Panel title="Garrafas" icon={PackageOpen} action={cart.length > 0 && <Button variant="ghost" size="sm" onClick={clearCart}>Esvaziar</Button>}>
        <SearchInput label="Buscar garrafa para adicionar" value={query} onChange={(event) => setQuery(event.target.value)} />
        {query.trim() && (
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {found.map((wine) => (
              <li key={wine.id}>
                <button type="button" onClick={() => { setQuantity(wine.id, 1); setQuery(""); }} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <BottlePhoto wine={wine} className="h-10 w-8" />
                  <span className="mr-auto min-w-0 truncate font-medium">{wineName(wine)}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{wine.current_stock}</span>
                  <LocationBadge location={wine.location} />
                </button>
              </li>
            ))}
            {!found.length && <li className="px-3 py-3 text-sm text-muted-foreground">Nenhuma garrafa com estoque encontrada.</li>}
          </ul>
        )}
        {cart.length ? (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {cart.map(({ wine, quantity }) => (
              <li key={wine.id} className="flex flex-wrap items-center gap-3 py-3">
                <BottlePhoto wine={wine} className="h-16 w-12" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold [overflow-wrap:anywhere]">{wineName(wine)}</p>
                  <p className={cx("mt-1 flex flex-wrap items-center gap-2 text-xs", alreadyThere.some((line) => line.wine.id === wine.id) ? "text-destructive" : "text-muted-foreground")}>
                    <LocationBadge location={wine.location} />
                    {alreadyThere.some((line) => line.wine.id === wine.id) ? "Já está nesta adega" : `Restam ${wine.current_stock - quantity}`}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  <Stepper value={quantity} max={wine.current_stock} onChange={(value) => setQuantity(wine.id, value)} label={`quantidade de ${wineName(wine)}`} />
                  <Button variant="ghost" size="icon" aria-label={`Tirar ${wineName(wine)}`} onClick={() => setQuantity(wine.id, 0)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          !query.trim() && (
            <div className="mt-4">
              <Empty icon={PackageOpen} title="Nenhuma garrafa ainda">
                <p>Busque acima ou escolha pelas fotos.</p>
                <Button variant="outline" className="mt-4" onClick={() => go("estoque")}>Escolher no estoque</Button>
              </Empty>
            </div>
          )
        )}
      </Panel>

      <form onSubmit={submit} className="space-y-5">
        <Panel className="space-y-4">
          <Segmented
            label="Tipo de saída"
            value={type}
            onChange={setType}
            options={[{ value: "saida", label: <><PackageMinus aria-hidden />Saída</> }, { value: "transferencia", label: <><ArrowLeftRight aria-hidden />Transferência</> }]}
          />
          {isTransfer ? (
            <Field label="Adega que vai receber">
              <Select required value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">Selecione</option>
                {ADEGA_LOCATIONS.map((item) => <option key={item}>{item}</option>)}
              </Select>
            </Field>
          ) : (
            <Field label="Destino">
              <Input required list="destinos" maxLength={200} value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="Ex.: Jantar da 5ª RM" />
              <datalist id="destinos">{destinations.map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
          )}
          <Field label="Observação"><Textarea rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder={NOTE_PLACEHOLDER} /></Field>
        </Panel>

        <Panel className="space-y-4">
          <Toggle icon={FileText} label="Gerar ordem de fornecimento" hint="Necessária para retirar do 5º B Sup." checked={makesOrder} onChange={setWantsOrder} />
          {makesOrder && <OrderFields order={order} onChange={(change) => setOrderEdits((current) => ({ ...current, ...change }))} />}
        </Panel>

        {!isTransfer && (
          <Panel className="space-y-4">
            <Toggle icon={Truck} label="Acompanhar o envio" hint="Cria o registro em Envios com estas quantidades." checked={wantsShipment} onChange={setWantsShipment} />
            {wantsShipment && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Contato"><Input maxLength={300} value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Posto e nome" /></Field>
                <Field label="Transporte"><Input maxLength={300} value={transport} onChange={(event) => setTransport(event.target.value)} placeholder="Ex.: viatura, voo" /></Field>
              </div>
            )}
          </Panel>
        )}

        <Button type="submit" className="w-full" disabled={busy || !cart.length}>
          {busy ? "Registrando..." : `${isTransfer ? "Transferir" : "Registrar saída"}${cart.length ? ` · ${bottles(total)}` : ""}`}
        </Button>
        {cart.length > 0 && <p className="text-center text-xs text-muted-foreground">{labels(cart.length)}. O estoque é baixado na hora{makesOrder ? " e o PDF da ordem é gerado" : ""}.</p>}
      </form>
    </div>
  );
}
