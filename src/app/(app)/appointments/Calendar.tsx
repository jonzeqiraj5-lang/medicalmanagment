"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, BellRing, ListOrdered, CalendarDays } from "lucide-react";
import clsx from "clsx";
import { api, ApiError } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { PageHeader, Checkbox, Spinner } from "@/components/ui";
import { dicts, type Locale } from "@/lib/i18n";
import type { PickedPatient } from "@/components/PatientPicker";
import { AppointmentModal, type Appt } from "./AppointmentModal";
import { WaitingList } from "./WaitingList";
import { RemindersPanel } from "./RemindersPanel";

export type Doctor = { id: string; name: string; short: string; color: string; schedules: { weekday: number; startTime: string; endTime: string }[]; departmentIds: string[] };
export type Option = { id: string; name: string };
export type Service = { id: string; name: string; durationMin: number; departmentId: string | null };
type View = "day" | "week" | "month";

const PX_PER_MIN = 1.4;
const pad = (n: number) => String(n).padStart(2, "0");
export const ymdLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const isoWd = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Greedy lane layout so overlapping events in one column sit side by side. */
function lanes<T extends { s: number; e: number }>(evts: T[]) {
  const sorted = [...evts].sort((a, b) => a.s - b.s || b.e - a.e);
  const out: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [], groupEnd = -1;
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => (g.lanes = n)); out.push(...group); group = []; };
  for (const ev of sorted) {
    if (ev.s >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => g.e > ev.s).map((g) => g.lane));
    let lane = 0; while (used.has(lane)) lane++;
    group.push({ ...ev, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, ev.e);
  }
  if (group.length) flush();
  return out;
}

export function Calendar(p: {
  locale: Locale; doctors: Doctor[]; departments: Option[]; services: Service[]; locations: Option[];
  slotMinutes: number; dayStart: number; dayEnd: number; canWrite: boolean; canExam: boolean; ownDoctorId: string | null;
  initialPatient: PickedPatient | null; openNew: boolean; initialView: View; initialDate: string | null; initialTab: "calendar" | "waiting";
}) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const dict = dicts[p.locale];
  const [tab, setTab] = useState(p.initialTab);
  const [view, setView] = useState<View>(p.initialView);
  const [date, setDate] = useState(() => (p.initialDate ? parseYmd(p.initialDate) : new Date()));
  const [selected, setSelected] = useState<string[]>(() => (p.ownDoctorId ? [p.ownDoctorId] : p.doctors.map((d) => d.id)));
  const [items, setItems] = useState<Appt[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const [modal, setModal] = useState<{ appt?: Appt; draft?: { doctorId?: string; start?: Date; patient?: PickedPatient | null } } | null>(
    p.openNew && p.canWrite ? { draft: { patient: p.initialPatient, doctorId: p.ownDoctorId ?? undefined } } : null,
  );
  const [dragId, setDragId] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);

  const range = useMemo(() => {
    if (view === "day") return { from: new Date(date.getFullYear(), date.getMonth(), date.getDate()), to: addDays(date, 1) };
    if (view === "week") { const s = startOfWeek(date); return { from: s, to: addDays(s, 7) }; }
    const first = new Date(date.getFullYear(), date.getMonth(), 1);
    const s = startOfWeek(first);
    return { from: s, to: addDays(s, 42) };
  }, [view, date]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ from: range.from.toISOString(), to: range.to.toISOString(), doctors: selected.join(",") });
      if (showCancelled) q.set("showCancelled", "1");
      const r = selected.length ? await api<{ items: Appt[] }>(`/api/appointments?${q}`) : { items: [] };
      setItems(r.items);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, [range, selected, showCancelled, fail]);
  useEffect(() => { load(); }, [load]);

  const shift = (dir: number) => setDate((d) => (view === "day" ? addDays(d, dir) : view === "week" ? addDays(d, 7 * dir) : new Date(d.getFullYear(), d.getMonth() + dir, 1)));
  const title = view === "month"
    ? `${dict.months[date.getMonth()]} ${date.getFullYear()}`
    : view === "week"
      ? `${fmt(range.from)} – ${fmt(addDays(range.to, -1))}`
      : `${dict.weekdays[(date.getDay() + 6) % 7]}, ${fmt(date)}`;

  async function move(id: string, start: Date, doctorId?: string, force = false): Promise<void> {
    try {
      await api(`/api/appointments/${id}`, { method: "PATCH", body: { action: "move", startsAt: start.toISOString(), doctorId, force } });
      notify("success", t("appointments.moved"));
      load();
    } catch (e) {
      if (e instanceof ApiError && e.code === "appointments.outsideHours" && !force && (await confirm(t("appointments.forceAsk")))) return move(id, start, doctorId, true);
      fail(e);
    }
  }

  const doctorById = useMemo(() => new Map(p.doctors.map((d, i) => [d.id, { ...d, idx: i }])), [p.doctors]);
  const visibleDoctors = p.doctors.filter((d) => selected.includes(d.id));
  const minutesTotal = (p.dayEnd - p.dayStart) * 60;
  const snap = (min: number) => Math.max(0, Math.min(minutesTotal - p.slotMinutes, Math.floor(min / p.slotMinutes) * p.slotMinutes));
  const at = (day: Date, min: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), p.dayStart, min);

  /* ───── one time-grid column ───── */
  const renderColumn = (day: Date, doctorId: string | undefined, evts: Appt[]) => {
    const doc = doctorId ? doctorById.get(doctorId) : undefined;
    const wd = isoWd(day);
    const blocks = doc ? doc.schedules.filter((s) => s.weekday === wd) : [];
    const laid = lanes(evts.map((a) => {
      const s = new Date(a.startsAt), e = new Date(a.endsAt);
      return { a, s: (s.getHours() - p.dayStart) * 60 + s.getMinutes(), e: (e.getHours() - p.dayStart) * 60 + e.getMinutes() + (sameDay(s, e) ? 0 : 24 * 60) };
    }));
    const offsetMin = (ev: React.MouseEvent | React.DragEvent) => {
      const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
      return snap((ev.clientY - rect.top) / PX_PER_MIN);
    };
    return (
      <div
        className={clsx("relative border-l border-divider", sameDay(day, new Date()) && view === "week" && "bg-primary-tint")}
        style={{ height: minutesTotal * PX_PER_MIN }}
        onDragOver={(e) => p.canWrite && dragId && e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (dragId) { move(dragId, at(day, offsetMin(e)), doctorId); setDragId(null); } }}
        onDoubleClick={(e) => p.canWrite && setModal({ draft: { doctorId: doctorId ?? (selected.length === 1 ? selected[0] : undefined), start: at(day, offsetMin(e)), patient: null } })}
      >
        {/* doctor's working blocks (availability) */}
        {blocks.map((b, i) => {
          const s = (Number(b.startTime.slice(0, 2)) - p.dayStart) * 60 + Number(b.startTime.slice(3));
          const e = (Number(b.endTime.slice(0, 2)) - p.dayStart) * 60 + Number(b.endTime.slice(3));
          return <div key={i} className="absolute inset-x-0 bg-surface" style={{ top: s * PX_PER_MIN, height: (e - s) * PX_PER_MIN }} />;
        })}
        {/* slot lines */}
        {Array.from({ length: minutesTotal / p.slotMinutes }, (_, i) => (
          <div key={i} className={clsx("pointer-events-none absolute inset-x-0 border-t", (i * p.slotMinutes) % 60 === 0 ? "border-divider" : "border-stripe")} style={{ top: i * p.slotMinutes * PX_PER_MIN }} />
        ))}
        {laid.map(({ a, s, e, lane, lanes: n }) => {
          const d = doctorById.get(a.doctorId);
          const blue = (d?.idx ?? 0) % 2 === 1;
          const cancelled = a.status === "CANCELLED" || a.status === "NO_SHOW";
          return (
            <button
              key={a.id} type="button" draggable={p.canWrite && !cancelled && a.status !== "COMPLETED"}
              onDragStart={(ev) => { setDragId(a.id); ev.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={() => setDragId(null)}
              onClick={(ev) => { ev.stopPropagation(); setModal({ appt: a }); }}
              onDoubleClick={(ev) => ev.stopPropagation()}
              className={clsx(
                "absolute overflow-hidden rounded-sm border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-row transition-shadow hover:shadow-box",
                cancelled ? "border-red bg-red-bg line-through opacity-70" : blue ? "border-evt-blue-border bg-evt-blue-bg" : "border-evt-green-border bg-evt-green-bg",
                dragId === a.id && "opacity-50",
              )}
              style={{ top: Math.max(0, s) * PX_PER_MIN + 1, height: Math.max(18, (e - s) * PX_PER_MIN - 2), left: `calc(${(lane / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` }}
              title={`${hhmm(new Date(a.startsAt))}–${hhmm(new Date(a.endsAt))} ${a.patient.firstName} ${a.patient.lastName} · ${t(`appointments.status.${a.status}`)}`}
            >
              <div className="font-semibold text-evt-time">{hhmm(new Date(a.startsAt))}–{hhmm(new Date(a.endsAt))}</div>
              <div className="truncate font-semibold text-evt-title">{a.patient.firstName} {a.patient.lastName}</div>
              {(e - s) * PX_PER_MIN > 44 && <div className="truncate text-ink-2">{view === "week" && d ? d.short : a.service?.name ?? t(`appointments.status.${a.status}`)}</div>}
            </button>
          );
        })}
      </div>
    );
  };

  const timeGutter = () => (
    <div className="relative w-14 shrink-0" style={{ height: minutesTotal * PX_PER_MIN }}>
      {Array.from({ length: p.dayEnd - p.dayStart }, (_, i) => (
        <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] font-medium text-evt-time" style={{ top: i * 60 * PX_PER_MIN }}>{i === 0 ? "" : `${pad(p.dayStart + i)}:00`}</div>
      ))}
    </div>
  );

  const byDay = (day: Date) => items.filter((a) => sameDay(new Date(a.startsAt), day));

  return (
    <div>
      <PageHeader
        title={t("appointments.title")}
        actions={<>
          <button className={clsx("tab", tab === "calendar" && "tab-active")} onClick={() => setTab("calendar")}><CalendarDays size={16} />{t("appointments.calendar")}</button>
          <button className={clsx("tab", tab === "waiting" && "tab-active")} onClick={() => setTab("waiting")}><ListOrdered size={16} />{t("appointments.waitingList")}</button>
          <button className="btn-outline" onClick={() => setPanel(true)}><BellRing size={16} />{t("appointments.reminders")}</button>
          {p.canWrite && <button className="btn-primary" onClick={() => setModal({ draft: { doctorId: p.ownDoctorId ?? (selected.length === 1 ? selected[0] : undefined), patient: null, start: sameDay(date, new Date()) ? undefined : at(date, Math.max(0, (8 - p.dayStart) * 60)) } })}><Plus size={16} />{t("appointments.new")}</button>}
        </>}
      />

      {tab === "waiting" ? (
        <WaitingList doctors={p.doctors} departments={p.departments} canWrite={p.canWrite}
          onSchedule={(e) => { setTab("calendar"); setModal({ draft: { patient: e.patient, doctorId: e.doctorId ?? undefined, start: e.preferredDate ? at(parseYmd(e.preferredDate.slice(0, 10)), 60) : undefined } }); }} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          {/* ───── left column: mini calendar + doctors ───── */}
          <aside className="space-y-4">
            <MiniMonth value={date} onPick={(d) => { setDate(d); if (view === "month") setView("day"); }} dict={dict} />
            <div className="card">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="section-title">{t("appointments.chooseDoctors")}</h3>
                <button className="text-xs font-semibold text-primary-link" onClick={() => setSelected(selected.length === p.doctors.length ? [] : p.doctors.map((d) => d.id))}>{t("appointments.all")}</button>
              </div>
              <div className="flex max-h-72 flex-col gap-1.5 overflow-auto">
                {p.doctors.map((d, i) => (
                  <div key={d.id} className="flex items-center gap-2">
                    <span className={clsx("h-3 w-3 shrink-0 rounded-sm border-l-4", i % 2 ? "border-evt-blue-border bg-evt-blue-bg" : "border-evt-green-border bg-evt-green-bg")} />
                    <Checkbox label={d.name} checked={selected.includes(d.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, d.id] : s.filter((x) => x !== d.id)))} />
                  </div>
                ))}
              </div>
            </div>
            <Checkbox label={t("appointments.showCancelled")} checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />
            {p.canWrite && <p className="text-xs text-ink-muted">{t("appointments.dragHint")}</p>}
          </aside>

          {/* ───── main calendar ───── */}
          <section className="card min-w-0 p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider p-3">
              <div className="flex items-center gap-2">
                <button className="btn-icon" aria-label={t("common.previous")} onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
                <button className="btn-secondary btn-sm" onClick={() => setDate(new Date())}>{t("common.today")}</button>
                <button className="btn-icon" aria-label={t("common.next")} onClick={() => shift(1)}><ChevronRight size={18} /></button>
                <h2 className="ml-2 text-base font-semibold text-ink-strong">{title}</h2>
                {loading && <Spinner size={16} />}
              </div>
              <div className="flex overflow-hidden rounded-input border border-input-border" role="group">
                {(["day", "week", "month"] as View[]).map((v) => (
                  <button key={v} onClick={() => setView(v)} className={clsx("px-4 py-1.5 text-sm font-medium transition-colors", view === v ? "bg-teal-slate text-white" : "bg-white text-ink-2 hover:bg-primary-tint")}>{t(`appointments.${v}`)}</button>
                ))}
              </div>
            </div>

            {view === "month" ? (
              <MonthGrid from={range.from} month={date.getMonth()} items={items} dict={dict} doctorById={doctorById}
                onDay={(d) => { setDate(d); setView("day"); }} onOpen={(a) => setModal({ appt: a })} t={t} />
            ) : (
              <div className="max-h-[calc(100vh-260px)] overflow-auto">
                {/* column headers */}
                <div className="sticky top-0 z-10 flex border-b border-divider bg-white">
                  <div className="w-14 shrink-0" />
                  {view === "day"
                    ? visibleDoctors.map((d) => <div key={d.id} className="min-w-[160px] flex-1 border-l border-divider bg-teal-cal px-2 py-2 text-center text-xs font-semibold text-white">{d.short}</div>)
                    : Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d, i) => (
                      <button key={i} onClick={() => { setDate(d); setView("day"); }} className={clsx("min-w-[120px] flex-1 border-l border-divider bg-teal-cal px-2 py-2 text-center text-xs font-semibold", "text-white")}>
                        <span className={clsx("rounded-pill px-2", i >= 5 && "bg-white text-red-weekend", sameDay(d, new Date()) && "bg-white text-teal-dark")}>{dict.weekdaysShort[i]} {pad(d.getDate())}.{pad(d.getMonth() + 1)}</span>
                      </button>
                    ))}
                </div>
                <div className="flex">
                  {timeGutter()}
                  {view === "day"
                    ? visibleDoctors.length
                      ? visibleDoctors.map((d) => <div key={d.id} className="min-w-[160px] flex-1">{renderColumn(date, d.id, byDay(date).filter((a) => a.doctorId === d.id))}</div>)
                      : <div className="flex-1 p-10 text-center text-sm text-ink-muted">{t("appointments.chooseDoctors")}</div>
                    : Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d, i) => (
                      <div key={i} className="min-w-[120px] flex-1">{renderColumn(d, selected.length === 1 ? selected[0] : undefined, byDay(d))}</div>
                    ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {modal && (
        <AppointmentModal
          appt={modal.appt} draft={modal.draft} doctors={p.doctors} departments={p.departments} services={p.services} locations={p.locations}
          slotMinutes={p.slotMinutes} canWrite={p.canWrite} canExam={p.canExam}
          onClose={() => { setModal(null); if (p.openNew) router.replace("/appointments"); }}
          onSaved={() => { setModal(null); load(); if (p.openNew) router.replace("/appointments"); }}
        />
      )}
      {panel && <RemindersPanel onClose={() => setPanel(false)} canWrite={p.canWrite} />}
    </div>
  );
}

const fmt = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

/** Mini month calendar (verified style: teal header, red weekend labels, circled current day). */
function MiniMonth({ value, onPick, dict }: { value: Date; onPick: (d: Date) => void; dict: (typeof dicts)["sq"] }) {
  const [cursor, setCursor] = useState(new Date(value.getFullYear(), value.getMonth(), 1));
  useEffect(() => setCursor(new Date(value.getFullYear(), value.getMonth(), 1)), [value]);
  const start = startOfWeek(cursor);
  const today = new Date();
  return (
    <div className="overflow-hidden rounded-card bg-white shadow-card">
      <div className="flex items-center justify-between bg-teal-cal px-3 py-2 text-white">
        <button aria-label="prev" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
        <span className="text-sm font-semibold">{dict.months[cursor.getMonth()]} {cursor.getFullYear()}</span>
        <button aria-label="next" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 p-2 text-center text-[11px]">
        {dict.weekdaysShort.map((w, i) => <div key={w} className={clsx("font-semibold", i >= 5 ? "text-red-weekend" : "text-ink-label")}>{w.slice(0, 3)}</div>)}
        {Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((d, i) => {
          const isSel = sameDay(d, value), isToday = sameDay(d, today), out = d.getMonth() !== cursor.getMonth();
          return (
            <button key={i} onClick={() => onPick(d)}
              className={clsx("mx-auto flex h-7 w-7 items-center justify-center rounded-full",
                isSel ? "bg-primary text-white" : isToday ? "border border-primary text-primary" : out ? "text-ink-value" : i % 7 >= 5 ? "text-red-weekend" : "text-ink-2",
                !isSel && "hover:bg-primary-tint")}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthGrid({ from, month, items, dict, doctorById, onDay, onOpen, t }: {
  from: Date; month: number; items: Appt[]; dict: (typeof dicts)["sq"]; doctorById: Map<string, Doctor & { idx: number }>;
  onDay: (d: Date) => void; onOpen: (a: Appt) => void; t: (k: string, v?: Record<string, string | number>) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[700px] grid-cols-7">
        {dict.weekdaysShort.map((w, i) => <div key={w} className={clsx("bg-teal-cal py-2 text-center text-xs font-semibold", i >= 5 ? "text-red-weekend" : "text-white")}><span className={clsx(i >= 5 && "rounded-pill bg-white px-2")}>{w}</span></div>)}
        {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d, i) => {
          const evts = items.filter((a) => sameDay(new Date(a.startsAt), d));
          return (
            <div key={i} className={clsx("min-h-[104px] border-b border-l border-divider p-1", d.getMonth() !== month && "bg-page")}>
              <button onClick={() => onDay(d)} className={clsx("mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold", sameDay(d, new Date()) ? "bg-primary text-white" : i % 7 >= 5 ? "text-red-weekend" : "text-ink-2")}>{d.getDate()}</button>
              {evts.slice(0, 3).map((a) => {
                const blue = (doctorById.get(a.doctorId)?.idx ?? 0) % 2 === 1;
                return (
                  <button key={a.id} onClick={() => onOpen(a)} className={clsx("mb-0.5 block w-full truncate rounded-sm border-l-4 px-1 text-left text-[11px]", blue ? "border-evt-blue-border bg-evt-blue-bg" : "border-evt-green-border bg-evt-green-bg")}>
                    <span className="font-semibold text-evt-time">{hhmm(new Date(a.startsAt))}</span> <span className="text-evt-title">{a.patient.lastName}</span>
                  </button>
                );
              })}
              {evts.length > 3 && <button onClick={() => onDay(d)} className="text-[11px] font-semibold text-primary-link">{t("appointments.more", { n: evts.length - 3 })}</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
