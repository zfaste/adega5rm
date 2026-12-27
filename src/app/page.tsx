"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Input } from "../components/ui";

type Mode = "login" | "register" | "forgot" | "reset";

const copy: Record<Mode, { title: string; description: string; button: string }> = {
  login: { title: "Entrar", description: "Use seu e-mail e senha para acessar.", button: "Entrar" },
  register: { title: "Criar conta", description: "Confirme seu e-mail e aguarde a liberação de um administrador.", button: "Criar conta" },
  forgot: { title: "Recuperar senha", description: "Informe seu e-mail para receber o link.", button: "Enviar link" },
  reset: { title: "Nova senha", description: "Escolha a nova senha da sua conta.", button: "Salvar nova senha" },
};

export default function Home() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // O link do e-mail de recuperação volta para esta página com o token no endereço.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") === "recovery" && hash.get("access_token")) {
      setAccessToken(hash.get("access_token")!);
      setMode("reset");
      window.history.replaceState(null, "", "/");
    } else if (hash.has("error")) setMessage({ text: "Este link expirou ou já foi usado. Peça um novo.", error: true });
    else if (new URLSearchParams(window.location.search).has("expirada")) setMessage({ text: "Sua sessão expirou. Entre novamente.", error: true });
  }, []);

  const change = (next: Mode) => {
    setMessage(null);
    setMode(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, email, password, accessToken }),
      });
      const data = await response.json();
      if (!response.ok) return setMessage({ text: data.error, error: true });
      if (mode === "login") return window.location.assign("/painel");
      setPassword("");
      setMode("login");
      setMessage({ text: data.message, error: false });
    } catch {
      setMessage({ text: "Sem conexão. Confira a internet e tente de novo.", error: true });
    } finally {
      setLoading(false);
    }
  };

  const link = "w-full rounded text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <main className="min-h-screen lg:grid lg:grid-cols-2">
      <section className="hidden flex-col bg-primary p-12 pt-14 text-primary-foreground lg:flex">
        <img src="/brand/gabinete-5rm-bordo-400.png" alt="Brasão do Gabinete da 5ª Região Militar" className="mb-7 h-40 w-fit object-contain" />
        <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Adega do Gabinete da 5ª Região Militar</h1>
        <p className="mt-4 max-w-sm text-primary-foreground/75">Estoque das três adegas, saídas e ordens de fornecimento em um só lugar.</p>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-10">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          <div className="flex flex-col items-center text-center lg:hidden">
            <img src="/brand/gabinete-5rm-bordo-400.png" alt="Brasão do Gabinete da 5ª Região Militar" className="h-20 object-contain" />
            <p className="mt-3 text-sm font-semibold text-primary">Adega do Gabinete da 5ª RM</p>
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">{copy[mode].title}</h2>
            <p className="text-sm text-muted-foreground">{copy[mode].description}</p>
          </div>
          {message && (
            <p role="status" className={`rounded-lg px-3 py-2 text-sm ${message.error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>
              {message.text}
            </p>
          )}
          {mode !== "reset" && (
            <Field label="E-mail">
              <Input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </Field>
          )}
          {mode !== "forgot" && (
            <Field label="Senha" hint={mode === "login" ? undefined : "No mínimo 6 caracteres."}>
              <Input required type="password" minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} />
            </Field>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Aguarde..." : copy[mode].button}
          </Button>
          {mode === "login" ? (
            <>
              <button type="button" className={link} onClick={() => change("forgot")}>Esqueci minha senha</button>
              <button type="button" className={link} onClick={() => change("register")}>Não tem conta? Cadastre-se</button>
            </>
          ) : (
            <button type="button" className={link} onClick={() => change("login")}>Voltar para entrar</button>
          )}
        </form>
      </section>
    </main>
  );
}
