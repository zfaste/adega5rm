"use client";

import { Check, UserCheck, UserRoundX, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Panel, Select } from "../../components/ui";
import { errorMessage, send } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format";
import { ROLE_LABEL, type Role } from "../../lib/types";
import { useAction, usePanel } from "./context";

type Member = { user_id: string; email: string; role: Role; is_active: boolean; created_at: string };

const roleOptions = (
  <>
    <option value="operator">{ROLE_LABEL.operator}: movimenta o estoque</option>
    <option value="viewer">{ROLE_LABEL.viewer}: só visualiza</option>
    <option value="admin">{ROLE_LABEL.admin}: acesso total</option>
  </>
);

export function Access() {
  const { userId, pendingAccess } = usePanel();
  const { busy, run } = useAction();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [roles, setRoles] = useState<Record<string, Role>>({});

  const load = useCallback(async () => {
    try {
      setMembers((await send<{ members: Member[] }>("/api/members", { action: "list" })).members);
      setError("");
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);
  // Recarrega também quando chega um cadastro novo.
  useEffect(() => { void load(); }, [load, pendingAccess.length]);

  const save = async (member: Member, change: { role?: Role; is_active?: boolean }, success: string) => {
    await run(() => send("/api/members", { action: "update", userId: member.user_id, role: change.role ?? member.role, isActive: change.is_active ?? member.is_active }), success);
    await load();
  };

  if (error) return <Panel title="Não foi possível carregar os acessos"><p className="mb-4 text-sm text-muted-foreground">{error}</p><Button variant="outline" onClick={() => void load()}>Tentar de novo</Button></Panel>;
  if (!members) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  const waiting = members.filter((member) => !member.is_active && pendingAccess.includes(member.user_id));
  const others = members.filter((member) => !waiting.includes(member));
  const row = "flex flex-wrap items-center gap-3 py-3 text-sm";

  return (
    <div className="space-y-5">
      <Panel title="Aguardando liberação" icon={UserCheck}>
        {waiting.length ? (
          <ul className="-my-3 divide-y divide-border">
            {waiting.map((member) => (
              <li key={member.user_id} className={row}>
                <span className="mr-auto min-w-0 basis-52">
                  <span className="block font-medium [overflow-wrap:anywhere]">{member.email}</span>
                  <span className="block text-xs text-muted-foreground">Cadastro em {formatDateTime(member.created_at)}</span>
                </span>
                <div className="w-full sm:w-72">
                  <Select aria-label={`Perfil de ${member.email}`} value={roles[member.user_id] ?? "operator"} onChange={(event) => setRoles((current) => ({ ...current, [member.user_id]: event.target.value as Role }))}>{roleOptions}</Select>
                </div>
                <Button variant="danger" disabled={busy} onClick={() => void save(member, { is_active: false }, "Cadastro recusado.")}>Recusar</Button>
                <Button disabled={busy} onClick={() => void save(member, { role: roles[member.user_id] ?? "operator", is_active: true }, "Acesso liberado.")}><Check />Liberar</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Ninguém aguardando. Quem se cadastrar no site aparece aqui.</p>
        )}
      </Panel>

      <Panel title="Pessoas" icon={Users}>
        <ul className="-my-3 divide-y divide-border">
          {others.map((member) => {
            const self = member.user_id === userId;
            return (
              <li key={member.user_id} className={row}>
                <span className="mr-auto flex min-w-0 basis-52 flex-wrap items-center gap-2">
                  <span className="font-medium [overflow-wrap:anywhere]">{member.email}</span>
                  {self && <Badge>Você</Badge>}
                  {!member.is_active && <Badge tone="red">Sem acesso</Badge>}
                </span>
                <div className="w-full sm:w-72">
                  <Select aria-label={`Perfil de ${member.email}`} value={member.role} disabled={busy || self} onChange={(event) => void save(member, { role: event.target.value as Role }, "Perfil alterado.")}>{roleOptions}</Select>
                </div>
                {!self && (
                  <Button
                    variant={member.is_active ? "danger" : "outline"}
                    disabled={busy}
                    onClick={() => {
                      if (member.is_active && !window.confirm(`Suspender o acesso de ${member.email}?`)) return;
                      void save(member, { is_active: !member.is_active }, member.is_active ? "Acesso suspenso." : "Acesso liberado.");
                    }}
                  >
                    {member.is_active ? <><UserRoundX />Suspender</> : <><Check />Liberar</>}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
