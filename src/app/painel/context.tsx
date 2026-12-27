"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "../../lib/api-client";
import type { Entry } from "../../lib/movements";
import type { Role, Shipment, ShipmentUpdate, SupplyOrder, Wine } from "../../lib/types";

export type Tab = "inicio" | "estoque" | "saida" | "movimentacoes" | "envios" | "conferencia" | "acessos";
export type PanelData = {
  userId: string;
  /** Cadastros que nenhum administrador analisou ainda. */
  pendingAccess: string[];
  role: Role; wines: Wine[]; entries: Entry[]; orders: SupplyOrder[]; shipments: Shipment[]; shipmentUpdates: ShipmentUpdate[] };
export type Cart = Record<string, number>;
export type CartLine = { wine: Wine; quantity: number };

type PanelContext = PanelData & {
  canOperate: boolean;
  go: (tab: Tab, params?: Record<string, string>) => void;
  /** Garrafas separadas para a próxima saída, sempre dentro do saldo atual. */
  cart: CartLine[];
  setQuantity: (wineId: string, quantity: number) => void;
  clearCart: () => void;
  openWine: (wineId: string) => void;
  newWine: () => void;
};

const Context = createContext<PanelContext | null>(null);
export const PanelProvider = Context.Provider;
export function usePanel() {
  const value = useContext(Context);
  if (!value) throw new Error("usePanel fora do painel");
  return value;
}

/** Executa uma gravação, avisa o resultado e atualiza os dados sem recarregar a página. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
      router.refresh();
    }
  };
  return { busy, run };
}
