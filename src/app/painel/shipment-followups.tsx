"use client";

import { FormEvent, useEffect, useState } from "react";

const statuses = ["Em tratativas", "Aguardando transporte", "Transporte confirmado", "Enviado", "Entregue", "Cancelado"];
type Shipment = { id: string; destination: string; contact: string; wine_quantity: number; spirit_quantity: number; status: string; transport: string; notes: string };
type Update = { id: string; shipment_id: string; occurred_on: string; description: string };
type Draft = Omit<Shipment, "id">;
const empty = (): Draft => ({ destination: "", contact: "", wine_quantity: 0, spirit_quantity: 0, status: "Em tratativas", transport: "", notes: "" });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function ShipmentFollowups({ canOperate }: { canOperate: boolean }) {
  const [shipments, setShipments] = useState<Shipment[]>([]), [updates, setUpdates] = useState<Update[]>([]);
  const [selected, setSelected] = useState<string | null>(null), [editing, setEditing] = useState(false), [draft, setDraft] = useState<Draft>(empty());
  const [filter, setFilter] = useState("Todos"), [search, setSearch] = useState(""), [description, setDescription] = useState(""), [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [message, setMessage] = useState("");
  async function load() {
    try { const res = await fetch("/api/envios", { cache: "no-store" }); const data = await res.json(); if (!res.ok) throw new Error(data.error); setShipments(data.shipments); setUpdates(data.updates); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível carregar os envios."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function send(payload: object) {
    setSaving(true); setMessage("");
    try { const response = await fetch("/api/envios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); await load(); return data.record; }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); return null; }
    finally { setSaving(false); }
  }
  async function save(event: FormEvent) { event.preventDefault(); const record = await send({ action: selected ? "update" : "create", id: selected, ...draft }); if (record) { setSelected(record.id); setEditing(false); setMessage("Acompanhamento salvo."); } }
  async function addUpdate(event: FormEvent) { event.preventDefault(); const record = await send({ action: "event", id: selected, occurred_on: date, description }); if (record) { setDescription(""); setMessage("Tratativa registrada."); } }
  async function removeShipment() {
    if (!selected || !window.confirm("Excluir este acompanhamento? Ele deixará de aparecer na lista, mas seu histórico ficará preservado.")) return;
    const record = await send({ action: "delete", id: selected });
    if (record) { setSelected(null); setEditing(false); setMessage("Acompanhamento excluído."); }
  }
  const active = shipments.find((item) => item.id === selected);
  const visible = shipments.filter((item) => (filter === "Todos" || item.status === filter) && `${item.destination} ${item.contact}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  return <section className="shipment-panel">
    <div className="shipment-top"><div><h2>Acompanhamento de envios</h2><p>Organize os destinos e registre as tratativas até a entrega.</p></div>{canOperate && <button type="button" onClick={() => { setSelected(null); setDraft(empty()); setEditing(true); setMessage(""); }}>+ Novo acompanhamento</button>}</div>
    <p className="shipment-notice">As quantidades são para acompanhamento. A saída de garrafas deve ser registrada separadamente no estoque.</p>
    {message && <p role="status" className="shipment-message">{message}</p>}
    {editing ? <form className="shipment-form" onSubmit={save}><h3>{selected ? "Editar acompanhamento" : "Novo acompanhamento"}</h3><div className="shipment-fields">
      <label>Destino *<input required maxLength={200} value={draft.destination} onChange={(e) => setDraft({ ...draft, destination: e.target.value })} placeholder="Ex.: OM, cidade ou estado" /></label>
      <label>Contato<input maxLength={300} value={draft.contact} onChange={(e) => setDraft({ ...draft, contact: e.target.value })} placeholder="Nome, posto e contato" /></label>
      <label>Quantidade de vinhos<input type="number" min="0" max="2147483647" required value={draft.wine_quantity} onChange={(e) => setDraft({ ...draft, wine_quantity: e.target.valueAsNumber })} /></label>
      <label>Quantidade de destilados<input type="number" min="0" max="2147483647" required value={draft.spirit_quantity} onChange={(e) => setDraft({ ...draft, spirit_quantity: e.target.valueAsNumber })} /></label>
      <label>Situação<select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label>Transporte / oportunidade<input maxLength={300} value={draft.transport} onChange={(e) => setDraft({ ...draft, transport: e.target.value })} placeholder="Ex.: viatura, voo ou a definir" /></label>
      <label className="shipment-wide">Observações<textarea maxLength={3000} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></label>
    </div><div className="shipment-actions"><button disabled={saving} type="submit">{saving ? "Salvando..." : "Salvar"}</button><button className="secondary" type="button" onClick={() => setEditing(false)}>Cancelar</button></div></form> : active ? <div className="shipment-detail"><button className="secondary" type="button" onClick={() => { setSelected(null); setMessage(""); }}>← Voltar aos envios</button><div className="shipment-detail-head"><div><h3>{active.destination}</h3><span className="shipment-status">{active.status}</span></div>{canOperate && <div className="shipment-actions"><button className="secondary" type="button" disabled={saving} onClick={removeShipment}>Excluir acompanhamento</button><button type="button" onClick={() => { setDraft({ destination: active.destination, contact: active.contact, wine_quantity: active.wine_quantity, spirit_quantity: active.spirit_quantity, status: active.status, transport: active.transport, notes: active.notes }); setEditing(true); }}>Editar dados</button></div>}</div><p><b>Quantidades:</b> {active.wine_quantity} vinho(s) · {active.spirit_quantity} destilado(s)</p><p><b>Contato:</b> {active.contact || "Não informado"}</p><p><b>Transporte:</b> {active.transport || "A definir"}</p>{active.notes && <p className="shipment-pre"><b>Observações:</b> {active.notes}</p>}<h3>Linha do tempo</h3>
      {canOperate && <form className="shipment-event" onSubmit={addUpdate}><label>Data da tratativa<input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label><label>Registro<textarea required maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descreva a conversa, o ajuste ou a oportunidade de transporte" /></label><button type="submit" disabled={saving}>{saving ? "Salvando..." : "Registrar tratativa"}</button></form>}
      <div className="shipment-timeline">{updates.filter((u) => u.shipment_id === active.id).map((u) => <article key={u.id}><time>{u.occurred_on.split("-").reverse().join("/")}</time><p className="shipment-pre">{u.description}</p></article>)}{!updates.some((u) => u.shipment_id === active.id) && <p>Nenhuma tratativa registrada ainda.</p>}</div>
    </div> : <><div className="shipment-filters"><label>Buscar destino ou contato<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar" /></label><label>Situação<select value={filter} onChange={(e) => setFilter(e.target.value)}><option>Todos</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select></label></div>{loading ? <p>Carregando acompanhamentos...</p> : <div className="shipment-list">{visible.map((item) => <button className="shipment-card" type="button" key={item.id} onClick={() => { setSelected(item.id); setMessage(""); }}><strong>{item.destination}</strong><span className="shipment-status">{item.status}</span><span>{item.wine_quantity} vinho(s) · {item.spirit_quantity} destilado(s)</span><span>{item.contact || "Contato não informado"} · {item.transport || "Transporte a definir"}</span><b>Ver acompanhamento →</b></button>)}{!visible.length && <p>Nenhum acompanhamento encontrado.</p>}</div>}</>}
  </section>;
}
