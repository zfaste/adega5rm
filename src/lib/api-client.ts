/** Envia para uma rota do sistema e devolve a resposta; em caso de erro, lança a mensagem pronta para a tela. */
export async function send<T = { ok: true }>(path: string, body: object | FormData): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(path, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new Error("Sem conexão. Confira a internet e tente de novo.");
  if (response.status === 401) {
    window.location.assign("/?expirada=1");
    throw new Error("Sessão expirada. Entre novamente.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir. Tente novamente.");
  return data as T;
}

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.");
