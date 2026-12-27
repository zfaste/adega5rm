"use client";

import { AlertTriangle, ArrowRight, CameraOff, CircleCheckBig, FileWarning, History, MapPinOff, PackageX, TrendingDown, Truck, UserCheck, Warehouse } from "lucide-react";
import { ADEGA_LOCATIONS, PENDING_LOCATION } from "../adega-locations";
import { Badge, Button, Panel } from "../../components/ui";
import { bottles, isLow, labels, money, number, plural, sum, wineImage, winePrice } from "../../lib/format";
import { usePanel } from "./context";
import { EntryRow, missesOrder } from "./movements";
import { shipmentTone } from "./shipments";

export function Overview() {
  const { wines, entries, shipments, pendingAccess, go } = usePanel();
  const openShipments = shipments.filter((item) => item.status !== "Entregue" && item.status !== "Cancelado");
  const attention = [
    { icon: UserCheck, count: pendingAccess.length, text: (n: number) => `${plural(n, "cadastro")} aguardando liberação`, open: () => go("acessos") },
    { icon: FileWarning, count: entries.filter(missesOrder).length, text: (n: number) => `${plural(n, "retirada")} do 5º B Sup sem ordem de fornecimento`, open: () => go("movimentacoes", { filtro: "sem-ordem" }) },
    { icon: MapPinOff, count: wines.filter((wine) => wine.location === PENDING_LOCATION).length, text: (n: number) => `${labels(n)} sem adega definida`, open: () => go("estoque", { adega: PENDING_LOCATION }) },
    { icon: TrendingDown, count: wines.filter(isLow).length, text: (n: number) => `${labels(n)} no estoque mínimo`, open: () => go("estoque", { situacao: "acabando" }) },
    { icon: PackageX, count: wines.filter((wine) => wine.current_stock === 0).length, text: (n: number) => `${labels(n)} ${n === 1 ? "esgotado" : "esgotados"}`, open: () => go("estoque", { situacao: "esgotadas" }) },
    { icon: CameraOff, count: wines.filter((wine) => !wineImage(wine)).length, text: (n: number) => `${labels(n)} sem foto`, open: () => go("estoque", { situacao: "sem-foto" }) },
  ].filter((item) => item.count > 0);
  const row = "flex w-full items-center gap-3 px-1 py-3 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="space-y-5">
      <section aria-label="Saldo por adega" className="grid gap-3 sm:grid-cols-3">
        {ADEGA_LOCATIONS.map((location) => {
          const own = wines.filter((wine) => wine.location === location);
          return (
            <button
              key={location}
              type="button"
              onClick={() => go("estoque", { adega: location })}
              className="group rounded-2xl border border-border bg-card p-5 text-left transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-2 font-semibold">
                <Warehouse className="size-4 text-primary" aria-hidden />
                {location}
                <ArrowRight className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
              <span className="mt-3 block text-3xl font-semibold tabular-nums tracking-tight">{number(sum(own, (wine) => wine.current_stock))}</span>
              <span className="mt-1 block text-sm text-muted-foreground">garrafas · {labels(own.filter((wine) => wine.current_stock > 0).length)}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{money(sum(own, (wine) => wine.current_stock * (winePrice(wine) ?? 0)))}</span>
            </button>
          );
        })}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Precisa de atenção" icon={AlertTriangle}>
          {attention.length ? (
            <ul className="-my-2 divide-y divide-border">
              {attention.map((item) => (
                <li key={item.text(item.count)}>
                  <button type="button" onClick={item.open} className={row}>
                    <item.icon className="size-4 shrink-0 text-amber-700" aria-hidden />
                    <span className="mr-auto">{item.text(item.count)}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleCheckBig className="size-4 text-emerald-700" aria-hidden />
              Tudo em ordem no estoque.
            </p>
          )}
        </Panel>

        <Panel title="Envios em andamento" icon={Truck} action={<Button variant="ghost" size="sm" onClick={() => go("envios")}>Ver todos</Button>}>
          {openShipments.length ? (
            <ul className="-my-2 divide-y divide-border">
              {openShipments.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => go("envios", { envio: item.id })} className={row}>
                    <span className="mr-auto min-w-0">
                      <span className="block truncate font-medium">{item.destination}</span>
                      <span className="block text-xs text-muted-foreground">{bottles(item.wine_quantity + item.spirit_quantity)}</span>
                    </span>
                    <Badge tone={shipmentTone(item.status)}>{item.status}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum envio em andamento.</p>
          )}
        </Panel>
      </div>

      <Panel title="Últimas movimentações" icon={History} action={<Button variant="ghost" size="sm" onClick={() => go("movimentacoes")}>Ver todas</Button>}>
        {entries.length ? (
          <ul className="-my-2 divide-y divide-border">
            {entries.slice(0, 6).map((entry) => (
              <li key={entry.anchor}>
                <EntryRow entry={entry} onOpen={() => go("movimentacoes", { registro: entry.anchor })} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">As entradas e saídas vão aparecer aqui.</p>
        )}
      </Panel>
    </div>
  );
}
