import { NextRequest, NextResponse } from "next/server";
const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function session(request: NextRequest) {
  const token = request.cookies.get("adega_access_token")?.value;
  if (!token) return null;
  const headers = { apikey: key, Authorization: `Bearer ${token}` };
  const auth = await fetch(`${url}/auth/v1/user`, { headers, cache: "no-store" });
  if (!auth.ok) return null;
  const user = await auth.json();
  const membership = await fetch(`${url}/rest/v1/institution_members?select=institution_id,role&user_id=eq.${encodeURIComponent(user.id)}&is_active=eq.true&order=created_at.asc&limit=1`, { headers, cache: "no-store" });
  const [member] = membership.ok ? await membership.json() : [];
  return member ? { headers, institution: member.institution_id as string, role: member.role as string } : null;
}
export async function GET(request: NextRequest) {
  const s = await session(request); if (!s) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("movementId") || "";
  if (!uuid.test(id)) return NextResponse.json({ error: "Saída inválida." }, { status: 400 });
  const response = await fetch(`${url}/rest/v1/supply_orders?select=*&movement_id=eq.${encodeURIComponent(id)}&institution_id=eq.${encodeURIComponent(s.institution)}&limit=1`, { headers: s.headers, cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível carregar a ordem." }, { status: 500 });
  const rows = await response.json(); return NextResponse.json({ order: rows[0] || null });
}
export async function POST(request: NextRequest) {
  const s = await session(request); if (!s) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  if (!["admin", "operator"].includes(s.role)) return NextResponse.json({ error: "Seu perfil é somente para consulta." }, { status: 403 });
  const data = await request.json().catch(() => ({}));
  const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
  const order = { movement_id: str(data.movement_id), institution_id: s.institution, order_number: str(data.order_number), order_year: Number(data.order_year), request_date: str(data.request_date), requesting_unit: str(data.requesting_unit), destination_unit: str(data.destination_unit), transport_unit: str(data.transport_unit), destination_ug: str(data.destination_ug), reference: str(data.reference), observations: str(data.observations), model: str(data.model), updated_at: new Date().toISOString() };
  if (!uuid.test(order.movement_id) || !order.order_number || order.order_number.length > 30 || !Number.isInteger(order.order_year) || order.order_year < 2000 || order.order_year > 2100 || !/^\d{4}-\d{2}-\d{2}$/.test(order.request_date) || !["one","two"].includes(order.model) || [order.requesting_unit,order.destination_unit,order.transport_unit,order.destination_ug].some(x => x.length > 200) || order.reference.length > 300 || order.observations.length > 3000) return NextResponse.json({ error: "Confira os campos da ordem." }, { status: 400 });
  const response = await fetch(`${url}/rest/v1/supply_orders?on_conflict=movement_id`, { method: "POST", headers: { ...s.headers, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(order) });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível salvar a ordem. Confira sua permissão e tente novamente." }, { status: 400 });
  const rows = await response.json(); return NextResponse.json({ order: rows[0] });
}
