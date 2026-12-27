"use client";

import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ADEGA_LOCATIONS } from "../adega-locations";
import { BEVERAGE_TYPES } from "../adega-beverage-types";
import { Button, Field, Input, Modal, Select, Textarea } from "../../components/ui";
import { errorMessage, send } from "../../lib/api-client";
import { wineImage } from "../../lib/format";
import type { Wine } from "../../lib/types";
import { useAction, usePanel } from "./context";
import { PhotoField } from "./photo-field";

type SearchResult = {
  id: string; name: string; winery?: string | null; vintage?: number | null; grape?: string | null; type?: string | null; country?: string | null; volumeMl?: number | null;
  price?: number | null; priceLabel?: string | null; imageUrl?: string | null; provider: string; sourceUrl?: string | null; license?: string | null;
};

/** Cadastro e edição usam o mesmo formulário; a edição só não mexe na quantidade. */
export function BottleForm({ wine, onClose }: { wine?: Wine; onClose: () => void }) {
  const { openWine } = usePanel();
  const { busy, run } = useAction();
  const [form, setForm] = useState({
    name: wine?.name ?? "",
    vintage: String(wine?.vintage ?? ""),
    type: wine?.wine_type ?? "",
    volumeMl: String(wine ? wine.volume_ml ?? "" : 750),
    referencePrice: String(wine?.reference_price ?? ""),
    location: (ADEGA_LOCATIONS as readonly string[]).includes(wine?.location ?? "") ? wine!.location : "",
    minimumStock: wine?.minimum_stock ? String(wine.minimum_stock) : "",
    quantity: "0",
    notes: wine?.history_notes ?? "",
  });
  const [source, setSource] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [name]: event.target.value })),
  });

  const search = async () => {
    if (query.trim().length < 3) return toast.error("Digite pelo menos 3 letras para pesquisar.");
    setSearching(true);
    try {
      const response = await fetch(`/api/wine-search?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setResults(data.results);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSearching(false);
    }
  };
  const pick = (item: SearchResult) => {
    setForm((current) => ({
      ...current,
      name: item.name,
      vintage: String(item.vintage ?? ""),
      type: item.type ?? current.type,
      volumeMl: String(item.volumeMl ?? 750),
      referencePrice: String(item.price ?? ""),
    }));
    setSource({
      winery: item.winery ?? "", grape: item.grape ?? "", country: item.country ?? "", imageUrl: item.imageUrl ?? "",
      imageSource: item.provider, imageLicense: item.license ?? "", sourceProvider: item.provider, sourceUrl: item.sourceUrl ?? "",
    });
    setResults(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    let id = wine?.id;
    const saved = await run(async () => {
      if (wine) await send("/api/wines", { action: "update", wineId: wine.id, ...form });
      else id = (await send<{ id: string }>("/api/wines", { action: "create", ...form, ...source })).id;
      if (!photo || !id) return;
      const body = new FormData();
      body.set("wineId", id);
      body.set("photo", new File([photo], "garrafa", { type: photo.type }));
      try {
        await send("/api/wine-image", body);
        // O endereço da foto não muda; isto troca a cópia antiga guardada no navegador.
        await fetch(`/api/wine-image?path=${encodeURIComponent(`photo-db:${id}`)}`, { cache: "reload" }).catch(() => null);
      } catch (error) {
        toast.warning(`Os dados foram salvos, mas a foto não: ${errorMessage(error)}`);
      }
    }, wine ? "Alterações salvas." : "Garrafa cadastrada.");
    if (!saved) return;
    onClose();
    if (!wine && id) openWine(id);
  };

  return (
    <Modal
      title={wine ? "Editar garrafa" : "Cadastrar garrafa"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="bottle-form" disabled={busy || photoBusy}>{busy ? "Salvando..." : photoBusy ? "Preparando a foto..." : "Salvar garrafa"}</Button>
        </>
      }
    >
      {!wine && (
        <div className="mb-5 rounded-xl bg-muted p-3">
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
            <Input aria-label="Pesquisar garrafa na internet" placeholder="Pesquisar na internet para preencher sozinho" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Button type="submit" variant="outline" disabled={searching} aria-label="Pesquisar">
              <Search />
              <span className="hidden sm:inline">{searching ? "Pesquisando..." : "Pesquisar"}</span>
            </Button>
          </form>
          {results && !results.length && <p className="mt-2 text-sm text-muted-foreground">Nada encontrado. Preencha os dados abaixo.</p>}
          {results && results.length > 0 && (
            <ul className="mt-2 divide-y divide-border">
              {results.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => pick(item)} className="flex w-full items-center gap-3 rounded p-2 text-left text-sm hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-12 w-9 object-contain" /> : <span className="h-12 w-9" />}
                    <span className="min-w-0">
                      <span className="block font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">{[item.priceLabel, item.provider].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <form id="bottle-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da garrafa" wide><Input required maxLength={200} {...field("name")} /></Field>
        <Field label="Adega" hint={wine ? "Só para corrigir cadastro. Para mudar garrafas de lugar, faça uma transferência em Nova saída." : undefined}>
          <Select required {...field("location")}>
            <option value="">Selecione</option>
            {ADEGA_LOCATIONS.map((item) => <option key={item}>{item}</option>)}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select {...field("type")}>
            <option value="">Selecione</option>
            {BEVERAGE_TYPES.map((item) => <option key={item}>{item}</option>)}
          </Select>
        </Field>
        {!wine && <Field label="Quantidade em estoque"><Input required type="number" min={0} {...field("quantity")} /></Field>}
        <Field label="Estoque mínimo" hint="Avisa no Início quando chegar a esta quantidade."><Input type="number" min={0} placeholder="Sem aviso" {...field("minimumStock")} /></Field>
        <Field label="Safra"><Input type="number" min={1800} max={2100} placeholder="Opcional" {...field("vintage")} /></Field>
        <Field label="Volume (ml)"><Input type="number" min={1} {...field("volumeMl")} /></Field>
        <Field label="Preço de referência (R$)"><Input type="number" min={0} step="0.01" placeholder="Opcional" {...field("referencePrice")} /></Field>
        <div className="sm:col-span-2">
          <PhotoField current={wine ? wineImage(wine) : source.imageUrl || null} onChange={setPhoto} onBusy={setPhotoBusy} />
        </div>
        <Field label="Observações" wide><Textarea maxLength={5000} {...field("notes")} /></Field>
      </form>
    </Modal>
  );
}
