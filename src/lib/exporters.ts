import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { renderPdf, type Doc } from "@/lib/pdf";
import { makeT, type Locale, type T } from "@/lib/i18n";
import { fmtMoney, fmtDate } from "@/lib/format";

export type Col = { header: string; width: number; kind?: "text" | "money" | "int" };
export type Cell = string | number | Prisma.Decimal | null | undefined;
export type Sheet = { title: string; cols: Col[]; rows: Cell[][]; totalRow?: boolean };
export type ExportSpec = { filename: string; title: string; subtitle?: string; sheets: Sheet[]; summary?: [string, string, boolean?][] };

const isDec = (v: unknown): v is Prisma.Decimal => typeof v === "object" && v !== null && "toFixed" in v && "plus" in v;

/** XLSX with a styled header row; money columns are real numbers with a € format (2 decimals). */
export async function toXlsx(spec: ExportSpec): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Klinika";
  wb.created = new Date();
  for (const s of spec.sheets) {
    const ws = wb.addWorksheet(s.title.slice(0, 31).replace(/[\/?*[\]:]/g, " "));
    ws.addRow([spec.title]).font = { bold: true, size: 13, color: { argb: "FF1E8F8E" } };
    if (spec.subtitle) ws.addRow([spec.subtitle]).font = { italic: true, color: { argb: "FF6B7280" } };
    ws.addRow([]);
    const head = ws.addRow(s.cols.map((c) => c.header));
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF06B8B7" } };
      cell.alignment = { vertical: "middle" };
    });
    s.cols.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = Math.max(10, Math.round(c.width * 1.1));
      if (c.kind === "money") col.numFmt = '#,##0.00 "€"';
    });
    s.rows.forEach((r, ri) => {
      const row = ws.addRow(r.map((v, i) => {
        if (v == null) return "";
        if (s.cols[i].kind === "money") return Number(isDec(v) ? v.toFixed(2) : v);
        if (s.cols[i].kind === "int") return Number(v);
        return isDec(v) ? v.toString() : v;
      }));
      if (s.totalRow && ri === s.rows.length - 1) row.font = { bold: true };
    });
    ws.views = [{ state: "frozen", ySplit: head.number }];
  }
  if (spec.summary?.length) {
    const ws = wb.addWorksheet("Summary");
    spec.summary.forEach(([l, v, strong]) => { const r = ws.addRow([l, v]); if (strong) r.font = { bold: true }; });
    ws.getColumn(1).width = 36; ws.getColumn(2).width = 18;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const fmtCell = (v: Cell, c: Col) => (v == null ? "" : c.kind === "money" ? fmtMoney(isDec(v) ? v : String(v)) : isDec(v) ? v.toString() : String(v));

/** A4 PDF report through the shared document engine (clinic header, page numbers). */
export async function toPdf(clinicId: string, locale: Locale, spec: ExportSpec, type = "REPORT"): Promise<Buffer> {
  return renderPdf({
    clinicId, type, locale, title: spec.title, date: new Date(),
    build: (doc: Doc, t: T) => {
      if (spec.subtitle) doc.kj.paragraph(spec.subtitle, { color: doc.kj.colors.muted });
      if (spec.summary?.length) doc.kj.totals(spec.summary);
      for (const s of spec.sheets) {
        if (spec.sheets.length > 1 || spec.summary?.length) doc.kj.section(s.title);
        if (!s.rows.length) { doc.kj.paragraph(t("common.noData")); continue; }
        doc.kj.table(s.cols.map((c) => ({ header: c.header, width: c.width, align: c.kind && c.kind !== "text" ? "right" as const : "left" as const })), s.rows.map((r) => r.map((v, i) => fmtCell(v, s.cols[i]))), { totalRow: s.totalRow });
      }
    },
  });
}

export function fileResponse(buf: Buffer, filename: string, format: "xlsx" | "pdf") {
  const safe = filename.replace(/[^\w.\-]+/g, "_");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
      "Content-Disposition": `${format === "xlsx" ? "attachment" : "inline"}; filename="${safe}"`,
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const periodLabel = (t: T, from: Date, toExclusive: Date) => `${t("finance.period")}: ${fmtDate(from)} – ${fmtDate(new Date(toExclusive.getTime() - 86400000))}`;
export { makeT };
