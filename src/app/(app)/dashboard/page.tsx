import Link from "next/link";
import { Users, CalendarDays, CalendarClock, ClipboardCheck, Euro, Wallet, TrendingUp, AlertCircle, UserPlus, CalendarPlus, FilePlus2, FileText, FlaskConical } from "lucide-react";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { rangeFromQuery } from "@/lib/dates";
import { dashboardStats } from "@/lib/stats";
import { fmtMoney, fmtDateTime, fmtDate, fmtTime } from "@/lib/format";
import { StatTile, PageHeader, Badge } from "@/components/ui";
import { DateRange } from "@/components/DateRange";
import { RevenueChart, DonutChart, HBarChart, VBarChart } from "@/components/Charts";

export const metadata = { title: "Paneli" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("dashboard.view");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const r = rangeFromQuery(sp);
  // Doctors without finance rights see their own workload; revenue figures require finance.read.
  const isDoctorOnly = ctx.user.role.key === "DOCTOR";
  const s = await dashboardStats(ctx.clinicId, r.from, r.to, isDoctorOnly ? ctx.userId : undefined);
  const fin = ctx.can("finance.read");
  const dn = (d: { nameSq: string; nameEn: string }) => (locale === "en" ? d.nameEn : d.nameSq);

  const quick = [
    { href: "/patients/new", label: t("dashboard.newPatient"), icon: UserPlus, perm: ctx.can("patients.write") },
    { href: "/appointments?new=1", label: t("dashboard.newAppointment"), icon: CalendarPlus, perm: ctx.can("appointments.write") },
    { href: "/examinations/new", label: t("dashboard.newExam"), icon: FilePlus2, perm: ctx.can("exams.write") },
    { href: "/finance/invoices/new", label: t("dashboard.newInvoice"), icon: FileText, perm: ctx.can("finance.invoice") },
    { href: "/laboratory/new", label: t("dashboard.newLab"), icon: FlaskConical, perm: ctx.can("lab.order") },
  ].filter((q) => q.perm);

  return (
    <div className="space-y-6">
      <PageHeader title={t("dashboard.title")} subtitle={ctx.clinic.name} actions={<DateRange from={r.fromStr} to={r.toStr} />} />

      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <Link key={q.href} href={q.href} className="btn-outline"><q.icon size={16} />{q.label}</Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile color="purple" icon={<Users size={22} />} value={s.patients} label={t("dashboard.totalPatients")} href="/patients" />
        <StatTile color="teal" icon={<CalendarDays size={22} />} value={s.todayAppts} label={t("dashboard.todayAppointments")} href="/appointments" />
        <StatTile color="blue" icon={<CalendarClock size={22} />} value={s.upcomingCount} label={t("dashboard.upcoming") + " (7)"} href="/appointments?view=week" />
        <StatTile color="green" icon={<ClipboardCheck size={22} />} value={s.exams} label={t("dashboard.completedExams")} href="/examinations" />
        {fin && <>
          <StatTile color="teal" icon={<Euro size={22} />} value={fmtMoney(s.revenue.daily)} label={t("dashboard.dailyRevenue")} href="/finance/cash" />
          <StatTile color="orange" icon={<Wallet size={22} />} value={fmtMoney(s.revenue.monthly)} label={t("dashboard.monthlyRevenue")} href="/reports" />
          <StatTile color="purple" icon={<TrendingUp size={22} />} value={fmtMoney(s.revenue.annual)} label={t("dashboard.annualRevenue")} href={`/reports?from=${new Date().getFullYear()}-01-01`} />
          <StatTile color="red" icon={<AlertCircle size={22} />} value={fmtMoney(s.owed.amount)} label={`${t("dashboard.outstanding")} (${s.owed.count})`} href="/finance/invoices?status=open" />
        </>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="section-title mb-3">{t("dashboard.revenueChart")} · {fmtMoney(s.revenue.range)}</h2>
          <RevenueChart data={fin ? s.series : s.series.map((x) => ({ ...x, revenue: 0 }))} />
        </div>
        <div className="card">
          <h2 className="section-title mb-3">{t("appointments.title")} · {t("reports.byStatus")}</h2>
          <DonutChart data={s.byStatus.map((b) => ({ name: t(`appointments.status.${b.status}`), value: b.n }))} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card">
          <h2 className="section-title mb-3">{t("dashboard.upcoming")}</h2>
          <ul className="space-y-2">
            {s.upcomingList.map((a) => (
              <li key={a.id}>
                <Link href={`/patients/${a.patient.id}`} className="flex items-center justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-primary-tint">
                  <span>
                    <span className="font-medium text-ink-strong">{a.patient.firstName} {a.patient.lastName}</span>
                    <span className="block text-xs text-primary">{a.doctor.title} {a.doctor.lastName}{a.department ? ` · ${dn(a.department)}` : ""}</span>
                  </span>
                  <span className="text-right text-xs text-ink-muted">{fmtDate(a.startsAt)}<br />{fmtTime(a.startsAt)}</span>
                </Link>
              </li>
            ))}
            {s.upcomingList.length === 0 && <li className="text-sm text-ink-muted">{t("common.noData")}</li>}
          </ul>
        </div>
        <div className="card lg:col-span-2">
          <h2 className="section-title mb-3">{t("dashboard.recentActivity")}</h2>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>{t("common.patient")}</th><th>{t("common.doctor")}</th><th>{t("exams.diagnosis")}</th><th>{t("common.date")}</th><th>{t("common.status")}</th></tr></thead>
              <tbody>
                {s.recentExams.map((e) => (
                  <tr key={e.id}>
                    <td><Link className="font-medium text-ink-strong hover:text-primary" href={`/examinations/${e.id}`}>{e.patient.firstName} {e.patient.lastName}</Link></td>
                    <td>{e.doctor.title} {e.doctor.lastName}<span className="block text-xs text-primary">{e.department ? dn(e.department) : ""}</span></td>
                    <td>{e.diagnoses[0] ? `${e.diagnoses[0].icdCode ?? ""} ${e.diagnoses[0].description}` : "—"}</td>
                    <td className="whitespace-nowrap">{fmtDateTime(e.examinedAt)}</td>
                    <td><Badge value={e.status} label={t(e.status === "FINALIZED" ? "common.finalized" : "common.draft")} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card">
          <h2 className="section-title mb-3">{t("dashboard.patientStats")} · {t("dashboard.gender")}</h2>
          <DonutChart data={s.gender.map((g) => ({ name: t(g.gender === "M" ? "patients.male" : g.gender === "F" ? "patients.female" : "patients.other"), value: g.n }))} />
          <p className="text-center text-xs text-ink-muted">{t("dashboard.newPatients")}: <b className="text-ink-strong">{s.newPatients}</b></p>
        </div>
        <div className="card">
          <h2 className="section-title mb-3">{t("dashboard.ageGroups")}</h2>
          <VBarChart data={s.ages.map((a) => ({ name: a.group, value: a.n }))} />
        </div>
        <div className="card">
          <h2 className="section-title mb-3">{t("dashboard.byDepartment")} · {t("dashboard.exams")}</h2>
          <HBarChart data={s.byDept.slice(0, 8).map((d) => ({ name: dn(d), value: d.exams, color: d.color }))} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {fin && (
          <div className="card">
            <h2 className="section-title mb-3">{t("dashboard.byDepartment")} · {t("dashboard.revenue")}</h2>
            <HBarChart money data={s.byDept.filter((d) => d.revenue > 0).map((d) => ({ name: dn(d), value: d.revenue, color: d.color }))} />
          </div>
        )}
        <div className="card">
          <h2 className="section-title mb-3">{t("dashboard.byDoctor")}</h2>
          <table className="table">
            <thead><tr><th>{t("common.doctor")}</th><th className="text-right">{t("dashboard.appointmentsShort")}</th><th className="text-right">{t("dashboard.exams")}</th>{fin && <th className="text-right">{t("dashboard.revenue")}</th>}</tr></thead>
            <tbody>
              {s.byDoctor.map((d) => (
                <tr key={d.id}><td>{d.title} {d.firstName} {d.lastName}</td><td className="text-right">{d.appts}</td><td className="text-right">{d.exams}</td>{fin && <td className="text-right">{fmtMoney(d.revenue)}</td>}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
