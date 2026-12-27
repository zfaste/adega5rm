"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeftRight, ClipboardCheck, ExternalLink, House, Landmark, LogOut, Menu, Package, PackageMinus, Plus, Truck, UserCheck, Wine as WineIcon, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClass } from "../../components/ui";
import { ROLE_LABEL } from "../../lib/types";
import { Access } from "./access";
import { BottleDialog } from "./bottle-dialog";
import { BottleForm } from "./bottle-form";
import { Checkout } from "./checkout";
import { PanelProvider, type Cart, type PanelData, type Tab } from "./context";
import { Movements } from "./movements";
import { Overview } from "./overview";
import { Shipments } from "./shipments";
import { Stock } from "./stock";
import { StockCount } from "./stock-count";

const NAV: Array<{ id: Tab; label: string; icon: typeof House; operator?: boolean; admin?: boolean }> = [
  { id: "inicio", label: "Início", icon: House },
  { id: "estoque", label: "Estoque", icon: WineIcon },
  { id: "saida", label: "Nova saída", icon: PackageMinus, operator: true },
  { id: "movimentacoes", label: "Movimentações", icon: ArrowLeftRight },
  { id: "envios", label: "Envios", icon: Truck },
  { id: "conferencia", label: "Conferência", icon: ClipboardCheck, operator: true },
  { id: "acessos", label: "Acessos", icon: UserCheck, admin: true },
];

const EXTERNAL_SYSTEMS = [
  { href: "https://gabinete5rm.vercel.app/", label: "Gabinete", icon: Landmark },
  { href: "https://auditoria5rm.vercel.app/auth", label: "Material Carga", icon: Package },
];
const CART_KEY = "adega:saida";

const navClass =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground/75 transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground";

export function Shell(data: PanelData) {
  const router = useRouter();
  const params = useSearchParams();
  const [mobileNav, setMobileNav] = useState(false);
  const [cart, setCart] = useState<Cart>({});
  const [openWineId, setOpenWineId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // A saída em preparação sobrevive a uma atualização da página.
  useEffect(() => {
    try {
      setCart(JSON.parse(sessionStorage.getItem(CART_KEY) || "{}"));
    } catch {
      sessionStorage.removeItem(CART_KEY);
    }
  }, []);
  const saveCart = (change: (current: Cart) => Cart) =>
    setCart((current) => {
      const next = change(current);
      sessionStorage.setItem(CART_KEY, JSON.stringify(next));
      return next;
    });

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  const canOperate = data.role !== "viewer";
  const nav = NAV.filter((item) => (canOperate || !item.operator) && (data.role === "admin" || !item.admin));
  const current = nav.find((item) => item.id === params.get("tab")) ?? nav[0];
  const tab = current.id;

  const go = (next: Tab, extra: Record<string, string> = {}) => {
    const query = new URLSearchParams({ ...(next === "inicio" ? {} : { tab: next }), ...extra }).toString();
    window.history.pushState(null, "", query ? `/painel?${query}` : "/painel");
    window.scrollTo(0, 0);
    setMobileNav(false);
  };
  const logout = async () => {
    sessionStorage.removeItem(CART_KEY);
    await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }).catch(() => null);
    window.location.assign("/");
  };

  const lines = data.wines.flatMap((wine) => {
    const quantity = Math.min(cart[wine.id] ?? 0, wine.current_stock);
    return quantity > 0 ? [{ wine, quantity }] : [];
  });
  const openWine = data.wines.find((wine) => wine.id === openWineId);

  const badges: Partial<Record<Tab, number>> = { saida: lines.length, acessos: data.pendingAccess.length };

  const links = (
    <nav aria-label="Navegação principal" className="space-y-1">
      {nav.map((item) => (
        <button key={item.id} type="button" className={navClass} aria-current={item.id === tab ? "page" : undefined} onClick={() => go(item.id)}>
          <item.icon className="size-[1.125rem]" aria-hidden />
          {item.label}
          {badges[item.id] ? <span className="ml-auto rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-primary-foreground">{badges[item.id]}</span> : null}
        </button>
      ))}
      <p className="px-3 pb-1 pt-5 text-xs font-medium text-muted-foreground">Outros sistemas</p>
      {EXTERNAL_SYSTEMS.map((system) => (
        <a key={system.href} href={system.href} className={navClass}>
          <system.icon className="size-[1.125rem]" aria-hidden />
          {system.label}
          <ExternalLink className="ml-auto size-3.5 opacity-50" aria-hidden />
        </a>
      ))}
    </nav>
  );
  const brand = (
    <div className="flex items-center gap-3 px-2 text-lg font-semibold">
      <img src="/brand/gabinete-5rm-bordo-400.png" alt="Brasão do Gabinete" className="h-12 object-contain" />
      Adega
    </div>
  );

  return (
    <PanelProvider
      value={{
        ...data,
        canOperate,
        go,
        cart: lines,
        setQuantity: (wineId, quantity) =>
          saveCart((items) => {
            const next = { ...items, [wineId]: quantity };
            if (quantity <= 0) delete next[wineId];
            return next;
          }),
        clearCart: () => saveCart(() => ({})),
        openWine: setOpenWineId,
        newWine: () => setCreating(true),
      }}
    >
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col overflow-y-auto border-r border-border bg-card p-4 md:flex">
        <div className="mb-6">{brand}</div>
        {links}
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col md:pl-60">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-card px-4 py-3 shadow-sm sm:gap-3">
          <Dialog.Root open={mobileNav} onOpenChange={setMobileNav}>
            <Dialog.Trigger aria-label="Abrir menu" className={`${buttonClass("ghost", "icon")} md:hidden`}>
              <Menu />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 md:hidden" />
              <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-64 overflow-y-auto bg-card p-4 shadow-xl focus:outline-none md:hidden">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <div className="mb-6 flex items-center justify-between">
                  {brand}
                  <Dialog.Close aria-label="Fechar menu" className={buttonClass("ghost", "icon")}>
                    <X />
                  </Dialog.Close>
                </div>
                {links}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <h1 className="mr-auto truncate font-semibold">{current.label}</h1>
          {canOperate && tab === "estoque" && (
            <Button variant="outline" onClick={() => setCreating(true)} aria-label="Cadastrar garrafa">
              <Plus />
              <span className="hidden sm:inline">Cadastrar garrafa</span>
            </Button>
          )}
          {canOperate && tab !== "saida" && (
            <Button onClick={() => go("saida")} aria-label="Nova saída">
              <PackageMinus />
              <span className="hidden sm:inline">Nova saída</span>
            </Button>
          )}
          <div className="flex items-center gap-1 border-l border-border pl-2 sm:pl-3">
            <span className="hidden text-sm text-muted-foreground lg:inline">{ROLE_LABEL[data.role]}</span>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sair da conta" title="Sair da conta">
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 p-4 md:p-6">
          {tab === "inicio" && <Overview />}
          {tab === "estoque" && <Stock />}
          {tab === "saida" && <Checkout />}
          {tab === "movimentacoes" && <Movements />}
          {tab === "envios" && <Shipments />}
          {tab === "conferencia" && <StockCount />}
          {tab === "acessos" && <Access />}
        </main>
      </div>

      {openWine && <BottleDialog key={openWine.id} wine={openWine} onClose={() => setOpenWineId(null)} />}
      {creating && <BottleForm onClose={() => setCreating(false)} />}
    </PanelProvider>
  );
}
