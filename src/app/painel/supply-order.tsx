"use client";

import { FormEvent, useEffect, useState } from "react";

type Item = { name: string; quantity: number };
type Order = { order_number: string; order_year: number; request_date: string; requesting_unit: string; destination_unit: string; transport_unit: string; destination_ug: string; reference: string; observations: string; model: "one" | "two" };

export async function createSupplyOrderPdf(order: Order, items: Item[]) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const response = await fetch("/brand/brasao-republica.png");
  if (!response.ok) throw new Error("Não foi possível carregar o brasão.");
  const emblemBlob = await response.blob();
  const emblem = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(emblemBlob); });
  const left = 18, right = 192, width = right - left;
  let y = 0;
  const lineText = (value: string, x: number, yy: number, max: number, size = 9, bold = false) => { pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); const lines: string[] = pdf.splitTextToSize(value || "", max); pdf.text(lines, x, yy); return Math.max(1, lines.length); };
  const head = (continued = false) => {
    pdf.addImage(emblem, "PNG", 94, 6, 22, 22);
    pdf.setTextColor(0); pdf.setFont("helvetica", "normal"); pdf.setFontSize(10);
    ["MINISTÉRIO DA DEFESA", "EXÉRCITO BRASILEIRO", "COMANDO MILITAR DO SUL", "5ª REGIÃO MILITAR"].forEach((line, i) => pdf.text(line, 105, 32 + i * 4.1, { align: "center" }));
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(12); pdf.text(`Ordem de Fornecimento - Nº ${order.order_number}/Gabinete/${order.order_year}${continued ? " (continuação)" : ""}`, 105, 55, { align: "center" });
    y = 59;
  };
  const newPage = () => { pdf.addPage(); head(true); };
  head();
  const meta = [["Data solicitação:", order.request_date.split("-").reverse().join("/"), "OM solicitante:", order.requesting_unit], ["OM destino:", order.destination_unit, "OM transporte:", order.transport_unit], ["UG destino:", order.destination_ug, "Referência:", order.reference]];
  for (const row of meta) {
    pdf.setFontSize(8.5); const height = Math.max(7, ...[row[1],row[3]].map(v => pdf.splitTextToSize(v || "", 50).length * 4 + 3));
    const sizes = [43,44,42,45]; let x = left;
    row.forEach((value, i) => { pdf.setFillColor(i % 2 ? 255 : 241, i % 2 ? 255 : 241, i % 2 ? 255 : 241); pdf.rect(x, y, sizes[i], height, "FD"); lineText(value, x + 2, y + 4.5, sizes[i]-4, 8.5, i % 2 === 0); x += sizes[i]; }); y += height;
  }
  y += 9;
  const columns = order.model === "two" ? 2 : 1;
  const half = Math.ceil(items.length / columns); const rowCount = Math.max(6, half); let index = 0;
  const tableHeader = () => { const cw = width / columns; for (let col=0; col<columns; col++) { const x=left+col*cw; pdf.setFillColor(236,236,236); pdf.rect(x,y,cw,7,"FD"); pdf.line(x+cw-20,y,x+cw-20,y+7); pdf.setFont("helvetica","bold"); pdf.setFontSize(9); pdf.text("RÓTULO",x+2,y+4.8); pdf.text("QUANT",x+cw-10,y+4.8,{align:"center"}); } y+=7; };
  tableHeader();
  while (index < rowCount) {
    const cw = width / columns;
    const rowItems = Array.from({ length: columns }, (_, col) => index < half ? items[index + col*half] : undefined);
    pdf.setFont("helvetica","normal"); pdf.setFontSize(8.5);
    const rowHeight = Math.max(6, ...rowItems.map(item => item ? pdf.splitTextToSize(item.name, cw-24).length * 4 + 2 : 0));
    if (y + rowHeight > 218) { newPage(); tableHeader(); }
    for (let col=0; col<columns; col++) { const x=left+col*cw; pdf.rect(x,y,cw,rowHeight); pdf.line(x+cw-20,y,x+cw-20,y+rowHeight); const item=rowItems[col]; if(item) { lineText(item.name,x+2,y+4.5,cw-24,8.5); pdf.text(String(item.quantity),x+cw-10,y+4.5,{align:"center"}); } }
    y += rowHeight; index++;
  }
  if (y + 7 > 225) newPage();
  pdf.setFillColor(224,224,224); pdf.rect(left,y,width,7,"FD"); pdf.setFont("helvetica","bold"); pdf.setFontSize(9); pdf.text(`TOTAL: ${items.reduce((sum,item)=>sum+item.quantity,0)}`,105,y+4.8,{align:"center"}); y+=12;
  const notes: string[] = pdf.splitTextToSize(order.observations || " ", width-6);
  do {
    if (y + 28 > 235) newPage();
    const capacity = Math.max(1, Math.floor((230-y-10)/4)); const chunk = notes.splice(0,capacity); const h=Math.max(14, 8 + chunk.length*4);
    pdf.rect(left,y,width,h); pdf.setFont("helvetica","bold");pdf.setFontSize(9);pdf.text("Observações:",left+2,y+5);
    pdf.setFont("helvetica","normal");pdf.text(chunk,left+2,y+10);y+=h+10;
    if (notes.length) newPage();
  } while(notes.length);
  if (y + 24 > 245) newPage();
  pdf.line(25,y+8,95,y+8);pdf.line(115,y+8,185,y+8);pdf.setFont("helvetica","bold");pdf.setFontSize(9);pdf.text("Gabinete da 5ª Região Militar",60,y+13,{align:"center"});pdf.text("Ciente: 5º B Sup",150,y+13,{align:"center"});
  pdf.setFillColor(242,242,242);pdf.rect(left,264,width,20,"FD");pdf.setFont("helvetica","bold");pdf.text("A SER PREENCHIDO PELO 5º B SUP",105,268,{align:"center"});pdf.setFont("helvetica","normal");pdf.text("Material repassado por meio da seguinte Guia de Fornecimento:",105,274,{align:"center"});pdf.setFont("helvetica","bold");pdf.text("GT Nº: __________    Data: ____ / ____ / ________",105,279,{align:"center"});
  pdf.save(`ordem-fornecimento-${order.order_number.replace(/[^a-zA-Z0-9_-]/g,"-")}-${order.order_year}.pdf`);
}

export function SupplyOrderEditor({ movementId, destination, occurredAt, initialNotes, items, onClose }: { movementId: string; destination: string; occurredAt: string; initialNotes: string; items: Item[]; onClose: () => void }) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit" }).format(new Date(occurredAt));
  const [order, setOrder] = useState<Order>({ order_number:"",order_year:Number(date.slice(0,4)),request_date:date,requesting_unit:"5ª RM",destination_unit:destination,transport_unit:"",destination_ug:"",reference:"",observations:initialNotes,model:items.length>6?"two":"one" });
  const [loading,setLoading]=useState(true), [busy,setBusy]=useState(false), [message,setMessage]=useState(""), [loadError,setLoadError]=useState(false);
  useEffect(() => { let active=true; fetch(`/api/ordens?movementId=${encodeURIComponent(movementId)}`,{cache:"no-store"}).then(async r => {const data=await r.json();if(!r.ok)throw new Error(data.error);if(active&&data.order)setOrder(data.order);}).catch(e=>{if(active){setLoadError(true);setMessage(e.message || "Não foi possível carregar a ordem. Feche e tente novamente.");}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;}; },[movementId]);
  const set = (field: keyof Order, value: string) => setOrder(current => ({...current,[field]:field === "order_year" ? Number(value) : value}));
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true);setMessage("");let saved=false;try { const response=await fetch("/api/ordens",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...order,movement_id:movementId})});const data=await response.json();if(!response.ok)throw new Error(data.error);saved=true;await createSupplyOrderPdf(order,items);setMessage("Ordem salva e PDF gerado."); } catch(e) {setMessage(saved ? "Ordem salva, mas não foi possível gerar o PDF. Tente novamente." : e instanceof Error ? e.message : "Não foi possível salvar a ordem.");} finally {setBusy(false);} }
  return <div className="supply-overlay" role="dialog" aria-modal="true" aria-label="Ordem de fornecimento"><form className="supply-editor" onSubmit={submit}><div className="supply-heading"><div><h3>Ordem de fornecimento</h3><p>Dados da saída: {items.length} rótulo(s), {items.reduce((s,i)=>s+i.quantity,0)} garrafa(s).</p></div><button type="button" onClick={onClose}>Fechar</button></div>
    {loading ? <p>Carregando ordem...</p> : <div className="supply-grid">
    <label>Número da ordem *<input required maxLength={30} value={order.order_number} onChange={e=>set("order_number",e.target.value)} placeholder="Ex.: 01" /></label>
    <label>Ano *<input required type="number" min="2000" max="2100" value={order.order_year} onChange={e=>set("order_year",e.target.value)} /></label>
    <label>Data da solicitação *<input required type="date" value={order.request_date} onChange={e=>set("request_date",e.target.value)} /></label>
    <label>Modelo<select value={order.model} onChange={e=>set("model",e.target.value)}><option value="one">Modelo 1 — uma coluna</option><option value="two">Modelo 2 — duas colunas</option></select></label>
    <label>OM solicitante<input maxLength={200} value={order.requesting_unit} onChange={e=>set("requesting_unit",e.target.value)} /></label><label>OM destino<input maxLength={200} value={order.destination_unit} onChange={e=>set("destination_unit",e.target.value)} /></label><label>OM transporte<input maxLength={200} value={order.transport_unit} onChange={e=>set("transport_unit",e.target.value)} /></label><label>UG destino<input maxLength={200} value={order.destination_ug} onChange={e=>set("destination_ug",e.target.value)} /></label><label className="supply-wide">Referência<input maxLength={300} value={order.reference} onChange={e=>set("reference",e.target.value)} /></label><label className="supply-wide">Observações<textarea maxLength={3000} value={order.observations} onChange={e=>set("observations",e.target.value)} /></label>
    <div className="supply-wide supply-items"><strong>Itens da saída</strong>{items.map((item,i)=><span key={i}>{item.name} — {item.quantity}</span>)}</div></div>}
    {message && <p role="status">{message}</p>}<button type="submit" disabled={busy||loading||loadError}>{busy?"Gerando...":"Salvar e gerar PDF"}</button>
  </form></div>;
}
