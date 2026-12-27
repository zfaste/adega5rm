"use client";

import { FileDown, FileSpreadsheet, LayoutGrid, PackageMinus, Rows3, SearchX, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ADEGA_LOCATIONS, PENDING_LOCATION, shortLocation } from "../adega-locations";
import { BEVERAGE_FILTERS } from "../adega-beverage-types";
import { Button, buttonClass, Empty, SearchInput, Segmented, Select } from "../../components/ui";
import { errorMessage, send } from "../../lib/api-client";
import { bottles, brDate, isLow, isoDate, labels, matches, money, plain, sum, wineImage, wineName, winePrice } from "../../lib/format";
import { tablePdf } from "../../lib/pdf";
import type { Wine } from "../../lib/types";
import { BottlePhoto, CartControl, LocationBadge, StockText } from "./bottle-parts";
import { useAction, usePanel } from "./context";

const SITUATIONS: Array<{ value: string; label: string; test: (wine: Wine) => boolean }> = [
  { value: "todas", label: "Todas as situações", test: () => true },
  { value: "disponiveis", label: "Com estoque", test: (wine) => wine.current_stock > 0 },
  { value: "acabando", label: "No estoque mínimo", test: isLow },
  { value: "esgotadas", label: "Esgotadas", test: (wine) => wine.current_stock === 0 },
  { value: "sem-foto", label: "Sem foto", test: (wine) => !wineImage(wine) },
];
const SORTS: Record<string, { label: string; compare: (a: Wine, b: Wine) => number }> = {
  caro: { label: "Maior preço", compare: (a, b) => (winePrice(b) ?? -1) - (winePrice(a) ?? -1) },
  barato: { label: "Menor preço", compare: (a, b) => (winePrice(a) ?? 1e12) - (winePrice(b) ?? 1e12) },
  estoque: { label: "Maior estoque", compare: (a, b) => b.current_stock - a.current_stock },
  nome: { label: "Nome (A–Z)", compare: (a, b) => a.name.localeCompare(b.name, "pt-BR") },
};

function downloadCsv(wines: Wine[]) {
  // Texto que começa com = + - @ viraria fórmula ao abrir no Excel.
  const cell = (value: string | number | null) =>
    typeof value === "number" ? String(value).replace(".", ",") : `"${(value ?? "").replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`;
  const rows: Array<Array<string | number | null>> = [
    ["Garrafa", "Safra", "Tipo", "Volume (ml)", "Adega", "Estoque", "Preço de referência", "Valor em estoque"],
    ...wines.map((wine) => [wine.name, wine.vintage, wine.wine_type, wine.volume_ml, wine.location, wine.current_stock, winePrice(wine), Math.round(wine.current_stock * (winePrice(wine) ?? 0) * 100) / 100]),
  ];
  const url = URL.createObjectURL(new Blob(["\ufeff", rows.map((row) => row.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `estoque-adega-${brDate(isoDate()).replaceAll("/", "-")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const stockPdf = (wines: Wine[], scope: string) =>
  tablePdf(
    "Posição de Estoque da Adega",
    scope,
    [{ label: "Garrafa", width: 80 }, { label: "Tipo", width: 26 }, { label: "Adega", width: 34 }, { label: "Estoque", width: 20, align: "right" }],
    wines.map((wine) => [wineName(wine), wine.wine_type || "-", wine.location, String(wine.current_stock)]),
    `${labels(wines.length)} · ${bottles(sum(wines, (wine) => wine.current_stock))}`,
  );

export function Stock() {
  const { wines, cart, go, openWine, newWine, canOperate } = usePanel();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("caro");
  const [view, setView] = useState<"fotos" | "lista">("fotos");
  const location = params.get("adega") ?? "todas";
  const situation = SITUATIONS.find((item) => item.value === params.get("situacao")) ?? SITUATIONS[0];

  // Adega e situação ficam no endereço para o Início abrir o estoque já filtrado.
  const setParam = (name: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value === "todas") next.delete(name);
    else next.set(name, value);
    window.history.replaceState(null, "", `/painel?${next}`);
  };

  if (!wines.length) return <FirstImport />;

  const base = wines.filter(
    (wine) => matches(`${wineName(wine)} ${wine.wine_type ?? ""} ${wine.location}`, query) && (type === "all" || plain(wine.wine_type ?? "") === plain(type)) && situation.test(wine),
  );
  const shown = base.filter((wine) => location === "todas" || wine.location === location).sort(SORTS[sort].compare);
  const places: string[] = [...ADEGA_LOCATIONS, ...(wines.some((wine) => wine.location === PENDING_LOCATION) ? [PENDING_LOCATION] : [])];
  const all = location === "todas";
  const scope = `${location === "todas" ? "Todas as adegas" : location} · ${brDate(isoDate())}`;

  return (
    <div className="space-y-5 pb-20">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Adega"
            value={location}
            onChange={(value) => setParam("adega", value)}
            options={[{ value: "todas", label: "Todas", count: base.length }, ...places.map((place) => ({ value: place, label: shortLocation(place), count: base.filter((wine) => wine.location === place).length }))]}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => downloadCsv(shown)} disabled={!shown.length}>
              <FileSpreadsheet />
              Planilha
            </Button>
            <Button variant="outline" onClick={() => void stockPdf(shown, scope).catch((error) => toast.error(errorMessage(error)))} disabled={!shown.length}>
              <FileDown />
              PDF
            </Button>
            <Segmented
              label="Modo de exibição"
              value={view}
              onChange={setView}
              options={[{ value: "fotos", label: <LayoutGrid />, title: "Ver fotos" }, { value: "lista", label: <Rows3 />, title: "Ver lista" }]}
            />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-[1fr_11rem_12rem_11rem]">
          <SearchInput label="Buscar garrafa" value={query} onChange={(event) => setQuery(event.target.value)} className="sm:col-span-3 lg:col-span-1" />
          <Select aria-label="Tipo" value={type} onChange={(event) => setType(event.target.value)}>
            {BEVERAGE_FILTERS.map((item) => <option key={item.value} value={item.value}>{item.value === "all" ? "Todos os tipos" : item.label}</option>)}
          </Select>
          <Select aria-label="Situação" value={situation.value} onChange={(event) => setParam("situacao", event.target.value)}>
            {SITUATIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </Select>
          <Select aria-label="Ordenar" value={sort} onChange={(event) => setSort(event.target.value)}>
            {Object.entries(SORTS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
          </Select>
        </div>
      </div>

      {!shown.length && (
        <Empty icon={SearchX} title="Nenhuma garrafa encontrada">
          <p>Mude os filtros{canOperate && " ou cadastre a garrafa"}.</p>
          {canOperate && <Button variant="outline" className="mt-4" onClick={newWine}>Cadastrar garrafa</Button>}
        </Empty>
      )}

      {shown.length > 0 && (
        <section aria-label={all ? "Todas as adegas" : location}>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">{all ? "Todas" : location}</h2>
            <span className="text-sm text-muted-foreground">{labels(shown.length)} · {bottles(sum(shown, (wine) => wine.current_stock))}</span>
          </div>
          {view === "fotos" ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
              {shown.map((wine) => (
                <article key={wine.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card transition-[border-color,box-shadow] focus-within:border-primary/40 hover:border-primary/40 hover:shadow-md">
                  <button type="button" onClick={() => openWine(wine.id)} className="relative flex flex-1 flex-col text-left focus-visible:outline-none">
                    <BottlePhoto wine={wine} className="h-44 w-full rounded-none" />
                    {all && <span className="absolute left-2 top-2"><LocationBadge location={wine.location} /></span>}
                    <span className="flex w-full flex-1 flex-col p-3">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug">{wineName(wine)}</span>
                      <span className="mt-1 text-xs text-muted-foreground">{[wine.wine_type, winePrice(wine) !== null && money(winePrice(wine)!)].filter(Boolean).join(" · ") || "Sem tipo definido"}</span>
                      <span className="mt-auto pt-2 text-sm"><StockText wine={wine} /></span>
                    </span>
                  </button>
                  {canOperate && <div className="px-3 pb-3"><CartControl wine={wine} className="w-full" /></div>}
                </article>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {shown.map((wine) => (
                <div key={wine.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
                  <button type="button" onClick={() => openWine(wine.id)} className="flex min-w-0 flex-1 basis-60 items-center gap-3 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <BottlePhoto wine={wine} className="h-12 w-9" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{wineName(wine)}</span>
                      <span className="block text-xs text-muted-foreground">{[wine.wine_type, wine.volume_ml && `${wine.volume_ml} ml`].filter(Boolean).join(" · ") || "Sem tipo definido"}</span>
                    </span>
                  </button>
                  {all && <LocationBadge location={wine.location} />}
                  <span className="hidden w-28 text-right text-sm tabular-nums text-muted-foreground md:block">{winePrice(wine) !== null ? money(winePrice(wine)!) : "Sem preço"}</span>
                  <span className="w-32 text-sm sm:text-right"><StockText wine={wine} /></span>
                  {canOperate && <CartControl wine={wine} className="ml-auto w-48" />}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {cart.length > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-border bg-card p-3 pl-5 shadow-xl md:left-64">
          <p className="mr-auto text-sm">
            <span className="block font-semibold">Saída em preparação</span>
            <span className="text-muted-foreground">{labels(cart.length)} · {bottles(sum(cart, (line) => line.quantity))}</span>
          </p>
          <Button onClick={() => go("saida")}>
            <PackageMinus />
            Continuar
          </Button>
        </div>
      )}
    </div>
  );
}

function FirstImport() {
  const { canOperate, newWine } = usePanel();
  const { busy, run } = useAction();
  const upload = (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    void run(async () => {
      const result = await send<{ records: number; stock: number }>("/api/wines", form);
      toast.success(`${labels(result.records)} e ${bottles(result.stock)} importados.`);
    });
  };
  return (
    <Empty icon={FileSpreadsheet} title="O estoque está vazio">
      {canOperate ? (
        <>
          <p>Importe a planilha atual em CSV ou cadastre a primeira garrafa.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <label className={buttonClass()}>
              <Upload />
              {busy ? "Importando..." : "Importar planilha"}
              <input type="file" accept=".csv,text/csv" className="sr-only" disabled={busy} onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} />
            </label>
            <Button variant="outline" onClick={newWine}>Cadastrar garrafa</Button>
          </div>
        </>
      ) : (
        <p>As garrafas vão aparecer aqui depois do cadastro.</p>
      )}
    </Empty>
  );
}
