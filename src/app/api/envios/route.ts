import { NextRequest, NextResponse } from "next/server";

const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const statuses = ["Em tratativas", "Aguardando transporte", "Transporte confirmado", "Enviado", "Entregue", "Cancelado"];

async function session(request: NextRequest) {
  const token = request.cookies.get("adega_access_token")?.value;
  if (!token) return null;
  const headers = { apikey: key, Authorization: `Bearer ${token}` };
  const auth = await fetch(`${url}/auth/v1/user`, { headers, cache: "no-store" });
  if (!auth.ok) return null;
  const user = await auth.json();
  const response = await fetch(`${url}/rest/v1/institution_members?select=institution_id,role&user_id=eq.${encodeURIComponent(user.id)}&is_active=eq.true&order=created_at.asc&limit=1`, { headers, cache: "no-store" });
  const [member] = response.ok ? await response.json() : [];
  return member ? { headers, institution: member.institution_id as string, role: member.role as string } : null;
}

export async function GET(request: NextRequest) {
  const s = await session(request);
  if (!s) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  const [shipments, updates] = await Promise.all([
    fetch(`${url}/rest/v1/shipment_followups?select=*&deleted_at=is.null&institution_id=eq.${encodeURIComponent(s.institution)}&order=created_at.desc`, { headers: s.headers, cache: "no-store" }),
    fetch(`${url}/rest/v1/shipment_updates?select=*&institution_id=eq.${encodeURIComponent(s.institution)}&order=occurred_on.desc,created_at.desc`, { headers: s.headers, cache: "no-store" }),
  ]);
  if (!shipments.ok || !updates.ok) return NextResponse.json({ error: "Não foi possível carregar os acompanhamentos." }, { status: 500 });
  return NextResponse.json({ shipments: await shipments.json(), updates: await updates.json() });
}

export async function POST(request: NextRequest) {
  const s = await session(request);
  if (!s) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  if (!["admin", "operator"].includes(s.role)) return NextResponse.json({ error: "Seu perfil é somente para consulta." }, { status: 403 });
  const data = await request.json().catch(() => ({}));
  const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
  const headers = { ...s.headers, "Content-Type": "application/json", Prefer: "return=representation" };
  let path: string; let method = "POST"; let body: object;
  if (data.action === "delete") {
    const id = text(data.id);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
    path = `shipment_followups?id=eq.${encodeURIComponent(id)}&deleted_at=is.null&institution_id=eq.${encodeURIComponent(s.institution)}`;
    method = "PATCH"; body = { deleted_at: new Date().toISOString() };
  } else if (data.action === "update" || data.action === "create") {
    const destination = text(data.destination), contact = text(data.contact), transport = text(data.transport), notes = text(data.notes), status = text(data.status);
    const wine_quantity = Number(data.wine_quantity), spirit_quantity = Number(data.spirit_quantity);
    if (!destination || destination.length > 200 || contact.length > 300 || transport.length > 300 || notes.length > 3000 || !statuses.includes(status) || !Number.isSafeInteger(wine_quantity) || wine_quantity < 0 || !Number.isSafeInteger(spirit_quantity) || spirit_quantity < 0 || wine_quantity > 2147483647 || spirit_quantity > 2147483647) return NextResponse.json({ error: "Confira os campos e as quantidades informadas." }, { status: 400 });
    if (data.action === "update") {
      if (!/^[0-9a-f-]{36}$/i.test(text(data.id))) return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
      path = `shipment_followups?id=eq.${encodeURIComponent(data.id)}&deleted_at=is.null&institution_id=eq.${encodeURIComponent(s.institution)}`; method = "PATCH";
      body = { destination, contact, transport, notes, status, wine_quantity, spirit_quantity };
    } else { path = "shipment_followups"; body = { institution_id: s.institution, destination, contact, transport, notes, status, wine_quantity, spirit_quantity }; }
  } else if (data.action === "event") {
    const description = text(data.description), date = text(data.occurred_on), id = text(data.id);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !description || description.length > 3000 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Informe a data e a descrição da tratativa." }, { status: 400 });
    path = "shipment_updates"; body = { institution_id: s.institution, shipment_id: id, occurred_on: date, description };
  } else return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  const response = await fetch(`${url}/rest/v1/${path}`, { method, headers, body: JSON.stringify(body) });
  const result = await response.json().catch(() => []);
  if (!response.ok || !Array.isArray(result) || !result.length) return NextResponse.json({ error: "Não foi possível salvar. Confira as informações e tente novamente." }, { status: 400 });
  return NextResponse.json({ ok: true, record: result[0] });
}
