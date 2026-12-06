import type { NextRequest } from "next/server";
import { route, notFound, qp } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { buildExport, EXPORTS } from "@/lib/exportKinds";
import { toXlsx, toPdf, fileResponse } from "@/lib/exporters";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

/** Excel / PDF exports of filtered lists and reports. Permission is checked per kind; every export is audited. */
export const GET = route<{ kind: string }>([], async (req: NextRequest, ctx, { kind }) => {
  const def = EXPORTS[kind] ?? notFound();
  if (!def.perms.some((p) => ctx.can(p))) throw new HttpError(403, "forbidden");
  const format = qp(req, "format") === "pdf" ? "pdf" : "xlsx";
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const spec = await buildExport(kind, ctx, sp);
  const buf = format === "xlsx" ? await toXlsx(spec) : await toPdf(ctx.clinicId, ctx.locale, spec, def.docType);
  await audit(ctx, { action: "EXPORT", entity: kind, details: { format, rows: spec.sheets.reduce((a, s) => a + s.rows.length, 0), filters: sp } });
  return fileResponse(buf, `${spec.filename}.${format}`, format);
});
