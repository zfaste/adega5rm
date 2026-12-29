"use client";

import { ArrowLeftRight, ClipboardCheck, FileDown, FileText, FileWarning, PackageMinus, PackagePlus, Pencil, SearchX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { DEPOT } from "../adega-locations";
import { Badge, Button, Empty, Modal, SearchInput, Segmented, Select, type Tone } from "../../components/ui";
import { errorMessage, send } from "../../lib/api-client";
import { bottles, formatDateTime, isoDate, labels, matches, number, plural, sum } from "../../lib/format";
import { canHaveOrder, kindLabel, nextOrderNumber, type Entry, type EntryKind } from "../../lib/movements";
import { tablePdf } from "../../lib/pdf";
import type { OrderFields as Order, SupplyOrder } from "../../lib/types";
import { BottlePhoto, LocationBadge } from "./bottle-parts";
import { openPdf } from "./checkout";
import { useAction, usePanel } from "./context";
import { OrderFields } from "./order-fields";

const KIND: Record<EntryKind, { icon: typeof PackagePlus; tone: Tone }> = {
  entrada: { icon: PackagePlus, tone: "green" },
  saida: { icon: PackageMinus, tone: "primary" },
  transferencia: { icon: ArrowLeftRight, tone: "sky" },
  ajuste: { icon: ClipboardCheck, tone: "amber" },
};

/** A ordem de fornecimento é o documento que o 5º B Sup assina, então só cobra o que saiu de lá. */
export const missesOrder = (entry: Entry) => canHaveOrder(entry) && !entry.order && entry.items.some((item) => item.location === DEPOT);

const entryTitle = (entry: Entry) => (entry.kind === "transferencia" ? `Para ${entry.title}` : entry.title);
const signed = (entry: Entry) => (entry.kind === "transferencia" ? "" : entry.items[0].direction === "entrada" ? "+" : "−") + number(entry.quantity);

export function EntryRow({ entry, onOpen }: { entry: Entry; onOpen: () => void }) {
  const { icon: Icon, tone } = KIND[entry.kind];
  const detail = [formatDateTime(entry.occurredAt), canHaveOrder(entry) ? (entry.items.length === 1 ? entry.items[0].name : labels(entry.items.length)) : entry.note].filter(Boolean).join(" · ");
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-1 py-3 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="hidden w-32 shrink-0 sm:block"><Badge tone={tone}><Icon aria-hidden />{kindLabel[entry.kind]}</Badge></span>
      <Icon className="size-4 shrink-0 text-muted-foreground sm:hidden" aria-label={kindLabel[entry.kind]} />
      <span className="mr-auto min-w-0">
        <span className="block truncate font-medium">{entryTitle(entry)}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      {entry.order && <Badge><FileText aria-hidden />{entry.order.order_number}/{entry.order.order_year}</Badge>}
      {missesOrder(entry) && <Badge tone="amber"><FileWarning aria-hidden /><span className="hidden sm:inline">Sem ordem</span></Badge>}
      <b className="w-14 shrink-0 text-right tabular-nums">{signed(entry)}</b>
    </button>
  );
}

const FILTERS: Array<{ value: string; label: string; test: (entry: Entry) => boolean }> = [
  { value: "tudo", label: "Tudo", test: () => true },
  { value: "entrada", label: "Entradas", test: (entry) => entry.kind === "entrada" },
  { value: "saida", label: "Saídas", test: (entry) => entry.kind === "saida" },
  { value: "transferencia", label: "Transferências", test: (entry) => entry.kind === "transferencia" },
  { value: "ajuste", label: "Ajustes", test: (entry) => entry.kind === "ajuste" },
  { value: "sem-ordem", label: "Sem ordem", test: missesOrder },
];
const PERIODS: Record<string, string> = { tudo: "Todo o período", "7": "Últimos 7 dias", "30": "Últimos 30 dias", "90": "Últimos 90 dias", ano: "Este ano" };

export function Movements() {
  const { entries } = usePanel();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("tudo");
  const filter = FILTERS.find((item) => item.value === params.get("filtro")) ?? FILTERS[0];
  const opened = entries.find((entry) => entry.anchor === params.get("registro"));

  const setParam = (name: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(name, value);
    else next.delete(name);
    window.history.replaceState(null, "", `/painel?${next}`);
  };

  const inPeriod = (entry: Entry) => {
    if (period === "tudo") return true;
    if (period === "ano") return isoDate(entry.occurredAt).slice(0, 4) === isoDate().slice(0, 4);
    return new Date(entry.occurredAt).getTime() >= Date.now() - Number(period) * 86_400_000;
  };
  const base = entries.filter((entry) => inPeriod(entry) && matches([entry.title, entry.note, entry.order && `ordem ${entry.order.order_number}/${entry.order.order_year}`, ...entry.items.map((item) => `${item.name} ${item.location}`)].join(" "), query));
  const shown = base.filter(filter.test);
  const moved = (kind: EntryKind) => sum(shown.filter((entry) => entry.kind === kind), (entry) => entry.quantity);
  const summary = [plural(shown.length, "lançamento"), `Entradas: ${number(moved("entrada"))}`, `Saídas: ${number(moved("saida"))}`, ...(moved("transferencia") ? [`Transferidas: ${number(moved("transferencia"))}`] : [])].join(" · ");

  const report = () =>
    tablePdf(
      "Relatório de Movimentações da Adega",
      `${filter.label} · ${PERIODS[period]}${query.trim() ? ` · Busca: ${query.trim()}` : ""}`,
      [{ label: "Data", width: 28 }, { label: "Tipo", width: 25 }, { label: "Destino / garrafas", width: 90 }, { label: "Ordem", width: 20 }, { label: "Qtd.", width: 14, align: "right" }],
      shown.map((entry) => [
        formatDateTime(entry.occurredAt).replace(",", ""),
        kindLabel[entry.kind],
        [canHaveOrder(entry) && entryTitle(entry), ...entry.items.map((item) => `${item.quantity} x ${item.name}${item.location ? ` (${item.location})` : ""}`), entry.note && `Obs.: ${entry.note}`].filter(Boolean).join("\n"),
        entry.order ? `${entry.order.order_number}/${entry.order.order_year}` : "-",
        String(entry.quantity),
      ]),
      summary,
    ).catch((error) => toast.error(errorMessage(error)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Tipo de movimentação" value={filter.value} onChange={(value) => setParam("filtro", value === "tudo" ? null : value)} options={FILTERS.map((item) => ({ value: item.value, label: item.label, count: base.filter(item.test).length }))} />
        <Button variant="outline" onClick={() => void report()} disabled={!shown.length}>
          <FileDown />
          Relatório em PDF
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
        <SearchInput label="Buscar por destino, garrafa ou nº da ordem" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Select aria-label="Período" value={period} onChange={(event) => setPeriod(event.target.value)}>
          {Object.entries(PERIODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      {shown.length ? (
        <>
          <p className="text-sm text-muted-foreground">{summary}</p>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-3 sm:px-4">
            {shown.map((entry) => <li key={entry.anchor}><EntryRow entry={entry} onOpen={() => setParam("registro", entry.anchor)} /></li>)}
          </ul>
        </>
      ) : (
        <Empty icon={SearchX} title="Nenhuma movimentação encontrada" />
      )}
      {opened && <EntryDialog key={opened.anchor} entry={opened} onClose={() => setParam("registro", null)} />}
    </div>
  );
}

function EntryDialog({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { canOperate } = usePanel();
  const [editing, setEditing] = useState(false);
  if (editing) return <OrderDialog entry={entry} onClose={() => setEditing(false)} />;
  const { icon: Icon, tone } = KIND[entry.kind];
  return (
    <Modal
      title={entryTitle(entry)}
      description={formatDateTime(entry.occurredAt)}
      onClose={onClose}
      footer={
        canHaveOrder(entry) &&
        (entry.order ? (
          <>
            {canOperate && <Button variant="outline" onClick={() => setEditing(true)}><Pencil />Editar ordem</Button>}
            <Button onClick={() => void openPdf(entry.order!, entry.items)}><FileDown />Baixar ordem nº {entry.order.order_number}/{entry.order.order_year}</Button>
          </>
        ) : (
          canOperate && <Button onClick={() => setEditing(true)}><FileText />Gerar ordem de fornecimento</Button>
        ))
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={tone}><Icon aria-hidden />{kindLabel[entry.kind]}</Badge>
        <span className="font-semibold">{bottles(entry.quantity)}</span>
        {missesOrder(entry) && <Badge tone="amber"><FileWarning aria-hidden />Sem ordem de fornecimento</Badge>}
      </div>
      {entry.note && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-muted p-3 text-sm">{entry.note}</p>}
      <ul className="mt-2 divide-y divide-border">
        {entry.items.map((item, index) => (
          <li key={item.wine?.id ?? index} className="flex items-center gap-3 py-3 text-sm">
            <BottlePhoto wine={item.wine} className="h-14 w-11" />
            <span className="mr-auto min-w-0 font-medium [overflow-wrap:anywhere]">{item.name}</span>
            {item.location && <LocationBadge location={item.location} />}
            <b className="w-10 text-right tabular-nums">{item.quantity}</b>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function OrderDialog({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { orders } = usePanel();
  const { busy, run } = useAction();
  const date = isoDate(entry.occurredAt);
  const isTransfer = entry.kind === "transferencia";
  const [order, setOrder] = useState<Order>(
    () =>
      entry.order ?? {
        order_number: nextOrderNumber(orders, Number(date.slice(0, 4))),
        order_year: Number(date.slice(0, 4)),
        request_date: date,
        requesting_unit: "5ª RM",
        destination_unit: isTransfer ? "5ª RM" : entry.title,
        transport_unit: "5ª RM",
        destination_ug: "",
        observations: [isTransfer && `Transferência para ${entry.title}.`, entry.note].filter(Boolean).join(" "),
        model: entry.items.length > 12 ? "two" : "one",
      },
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    let saved: SupplyOrder | null = null;
    await run(async () => {
      saved = (await send<{ order: SupplyOrder }>("/api/ordens", { ...order, movement_id: entry.anchor })).order;
    }, "Ordem salva.");
    if (!saved) return;
    onClose();
    await openPdf(saved, entry.items);
  };
  return (
    <Modal
      title="Ordem de fornecimento"
      description={`${entryTitle(entry)} · ${labels(entry.items.length)} · ${bottles(entry.quantity)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="order-form" disabled={busy}><FileDown />{busy ? "Salvando..." : "Salvar e baixar PDF"}</Button>
        </>
      }
    >
      <form id="order-form" onSubmit={submit}>
        <OrderFields withNote order={order} onChange={(change) => setOrder((current) => ({ ...current, ...change }))} />
      </form>
    </Modal>
  );
}
