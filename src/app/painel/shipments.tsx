"use client";

import { Pencil, Phone, Plus, Trash2, Truck, Wine as WineIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Empty, Field, Input, Modal, SearchInput, Segmented, Select, Textarea, type Tone } from "../../components/ui";
import { send } from "../../lib/api-client";
import { brDate, isoDate, matches, plural } from "../../lib/format";
import { SHIPMENT_STATUSES, type Shipment, type ShipmentFields, type ShipmentStatus } from "../../lib/types";
import { useAction, usePanel } from "./context";

export const shipmentTone = (status: ShipmentStatus): Tone =>
  status === "Entregue" ? "green" : status === "Cancelado" ? "neutral" : status === "Enviado" || status === "Transporte confirmado" ? "sky" : "amber";
const isDone = (item: Shipment) => item.status === "Entregue" || item.status === "Cancelado";
const load = (item: ShipmentFields) => [item.wine_quantity && plural(item.wine_quantity, "vinho"), item.spirit_quantity && plural(item.spirit_quantity, "destilado")].filter(Boolean).join(" · ") || "Quantidade a definir";
const fieldsOf = ({ destination, contact, wine_quantity, spirit_quantity, status, transport, notes }: Shipment): ShipmentFields => ({ destination, contact, wine_quantity, spirit_quantity, status, transport, notes });

export function Shipments() {
  const { shipments, shipmentUpdates, canOperate } = usePanel();
  const params = useSearchParams();
  const [view, setView] = useState<"andamento" | "encerrados">("andamento");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const opened = shipments.find((item) => item.id === params.get("envio"));
  const open = (id: string | null) => window.history.replaceState(null, "", id ? `/painel?tab=envios&envio=${id}` : "/painel?tab=envios");
  const found = shipments.filter((item) => matches(`${item.destination} ${item.contact} ${item.transport}`, query));
  const shown = found.filter((item) => isDone(item) === (view === "encerrados"));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Situação dos envios"
          value={view}
          onChange={setView}
          options={[
            { value: "andamento", label: "Em andamento", count: found.filter((item) => !isDone(item)).length },
            { value: "encerrados", label: "Encerrados", count: found.filter(isDone).length },
          ]}
        />
        <SearchInput label="Buscar destino ou contato" value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-52 flex-1" />
        {canOperate && <Button variant="outline" onClick={() => setCreating(true)}><Plus />Novo envio</Button>}
      </div>
      {shown.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((item) => {
            const last = shipmentUpdates.find((update) => update.shipment_id === item.id);
            return (
              <button key={item.id} type="button" onClick={() => open(item.id)} className="flex flex-col rounded-xl border border-border bg-card p-4 text-left text-sm shadow-xs transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex w-full items-start justify-between gap-2">
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{item.destination}</span>
                  <Badge tone={shipmentTone(item.status)}>{item.status}</Badge>
                </span>
                <span className="mt-3 space-y-1.5 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
                  <span className="flex items-center gap-2"><WineIcon aria-hidden />{load(item)}</span>
                  <span className="flex items-center gap-2"><Truck aria-hidden />{item.transport || "Transporte a definir"}</span>
                  <span className="flex items-center gap-2"><Phone aria-hidden />{item.contact || "Contato a definir"}</span>
                </span>
                {last && <span className="mt-3 line-clamp-2 w-full border-t border-border pt-3"><b className="font-semibold">{brDate(last.occurred_on)}</b> {last.description}</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <Empty icon={Truck} title={view === "andamento" ? "Nenhum envio em andamento" : "Nenhum envio encerrado"}>
          <p>Ao registrar uma saída, marque &quot;Acompanhar o envio&quot; para ele aparecer aqui.</p>
        </Empty>
      )}
      {creating && <ShipmentForm onClose={() => setCreating(false)} />}
      {opened && <ShipmentDialog key={opened.id} shipment={opened} onClose={() => open(null)} />}
    </div>
  );
}

function ShipmentDialog({ shipment, onClose }: { shipment: Shipment; onClose: () => void }) {
  const { shipmentUpdates, canOperate } = usePanel();
  const { busy, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(() => isoDate());
  const [description, setDescription] = useState("");
  if (editing) return <ShipmentForm shipment={shipment} onClose={() => setEditing(false)} />;
  const updates = shipmentUpdates.filter((item) => item.shipment_id === shipment.id);

  const addUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => send("/api/envios", { action: "event", id: shipment.id, occurred_on: date, description }), "Tratativa registrada.")) setDescription("");
  };
  const remove = async () => {
    if (!window.confirm("Excluir este envio da lista?")) return;
    if (await run(() => send("/api/envios", { action: "delete", id: shipment.id }), "Envio excluído.")) onClose();
  };
  return (
    <Modal
      title={shipment.destination}
      onClose={onClose}
      footer={
        canOperate && (
          <>
            <Button variant="danger" className="mr-auto" onClick={remove} disabled={busy}><Trash2 />Excluir</Button>
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil />Editar</Button>
          </>
        )
      }
    >
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        {canOperate ? (
          <Field label="Situação">
            <Select value={shipment.status} disabled={busy} onChange={(event) => void run(() => send("/api/envios", { action: "update", id: shipment.id, ...fieldsOf(shipment), status: event.target.value }), "Situação atualizada.")}>
              {SHIPMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
          </Field>
        ) : (
          <div><Badge tone={shipmentTone(shipment.status)}>{shipment.status}</Badge></div>
        )}
        <div><p className="text-xs text-muted-foreground">Quantidade</p><p className="font-medium">{load(shipment)}</p></div>
        <div><p className="text-xs text-muted-foreground">Contato</p><p className="font-medium">{shipment.contact || "A definir"}</p></div>
        <div><p className="text-xs text-muted-foreground">Transporte</p><p className="font-medium">{shipment.transport || "A definir"}</p></div>
        {shipment.notes && <p className="whitespace-pre-wrap text-muted-foreground sm:col-span-2">{shipment.notes}</p>}
      </div>
      <h3 className="mt-6 font-semibold">Tratativas</h3>
      {canOperate && (
        <form onSubmit={addUpdate} className="mt-3 space-y-3 rounded-xl bg-muted p-3">
          <Textarea required rows={2} maxLength={3000} aria-label="O que foi tratado" placeholder="O que foi tratado?" value={description} onChange={(event) => setDescription(event.target.value)} />
          <div className="flex flex-wrap justify-between gap-2">
            <Input required type="date" aria-label="Data da tratativa" className="!w-40" value={date} onChange={(event) => setDate(event.target.value)} />
            <Button type="submit" disabled={busy}>Registrar</Button>
          </div>
        </form>
      )}
      <ol className="mt-4 space-y-4 border-l-2 border-border pl-4 text-sm">
        {updates.map((item) => (
          <li key={item.id}>
            <time className="text-xs font-semibold text-primary">{brDate(item.occurred_on)}</time>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.description}</p>
          </li>
        ))}
        {!updates.length && <li className="text-muted-foreground">Nenhuma tratativa registrada.</li>}
      </ol>
    </Modal>
  );
}

function ShipmentForm({ shipment, onClose }: { shipment?: Shipment; onClose: () => void }) {
  const { busy, run } = useAction();
  const [form, setForm] = useState<ShipmentFields>(shipment ? fieldsOf(shipment) : { destination: "", contact: "", wine_quantity: 0, spirit_quantity: 0, status: "Em tratativas", transport: "", notes: "" });
  const set = (change: Partial<ShipmentFields>) => setForm((current) => ({ ...current, ...change }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => send("/api/envios", { action: shipment ? "update" : "create", id: shipment?.id, ...form }), "Envio salvo.")) onClose();
  };
  return (
    <Modal
      title={shipment ? "Editar envio" : "Novo envio"}
      description="Só acompanha o transporte. Não altera o estoque."
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="shipment-form" disabled={busy}>{busy ? "Salvando..." : "Salvar envio"}</Button></>}
    >
      <form id="shipment-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Destino" wide><Input required maxLength={200} value={form.destination} onChange={(event) => set({ destination: event.target.value })} placeholder="Ex.: OM, cidade ou estado" /></Field>
        <Field label="Contato"><Input maxLength={300} value={form.contact} onChange={(event) => set({ contact: event.target.value })} placeholder="Posto e nome" /></Field>
        <Field label="Transporte"><Input maxLength={300} value={form.transport} onChange={(event) => set({ transport: event.target.value })} placeholder="Ex.: viatura, voo" /></Field>
        <Field label="Vinhos"><Input required type="number" min={0} value={Number.isNaN(form.wine_quantity) ? "" : form.wine_quantity} onChange={(event) => set({ wine_quantity: event.target.valueAsNumber })} /></Field>
        <Field label="Destilados"><Input required type="number" min={0} value={Number.isNaN(form.spirit_quantity) ? "" : form.spirit_quantity} onChange={(event) => set({ spirit_quantity: event.target.valueAsNumber })} /></Field>
        <Field label="Situação" wide>
          <Select value={form.status} onChange={(event) => set({ status: event.target.value as ShipmentStatus })}>{SHIPMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}</Select>
        </Field>
        <Field label="Observações" wide><Textarea maxLength={3000} value={form.notes} onChange={(event) => set({ notes: event.target.value })} /></Field>
      </form>
    </Modal>
  );
}
