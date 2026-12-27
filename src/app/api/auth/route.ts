import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "../../../lib/server";
import { ACCESS_COOKIE, clearSession, setSession } from "../../../lib/session-cookies";

const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
const appUrl = "https://adega5rm.vercel.app";

const translations: Array<[RegExp, string]> = [
  [/invalid login credentials/i, "E-mail ou senha incorretos."],
  [/email not confirmed/i, "Confirme seu e-mail antes de entrar."],
  [/already registered/i, "Este e-mail já tem conta. Use Entrar."],
  [/rate limit|only request this after/i, "Muitas tentativas. Aguarde um pouco e tente de novo."],
  [/should be different/i, "A nova senha precisa ser diferente da anterior."],
  [/password should/i, "A senha não atende aos requisitos mínimos."],
];

async function auth(path: string, body: unknown, token = key, method = "POST") {
  const response = await fetch(`${url}/auth/v1/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = String(data.msg || data.message || data.error_description || "");
    throw new Error(translations.find(([pattern]) => pattern.test(message))?.[1] || message || "Não foi possível concluir a solicitação.");
  }
  return data;
}

export async function POST(request: NextRequest) {
  try {
    const { action, email, password, accessToken } = await request.json();
    if (action === "login") {
      const tokens = await auth("token?grant_type=password", { email, password });
      if (!(await getSession(tokens.access_token)))
        return NextResponse.json({ error: "Seu acesso ainda não foi liberado. Fale com um administrador da Adega." }, { status: 403 });
      const response = NextResponse.json({ ok: true });
      setSession(response, tokens);
      return response;
    }
    if (action === "register") {
      await auth("signup", { email, password, email_redirect_to: appUrl });
      return NextResponse.json({ ok: true, message: "Conta criada. Confirme seu e-mail e aguarde a liberação de um administrador." });
    }
    if (action === "forgot") {
      await auth("recover", { email, redirect_to: appUrl });
      return NextResponse.json({ ok: true, message: "Se o e-mail estiver cadastrado, você receberá o link de recuperação." });
    }
    if (action === "reset") {
      if (typeof accessToken !== "string" || !accessToken) throw new Error("Link inválido. Peça um novo.");
      await auth("user", { password }, accessToken, "PUT");
      return NextResponse.json({ ok: true, message: "Senha alterada. Entre com a nova senha." });
    }
    if (action === "logout") {
      const token = request.cookies.get(ACCESS_COOKIE)?.value;
      if (token) await fetch(`${url}/auth/v1/logout?scope=local`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${token}` } }).catch(() => null);
      const response = NextResponse.json({ ok: true });
      clearSession(response);
      return response;
    }
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erro inesperado." }, { status: 400 });
  }
}
