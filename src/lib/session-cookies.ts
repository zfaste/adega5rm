import type { NextResponse } from "next/server";

export const ACCESS_COOKIE = "adega_access_token";
export const REFRESH_COOKIE = "adega_refresh_token";
/** Sem uso por este tempo (um expediente), é preciso entrar de novo. */
const IDLE_SECONDS = 12 * 60 * 60;

const options = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

export type AuthTokens = { access_token: string; refresh_token?: string; expires_in?: number };

export function setSession(response: NextResponse, tokens: AuthTokens) {
  response.cookies.set(ACCESS_COOKIE, tokens.access_token, { ...options, maxAge: tokens.expires_in || 3600 });
  if (tokens.refresh_token) response.cookies.set(REFRESH_COOKIE, tokens.refresh_token, { ...options, maxAge: IDLE_SECONDS });
}

export function clearSession(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", { ...options, maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { ...options, maxAge: 0 });
}
