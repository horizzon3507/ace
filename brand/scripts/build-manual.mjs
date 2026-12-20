import { createWriteStream, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";

const root = new URL("../../", import.meta.url).pathname;
const source = readFileSync(join(root, "brand/docs/manual-de-marca.md"), "utf8");
const tokens = JSON.parse(readFileSync(join(root, "brand/tokens.json"), "utf8"));

const SANS = "/usr/share/fonts/liberation/LiberationSans-Regular.ttf";
const SANS_BOLD = "/usr/share/fonts/liberation/LiberationSans-Bold.ttf";
const MONO = "/usr/share/fonts/liberation/LiberationMono-Regular.ttf";
const SERIF = "/usr/share/fonts/OTF/Lora-SemiBold.otf";

const clean = (text) =>
  text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

function build(target, accent, label, logo, sheet) {
  const doc = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 56, left: 56, right: 56 }, bufferPages: true });
  doc.registerFont("sans", SANS);
  doc.registerFont("bold", SANS_BOLD);
  doc.registerFont("mono", MONO);
  doc.registerFont("serif", SERIF);
  const ink = "#171717";
  const muted = "#5B6475";
  const line = "#DDE3F0";
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  doc.pipe(createWriteStream(target));
  const write = (text, opts = {}) => doc.font(opts.bold ? "bold" : "sans").fontSize(opts.size ?? 11).fillColor(opts.color ?? ink).text(text, { width: opts.width ?? width, ...opts });

  doc.rect(0, 0, doc.page.width, 12).fill(accent);
  doc.image(logo, doc.page.width / 2 - 64, 120, { width: 128 });
  doc.font("serif").fontSize(34).fillColor(ink).text(`Manual de marca — ${label}`, { align: "center", width });
  doc.moveDown(0.4);
  doc.font("sans").fontSize(13).fillColor(muted).text("Bot Ace para o Fluxer · identidade, cores, expressões, tipografia, movimento e aplicações", { align: "center", width });
  doc.moveDown(2);
  doc.font("sans").fontSize(10).fillColor(muted).text("horizzon3507 · github.com/horizzon3507/ace · AGPL-3.0-only", { align: "center", width });
  doc.addPage();

  const lines = source.split("\n");
  let inTable = false;
  let tableRows = [];

  const flushTable = () => {
    if (!tableRows.length) return;
    const cols = Math.max(...tableRows.map((row) => row.length));
    const colWidth = width / cols;
    const startX = doc.x;
    const rowHeight = (row) => {
      doc.font("sans").fontSize(9);
      return Math.max(...row.map((cell) => doc.heightOfString(cell, { width: colWidth - 10 }))) + 10;
    };
    doc.moveDown(0.4);
    for (let index = 0; index < tableRows.length; index += 1) {
      const row = tableRows[index];
      const height = rowHeight(row);
      if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const y = doc.y;
      if (index === 0) doc.rect(startX, y, width, height).fill("#F6F5F2");
      if (index > 0) doc.moveTo(startX, y + height).lineTo(startX + width, y + height).strokeColor(line).lineWidth(0.6).stroke();
      row.forEach((cell, col) => {
        doc.font(index === 0 ? "bold" : "sans").fontSize(9).fillColor(ink).text(cell, startX + col * colWidth + 5, y + 5, { width: colWidth - 10 });
      });
      doc.x = startX;
      doc.y = y + height;
    }
    doc.moveDown(0.7);
    tableRows = [];
    inTable = false;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (trimmed.startsWith("|")) {
      if (/^\|[\s|:-]+\|$/.test(trimmed)) continue;
      tableRows.push(trimmed.split("|").slice(1, -1).map(clean));
      inTable = true;
      continue;
    }
    if (inTable) flushTable();
    if (!trimmed) {
      if (doc.y > doc.page.margins.top) doc.moveDown(0.25);
      continue;
    }
    if (trimmed.startsWith("# ")) continue;
    if (trimmed.startsWith("## ")) {
      if (doc.y > doc.page.height - 180) doc.addPage();
      doc.moveDown(0.8);
      doc.font("bold").fontSize(18).fillColor(accent).text(clean(trimmed.slice(3)), { width });
      doc.moveDown(0.2);
      doc.moveTo(doc.x, doc.y).lineTo(doc.x + width, doc.y).strokeColor(line).lineWidth(1).stroke();
      doc.moveDown(0.5);
      const heading = clean(trimmed.slice(3));
      if (heading.startsWith("Expressões") && sheet) {
        const imgWidth = Math.min(width, 440);
        doc.image(sheet, doc.x, doc.y, { width: imgWidth });
        doc.y += imgWidth * (1260 / 1360) + 14;
      }
      continue;
    }
    if (trimmed.startsWith("### ")) {
      doc.moveDown(0.4);
      doc.font("bold").fontSize(12).fillColor(ink).text(clean(trimmed.slice(4)), { width });
      continue;
    }
    if (/^- /.test(trimmed)) {
      doc.font("sans").fontSize(10.5).fillColor(ink).text(`• ${clean(trimmed.slice(2))}`, { width, indent: 12 });
      continue;
    }
    if (/^\d+\. /.test(trimmed)) {
      doc.font("sans").fontSize(10.5).fillColor(ink).text(clean(trimmed), { width, indent: 12 });
      continue;
    }
    doc.font("sans").fontSize(10.5).fillColor(ink).text(clean(trimmed), { width, align: "left" });
    doc.moveDown(0.15);
  }
  if (inTable) flushTable();

  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page += 1) {
    doc.switchToPage(page);
    if (page === range.start) continue;
    doc.font("sans").fontSize(8).fillColor(muted).text(`${label} · Manual de marca`, 56, doc.page.height - 32, { width: width - 40, align: "left" });
    doc.text(`${page + 1 - range.start} / ${range.count}`, doc.page.width - 56 - 80, doc.page.height - 32, { width: 80, align: "right" });
  }
  doc.end();
}

const mainLogo = join(root, "brand/kit/02-logo/ace-logo-transparente-1024.png");
const canaryLogo = join(root, "brand/kit/canary-electric/02-logo/ace-logo-transparente-1024.png");
const mainSheet = join(root, "brand/kit/04-expressoes/ace-expressoes-folha.png");
const canarySheet = join(root, "brand/kit/canary-electric/04-expressoes/ace-expressoes-folha.png");

build(join(root, "brand/kit/01-guia/ace-manual-de-marca.pdf"), tokens.character.core.aceBlue.hex, "Ace", mainLogo, mainSheet);
build(join(root, "brand/kit/canary-electric/01-guia/ace-canary-manual-de-marca.pdf"), tokens.character.canary.canary.hex, "Ace Canary Electric", canaryLogo, canarySheet);
console.log("manuais gerados");
