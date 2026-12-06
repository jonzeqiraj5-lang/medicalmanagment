import Link from "next/link";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { ClipboardList, Receipt, HandCoins, Euro, AlertCircle, Pencil, Download, Pill, FlaskConical, FileText, ShieldCheck, History, Eye, CreditCard } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { decryptText } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { fmtDay, fmtDate, fmtDateTime, fmtMoney, ageYears } from "@/lib/format";
import { balanceDue } from "@/lib/finance";
import { StatTile, Badge, Empty, QueryTabs } from "@/components/ui";
import { PatientActions, PhotoUpload, DocumentsPanel, ConsentsPanel } from "./PatientClient";

export default async function PatientProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requirePage("patients.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const { tab = "visits" } = await searchParams;
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId } });
  if (!p) notFound();
  await audit(ctx, { action: "READ", entity: "Patient", entityId: id, patientId: id, details: { tab } });

  const dn = (d?: { nameSq: string; nameEn: string } | null) => (d ? (locale === "en" ? d.nameEn : d.nameSq) : "");
  const [visitCount, inv, lastInvoice] = await Promise.all([
    prisma.examination.count({ where: { patientId: id } }),
    prisma.invoice.aggregate({ where: { patientId: id, status: { notIn: ["CANCELLED", "DRAFT"] } }, _sum: { total: true, paidTotal: true, refundedTotal: true } }),
    prisma.invoice.findFirst({ where: { patientId: id, status: { notIn: ["CANCELLED", "DRAFT"] } }, orderBy: { issueDate: "desc" } }),
  ]);
  const Z = new Prisma.Decimal(0);
  const invoiced = inv._sum.total ?? Z, paid = inv._sum.paidTotal ?? Z, refunded = inv._sum.refundedTotal ?? Z;
  const debt = balanceDue(invoiced, paid, refunded);
  const pn = decryptText(p.personalNumberEnc);
  const gender = p.gender === "M" ? t("patients.male") : p.gender === "F" ? t("patients.female") : p.gender === "O" ? t("patients.other") : "—";
  const age = ageYears(p.birthDate);
  const [departments, doctors] = await Promise.all([
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" }, select: { id: true, nameSq: true, nameEn: true } }),
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true } }),
  ]);

  const details: [string, React.ReactNode][] = [
    [t("patients.code"), p.code],
    [t("patients.birthDate"), p.birthDate ? `${fmtDay(p.birthDate)} (${age} ${locale === "en" ? "y" : "vjeç"})` : "—"],
    [t("patients.personalNumber"), pn ? `••••${pn.slice(-4)}` : "—"],
    [t("common.phone"), p.phone ?? "—"],
    [t("common.email"), p.email ?? "—"],
    [t("common.address"), [p.address, p.city].filter(Boolean).join(", ") || "—"],
    [t("patients.gender"), gender],
    [t("patients.bloodGroup"), p.bloodGroup ?? "—"],
    [t("patients.allergies"), <span key="a" className="text-red-alert">{p.allergies || t("patients.noAllergies")}</span>],
    [t("patients.chronic"), p.chronicDiseases ?? "—"],
    [t("patients.occupation"), p.occupation ?? "—"],
    ["MT", p.weightKg ? `${p.weightKg} kg` : "—"],
    ["GJT", p.heightCm ? `${p.heightCm} cm` : "—"],
  ];

  const tabs = [
    { key: "visits", label: t("patients.tabs.visits"), icon: <ClipboardList size={16} /> },
    { key: "finance", label: t("patients.tabs.finance"), icon: <CreditCard size={16} /> },
    { key: "history", label: t("patients.medicalInfo"), icon: <FileText size={16} /> },
    ...(ctx.can("prescriptions.read") ? [{ key: "rx", label: t("patients.tabs.prescriptions"), icon: <Pill size={16} /> }] : []),
    ...(ctx.can("lab.read") ? [{ key: "lab", label: t("patients.tabs.lab"), icon: <FlaskConical size={16} /> }] : []),
    { key: "documents", label: t("patients.tabs.documents"), icon: <FileText size={16} /> },
    { key: "consents", label: t("patients.tabs.consents"), icon: <ShieldCheck size={16} /> },
    { key: "timeline", label: t("patients.tabs.timeline"), icon: <History size={16} /> },
    ...(ctx.can("audit.read") ? [{ key: "access", label: t("patients.tabs.access"), icon: <Eye size={16} /> }] : []),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      {/* Left: patient card (verified layout) */}
      <aside className="h-fit rounded-tile bg-white p-6 shadow-box">
        <div className="flex flex-col items-center text-center">
          <PhotoUpload patientId={p.id} hasPhoto={!!p.photoPath} initials={`${p.firstName[0]}${p.lastName[0] ?? ""}`} canEdit={ctx.can("patients.write")} />
          <h1 className="mt-3 text-[22px] font-semibold text-ink-strong">{p.firstName} {p.lastName}</h1>
          <p className="text-sm text-primary">{t("patients.patient")}{!p.isActive && <> · <Badge value="INACTIVE" label={t("common.inactive")} /></>}</p>
        </div>
        <div className="mt-5 flex items-center justify-between border-b border-divider pb-2">
          <span className="font-medium text-ink-strong">{t("common.details")}</span>
          {ctx.can("patients.write") && !p.anonymizedAt && <Link href={`/patients/${p.id}/edit`} className="text-ink-2 hover:text-primary" aria-label={t("common.edit")}><Pencil size={16} /></Link>}
        </div>
        <dl className="mt-3 space-y-2.5 text-sm">
          {details.map(([k, v]) => (
            <div key={k}><dt className="inline detail-label">{k}: </dt><dd className="inline text-ink">{v}</dd></div>
          ))}
        </dl>
        <div className="mt-6 flex justify-center gap-2">
          {ctx.can("finance.payment") && debt.gt(0) && <Link href={`/patients/${p.id}?tab=finance`} className="btn-primary btn-pill">{t("patients.pay")}</Link>}
          <a href={`/api/pdf/history/${p.id}`} target="_blank" rel="noopener" className="btn-outline btn-pill"><Download size={14} />PDF</a>
        </div>
      </aside>

      {/* Right: stats, actions, tabs */}
      <section className="min-w-0">
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
          <StatTile color="purple" icon={<ClipboardList size={22} />} value={visitCount} label={t("patients.stats.visits")} />
          <StatTile color="teal" icon={<Receipt size={22} />} value={lastInvoice ? fmtMoney(lastInvoice.total) : "—"} label={t("patients.stats.lastInvoice")} />
          <StatTile color="orange" icon={<HandCoins size={22} />} value={fmtMoney(invoiced)} label={t("patients.stats.invoiced")} />
          <StatTile color="green" icon={<Euro size={22} />} value={fmtMoney(paid.minus(refunded))} label={t("patients.stats.paid")} />
          <StatTile color="red" icon={<AlertCircle size={22} />} value={fmtMoney(debt)} label={t("patients.stats.debt")} />
        </div>

        <PatientActions
          patient={{ id: p.id, name: `${p.firstName} ${p.lastName}`, isActive: p.isActive, anonymized: !!p.anonymizedAt }}
          perms={[...ctx.permissions]}
          departments={departments.map((d) => ({ id: d.id, name: dn(d) }))}
          doctors={doctors.map((d) => ({ id: d.id, name: `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim() }))}
          isDoctor={ctx.user.role.key === "DOCTOR"}
        />

        <QueryTabs tabs={tabs} current={tab} />
        <TabContent tab={tab} patientId={p.id} p={p} ctxPerms={ctx.permissions} t={t} dn={dn} locale={locale} />
      </section>
    </div>
  );
}

type TFn = (k: string, v?: Record<string, string | number>) => string;

async function TabContent({ tab, patientId, p, ctxPerms, t, dn, locale }: { tab: string; patientId: string; p: Awaited<ReturnType<typeof prisma.patient.findFirst>> & object; ctxPerms: Set<string>; t: TFn; dn: (d?: { nameSq: string; nameEn: string } | null) => string; locale: string }) {
  const can = (x: string) => ctxPerms.has(x);

  if (tab === "visits") {
    const exams = await prisma.examination.findMany({
      where: { patientId }, orderBy: { examinedAt: "desc" },
      include: { doctor: { select: { title: true, firstName: true, lastName: true } }, department: true, diagnoses: { orderBy: { isPrimary: "desc" } }, appointment: { include: { service: true } } },
    });
    if (!exams.length) return <Empty />;
    const cols = "lg:grid-cols-[1.6fr_1fr_1.8fr_0.8fr_auto]";
    return (
      <div className="rows">
        <div className={`rows-head ${cols} text-[15px]`}><span>{t("common.doctor")}</span><span>{t("common.date")}</span><span>{t("exams.diagnosis")}</span><span>{t("common.status")}</span><span /></div>
        {exams.map((e) => (
          <div key={e.id} className={`row-card ${cols}`}>
            <span><span className="text-ink-strong">{e.doctor.title} {e.doctor.firstName} {e.doctor.lastName}</span><span className="block text-sm text-primary">{dn(e.department)}</span></span>
            <span className="text-sm">{fmtDate(e.examinedAt)}</span>
            <span className="text-sm">{e.diagnoses.map((d) => `${d.icdCode ? d.icdCode + " " : ""}${d.description}`).join("; ") || "—"}</span>
            <span><Badge value={e.status} label={t(e.status === "FINALIZED" ? "common.finalized" : "common.draft")} /></span>
            <span className="flex items-center justify-end gap-3 text-sm">
              <Link href={`/examinations/${e.id}`} className="text-primary hover:underline" aria-label={t("common.view")}><Pencil size={16} /></Link>
              <a href={`/api/pdf/exam/${e.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-orange hover:underline">{t("exams.report")}<Download size={14} /></a>
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (tab === "finance") {
    const invoices = await prisma.invoice.findMany({ where: { patientId }, orderBy: { issueDate: "desc" }, include: { payments: { orderBy: { paidAt: "desc" } } } });
    if (!invoices.length) return <Empty />;
    return (
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("finance.number")}</th><th>{t("finance.issueDate")}</th><th className="text-right">{t("finance.total")}</th><th className="text-right">{t("finance.paid")}</th><th className="text-right">{t("finance.balance")}</th><th>{t("common.status")}</th><th /></tr></thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td><Link href={`/finance/invoices/${i.id}`} className="font-medium text-primary hover:underline">{i.number}</Link></td>
                <td>{fmtDate(i.issueDate)}</td>
                <td className="text-right">{fmtMoney(i.total)}</td>
                <td className="text-right">{fmtMoney(i.paidTotal.minus(i.refundedTotal))}</td>
                <td className="text-right font-medium">{fmtMoney(balanceDue(i.total, i.paidTotal, i.refundedTotal))}</td>
                <td><Badge value={i.status} label={t(`finance.status.${i.status}`)} /></td>
                <td className="text-right"><a className="text-orange" href={`/api/pdf/invoice/${i.id}`} target="_blank" rel="noopener"><Download size={16} /></a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === "history") {
    const rows: [string, string | null][] = [
      [t("patients.history"), p.medicalHistory], [t("patients.chronic"), p.chronicDiseases], [t("patients.allergies"), p.allergies],
      [t("patients.family"), p.familyHistory], [t("patients.surgical"), p.surgicalHistory], [t("patients.medications"), p.medicationHistory], [t("common.notes"), p.notes],
    ];
    const vitals = await prisma.examination.findMany({ where: { patientId, OR: [{ bpSystolic: { not: null } }, { weightKg: { not: null } }] }, orderBy: { examinedAt: "desc" }, take: 10 });
    return (
      <div className="space-y-4">
        <div className="card grid gap-4 md:grid-cols-2">
          {rows.map(([k, v]) => <div key={k}><h3 className="text-sm font-semibold text-teal-dark">{k}</h3><p className="mt-1 whitespace-pre-line text-sm">{v || "—"}</p></div>)}
        </div>
        <div className="card overflow-x-auto">
          <h3 className="section-title mb-3">{t("exams.vitals")}</h3>
          <table className="table">
            <thead><tr><th>{t("common.date")}</th><th>TA</th><th>{t("exams.hr")}</th><th>{t("exams.temp")}</th><th>SpO₂</th><th>{t("exams.weight")}</th><th>BMI</th></tr></thead>
            <tbody>{vitals.map((v) => <tr key={v.id}><td>{fmtDate(v.examinedAt)}</td><td>{v.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic}` : "—"}</td><td>{v.heartRate ?? "—"}</td><td>{v.temperatureC?.toString() ?? "—"}</td><td>{v.spo2 ?? "—"}</td><td>{v.weightKg?.toString() ?? "—"}</td><td>{v.bmi?.toString() ?? "—"}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === "rx") {
    const rx = await prisma.prescription.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, include: { items: true, doctor: { select: { title: true, lastName: true } } } });
    if (!rx.length) return <Empty />;
    return (
      <div className="rows">
        {rx.map((r) => (
          <Link key={r.id} href={`/prescriptions/${r.id}`} className="row-card lg:grid-cols-[1fr_1fr_3fr_auto]">
            <span className="font-medium">{r.number}</span>
            <span className="text-sm">{fmtDate(r.createdAt)} · {r.doctor.title} {r.doctor.lastName}</span>
            <span className="text-sm">{r.items.map((i) => `${i.medicationName} ${i.strength ?? ""} — ${i.dosage}, ${i.frequency}`).join("; ")}</span>
            <Badge value={r.status} label={t(r.status === "FINALIZED" ? "common.finalized" : r.status === "CANCELLED" ? "common.cancelled" : "common.draft")} />
          </Link>
        ))}
      </div>
    );
  }

  if (tab === "lab") {
    const orders = await prisma.labOrder.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, include: { results: { include: { labTest: true } } } });
    if (!orders.length) return <Empty />;
    return (
      <div className="space-y-3">
        {orders.map((o) => (
          <div key={o.id} className="card">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <Link href={`/laboratory/${o.id}`} className="font-medium text-primary hover:underline">{o.number} · {fmtDateTime(o.createdAt)}</Link>
              <span className="flex items-center gap-2"><Badge value={o.status} label={t(`lab.status.${o.status}`)} />{o.status === "VERIFIED" && <a className="text-orange" href={`/api/pdf/lab/${o.id}`} target="_blank" rel="noopener"><Download size={16} /></a>}</span>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {o.results.map((r) => (
                <span key={r.id} className="rounded-sm bg-page px-2 py-1">{r.labTest.code}: <b>{r.value ?? "…"}</b> {r.unit}{r.flag && r.flag !== "N" && <span className="ml-1"><Badge value={r.flag} /></span>}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (tab === "documents") {
    const [docs, certs, refs] = await Promise.all([
      prisma.patientDocument.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { firstName: true, lastName: true } } } }),
      prisma.medicalCertificate.findMany({ where: { patientId }, orderBy: { issuedAt: "desc" } }),
      prisma.referral.findMany({ where: { patientId }, orderBy: { issuedAt: "desc" } }),
    ]);
    return (
      <DocumentsPanel
        patientId={patientId}
        canWrite={can("patients.write")}
        docs={docs.map((d) => ({ id: d.id, title: d.title, kind: d.kind, fileName: d.fileName, size: d.sizeBytes, mime: d.mimeType, at: fmtDateTime(d.createdAt), by: `${d.uploadedBy.firstName} ${d.uploadedBy.lastName}` }))}
        issued={[
          ...certs.map((c) => ({ id: c.id, kind: "certificate" as const, number: c.number, label: t(`docs.certTypes.${c.type}`), at: fmtDate(c.issuedAt) })),
          ...refs.map((r) => ({ id: r.id, kind: "referral" as const, number: r.number, label: `${t("docs.referral")} → ${r.toSpecialty}`, at: fmtDate(r.issuedAt) })),
        ]}
      />
    );
  }

  if (tab === "consents") {
    const consents = await prisma.patientConsent.findMany({ where: { patientId }, orderBy: { grantedAt: "desc" }, include: { recordedBy: { select: { firstName: true, lastName: true } } } });
    return <ConsentsPanel patientId={patientId} canWrite={can("patients.write")} items={consents.map((c) => ({ id: c.id, type: c.type, version: c.version, grantedAt: fmtDateTime(c.grantedAt), revokedAt: c.revokedAt ? fmtDateTime(c.revokedAt) : null, by: `${c.recordedBy.firstName} ${c.recordedBy.lastName}`, notes: c.notes }))} />;
  }

  if (tab === "timeline") {
    const [ap, ex, rx, lab, inv, pay, docs] = await Promise.all([
      prisma.appointment.findMany({ where: { patientId }, include: { doctor: { select: { title: true, lastName: true } } } }),
      prisma.examination.findMany({ where: { patientId }, include: { diagnoses: { where: { isPrimary: true } } } }),
      prisma.prescription.findMany({ where: { patientId }, include: { _count: { select: { items: true } } } }),
      prisma.labOrder.findMany({ where: { patientId } }),
      prisma.invoice.findMany({ where: { patientId } }),
      prisma.payment.findMany({ where: { patientId } }),
      prisma.patientDocument.findMany({ where: { patientId } }),
    ]);
    type Ev = { at: Date; color: string; title: string; detail: string; href?: string };
    const evs: Ev[] = [
      { at: p.createdAt, color: "bg-teal-slate", title: t("patients.registered"), detail: p.code },
      ...ap.map((a) => ({ at: a.startsAt, color: "bg-evt-blue-border", title: `${t("appointments.title")} · ${t(`appointments.status.${a.status}`)}`, detail: `${a.doctor.title ?? ""} ${a.doctor.lastName}` })),
      ...ex.map((e) => ({ at: e.examinedAt, color: "bg-primary", title: t("exams.title"), detail: e.diagnoses[0]?.description ?? e.chiefComplaint ?? "", href: `/examinations/${e.id}` })),
      ...rx.map((r) => ({ at: r.createdAt, color: "bg-purple", title: `${t("rx.title")} ${r.number}`, detail: `${r._count.items} ${t("rx.medication").toLowerCase()}`, href: `/prescriptions/${r.id}` })),
      ...lab.map((l) => ({ at: l.createdAt, color: "bg-teal-pale", title: `${t("lab.title")} ${l.number}`, detail: t(`lab.status.${l.status}`), href: `/laboratory/${l.id}` })),
      ...inv.map((i) => ({ at: i.issueDate, color: "bg-orange", title: `${t("finance.invoice")} ${i.number}`, detail: fmtMoney(i.total), href: `/finance/invoices/${i.id}` })),
      ...pay.map((x) => ({ at: x.paidAt, color: x.type === "REFUND" ? "bg-red" : "bg-green", title: x.type === "REFUND" ? t("finance.refund") : t("finance.payment"), detail: `${fmtMoney(x.amount)} · ${t(`finance.methods.${x.method}`)}` })),
      ...docs.map((d) => ({ at: d.createdAt, color: "bg-icon-lilac", title: t("documents.title"), detail: d.title })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    return (
      <ol className="relative ml-3 border-l-2 border-divider">
        {evs.slice(0, 200).map((e, i) => (
          <li key={i} className="mb-4 ml-5">
            <span className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full ${e.color}`} />
            <div className="text-xs text-ink-muted">{fmtDateTime(e.at)}</div>
            <div className="text-sm font-medium text-ink-strong">{e.href ? <Link className="hover:text-primary" href={e.href}>{e.title}</Link> : e.title}</div>
            <div className="text-sm text-ink-2">{e.detail}</div>
          </li>
        ))}
      </ol>
    );
  }

  if (tab === "access" && can("audit.read")) {
    const [logs, revs] = await Promise.all([
      prisma.auditLog.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { firstName: true, lastName: true, username: true } } } }),
      prisma.recordRevision.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { firstName: true, lastName: true } } } }),
    ]);
    return (
      <div className="space-y-4">
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>{t("common.date")}</th><th>{t("settings.user")}</th><th>{t("settings.action")}</th><th>{t("settings.entity")}</th><th>{t("settings.ip")}</th></tr></thead>
            <tbody>{logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td><td>{l.user ? `${l.user.firstName} ${l.user.lastName}` : "—"}</td><td><Badge value={l.action} /></td><td>{l.entity}</td><td>{l.ip}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="card">
          <h3 className="section-title mb-3">{locale === "en" ? "Modification history" : "Historiku i ndryshimeve"}</h3>
          {revs.length === 0 ? <p className="text-sm text-ink-muted">{t("common.noData")}</p> : (
            <ul className="space-y-2 text-sm">
              {revs.map((r) => {
                const b = (r.before ?? {}) as Record<string, unknown>, a = (r.after ?? {}) as Record<string, unknown>;
                const changed = Object.keys(a).filter((k) => !["updatedAt", "createdAt"].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
                return <li key={r.id}><b>{fmtDateTime(r.createdAt)}</b> · {r.user ? `${r.user.firstName} ${r.user.lastName}` : "—"} · {r.entity}: <span className="text-ink-muted">{changed.join(", ") || "—"}</span></li>;
              })}
            </ul>
          )}
        </div>
      </div>
    );
  }
  return <Empty />;
}
