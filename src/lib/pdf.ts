import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { Clinic, DocumentTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtDay, ageYears } from "@/lib/format";
import { makeT, type T, type Locale } from "@/lib/i18n";

/* A4 document engine shared by every printable document (reports, prescriptions, lab results,
   certificates, referrals, invoices, receipts, financial and appointment reports).
   Montserrat (Latin subset incl. ë, ç) is embedded so Albanian text renders correctly. */

const FONT_DIR = path.join(process.cwd(), "node_modules", "@fontsource", "montserrat", "files");
const FONTS = { regular: "montserrat-latin-400-normal.woff", semibold: "montserrat-latin-600-normal.woff", bold: "montserrat-latin-700-normal.woff" };
const C = { primary: "#06B8B7", tealDark: "#239492", text: "#212529", muted: "#6C757D", rule: "#E3E6F0", head: "#E9ECEF", stripe: "#F9F9F9", red: "#BC1212", orange: "#FF7000" };

export type Doc = PDFKit.PDFDocument & { kj: Kit };
export const MARGIN = 50;
const PAGE_W = 595.28, PAGE_H = 841.89, CONTENT_W = PAGE_W - MARGIN * 2;

export type PersonBlock = { title: string; lines: [string, string | null | undefined][] };

export type RenderOpts = {
  clinicId: string;
  type: string; // DocumentTemplate.type
  departmentId?: string | null;
  locale?: Locale;
  title?: string; // overrides template title
  number?: string | null;
  date?: Date;
  blocks?: PersonBlock[]; // patient / physician / payer blocks shown under the header
  signatures?: string[]; // labels of signature lines; defaults to the template signature label
  build: (doc: Doc, t: T) => void | Promise<void>;
};

class Kit {
  constructor(private doc: PDFKit.PDFDocument, private accent: string) {}
  get y() { return this.doc.y; }
  ensure(h: number) { if (this.doc.y + h > PAGE_H - 90) { this.doc.addPage(); } }
  section(title: string) {
    this.ensure(40);
    const d = this.doc;
    d.moveDown(0.6);
    const y = d.y;
    d.rect(MARGIN, y, 3, 14).fill(this.accent);
    d.fillColor(C.tealDark).font("bold").fontSize(10.5).text(title.toUpperCase(), MARGIN + 9, y + 1.5, { width: CONTENT_W - 9 });
    d.moveDown(0.35);
    d.fillColor(C.text).font("regular").fontSize(9.5);
  }
  /** Label + free text paragraph; skipped when empty. */
  field(label: string, value: string | null | undefined) {
    if (value == null || String(value).trim() === "") return;
    this.ensure(30);
    const d = this.doc;
    d.font("semibold").fontSize(8.5).fillColor(C.muted).text(label, MARGIN, d.y, { width: CONTENT_W });
    d.font("regular").fontSize(9.5).fillColor(C.text).text(String(value), MARGIN, d.y + 1, { width: CONTENT_W, lineGap: 1.5 });
    d.moveDown(0.45);
  }
  paragraph(text: string | null | undefined, opts: { size?: number; bold?: boolean; color?: string; align?: "left" | "center" | "right" | "justify" } = {}) {
    if (!text) return;
    this.ensure(20);
    this.doc.font(opts.bold ? "bold" : "regular").fontSize(opts.size ?? 9.5).fillColor(opts.color ?? C.text).text(text, MARGIN, this.doc.y, { width: CONTENT_W, align: opts.align ?? "left", lineGap: 2 });
    this.doc.moveDown(0.4);
  }
  /** Grid of label/value pairs, `cols` per row. */
  grid(pairs: [string, string | null | undefined][], cols = 3) {
    const items = pairs.filter(([, v]) => v != null && String(v) !== "");
    if (!items.length) return;
    const d = this.doc, w = CONTENT_W / cols;
    for (let i = 0; i < items.length; i += cols) {
      this.ensure(30);
      const y = d.y;
      let maxH = 0;
      items.slice(i, i + cols).forEach(([l, v], j) => {
        const x = MARGIN + j * w;
        d.font("semibold").fontSize(7.5).fillColor(C.muted).text(l, x, y, { width: w - 8 });
        d.font("regular").fontSize(9.5).fillColor(C.text).text(String(v), x, y + 10, { width: w - 8 });
        maxH = Math.max(maxH, d.y - y);
      });
      d.y = y + maxH + 6;
    }
    d.x = MARGIN;
  }
  /** Table with header row, zebra stripes and automatic page breaks. */
  table(cols: { header: string; width: number; align?: "left" | "right" | "center" }[], rows: (string | { text: string; color?: string; bold?: boolean })[][], opts: { totalRow?: boolean } = {}) {
    const d = this.doc;
    const total = cols.reduce((s, c) => s + c.width, 0);
    const ws = cols.map((c) => (c.width / total) * CONTENT_W);
    const drawHead = () => {
      const y = d.y;
      d.rect(MARGIN, y, CONTENT_W, 18).fill(C.head);
      let x = MARGIN;
      cols.forEach((c, i) => { d.fillColor(C.text).font("semibold").fontSize(8).text(c.header, x + 4, y + 5, { width: ws[i] - 8, align: c.align ?? "left", lineBreak: false, ellipsis: true }); x += ws[i]; });
      d.y = y + 18;
    };
    this.ensure(40);
    drawHead();
    rows.forEach((r, ri) => {
      const cells = r.map((c) => (typeof c === "string" ? { text: c } : c));
      const isTotal = opts.totalRow && ri === rows.length - 1;
      d.font(isTotal ? "bold" : "regular").fontSize(8.5);
      const h = Math.max(16, ...cells.map((c, i) => d.heightOfString(c.text || " ", { width: ws[i] - 8 }) + 7));
      if (d.y + h > PAGE_H - 90) { d.addPage(); drawHead(); }
      const y = d.y;
      if (ri % 2 === 1 && !isTotal) d.rect(MARGIN, y, CONTENT_W, h).fill(C.stripe);
      if (isTotal) d.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.8).stroke(C.tealDark);
      let x = MARGIN;
      cells.forEach((c, i) => {
        d.fillColor(c.color ?? C.text).font(c.bold || isTotal ? "bold" : "regular").fontSize(8.5).text(c.text ?? "", x + 4, y + 4, { width: ws[i] - 8, align: cols[i].align ?? "left" });
        x += ws[i];
      });
      d.y = y + h;
    });
    d.x = MARGIN;
    d.moveDown(0.5);
  }
  /** Right-aligned summary lines (invoice totals etc.). */
  totals(lines: [string, string, boolean?][]) {
    const d = this.doc;
    this.ensure(lines.length * 16 + 10);
    for (const [l, v, strong] of lines) {
      const y = d.y;
      d.font(strong ? "bold" : "regular").fontSize(strong ? 11 : 9.5).fillColor(strong ? C.tealDark : C.text);
      const lh = d.heightOfString(l, { width: 230 });
      d.text(l, MARGIN + CONTENT_W - 345, y, { width: 230, align: "right" });
      d.text(v, MARGIN + CONTENT_W - 105, y, { width: 105, align: "right" });
      d.y = y + Math.max(lh + 3, strong ? 17 : 14);
    }
    d.x = MARGIN;
    d.moveDown(0.4);
  }
  colors = C;
}

function drawMark(d: PDFKit.PDFDocument, x: number, y: number, size: number, color: string) {
  d.save().translate(x, y).scale(size / 64);
  d.path("M32 56C18 46 8 37 8 25.5 8 18 13.8 12 21 12c4.6 0 8.6 2.4 11 6 2.4-3.6 6.4-6 11-6 7.2 0 13 6 13 13.5C56 37 46 46 32 56z").lineWidth(5).lineJoin("round").stroke(color);
  d.path("M28.5 23h7v7h7v7h-7v7h-7v-7h-7v-7h7z").fill(color);
  d.restore();
}

function logoBuffer(clinic: Clinic): Buffer | null {
  if (!clinic.logoPath) return null;
  try {
    const p = path.resolve(process.env.STORAGE_DIR ?? "./storage", clinic.logoPath);
    if (!p.startsWith(path.resolve(process.env.STORAGE_DIR ?? "./storage"))) return null;
    return fs.readFileSync(p);
  } catch { return null; }
}

async function loadTemplate(clinicId: string, type: string, departmentId?: string | null) {
  const list = await prisma.documentTemplate.findMany({ where: { clinicId, type, OR: [{ departmentId: departmentId ?? undefined }, { departmentId: null }] } });
  return list.find((x) => departmentId && x.departmentId === departmentId) ?? list.find((x) => !x.departmentId) ?? null;
}

export async function renderPdf(o: RenderOpts): Promise<Buffer> {
  const clinic = await prisma.clinic.findUniqueOrThrow({ where: { id: o.clinicId } });
  const tpl: Partial<DocumentTemplate> = (await loadTemplate(o.clinicId, o.type, o.departmentId)) ?? {};
  const locale: Locale = o.locale ?? (clinic.defaultLocale === "en" ? "en" : "sq");
  const t = makeT(locale);
  const accent = /^#[0-9a-f]{6}$/i.test(tpl.accentColor ?? "") ? tpl.accentColor! : C.primary;
  const title = o.title ?? tpl.title ?? o.type;

  const doc = new PDFDocument({ size: "A4", margins: { top: MARGIN, bottom: 60, left: MARGIN, right: MARGIN }, bufferPages: true, info: { Title: title, Author: clinic.name, Creator: "Kujdesi" } }) as Doc;
  doc.registerFont("regular", path.join(FONT_DIR, FONTS.regular));
  doc.registerFont("semibold", path.join(FONT_DIR, FONTS.semibold));
  doc.registerFont("bold", path.join(FONT_DIR, FONTS.bold));
  doc.font("regular");
  doc.kj = new Kit(doc, accent);
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res, rej) => { doc.on("end", () => res(Buffer.concat(chunks))); doc.on("error", rej); });

  /* ───── header: logo, clinic info ───── */
  const top = MARGIN;
  const logo = tpl.showLogo === false ? null : logoBuffer(clinic);
  let textX = MARGIN;
  if (tpl.showLogo !== false) {
    if (logo) { try { doc.image(logo, MARGIN, top, { fit: [56, 56] }); } catch { drawMark(doc, MARGIN, top, 50, accent); } }
    else drawMark(doc, MARGIN, top, 50, accent);
    textX = MARGIN + 66;
  }
  doc.fillColor(C.tealDark).font("bold").fontSize(13).text(clinic.name, textX, top + 2, { width: 300 });
  doc.font("regular").fontSize(8).fillColor(C.muted);
  const info = [clinic.legalName, [clinic.address, clinic.city].filter(Boolean).join(", "), [clinic.phone, clinic.email].filter(Boolean).join(" · "), clinic.website,
    [clinic.businessNumber && `NRB: ${clinic.businessNumber}`, clinic.fiscalNumber && `NF: ${clinic.fiscalNumber}`, clinic.vatNumber && `TVSH: ${clinic.vatNumber}`].filter(Boolean).join(" · ")].filter(Boolean) as string[];
  info.forEach((l) => doc.text(l, textX, doc.y, { width: 300 }));
  doc.font("semibold").fontSize(8).fillColor(C.text).text(`${t("docs.issuedAt")}: ${fmtDateTime(o.date ?? new Date())}`, MARGIN + CONTENT_W - 180, top + 2, { width: 180, align: "right" });
  if (o.number) doc.font("bold").fontSize(10).fillColor(accent).text(`Nr. ${o.number}`, MARGIN + CONTENT_W - 180, doc.y + 2, { width: 180, align: "right" });
  if (tpl.headerText) doc.font("regular").fontSize(8).fillColor(C.muted).text(tpl.headerText, MARGIN + CONTENT_W - 180, doc.y + 2, { width: 180, align: "right" });
  const hb = Math.max(doc.y, top + 60) + 8;
  doc.moveTo(MARGIN, hb).lineTo(MARGIN + CONTENT_W, hb).lineWidth(1.5).stroke(accent);
  doc.y = hb + 14;

  /* ───── title ───── */
  doc.font("bold").fontSize(15).fillColor(C.text).text(title, MARGIN, doc.y, { width: CONTENT_W, align: "center" });
  doc.moveDown(0.6);
  if (tpl.introText) doc.kj.paragraph(tpl.introText, { color: C.muted, align: "center", size: 8.5 });

  /* ───── person blocks (patient / physician) ───── */
  if (o.blocks?.length) {
    const n = o.blocks.length, gap = 12, w = (CONTENT_W - gap * (n - 1)) / n;
    const y0 = doc.y;
    let maxY = y0;
    o.blocks.forEach((b, i) => {
      const x = MARGIN + i * (w + gap);
      doc.font("bold").fontSize(8).fillColor(accent).text(b.title.toUpperCase(), x + 10, y0 + 8, { width: w - 20 });
      let y = doc.y + 2;
      for (const [l, v] of b.lines) {
        if (v == null || v === "") continue;
        doc.font("semibold").fontSize(7.5).fillColor(C.muted).text(`${l}:`, x + 10, y, { width: 78, lineBreak: false });
        doc.font("regular").fontSize(8.5).fillColor(C.text).text(String(v), x + 88, y - 0.5, { width: w - 98 });
        y = doc.y + 1.5;
      }
      maxY = Math.max(maxY, y + 6);
    });
    o.blocks.forEach((_, i) => doc.roundedRect(MARGIN + i * (w + gap), y0, w, maxY - y0, 6).lineWidth(0.8).stroke(C.rule));
    doc.y = maxY + 6;
    doc.x = MARGIN;
  }

  await o.build(doc, t);

  /* ───── signatures ───── */
  if (tpl.showSignature !== false) {
    const sigs = o.signatures ?? [tpl.signatureLabel ?? t("docs.signature")];
    if (doc.y + 56 > PAGE_H - 62) doc.addPage();
    const y = doc.y + 34;
    const w = 180, gap = sigs.length > 1 ? (CONTENT_W - w * sigs.length) / (sigs.length - 1) : 0;
    sigs.forEach((s, i) => {
      const x = sigs.length === 1 ? MARGIN + CONTENT_W - w : MARGIN + i * (w + gap);
      doc.moveTo(x, y).lineTo(x + w, y).lineWidth(0.7).stroke(C.muted);
      doc.font("regular").fontSize(8).fillColor(C.muted).text(s, x, y + 4, { width: w, align: "center" });
    });
    doc.y = y + 24;
  }

  /* ───── footer on every page ───── */
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = PAGE_H - 42;
    doc.moveTo(MARGIN, fy - 6).lineTo(MARGIN + CONTENT_W, fy - 6).lineWidth(0.5).stroke(C.rule);
    const footer = tpl.footerText ?? clinic.invoiceFooter ?? clinic.name;
    doc.font("regular").fontSize(7).fillColor(C.muted).text(footer, MARGIN, fy, { width: CONTENT_W - 80, lineBreak: false, ellipsis: true, height: 10 });
    doc.text(`${t("docs.page")} ${i + 1}/${range.count}`, MARGIN + CONTENT_W - 80, fy, { width: 80, align: "right", lineBreak: false, height: 10 });
  }
  doc.end();
  return done;
}

/* ───── common blocks ───── */
type PatientLike = { code: string; firstName: string; lastName: string; parentName?: string | null; birthDate?: Date | null; gender?: string | null; address?: string | null; city?: string | null; phone?: string | null; bloodGroup?: string | null };
export function patientBlock(t: T, p: PatientLike, personalNumber?: string | null): PersonBlock {
  const age = ageYears(p.birthDate ?? null);
  return {
    title: t("common.patient"),
    lines: [
      [t("common.name"), `${p.firstName}${p.parentName ? ` (${p.parentName})` : ""} ${p.lastName}`],
      [t("patients.code"), p.code],
      [t("patients.personalNumber"), personalNumber],
      [t("patients.birthDate"), p.birthDate ? `${fmtDay(p.birthDate)}${age != null ? ` (${age} ${t("patients.years")})` : ""}` : null],
      [t("patients.gender"), p.gender ? t(`patients.${({ M: "male", F: "female", O: "other" } as Record<string, string>)[p.gender] ?? "other"}`) : null],
      [t("common.address"), [p.address, p.city].filter(Boolean).join(", ") || null],
      [t("common.phone"), p.phone],
    ],
  };
}

type DoctorLike = { title?: string | null; firstName: string; lastName: string; licenseNumber?: string | null; specialty?: string | null };
export function doctorBlock(t: T, d: DoctorLike, department?: string | null): PersonBlock {
  return {
    title: t("common.doctor"),
    lines: [
      [t("common.name"), `${d.title ? d.title + " " : ""}${d.firstName} ${d.lastName}`],
      [t("settings.specialty"), d.specialty],
      [t("common.department"), department],
      [t("settings.license"), d.licenseNumber],
    ],
  };
}

export const doctorName = (d: DoctorLike) => `${d.title ? d.title + " " : ""}${d.firstName} ${d.lastName}`;

/** HTTP response for a generated PDF (inline for direct printing, or as a download). */
export function pdfResponse(buf: Buffer, filename: string, download = false) {
  const safe = filename.replace(/[^\w.\-]+/g, "_");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safe}"`,
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export { fmtDate, fmtDateTime, fmtDay };
