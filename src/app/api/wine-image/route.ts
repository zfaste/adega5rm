import { NextRequest, NextResponse } from "next/server";

const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;

export async function GET(request: NextRequest) {
  const token = request.cookies.get("adega_access_token")?.value;
  const path = request.nextUrl.searchParams.get("path") || "";
  const remoteUrl = request.nextUrl.searchParams.get("url") || "";
  if (!token || (!path && !remoteUrl)) return new NextResponse(null, { status: 401 });

  const identity = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!identity.ok) return new NextResponse(null, { status: 401 });
  const user = await identity.json();
  if (remoteUrl) {
    let source: URL;
    try { source = new URL(remoteUrl); } catch { return new NextResponse(null, { status: 400 }); }
    const allowedHost = source.hostname.endsWith(".gstatic.com") || source.hostname === "world.openfoodfacts.org" || source.hostname.endsWith(".openfoodfacts.org");
    if (source.protocol !== "https:" || !allowedHost) return new NextResponse(null, { status: 400 });
    const image = await fetch(source, { headers: { "User-Agent": "Adega5RM/1.0" }, cache: "force-cache" });
    if (!image.ok || !image.headers.get("content-type")?.startsWith("image/")) return new NextResponse(null, { status: 404 });
    return new NextResponse(await image.arrayBuffer(), { headers: { "Content-Type": image.headers.get("content-type") || "image/jpeg", "Cache-Control": "private, max-age=3600" } });
  }
  if (path.startsWith("photo-db:")) {
    const id = path.slice(9);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return new NextResponse(null, { status: 400 });
    const response = await fetch(`${url}/rest/v1/wine_photos?select=content_type,data_base64&wine_id=eq.${encodeURIComponent(id)}&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) return new NextResponse(null, { status: response.status });
    const [photo] = await response.json();
    if (!photo) return new NextResponse(null, { status: 404 });
    return new NextResponse(Buffer.from(photo.data_base64, "base64"), { headers: { "Content-Type": photo.content_type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  }
  if (!path.startsWith(`${user.id}/`)) return new NextResponse(null, { status: 403 });

  const image = await fetch(`${url}/storage/v1/object/wine-images/${path}`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!image.ok) return new NextResponse(null, { status: image.status });
  return new NextResponse(await image.arrayBuffer(), { headers: { "Content-Type": image.headers.get("content-type") || "image/jpeg", "Cache-Control": "private, max-age=3600" } });
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get("adega_access_token")?.value;
  if (!token) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  const identity = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!identity.ok) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  const form = await request.formData(); const photo = form.get("photo"); const wineId = String(form.get("wineId") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(wineId) || !(photo instanceof File) || photo.size === 0 || photo.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(photo.type)) return NextResponse.json({ error: "Selecione uma foto JPG, PNG ou WebP de até 3 MB." }, { status: 400 });
  const bytes = Buffer.from(await photo.arrayBuffer());
  const valid = photo.type === "image/jpeg" ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff : photo.type === "image/png" ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : bytes.subarray(0,4).toString() === "RIFF" && bytes.subarray(8,12).toString() === "WEBP";
  if (!valid) return NextResponse.json({ error: "O arquivo não é uma imagem válida." }, { status: 400 });
  const response = await fetch(`${url}/rest/v1/rpc/set_wine_photo`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_wine_id: wineId, p_content_type: photo.type, p_data_base64: bytes.toString("base64") }) });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível salvar a foto. Confira seu acesso e tente novamente." }, { status: response.status === 401 || response.status === 403 ? response.status : 400 });
  return NextResponse.json({ ok: true });
}
