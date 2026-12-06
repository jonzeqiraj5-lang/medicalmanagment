import { prisma } from "@/lib/db";
import { HttpError, type Ctx } from "@/lib/auth/context";
import type { Permission } from "@/lib/auth/permissions";
import { decryptText } from "@/lib/crypto";
import { renderPdf, patientBlock, doctorBlock, doctorName, type Doc } from "@/lib/pdf";
import { fmtDate, fmtDateTime, fmtDay, fmtMoney, fmtTime, bmiCategory } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { balanceDue } from "@/lib/finance";

type Built = { buf: Buffer; filename: string; patientId?: string | null; entity: string };
type Builder = (ctx: Ctx, id: string) => Promise<Built>;
const nf = (): never => { throw new HttpError(404, "not_found"); };
const pn = (enc: string | null | undefined) => { try { return enc ? decryptText(enc) : null; } catch { return null; } };
const dn = (ctx: Ctx, d?: { nameSq: string; nameEn: string } | null) => (d ? (ctx.locale === "en" ? d.nameEn : d.nameSq) : null);
const s = (v: unknown) => (v == null ? null : String(v));

function watermark(doc: Doc, text: string) {
  doc.save().rotate(-35, { origin: [300, 420] }).font("bold").fontSize(70).fillColor("#BC1212").opacity(0.08).text(text, 60, 380, { width: 480, align: "center" }).restore();
  doc.opacity(1);
}

/* ───────────── Examination report ───────────── */
const exam: Builder = async (ctx, id) => {
  const e = (await prisma.examination.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: { patient: true, doctor: true, department: true, diagnoses: { include: { icd: true }, orderBy: { isPrimary: "desc" } }, finalizedBy: true, template: true },
  })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "EXAM_REPORT", departmentId: e.departmentId, locale: ctx.locale, date: e.examinedAt,
    blocks: [patientBlock(tt(ctx), e.patient, pn(e.patient.personalNumberEnc)), doctorBlock(tt(ctx), e.doctor, dn(ctx, e.department))],
    build: (doc, t) => {
      if (e.status !== "FINALIZED") watermark(doc, t("common.draft").toUpperCase());
      const k = doc.kj;
      k.grid([[t("common.date"), fmtDateTime(e.examinedAt)], [t("common.department"), dn(ctx, e.department)], [t("exams.template"), e.template?.name]], 3);
      if (e.patient.allergies) k.field(t("patients.allergies"), e.patient.allergies);
      k.section(t("exams.anamnesis"));
      k.field(t("exams.chiefComplaint"), e.chiefComplaint);
      k.field(t("exams.presentIllness"), e.presentIllness);
      k.field(t("exams.anamnesis"), e.anamnesis);
      k.field(t("exams.previousIllnesses"), e.previousIllnesses);
      const vit: [string, string | null][] = [
        [t("exams.bp"), e.bpSystolic && e.bpDiastolic ? `${e.bpSystolic}/${e.bpDiastolic}` : null], [t("exams.hr"), s(e.heartRate)], [t("exams.rr"), s(e.respiratoryRate)],
        [t("exams.temp"), s(e.temperatureC)], [t("exams.spo2"), s(e.spo2)], [t("exams.height"), s(e.heightCm)], [t("exams.weight"), s(e.weightKg)],
        [t("exams.bmi"), e.bmi ? `${e.bmi} (${t(`exams.bmiCat.${bmiCategory(Number(e.bmi))}`)})` : null],
      ];
      if (vit.some(([, v]) => v)) { k.section(t("exams.vitals")); k.grid(vit, 4); }
      if (e.clinicalExam || e.physicalExam) { k.section(t("exams.clinicalExam")); k.field(t("exams.clinicalExam"), e.clinicalExam); k.field(t("exams.physicalExam"), e.physicalExam); }
      const custom = (e.template?.customFields as { key: string; label: string }[] | null) ?? [];
      const cv = (e.customValues ?? {}) as Record<string, unknown>;
      const cvp = custom.map((f) => [f.label, s(cv[f.key])] as [string, string | null]).filter(([, v]) => v);
      if (cvp.length) { k.section(t("exams.customFields")); k.grid(cvp, 2); }
      k.section(t("exams.diagnosis"));
      if (e.diagnoses.length) k.table([{ header: "ICD-10", width: 1 }, { header: t("exams.diagnosis"), width: 5 }, { header: "", width: 1.2 }],
        e.diagnoses.map((d) => [d.icdCode ?? "—", d.description, d.isPrimary ? t("exams.primary") : ""]));
      k.field(t("exams.differential"), e.differentialDiagnosis);
      if (e.labRequestsNote || e.diagnosticProcedures) { k.section(t("exams.procedures")); k.field(t("exams.labRequests"), e.labRequestsNote); k.field(t("exams.procedures"), e.diagnosticProcedures); }
      k.section(t("exams.treatment"));
      k.field(t("exams.treatment"), e.treatmentPlan);
      k.field(t("exams.recommendations"), e.recommendations);
      k.field(t("exams.followUp"), e.followUpDate ? fmtDate(e.followUpDate) : null);
      if (e.finalizedBy) k.paragraph(`${t("exams.finalizedBy")}: ${doctorName(e.finalizedBy)} · ${fmtDateTime(e.finalizedAt)}`, { size: 8, color: k.colors.muted });
    },
  });
  return { buf, filename: `raport-${e.patient.code}-${fmtDay(e.examinedAt)}.pdf`, patientId: e.patientId, entity: "Examination" };
};

/* ───────────── Prescription ───────────── */
const prescription: Builder = async (ctx, id) => {
  const r = (await prisma.prescription.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { patient: true, doctor: { include: { departments: true } }, items: true } })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "PRESCRIPTION", locale: ctx.locale, number: r.number, date: r.finalizedAt ?? r.createdAt,
    blocks: [patientBlock(tt(ctx), r.patient, pn(r.patient.personalNumberEnc)), doctorBlock(tt(ctx), r.doctor, dn(ctx, r.doctor.departments[0]))],
    build: (doc, t) => {
      if (r.status !== "FINALIZED") watermark(doc, t("common.draft").toUpperCase());
      const k = doc.kj;
      if (r.patient.allergies) k.field(t("patients.allergies"), r.patient.allergies);
      k.section("Rp/");
      r.items.forEach((it, i) => {
        k.ensure(50);
        k.paragraph(`${i + 1}. ${it.medicationName}${it.form ? ` · ${it.form}` : ""}${it.strength ? ` · ${it.strength}` : ""}${it.quantity ? `  —  ${t("rx.qty")}: ${it.quantity}` : ""}`, { bold: true, size: 10 });
        k.paragraph(`S: ${it.dosage}, ${it.frequency}, ${t(`rx.routes.${it.route}`)}${it.durationDays ? `, ${it.durationDays} ${t("common.day").toLowerCase()}` : ""}${it.instructions ? ` — ${it.instructions}` : ""}`, { size: 9 });
      });
      k.field(t("common.notes"), r.notes);
      if (r.status !== "FINALIZED") k.paragraph(t("rx.draftNote"), { color: k.colors.red, bold: true, size: 9 });
    },
  });
  return { buf, filename: `recete-${r.number}.pdf`, patientId: r.patientId, entity: "Prescription" };
};

/* ───────────── Laboratory report ───────────── */
const lab: Builder = async (ctx, id) => {
  const o = (await prisma.labOrder.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: { patient: true, orderedBy: true, verifiedBy: true, collectedBy: true, results: { include: { labTest: true }, orderBy: { labTest: { category: "asc" } } } },
  })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "LAB_REPORT", locale: ctx.locale, number: o.number, date: o.verifiedAt ?? o.createdAt,
    blocks: [patientBlock(tt(ctx), o.patient, pn(o.patient.personalNumberEnc)), {
      title: tt(ctx)("lab.sample"), lines: [
        [tt(ctx)("lab.sampleCode"), o.sampleCode], [tt(ctx)("lab.sampleType"), o.sampleType], [tt(ctx)("lab.collectedAt"), o.collectedAt ? fmtDateTime(o.collectedAt) : null],
        [tt(ctx)("common.doctor"), doctorName(o.orderedBy)], [tt(ctx)("common.status"), tt(ctx)(`lab.status.${o.status}`)],
      ],
    }],
    signatures: [tt(ctx)("lab.verifiedBy") + (o.verifiedBy ? `: ${doctorName(o.verifiedBy)}` : "")],
    build: (doc, t) => {
      if (o.status !== "VERIFIED") watermark(doc, t(`lab.status.${o.status}`).toUpperCase());
      const k = doc.kj;
      let cat = "";
      const rows: Parameters<typeof k.table>[1] = [];
      for (const r of o.results) {
        if (r.labTest.category !== cat) { cat = r.labTest.category; rows.push([{ text: cat, bold: true, color: k.colors.tealDark }, "", "", "", ""]); }
        const abn = r.flag && r.flag !== "N";
        const ref = r.refText ?? (r.refLow != null || r.refHigh != null ? `${r.refLow ?? ""} – ${r.refHigh ?? ""}` : "");
        rows.push([r.labTest.name, { text: r.value ?? "—", bold: !!abn, color: abn ? (r.flag!.length === 2 ? k.colors.red : k.colors.orange) : undefined }, r.unit ?? r.labTest.unit ?? "", ref, { text: r.flag && r.flag !== "N" ? r.flag : "", bold: true, color: k.colors.red }]);
      }
      k.table([{ header: t("lab.test"), width: 4 }, { header: t("lab.value"), width: 1.6, align: "right" }, { header: t("lab.unit"), width: 1.4 }, { header: t("lab.reference"), width: 2 }, { header: t("lab.flag"), width: 0.8, align: "center" }], rows);
      k.paragraph(`L/H = ${t("lab.flags.L")}/${t("lab.flags.H")} · LL/HH = ${t("lab.flags.LL")}/${t("lab.flags.HH")}`, { size: 7.5, color: k.colors.muted });
      k.field(t("common.notes"), o.notes);
      if (o.verifiedAt) k.paragraph(`${t("lab.verifiedBy")}: ${fmtDateTime(o.verifiedAt)}`, { size: 8, color: k.colors.muted });
    },
  });
  return { buf, filename: `laborator-${o.number}.pdf`, patientId: o.patientId, entity: "LabOrder" };
};

/* ───────────── Certificate ───────────── */
const certificate: Builder = async (ctx, id) => {
  const c = (await prisma.medicalCertificate.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { patient: true, doctor: { include: { departments: true } } } })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "CERTIFICATE", locale: ctx.locale, number: c.number, date: c.issuedAt,
    title: `${tt(ctx)("docs.certificate")} — ${tt(ctx)(`docs.certTypes.${c.type}`)}`,
    blocks: [patientBlock(tt(ctx), c.patient, pn(c.patient.personalNumberEnc)), doctorBlock(tt(ctx), c.doctor, dn(ctx, c.doctor.departments[0]))],
    build: (doc, t) => {
      const k = doc.kj;
      k.grid([[t("common.from"), c.fromDate ? fmtDay(c.fromDate) : null], [t("common.to"), c.toDate ? fmtDay(c.toDate) : null], [t("exams.diagnosis"), c.diagnosis]], 3);
      k.section(t("docs.body"));
      k.paragraph(c.body, { size: 10.5, align: "justify" });
    },
  });
  return { buf, filename: `vertetim-${c.number}.pdf`, patientId: c.patientId, entity: "MedicalCertificate" };
};

/* ───────────── Referral ───────────── */
const referral: Builder = async (ctx, id) => {
  const r = (await prisma.referral.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { patient: true, doctor: { include: { departments: true } } } })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "REFERRAL", locale: ctx.locale, number: r.number, date: r.issuedAt,
    blocks: [patientBlock(tt(ctx), r.patient, pn(r.patient.personalNumberEnc)), doctorBlock(tt(ctx), r.doctor, dn(ctx, r.doctor.departments[0]))],
    build: (doc, t) => {
      const k = doc.kj;
      k.grid([[t("docs.toSpecialty"), r.toSpecialty], [t("docs.toInstitution"), r.toInstitution], [t("docs.urgency"), t(`docs.urgencies.${r.urgency}`)]], 3);
      if (r.patient.allergies) k.field(t("patients.allergies"), r.patient.allergies);
      k.section(t("docs.reason"));
      k.paragraph(r.reason, { size: 10 });
      if (r.clinicalSummary) { k.section(t("docs.summary")); k.paragraph(r.clinicalSummary); }
    },
  });
  return { buf, filename: `udhezim-${r.number}.pdf`, patientId: r.patientId, entity: "Referral" };
};

/* ───────────── Patient medical history ───────────── */
const history: Builder = async (ctx, id) => {
  const p = (await prisma.patient.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: {
      examinations: { where: { status: { not: "CANCELLED" } }, include: { doctor: true, diagnoses: true }, orderBy: { examinedAt: "desc" }, take: 100 },
      prescriptions: { where: { status: "FINALIZED" }, include: { items: true }, orderBy: { createdAt: "desc" }, take: 50 },
      labOrders: { where: { status: "VERIFIED" }, include: { results: { include: { labTest: true } } }, orderBy: { createdAt: "desc" }, take: 30 },
    },
  })) ?? nf();
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "HISTORY", locale: ctx.locale,
    blocks: [patientBlock(tt(ctx), p, pn(p.personalNumberEnc))],
    build: (doc, t) => {
      const k = doc.kj;
      k.section(t("patients.medicalInfo"));
      k.grid([[t("patients.bloodGroup"), p.bloodGroup], [t("patients.height"), s(p.heightCm)], [t("patients.weight"), s(p.weightKg)]], 3);
      k.field(t("patients.allergies"), p.allergies ?? t("patients.noAllergies"));
      k.field(t("patients.chronic"), p.chronicDiseases);
      k.field(t("patients.history"), p.medicalHistory);
      k.field(t("patients.family"), p.familyHistory);
      k.field(t("patients.surgical"), p.surgicalHistory);
      k.field(t("patients.medications"), p.medicationHistory);
      k.section(t("exams.history"));
      if (p.examinations.length) k.table(
        [{ header: t("common.date"), width: 1.3 }, { header: t("common.doctor"), width: 1.6 }, { header: t("exams.chiefComplaint"), width: 2.6 }, { header: t("exams.diagnosis"), width: 3 }],
        p.examinations.map((e) => [fmtDate(e.examinedAt), doctorName(e.doctor), e.chiefComplaint ?? "", e.diagnoses.map((d) => `${d.icdCode ? d.icdCode + " " : ""}${d.description}`).join("; ")]),
      ); else k.paragraph(t("common.noData"), { color: k.colors.muted });
      if (p.prescriptions.length) {
        k.section(t("rx.title"));
        k.table([{ header: t("common.date"), width: 1.3 }, { header: t("rx.number"), width: 1.4 }, { header: t("rx.medication"), width: 5.8 }],
          p.prescriptions.map((r) => [fmtDate(r.createdAt), r.number, r.items.map((i) => `${i.medicationName} ${i.strength ?? ""} — ${i.dosage}, ${i.frequency}`).join("\n")]));
      }
      if (p.labOrders.length) {
        k.section(t("lab.title"));
        k.table([{ header: t("common.date"), width: 1.3 }, { header: "Nr.", width: 1.4 }, { header: t("lab.abnormal"), width: 5.8 }],
          p.labOrders.map((o) => {
            const abn = o.results.filter((r) => r.flag && r.flag !== "N");
            return [fmtDate(o.createdAt), o.number, abn.length ? abn.map((r) => `${r.labTest.name}: ${r.value} ${r.unit ?? ""} (${r.flag})`).join("; ") : t("lab.flags.N")];
          }));
      }
    },
  });
  return { buf, filename: `historia-${p.code}.pdf`, patientId: p.id, entity: "Patient" };
};

/* ───────────── Invoice ───────────── */
const invoice: Builder = async (ctx, id) => {
  const inv = (await prisma.invoice.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { patient: true, doctor: true, items: true, payments: { orderBy: { paidAt: "asc" } }, clinic: true } })) ?? nf();
  const t0 = tt(ctx);
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "INVOICE", locale: ctx.locale, number: inv.number, date: inv.issueDate,
    blocks: [
      { title: t0("common.patient"), lines: [[t0("common.name"), `${inv.patient.firstName} ${inv.patient.lastName}`], [t0("patients.code"), inv.patient.code], [t0("common.address"), [inv.patient.address, inv.patient.city].filter(Boolean).join(", ")], [t0("common.phone"), inv.patient.phone]] },
      { title: t0("finance.invoice"), lines: [[t0("finance.issueDate"), fmtDate(inv.issueDate)], [t0("finance.dueDate"), inv.dueDate ? fmtDate(inv.dueDate) : null], [t0("common.doctor"), inv.doctor ? doctorName(inv.doctor) : null], [t0("common.status"), t0(`finance.status.${inv.status}`)]] },
    ],
    signatures: [t0("finance.receipt").split(" ")[0] === "Kupon" ? "Lëshoi" : "Issued by", t0("common.patient")],
    build: (doc, t) => {
      if (inv.status === "CANCELLED") watermark(doc, t("finance.status.CANCELLED").toUpperCase());
      const k = doc.kj;
      k.table(
        [{ header: "#", width: 0.4 }, { header: t("finance.service"), width: 4.4 }, { header: t("common.quantity"), width: 0.9, align: "right" }, { header: t("finance.unitPrice"), width: 1.3, align: "right" }, { header: t("finance.discount"), width: 1.1, align: "right" }, { header: t("finance.total"), width: 1.4, align: "right" }],
        inv.items.map((it, i) => [String(i + 1), it.description, String(Number(it.quantity)), fmtMoney(it.unitPrice), Number(it.discountPct) ? `${Number(it.discountPct)}%` : "—", fmtMoney(it.lineTotal)]),
      );
      const lines: [string, string, boolean?][] = [[t("finance.subtotal"), fmtMoney(inv.subtotal)]];
      if (Number(inv.discountTotal)) lines.push([t("finance.invoiceDiscount"), `− ${fmtMoney(inv.discountTotal)}`]);
      if (Number(inv.taxTotal)) lines.push([`${t("finance.vat")} (${Number(inv.taxRate)}%)`, fmtMoney(inv.taxTotal)]);
      lines.push([t("finance.total"), fmtMoney(inv.total), true], [t("finance.paid"), fmtMoney(inv.paidTotal)]);
      if (Number(inv.refundedTotal)) lines.push([t("finance.refunded"), fmtMoney(inv.refundedTotal)]);
      lines.push([t("finance.balance"), fmtMoney(balanceDue(inv.total, inv.paidTotal, inv.refundedTotal)), true]);
      k.totals(lines);
      if (inv.payments.length) {
        k.section(t("finance.payments"));
        k.table([{ header: t("common.date"), width: 1.6 }, { header: t("common.type"), width: 1.2 }, { header: t("common.method"), width: 1.6 }, { header: t("common.reference"), width: 2 }, { header: t("common.amount"), width: 1.3, align: "right" }],
          inv.payments.map((p) => [fmtDateTime(p.paidAt), p.type === "REFUND" ? t("finance.refund") : t("finance.payment"), t(`finance.methods.${p.method}`), p.reference ?? "", (p.type === "REFUND" ? "− " : "") + fmtMoney(p.amount)]));
      }
      if (inv.clinic.bankAccount) k.paragraph(`${inv.clinic.bankName ?? ""} · ${inv.clinic.bankAccount}`, { size: 8.5, color: k.colors.muted });
      k.field(t("common.notes"), inv.notes);
    },
  });
  return { buf, filename: `fature-${inv.number}.pdf`, patientId: inv.patientId, entity: "Invoice" };
};

/* ───────────── Payment receipt ───────────── */
const receipt: Builder = async (ctx, id) => {
  const p = (await prisma.payment.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { invoice: true, patient: true, receivedBy: true } })) ?? nf();
  const t0 = tt(ctx);
  const buf = await renderPdf({
    clinicId: ctx.clinicId, type: "RECEIPT", locale: ctx.locale, number: `${p.invoice.number}/${fmtTime(p.paidAt).replace(":", "")}`, date: p.paidAt,
    title: p.type === "REFUND" ? t0("finance.refund") : undefined,
    blocks: [{ title: t0("common.patient"), lines: [[t0("common.name"), `${p.patient.firstName} ${p.patient.lastName}`], [t0("patients.code"), p.patient.code]] }],
    signatures: [`${doctorName(p.receivedBy)}`, t0("common.patient")],
    build: (doc, t) => {
      const k = doc.kj;
      k.grid([[t("finance.number"), p.invoice.number], [t("common.date"), fmtDateTime(p.paidAt)], [t("common.method"), t(`finance.methods.${p.method}`)], [t("common.reference"), p.reference]], 4);
      k.totals([[p.type === "REFUND" ? t("finance.refund") : t("finance.paid"), fmtMoney(p.amount), true], [t("finance.total"), fmtMoney(p.invoice.total)], [t("finance.balance"), fmtMoney(balanceDue(p.invoice.total, p.invoice.paidTotal, p.invoice.refundedTotal))]]);
      k.field(t("common.notes"), p.notes);
    },
  });
  return { buf, filename: `kupon-${p.invoice.number}.pdf`, patientId: p.patientId, entity: "Payment" };
};

import { makeT } from "@/lib/i18n";
const tt = (ctx: Ctx): T => makeT(ctx.locale);

export const DOCUMENTS: Record<string, { perm: Permission; build: Builder }> = {
  exam: { perm: "exams.read", build: exam },
  prescription: { perm: "prescriptions.read", build: prescription },
  lab: { perm: "lab.read", build: lab },
  certificate: { perm: "patients.read", build: certificate },
  referral: { perm: "patients.read", build: referral },
  history: { perm: "patients.read", build: history },
  invoice: { perm: "finance.read", build: invoice },
  receipt: { perm: "finance.read", build: receipt },
};
