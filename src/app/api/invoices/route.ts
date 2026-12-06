import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { invoiceSchema } from "@/lib/validators";
import { createInvoice, assertInvoiceRefs } from "@/lib/invoices";
import { audit } from "@/lib/audit";

export const POST = route(["finance.invoice"], async (req, ctx) => {
  const d = await body(req, invoiceSchema);
  await assertInvoiceRefs(ctx.clinicId, d);
  const inv = await prisma.$transaction((tx) => createInvoice(tx, ctx, d));
  await audit(ctx, { action: "CREATE", entity: "Invoice", entityId: inv.id, patientId: d.patientId, details: { total: inv.total.toString() } });
  return { id: inv.id };
});
