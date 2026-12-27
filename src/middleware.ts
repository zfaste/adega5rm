import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearSession, setSession, type AuthTokens } from "./lib/session-cookies";

// O token do Supabase vale 1 hora. Sem renovar, a pessoa caía no login no meio de uma saída.
export async function middleware(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === "/";
  if (isLogin && request.nextUrl.searchParams.has("expirada")) {
    const response = NextResponse.next();
    clearSession(response);
    return response;
  }
  // As fotos são dezenas de pedidos simultâneos; quem renova a sessão é a página.
  const isPhoto = request.nextUrl.pathname === "/api/wine-image" && request.method === "GET";
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const goToPanel = () => NextResponse.redirect(new URL("/painel", request.url));

  if (request.cookies.has(ACCESS_COOKIE)) return isLogin ? goToPanel() : NextResponse.next();
  if (!refresh || isPhoto) return NextResponse.next();

  const renewed = await fetch(`${process.env.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
    cache: "no-store",
  }).catch(() => null);
  if (!renewed?.ok) {
    const response = NextResponse.next();
    if (renewed && renewed.status < 500 && renewed.status !== 429) clearSession(response);
    return response;
  }
  const tokens = (await renewed.json()) as AuthTokens;
  // Repassa o token novo também para a página ou rota que está sendo atendida agora.
  request.cookies.set(ACCESS_COOKIE, tokens.access_token);
  const response = isLogin ? goToPanel() : NextResponse.next({ request: { headers: request.headers } });
  setSession(response, tokens);
  return response;
}

export const config = { matcher: ["/", "/painel", "/api/wines", "/api/ordens", "/api/envios", "/api/wine-image", "/api/wine-search"] };
