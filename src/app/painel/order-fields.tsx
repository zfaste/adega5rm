"use client";

import { ChevronDown } from "lucide-react";
import { Field, Input, Select, Textarea } from "../../components/ui";
import type { OrderFields as Order } from "../../lib/types";
import { usePanel } from "./context";

export const NOTE_PLACEHOLDER = "Quem retirou e para quê";

/** `withNote`: mostra a observação aqui. Na Nova saída ela já é um campo da própria saída. */
export function OrderFields({ order, onChange, withNote }: { order: Order; onChange: (change: Partial<Order>) => void; withNote?: boolean }) {
  const { orders } = usePanel();
  const text = (name: Exclude<keyof Order, "order_year" | "model">) => ({ value: order[name], onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }) });
  // Sugere as OMs já usadas em ordens anteriores.
  const units = [...new Set(orders.flatMap((item) => [item.destination_unit, item.transport_unit, item.requesting_unit, item.destination_ug]).filter(Boolean))].sort();
  // A numeração recomeça a cada ano, então o ano acompanha a data.
  const changeDate = (date: string) => onChange(date ? { request_date: date, order_year: Number(date.slice(0, 4)) } : { request_date: date });
  return (
    <div className="space-y-4">
      <datalist id="om-usadas">{units.map((unit) => <option key={unit} value={unit} />)}</datalist>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Número"><Input required maxLength={30} {...text("order_number")} /></Field>
        <Field label="Data"><Input required type="date" min="2000-01-01" max="2100-12-31" value={order.request_date} onChange={(event) => changeDate(event.target.value)} /></Field>
      </div>
      {withNote && <Field label="Observação"><Textarea rows={3} maxLength={3000} placeholder={NOTE_PLACEHOLDER} {...text("observations")} /></Field>}
      <details className="group rounded-xl border border-border">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="mr-auto">
            <span className="block text-sm font-medium">Mais dados da ordem</span>
            <span className="block text-xs text-muted-foreground">OM solicitante, destino e transporte, e UG.</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
          <Field label="OM solicitante"><Input list="om-usadas" maxLength={200} {...text("requesting_unit")} /></Field>
          <Field label="OM destino"><Input list="om-usadas" maxLength={200} {...text("destination_unit")} /></Field>
          <Field label="OM transporte"><Input list="om-usadas" maxLength={200} {...text("transport_unit")} /></Field>
          <Field label="UG destino"><Input list="om-usadas" maxLength={200} {...text("destination_ug")} /></Field>
          <Field label="Lista de garrafas no PDF" wide>
            <Select value={order.model} onChange={(event) => onChange({ model: event.target.value as Order["model"] })}>
              <option value="one">Em uma coluna</option>
              <option value="two">Em duas colunas</option>
            </Select>
          </Field>
        </div>
      </details>
    </div>
  );
}
