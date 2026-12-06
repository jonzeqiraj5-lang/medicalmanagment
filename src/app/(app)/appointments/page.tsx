import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Calendar } from "./Calendar";

export const metadata = { title: "Terminet" };

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("appointments.read");
  const { locale } = await getT();
  const sp = await searchParams;
  const [doctors, departments, services, locations, hours] = await Promise.all([
    prisma.user.findMany({
      where: { clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } },
      select: { id: true, title: true, firstName: true, lastName: true, color: true, schedules: { select: { weekday: true, startTime: true, endTime: true } }, departments: { select: { id: true } } },
      orderBy: { lastName: "asc" },
    }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, select: { id: true, nameSq: true, nameEn: true, color: true }, orderBy: { nameSq: "asc" } }),
    prisma.service.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, select: { id: true, name: true, durationMin: true, departmentId: true }, orderBy: { name: "asc" } }),
    prisma.location.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, select: { id: true, name: true } }),
    prisma.workingHours.findMany({ where: { clinicId: ctx.clinicId }, select: { weekday: true, openTime: true, closeTime: true, isClosed: true } }),
  ]);
  let initialPatient = null;
  if (sp.patientId) {
    initialPatient = await prisma.patient.findFirst({ where: { id: sp.patientId, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true, phone: true } });
  }
  const open = hours.filter((h) => !h.isClosed);
  const dayStart = Math.min(7, ...open.map((h) => Number(h.openTime.slice(0, 2))));
  const dayEnd = Math.max(20, ...open.map((h) => Math.ceil(Number(h.closeTime.slice(0, 2)) + Number(h.closeTime.slice(3)) / 60)));
  return (
    <Calendar
      locale={locale}
      doctors={doctors.map((d) => ({ id: d.id, name: `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim(), short: `${d.title ?? ""} ${d.lastName}`.trim(), color: d.color, schedules: d.schedules, departmentIds: d.departments.map((x) => x.id) }))}
      departments={departments.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
      services={services}
      locations={locations}
      slotMinutes={ctx.clinic.slotMinutes}
      dayStart={dayStart}
      dayEnd={Math.min(24, dayEnd)}
      canWrite={ctx.can("appointments.write")}
      canExam={ctx.can("exams.write")}
      ownDoctorId={ctx.user.role.key === "DOCTOR" ? ctx.userId : null}
      initialPatient={initialPatient}
      openNew={sp.new === "1"}
      initialView={sp.view === "week" || sp.view === "month" ? sp.view : "day"}
      initialDate={/^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : null}
      initialTab={sp.tab === "waiting" ? "waiting" : "calendar"}
    />
  );
}
