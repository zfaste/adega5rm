import { NextResponse, type NextRequest } from "next/server";
import { sameOrderNumber } from "./movements";
import { ACCESS_COOKIE } from "./session-cookies";
import { SHIPMENT_STATUSES, type OrderFields, type Role, type ShipmentFields, type ShipmentStatus, type SupplyOrder } from "./types";

const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string => typeof value === "string" && uuid.test(value);
export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Erro com mensagem que pode ser mostrada para quem está usando o sistema. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type Session = { userId: string; institutionId: string; role: Role; rest: (path: string, init?: RequestInit) => Promise<Response> };

export async function getSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const headers = { apikey: key, Authorization: `Bearer ${token}` };
  const auth = await fetch(`${url}/auth/v1/user`, { headers, cache: "no-store" });
  if (!auth.ok) return null;
  const user = (await auth.json()) as { id: string };
  const rest: Session["rest"] = (path, init) =>
    fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, "Content-Type": "application/json", ...init?.headers }, cache: "no-store" });
  const response = await rest(`institution_members?select=institution_id,role&user_id=eq.${user.id}&is_active=eq.true&order=created_at.asc&limit=1`);
  const [member] = response.ok ? await response.json() : [];
  return member ? { userId: user.id, institutionId: member.institution_id, role: member.role, rest } : null;
}

/** Atende uma ação que altera dados: exige sessão válida e perfil que não seja só de consulta. */
export async function withOperator(request: NextRequest, handler: (session: Session) => Promise<NextResponse>) {
  try {
    const session = await getSession(request.cookies.get(ACCESS_COOKIE)?.value);
    if (!session) return fail("Sessão expirada. Entre novamente.", 401);
    if (session.role === "viewer") return fail("Seu perfil é somente para consulta.", 403);
    return await handler(session);
  } catch (error) {
    if (error instanceof UserError) return fail(error.message, error.status);
    console.error(error);
    return fail("Não foi possível concluir. Tente novamente.", 500);
  }
}

export async function rpc(session: Session, name: string, body: object) {
  const response = await session.rest(`rpc/${name}`, { method: "POST", body: JSON.stringify(body) });
  if (response.ok) return;
  const error = await response.json().catch(() => ({}));
  if (error.code === "PGRST202") throw new UserError("Esta função depende de uma atualização do banco de dados que ainda não foi aplicada.", 503);
  throw new UserError(error.message || "Não foi possível registrar a operação.");
}

export function parseOrder(data: Record<string, unknown>): OrderFields {
  const order = {
    order_number: text(data.order_number),
    order_year: Number(data.order_year),
    request_date: text(data.request_date),
    requesting_unit: text(data.requesting_unit),
    destination_unit: text(data.destination_unit),
    transport_unit: text(data.transport_unit),
    destination_ug: text(data.destination_ug),
    reference: text(data.reference),
    observations: text(data.observations),
    model: text(data.model) as OrderFields["model"],
  };
  const units = [order.requesting_unit, order.destination_unit, order.transport_unit, order.destination_ug];
  if (!order.order_number || order.order_number.length > 30) throw new UserError("Informe o número da ordem de fornecimento.");
  if (
    !Number.isInteger(order.order_year) || order.order_year < 2000 || order.order_year > 2100 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(order.request_date) || !["one", "two"].includes(order.model) ||
    units.some((unit) => unit.length > 200) || order.reference.length > 300 || order.observations.length > 3000
  ) throw new UserError("Confira os campos da ordem de fornecimento.");
  return order;
}

export async function assertOrderNumberFree(session: Session, order: OrderFields, movementId?: string) {
  const response = await session.rest(`supply_orders?select=movement_id,order_number&order_year=eq.${order.order_year}&institution_id=eq.${session.institutionId}`);
  if (!response.ok) throw new UserError("Não foi possível conferir a numeração das ordens. Tente novamente.", 500);
  const orders = (await response.json()) as Array<Pick<SupplyOrder, "movement_id" | "order_number">>;
  if (orders.some((other) => other.movement_id !== movementId && sameOrderNumber(other.order_number, order.order_number)))
    throw new UserError(`A ordem nº ${order.order_number}/${order.order_year} já foi usada em outra saída.`, 409);
}

export async function saveOrder(session: Session, movementId: string, order: OrderFields): Promise<SupplyOrder | null> {
  const response = await session.rest("supply_orders?on_conflict=movement_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ ...order, movement_id: movementId, institution_id: session.institutionId, updated_at: new Date().toISOString() }),
  });
  if (!response.ok) return null;
  return (await response.json())[0] ?? null;
}

export function parseShipment(data: Record<string, unknown>): ShipmentFields {
  const shipment = {
    destination: text(data.destination),
    contact: text(data.contact),
    transport: text(data.transport),
    notes: text(data.notes),
    status: text(data.status) as ShipmentStatus,
    wine_quantity: Number(data.wine_quantity),
    spirit_quantity: Number(data.spirit_quantity),
  };
  const badQuantity = (value: number) => !Number.isInteger(value) || value < 0 || value > 2147483647;
  if (
    !shipment.destination || shipment.destination.length > 200 || shipment.contact.length > 300 || shipment.transport.length > 300 || shipment.notes.length > 3000 ||
    !SHIPMENT_STATUSES.includes(shipment.status) || badQuantity(shipment.wine_quantity) || badQuantity(shipment.spirit_quantity)
  ) throw new UserError("Confira o destino e as quantidades do envio.");
  return shipment;
}
