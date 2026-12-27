import { NextResponse, type NextRequest } from "next/server";
import { isAdegaLocation } from "../../adega-locations";
import { assertOrderNumberFree, fail, isUuid, parseOrder, parseShipment, rpc, saveOrder, text, withOperator, type Session } from "../../../lib/server";
import { COUNT_REFERENCE, TRANSFER_PREFIX } from "../../../lib/types";

type Payload = Record<string, unknown>;

/** Dados do rótulo que a tela de cadastro e a de edição têm em comum. */
function parseWine(data: Payload) {
  const optional = (value: unknown) => (value === "" || value === null || value === undefined ? null : Number(value));
  const wine = {
    name: text(data.name),
    vintage: optional(data.vintage),
    wine_type: text(data.type) || null,
    volume_ml: optional(data.volumeMl),
    reference_price: optional(data.referencePrice),
    location: text(data.location),
    minimum_stock: Number(data.minimumStock || 0),
    history_notes: text(data.notes) || null,
  };
  const badInteger = (value: number | null, min: number, max: number) => value !== null && (!Number.isInteger(value) || value < min || value > max);
  if (!wine.name) return "Informe o nome da garrafa.";
  if (!isAdegaLocation(wine.location)) return "Escolha uma das três adegas.";
  if (badInteger(wine.vintage, 1800, 2100)) return "Confira a safra.";
  if (badInteger(wine.volume_ml, 1, 100000)) return "Confira o volume.";
  if (badInteger(wine.minimum_stock, 0, 1000000)) return "Confira o estoque mínimo.";
  if (wine.reference_price !== null && (!Number.isFinite(wine.reference_price) || wine.reference_price < 0)) return "Confira o preço de referência.";
  return wine;
}

async function wineFailure(response: Response, fallback: string) {
  const error = await response.json().catch(() => ({}));
  return fail(error.code === "23505" ? "Este rótulo já existe nesta adega. Abra a garrafa no estoque e use Entrada." : fallback);
}

async function create(session: Session, data: Payload) {
  const wine = parseWine(data);
  if (typeof wine === "string") return fail(wine);
  const quantity = Number(data.quantity || 0);
  if (!Number.isInteger(quantity) || quantity < 0) return fail("Confira a quantidade em estoque.");
  const imageUrl = text(data.imageUrl) || null;
  const response = await session.rest("wines", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      ...wine,
      user_id: session.userId,
      institution_id: session.institutionId,
      winery: text(data.winery) || null,
      grape_variety: text(data.grape) || null,
      country: text(data.country) || null,
      initial_quantity: quantity,
      quantity_out: 0,
      current_stock: quantity,
      image_url: imageUrl,
      image_source: imageUrl ? text(data.imageSource) || null : null,
      image_license: imageUrl ? text(data.imageLicense) || null : null,
      source_provider: text(data.sourceProvider) || "Manual",
      source_url: text(data.sourceUrl) || null,
    }),
  });
  if (!response.ok) return wineFailure(response, "Não foi possível cadastrar a garrafa.");
  const [created] = await response.json();
  return NextResponse.json({ ok: true, id: created.id });
}

async function update(session: Session, data: Payload) {
  if (!isUuid(data.wineId)) return fail("Garrafa inválida.");
  const wine = parseWine(data);
  if (typeof wine === "string") return fail(wine);
  const response = await session.rest(`wines?id=eq.${data.wineId}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(wine) });
  if (!response.ok) return wineFailure(response, "Não foi possível atualizar a garrafa.");
  return (await response.json()).length ? NextResponse.json({ ok: true }) : fail("Garrafa não encontrada.", 404);
}

/**
 * Saída (ou transferência) completa em um pedido só: baixa o estoque, salva a ordem de
 * fornecimento e abre o acompanhamento do envio. Tudo é validado antes de mexer no estoque.
 */
async function issue(session: Session, data: Payload) {
  const raw = Array.isArray(data.items) ? (data.items as Array<{ wineId?: unknown; quantity?: unknown }>) : [];
  const items = raw.map((item) => ({ wine_id: item.wineId, quantity: Number(item.quantity) }));
  if (!items.length || items.some((item) => !isUuid(item.wine_id) || !Number.isInteger(item.quantity) || item.quantity <= 0)) return fail("Adicione ao menos uma garrafa, com quantidade maior que zero.");
  const isTransfer = data.type === "transferencia";
  const destination = text(data.destination);
  const target = text(data.target);
  if (isTransfer && !isAdegaLocation(target)) return fail("Escolha a adega que vai receber as garrafas.");
  if (!isTransfer && (!destination || destination.length > 200)) return fail("Informe o destino da saída.");
  if (!isTransfer && (destination.startsWith(TRANSFER_PREFIX) || destination === COUNT_REFERENCE)) return fail("Escolha outro nome para o destino.");
  const order = data.order ? parseOrder(data.order as Payload) : null;
  const shipment = data.shipment ? parseShipment(data.shipment as Payload) : null;
  if (order) await assertOrderNumberFree(session, order);

  const note = text(data.note) || null;
  const reference = isTransfer ? `${TRANSFER_PREFIX}${target}` : destination;
  if (isTransfer) await rpc(session, "transfer_wine_stock", { p_items: items, p_target: target, p_note: note });
  else await rpc(session, "record_wine_issue_batch", { p_items: items, p_guide_reference: reference, p_note: note });

  // Daqui em diante o estoque já foi baixado: uma falha vira aviso, nunca "tente de novo".
  const warnings: string[] = [];
  let savedOrder = null;
  if (order) {
    try {
      const response = await session.rest(`wine_movements?select=id,occurred_at&kind=eq.saida&user_id=eq.${session.userId}&guide_reference=eq.${encodeURIComponent(reference)}&order=occurred_at.desc&limit=${items.length}`);
      const rows = response.ok ? ((await response.json()) as Array<{ id: string; occurred_at: string }>) : [];
      const anchor = rows.filter((row) => row.occurred_at === rows[0].occurred_at).map((row) => row.id).sort()[0];
      savedOrder = anchor ? await saveOrder(session, anchor, order) : null;
    } catch (error) {
      console.error(error);
    }
    if (!savedOrder) warnings.push("A saída foi registrada, mas a ordem não foi salva. Gere a ordem em Movimentações.");
  }
  if (shipment) {
    const response = await session.rest("shipment_followups", { method: "POST", body: JSON.stringify({ ...shipment, institution_id: session.institutionId }) }).catch(() => null);
    if (!response?.ok) warnings.push("A saída foi registrada, mas o acompanhamento do envio não foi criado. Crie em Envios.");
  }
  return NextResponse.json({ ok: true, order: savedOrder, warnings });
}

/** Acerta o saldo do sistema com a contagem física, deixando cada diferença no histórico. */
async function count(session: Session, data: Payload) {
  const items = Array.isArray(data.items) ? (data.items as Array<{ wineId: unknown; expected: unknown; counted: unknown }>) : [];
  if (!items.length || items.some((item) => !isUuid(item.wineId) || !Number.isInteger(item.expected) || !Number.isInteger(item.counted) || Number(item.counted) < 0)) return fail("Confira as quantidades contadas.");
  const response = await session.rest(`wines?select=id,name,current_stock&archived_at=is.null&id=in.(${items.map((item) => item.wineId).join(",")})`);
  if (!response.ok) return fail("Não foi possível conferir o estoque atual.", 500);
  const current = new Map(((await response.json()) as Array<{ id: string; name: string; current_stock: number }>).map((wine) => [wine.id, wine]));
  const adjusted: string[] = [];
  const problems: string[] = [];
  for (const item of items) {
    const wine = current.get(item.wineId as string);
    const difference = Number(item.counted) - Number(item.expected);
    if (!wine || wine.current_stock !== item.expected) {
      problems.push(`${wine?.name ?? "Uma garrafa"}: o estoque mudou durante a conferência. Conte de novo.`);
      continue;
    }
    if (!difference) continue;
    try {
      await rpc(session, "record_wine_movement", {
        p_wine_id: item.wineId,
        p_kind: difference > 0 ? "entrada" : "saida",
        p_quantity: Math.abs(difference),
        p_note: `Contagem: ${item.counted}. Sistema: ${item.expected}.`,
        p_guide_reference: COUNT_REFERENCE,
      });
      adjusted.push(item.wineId as string);
    } catch (error) {
      problems.push(`${wine.name}: ${error instanceof Error ? error.message : "não foi possível ajustar."}`);
    }
  }
  return NextResponse.json({ ok: true, adjusted, problems });
}

export async function POST(request: NextRequest) {
  return withOperator(request, async (session) => {
    if (!request.headers.get("content-type")?.includes("application/json")) return importCsv(session, await request.formData());
    const data = (await request.json()) as Payload;
    if (data.action === "create") return create(session, data);
    if (data.action === "update") return update(session, data);
    if (data.action === "issue") return issue(session, data);
    if (data.action === "count") return count(session, data);
    if (!isUuid(data.wineId)) return fail("Garrafa inválida.");
    if (data.action === "entry") {
      const quantity = Number(data.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) return fail("Informe uma quantidade maior que zero.");
      await rpc(session, "record_wine_movement", { p_wine_id: data.wineId, p_kind: "entrada", p_quantity: quantity, p_note: text(data.note) || null, p_guide_reference: null });
    } else if (data.action === "archive") await rpc(session, "archive_wine", { p_wine_id: data.wineId });
    else return fail("Solicitação inválida.");
    return NextResponse.json({ ok: true });
  });
}

// Importação inicial da planilha: só funciona enquanto o estoque está vazio.

type WineRow = { name: string; unitValue: number | null; initialQuantity: number; quantityOut: number; currentStock: number; historyNotes: string | null };

function csvRows(text: string) {
  const rows: string[][] = [[]]; let cell = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') { if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; } else quoted = !quoted; }
    else if (char === "," && !quoted) { rows.at(-1)!.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[index + 1] === "\n") index += 1; rows.at(-1)!.push(cell); rows.push([]); cell = ""; }
    else cell += char;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((row) => row.some((value) => value.trim()));
}

function integer(value: string) { const parsed = Number.parseInt(value.trim() || "0", 10); return Number.isFinite(parsed) ? parsed : NaN; }
function money(value: string) { const trimmed = value.trim(); if (!trimmed || trimmed === "-") return null; const parsed = Number.parseFloat(trimmed.replace(/[R$\s.]/g, "").replace(",", ".")); return Number.isFinite(parsed) ? parsed : NaN; }
function normalize(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "").toUpperCase(); }

async function importCsv(session: Session, data: FormData) {
  const file = data.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) return NextResponse.json({ error: "Selecione um arquivo CSV." }, { status: 400 });
  const rows = csvRows(await file.text()); const headers = rows.shift();
  if (!headers) return NextResponse.json({ error: "O CSV está vazio." }, { status: 400 });
  const columns = new Map(headers.map((header, index) => [normalize(header), index]));
  const nameAt = columns.get("FMAURICIO"); const valueAt = columns.get("VALOR"); const quantityAt = columns.get("QUANTIDADE"); const outAt = columns.get("SAIDA"); const stockAt = columns.get("ADEGA"); const notesAt = columns.get("DESTINO/DATA");
  if ([nameAt, valueAt, quantityAt, outAt, stockAt, notesAt].some((column) => column === undefined)) return NextResponse.json({ error: "Use o modelo com as colunas Fmauricio, VALOR, QUANTIDADE, SAÍDA, ADEGA e DESTINO / DATA." }, { status: 400 });
  const wines: WineRow[] = [];
  for (const row of rows) {
    const name = row[nameAt!]?.trim(); if (!name) continue;
    const initialQuantity = integer(row[quantityAt!] || ""); const quantityOut = integer(row[outAt!] || ""); const currentStock = integer(row[stockAt!] || ""); const unitValue = money(row[valueAt!] || "");
    if ([initialQuantity, quantityOut, currentStock, unitValue].some((value) => typeof value === "number" && !Number.isFinite(value)) || initialQuantity < 0 || quantityOut < 0 || initialQuantity - quantityOut !== currentStock) return NextResponse.json({ error: `Há dados inválidos em “${name}”. Corrija o CSV e tente novamente.` }, { status: 400 });
    wines.push({ name, unitValue, initialQuantity, quantityOut, currentStock, historyNotes: row[notesAt!]?.trim() || null });
  }
  if (!wines.length) return NextResponse.json({ error: "Nenhum vinho válido foi encontrado." }, { status: 400 });
  const grouped = new Map<string, WineRow>();
  for (const wine of wines) {
    const identity = normalize(wine.name);
    const current = grouped.get(identity);
    if (!current) { grouped.set(identity, wine); continue; }
    const notes = [current.historyNotes, wine.historyNotes].filter(Boolean).join("\n");
    const differentValue = current.unitValue !== wine.unitValue;
    grouped.set(identity, {
      name: current.name,
      unitValue: differentValue ? null : current.unitValue,
      initialQuantity: current.initialQuantity + wine.initialQuantity,
      quantityOut: current.quantityOut + wine.quantityOut,
      currentStock: current.currentStock + wine.currentStock,
      historyNotes: `${differentValue ? "Valores de importação divergentes; valor unitário não definido.\n" : ""}${notes}`.trim() || null,
    });
  }
  const consolidatedWines = [...grouped.values()];
  const existing = await session.rest(`wines?select=id&limit=1`, {});
  if ((await existing.json()).length) return NextResponse.json({ error: "Já existe estoque cadastrado. A importação inicial só pode ser feita uma vez." }, { status: 409 });
  const totals = consolidatedWines.reduce((result, wine) => ({ initial: result.initial + wine.initialQuantity, out: result.out + wine.quantityOut, stock: result.stock + wine.currentStock }), { initial: 0, out: 0, stock: 0 });
  const importResponse = await session.rest(`wine_imports`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ user_id: session.userId, institution_id: session.institutionId, source_file_name: file.name, records_count: consolidatedWines.length, initial_quantity: totals.initial, quantity_out: totals.out, current_stock: totals.stock }) });
  if (!importResponse.ok) return NextResponse.json({ error: "Não foi possível registrar a importação." }, { status: 500 });
  const [batch] = await importResponse.json();
  const wineResponse = await session.rest(`wines`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(consolidatedWines.map((wine) => ({ user_id: session.userId, institution_id: session.institutionId, import_id: batch.id, name: wine.name, location: "Localização a confirmar", unit_value: wine.unitValue, initial_quantity: wine.initialQuantity, quantity_out: wine.quantityOut, current_stock: wine.currentStock, history_notes: wine.historyNotes }))) });
  if (!wineResponse.ok) { console.error("Wine import failed", wineResponse.status, await wineResponse.text()); return NextResponse.json({ error: "A importação não foi concluída. Tente novamente." }, { status: 500 }); }
  return NextResponse.json({ ok: true, records: consolidatedWines.length, stock: totals.stock });
}
