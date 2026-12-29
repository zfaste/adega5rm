import type { jsPDF } from "jspdf";
import { brDate, formatDateTime, isoDate, sum } from "./format";
import { orderItems } from "./movements";
import type { OrderFields } from "./types";

const LEFT = 18;
const RIGHT = 192;
const WIDTH = RIGHT - LEFT;
const CENTER = 105;
const INSTITUTION = ["MINISTÉRIO DA DEFESA", "EXÉRCITO BRASILEIRO", "COMANDO MILITAR DO SUL", "5ª REGIÃO MILITAR"];

async function emblem() {
  const response = await fetch("/brand/brasao-republica.png");
  if (!response.ok) throw new Error("Não foi possível carregar o brasão.");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function newDocument() {
  const [{ jsPDF: Pdf }, image] = await Promise.all([import("jspdf"), emblem()]);
  const pdf = new Pdf({ unit: "mm", format: "a4" });
  pdf.setLineWidth(0.2);
  /** Cabeçalho oficial, igual em todos os documentos. Devolve a altura em que o conteúdo começa. */
  const heading = (title: string) => {
    pdf.addImage(image, "PNG", CENTER - 11, 8, 22, 22, "brasao", "FAST");
    pdf.setTextColor(0);
    font(pdf, 10);
    INSTITUTION.forEach((line, index) => pdf.text(line, CENTER, 34.5 + index * 4.3, { align: "center" }));
    font(pdf, 12.5, true);
    pdf.text(title, CENTER, 57.5, { align: "center" });
    return 64;
  };
  return { pdf, heading };
}

function font(pdf: jsPDF, size: number, bold = false) {
  pdf.setFont("helvetica", bold ? "bold" : "normal");
  pdf.setFontSize(size);
}

const fill = (pdf: jsPDF, gray: number) => pdf.setFillColor(gray, gray, gray);

const fileName = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

export async function supplyOrderPdf(order: OrderFields, source: Array<{ name: string; quantity: number }>) {
  const items = orderItems(source);
  const { pdf, heading } = await newDocument();
  const title = `Ordem de Fornecimento - Nº ${order.order_number}/Gabinete/${order.order_year}`;
  let y = heading(title);
  const nextPage = () => {
    pdf.addPage();
    y = heading(`${title} (continuação)`);
  };

  const meta = [
    ["Data solicitação:", brDate(order.request_date), "OM solicitante:", order.requesting_unit],
    ["OM destino:", order.destination_unit, "OM transporte:", order.transport_unit],
    ["UG destino:", order.destination_ug],
  ];
  const metaWidths = [34, 53, 34, 53];
  for (const row of meta) {
    font(pdf, 9);
    const cells = row.map((value, index) => pdf.splitTextToSize(value || "-", metaWidths[index] - 4) as string[]);
    const height = Math.max(...cells.map((lines) => lines.length)) * 4 + 3.5;
    let x = LEFT;
    cells.forEach((lines, index) => {
      fill(pdf, index % 2 ? 255 : 241);
      pdf.rect(x, y, metaWidths[index], height, "FD");
      font(pdf, 9, index % 2 === 0);
      pdf.text(lines, x + 2, y + 5);
      x += metaWidths[index];
    });
    y += height;
  }
  y += 7;

  const columns = order.model === "two" && items.length > 1 ? 2 : 1;
  const width = WIDTH / columns;
  const quantityWidth = 20;
  // A tabela tem exatamente uma linha por rótulo: nada de linhas em branco.
  const rows = Math.ceil(items.length / columns);
  const tableHead = () => {
    for (let column = 0; column < columns; column += 1) {
      const x = LEFT + column * width;
      fill(pdf, 236);
      pdf.rect(x, y, width - quantityWidth, 7.5, "FD");
      pdf.rect(x + width - quantityWidth, y, quantityWidth, 7.5, "FD");
      font(pdf, 9, true);
      pdf.text("RÓTULO", x + (width - quantityWidth) / 2, y + 5, { align: "center" });
      pdf.text("QUANT", x + width - quantityWidth / 2, y + 5, { align: "center" });
    }
    y += 7.5;
  };
  tableHead();
  for (let row = 0; row < rows; row += 1) {
    font(pdf, 9);
    const cells = Array.from({ length: columns }, (_, column) => {
      const item = items[row + column * rows];
      return item && { item, lines: pdf.splitTextToSize(item.name, width - quantityWidth - 4) as string[] };
    });
    const height = Math.max(...cells.map((cell) => cell?.lines.length ?? 0)) * 4 + 3;
    if (y + height > 272) {
      nextPage();
      tableHead();
      font(pdf, 9);
    }
    cells.forEach((cell, column) => {
      const x = LEFT + column * width;
      if (!cell) return pdf.rect(x, y, width, height);
      pdf.rect(x, y, width - quantityWidth, height);
      pdf.rect(x + width - quantityWidth, y, quantityWidth, height);
      pdf.text(cell.lines, x + 2, y + 4.8);
      pdf.text(String(cell.item.quantity), x + width - quantityWidth / 2, y + height / 2 + 1.2, { align: "center" });
    });
    y += height;
  }
  if (y + 8 > 280) nextPage();
  fill(pdf, 224);
  pdf.rect(LEFT, y, WIDTH, 7.5, "FD");
  font(pdf, 9.5, true);
  pdf.text(`TOTAL: ${sum(items, (item) => item.quantity)}`, CENTER, y + 5.1, { align: "center" });
  y += 14;

  if (order.observations.trim()) {
    font(pdf, 9);
    const notes = pdf.splitTextToSize(order.observations.trim(), WIDTH - 6) as string[];
    while (notes.length) {
      if (y + 18 > 280) nextPage();
      const lines = notes.splice(0, Math.floor((278 - y - 11) / 4.2));
      const height = lines.length * 4.2 + 10;
      pdf.rect(LEFT, y, WIDTH, height);
      font(pdf, 9, true);
      pdf.text("Observações:", LEFT + 2, y + 5);
      font(pdf, 9);
      pdf.text(lines, LEFT + 2, y + 10);
      y += height + 6;
    }
  }

  // Assinaturas e o quadro do 5º B Sup ficam sempre juntos, no pé da última página.
  if (y + 24 > 260) nextPage();
  const signature = Math.max(y + 20, Math.min(y + 32, 240));
  font(pdf, 9, true);
  [["Gabinete da 5ª Região Militar", 60], ["Ciente: 5º B Sup", 150]].forEach(([label, x]) => {
    pdf.line(Number(x) - 35, signature, Number(x) + 35, signature);
    pdf.text(String(label), Number(x), signature + 5, { align: "center" });
  });
  fill(pdf, 242);
  pdf.rect(LEFT, 264, WIDTH, 21, "FD");
  pdf.text("A SER PREENCHIDO PELO 5º B SUP", CENTER, 269.5, { align: "center" });
  font(pdf, 9);
  pdf.text("Material repassado por meio da seguinte Guia de Fornecimento:", CENTER, 275, { align: "center" });
  font(pdf, 9, true);
  pdf.text("GT Nº: __________    Data: ____ / ____ / ________", CENTER, 281, { align: "center" });
  pdf.save(`ordem-fornecimento-${fileName(order.order_number)}-${order.order_year}.pdf`);
}

type Column = { label: string; width: number; align?: "right" };

/** Relatório em tabela (movimentações e posição de estoque), com o mesmo cabeçalho da ordem. */
export async function tablePdf(title: string, subtitle: string, columns: Column[], rows: string[][], total: string) {
  const { pdf, heading } = await newDocument();
  let y = heading(title);
  font(pdf, 9);
  pdf.setTextColor(90);
  pdf.text(subtitle, CENTER, y - 1, { align: "center" });
  pdf.setTextColor(0);
  y += 6;
  const scale = WIDTH / sum(columns, (column) => column.width);
  const widths = columns.map((column) => column.width * scale);
  const draw = (cells: string[][], height: number, shade: number | null) => {
    let x = LEFT;
    if (shade !== null) {
      fill(pdf, shade);
      pdf.rect(LEFT, y, WIDTH, height, "F");
    }
    cells.forEach((lines, index) => {
      const right = columns[index].align === "right";
      pdf.text(lines, right ? x + widths[index] - 2 : x + 2, y + 4.6, right ? { align: "right" } : undefined);
      x += widths[index];
    });
    pdf.setDrawColor(205);
    pdf.line(LEFT, y + height, RIGHT, y + height);
    y += height;
  };
  const head = () => {
    font(pdf, 8.5, true);
    draw(columns.map((column) => [column.label]), 7, 236);
    font(pdf, 8.5);
  };
  head();
  for (const row of rows) {
    const cells = row.map((value, index) => pdf.splitTextToSize(value, widths[index] - 4) as string[]);
    const height = Math.max(...cells.map((lines) => lines.length)) * 3.8 + 3;
    if (y + height > 280) {
      pdf.addPage();
      y = 16;
      head();
    }
    draw(cells, height, null);
  }
  if (y + 9 > 283) {
    pdf.addPage();
    y = 16;
  }
  font(pdf, 9, true);
  pdf.text(total, RIGHT - 2, y + 6, { align: "right" });

  const pages = pdf.getNumberOfPages();
  const generated = `Gerado em ${formatDateTime(new Date().toISOString())}`;
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    font(pdf, 8);
    pdf.setTextColor(110);
    pdf.text(`Adega do Gabinete da 5ª RM · ${generated}`, LEFT, 290);
    pdf.text(`Página ${page} de ${pages}`, RIGHT, 290, { align: "right" });
  }
  pdf.save(`${fileName(title)}-${brDate(isoDate()).replaceAll("/", "-")}.pdf`);
}
