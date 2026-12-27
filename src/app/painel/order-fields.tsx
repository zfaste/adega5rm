"use client";

import { Field, Input, Select, Textarea } from "../../components/ui";
import type { OrderFields as Order } from "../../lib/types";
import { usePanel } from "./context";

export function OrderFields({ order, onChange }: { order: Order; onChange: (change: Partial<Order>) => void }) {
  const { orders } = usePanel();
  const text = (name: Exclude<keyof Order, "order_year" | "model">) => ({ value: order[name], onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }) });
  // Sugere as OMs já usadas em ordens anteriores.
  const units = [...new Set(orders.flatMap((item) => [item.destination_unit, item.transport_unit, item.requesting_unit, item.destination_ug]).filter(Boolean))].sort();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <datalist id="om-usadas">{units.map((unit) => <option key={unit} value={unit} />)}</datalist>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Número"><Input required maxLength={30} {...text("order_number")} /></Field>
        <Field label="Ano"><Input required type="number" min={2000} max={2100} value={order.order_year || ""} onChange={(event) => onChange({ order_year: Number(event.target.value) })} /></Field>
      </div>
      <Field label="Data da solicitação"><Input required type="date" {...text("request_date")} /></Field>
      <Field label="OM solicitante"><Input list="om-usadas" maxLength={200} {...text("requesting_unit")} /></Field>
      <Field label="OM destino"><Input list="om-usadas" maxLength={200} {...text("destination_unit")} /></Field>
      <Field label="OM transporte"><Input list="om-usadas" maxLength={200} {...text("transport_unit")} /></Field>
      <Field label="UG destino"><Input list="om-usadas" maxLength={200} {...text("destination_ug")} /></Field>
      <Field label="Referência"><Input maxLength={300} {...text("reference")} /></Field>
      <Field label="Modelo">
        <Select value={order.model} onChange={(event) => onChange({ model: event.target.value as Order["model"] })}>
          <option value="one">Uma coluna</option>
          <option value="two">Duas colunas</option>
        </Select>
      </Field>
      <Field label="Observações da ordem" wide><Textarea maxLength={3000} {...text("observations")} /></Field>
    </div>
  );
}
