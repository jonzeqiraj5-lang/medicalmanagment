import type { NextRequest } from "next/server";
import { route, notFound, qp } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { DOCUMENTS } from "@/lib/documents";
import { pdfResponse } from "@/lib/pdf";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

/** Printable A4 documents. Inline by default (browser print), ?download=1 to save. */
export const GET = route<{ type: string; id: string }>([], async (req: NextRequest, ctx, { type, id }) => {
  const d = DOCUMENTS[type] ?? notFound();
  if (!ctx.can(d.perm)) throw new HttpError(403, "forbidden");
  const out = await d.build(ctx, id);
  await audit(ctx, { action: "PRINT", entity: out.entity, entityId: id, patientId: out.patientId, details: { type } });
  return pdfResponse(out.buf, out.filename, qp(req, "download") === "1");
});
