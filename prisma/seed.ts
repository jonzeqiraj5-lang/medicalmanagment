/* eslint-disable no-console */
// Synthetic demonstration data. EVERY person, phone number and record below is fictional.
// Development login credentials are defined here and documented in README.md.
import "dotenv/config";
import { PrismaClient, Prisma, type AppointmentStatus, type Gender, type PaymentMethod } from "@prisma/client";
import { hash, type Algorithm } from "@node-rs/argon2";
import crypto from "node:crypto";
import { DEPARTMENTS, ICD10, MEDICATIONS, LAB_TESTS, FIRST_M, FIRST_F, LAST, CITIES, STREETS } from "./seed-data";
import { SYSTEM_ROLES } from "../src/lib/auth/permissions";

process.env.TZ = "Europe/Belgrade";
const prisma = new PrismaClient();
export const DEMO_PASSWORD = "Kujdesi#Demo2026";

// ── deterministic PRNG so the demo looks the same on every machine
let seed = 20261206;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const D = (v: number | string) => new Prisma.Decimal(v);

function encrypt(plain: string) {
  const key = Buffer.from(process.env.APP_ENCRYPTION_KEY!, "base64");
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}
const blind = (v: string) => crypto.createHmac("sha256", Buffer.from(process.env.APP_HMAC_KEY!, "base64")).update(v.trim().toUpperCase()).digest("hex");

function at(dayOffset: number, h: number, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d;
}
const dayOnly = (dayOffset: number) => {
  const d = at(dayOffset, 0);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

async function main() {
  const existing = await prisma.clinic.count();
  if (existing > 0 && !process.argv.includes("--force")) {
    console.log("Database already seeded. Use `npm run db:reset` to rebuild it.");
    return;
  }
  const pwHash = await hash(DEMO_PASSWORD, { algorithm: 2 as Algorithm /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 });

  // ── reference data
  await prisma.icd10Code.createMany({ data: ICD10.map(([code, nameSq, nameEn]) => ({ code, nameSq, nameEn })), skipDuplicates: true });
  await prisma.medication.createMany({ data: MEDICATIONS.map(([genericName, brandName, form, strength, route, atcCode]) => ({ genericName, brandName, form, strength, route, atcCode })) });

  const superRole = await prisma.role.create({ data: { key: "SUPER_ADMIN", nameSq: "Super administrator", nameEn: "Super administrator", permissions: SYSTEM_ROLES[0].permissions, isSystem: true } });

  // ── clinic
  const clinic = await prisma.clinic.create({
    data: {
      name: "Poliklinika Demo “Shëndeti”", legalName: "Shëndeti Demo SH.P.K.", businessNumber: "810000000", fiscalNumber: "600000000",
      address: "Rr. Nënë Tereza 1", city: "Prishtinë", phone: "+383 38 000 000", email: "info@shendeti-demo.test", website: "shendeti-demo.test",
      bankName: "Banka Demo", bankAccount: "1000000000000000", invoicePrefix: "FAT", invoiceFooter: "Faleminderit për besimin! Dokument i gjeneruar elektronikisht.",
      vatEnabled: false, vatRate: D(0), sessionTimeoutMin: 30, retentionYears: 10,
      locations: { create: [{ name: "Qendra — Prishtinë", address: "Rr. Nënë Tereza 1", city: "Prishtinë", phone: "+383 38 000 000" }, { name: "Dega — Fushë Kosovë", address: "Rr. Nëna Tereze 50", city: "Fushë Kosovë" }] },
    },
    include: { locations: true },
  });
  const C = clinic.id;

  const roles: Record<string, string> = {};
  for (const r of SYSTEM_ROLES.slice(1)) {
    roles[r.key] = (await prisma.role.create({ data: { clinicId: C, key: r.key, nameSq: r.nameSq, nameEn: r.nameEn, permissions: r.permissions, isSystem: true } })).id;
  }

  // working hours (Mon–Fri 08–16, Sat 08–13, Sun closed)
  await prisma.workingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((w) => ({ clinicId: C, weekday: w, openTime: "08:00", closeTime: w === 6 ? "13:00" : "16:00", isClosed: w === 7 })),
  });

  const dept: Record<string, string> = {};
  for (const [code, nameSq, nameEn, color] of DEPARTMENTS) dept[code] = (await prisma.department.create({ data: { clinicId: C, code, nameSq, nameEn, color } })).id;

  // ── services & prices per department
  const svc: Record<string, { id: string; price: number; dept: string; name: string }> = {};
  const SERVICES: [string, string, string, number, number, string][] = [
    ["GEN-01", "GEN", "Vizitë e përgjithshme", 20, 20, "CONSULTATION"], ["GEN-02", "GEN", "Vizitë kontrolli", 10, 20, "CONSULTATION"],
    ["INT-01", "INT", "Vizitë te internisti", 30, 20, "CONSULTATION"], ["INT-02", "INT", "Ultrazë abdominale", 35, 20, "IMAGING"],
    ["CAR-01", "CAR", "Vizitë kardiologjike", 35, 20, "CONSULTATION"], ["CAR-02", "CAR", "EKG", 15, 20, "PROCEDURE"], ["CAR-03", "CAR", "Ekokardiografi", 50, 40, "IMAGING"],
    ["PED-01", "PED", "Vizitë pediatrike", 25, 20, "CONSULTATION"], ["GYN-01", "GYN", "Vizitë gjinekologjike", 35, 20, "CONSULTATION"], ["GYN-02", "GYN", "Ultrazë gjinekologjike", 30, 20, "IMAGING"],
    ["DER-01", "DER", "Vizitë dermatologjike", 30, 20, "CONSULTATION"], ["DER-02", "DER", "Dermatoskopi", 25, 20, "PROCEDURE"], ["AES-01", "AES", "Konsultë estetike", 30, 20, "CONSULTATION"],
    ["NEU-01", "NEU", "Vizitë neurologjike", 35, 20, "CONSULTATION"], ["URO-01", "URO", "Vizitë urologjike", 30, 20, "CONSULTATION"], ["ORT-01", "ORT", "Vizitë ortopedike", 30, 20, "CONSULTATION"],
    ["SUR-01", "SUR", "Konsultë kirurgjikale", 30, 20, "CONSULTATION"], ["DEN-01", "DEN", "Kontroll dentar", 15, 20, "CONSULTATION"], ["DEN-02", "DEN", "Mbushje kompozite", 35, 40, "PROCEDURE"],
    ["RAD-01", "RAD", "Radiografi e toraksit", 20, 20, "IMAGING"], ["PUL-01", "PUL", "Spirometri", 20, 20, "PROCEDURE"], ["GAS-01", "GAS", "Vizitë gastroenterologjike", 35, 20, "CONSULTATION"],
    ["END-01", "END", "Vizitë endokrinologjike", 35, 20, "CONSULTATION"], ["OPH-01", "OPH", "Vizitë okulistike", 25, 20, "CONSULTATION"], ["ORL-01", "ORL", "Vizitë ORL", 25, 20, "CONSULTATION"],
    ["PHY-01", "PHY", "Seancë fizioterapie", 20, 40, "PROCEDURE"], ["INF-01", "INF", "Vizitë infektologjike", 30, 20, "CONSULTATION"], ["LAB-01", "LAB", "Marrja e mostrës", 2, 10, "LAB"],
  ];
  for (const [code, d, name, price, durationMin, category] of SERVICES) {
    svc[code] = { id: (await prisma.service.create({ data: { clinicId: C, departmentId: dept[d], code, name, price: D(price), durationMin, category } })).id, price, dept: d, name };
  }

  // ── lab catalogue with reference intervals
  const lab: Record<string, string> = {};
  for (const [code, name, category, unit, sampleType, price, ranges] of LAB_TESTS) {
    lab[code] = (await prisma.labTest.create({
      data: {
        clinicId: C, departmentId: dept.LAB, code, name, category, unit, sampleType, price: D(price),
        ranges: { create: ranges.map((r) => ({ sex: r.sex ?? null, ageMinYears: D(r.ageMin ?? 0), ageMaxYears: D(r.ageMax ?? 150), low: r.low != null ? D(r.low) : null, high: r.high != null ? D(r.high) : null, criticalLow: r.critLow != null ? D(r.critLow) : null, criticalHigh: r.critHigh != null ? D(r.critHigh) : null, text: r.text ?? null })) },
      },
    })).id;
  }

  // ── users
  const mk = async (username: string, roleKey: string, firstName: string, lastName: string, extra: Partial<Prisma.UserUncheckedCreateInput> = {}, depts: string[] = []) =>
    prisma.user.create({
      data: { clinicId: C, roleId: roles[roleKey], username, email: `${username}@shendeti-demo.test`, passwordHash: pwHash, firstName, lastName, ...extra, departments: { connect: depts.map((d) => ({ id: dept[d] })) } },
    });
  await prisma.user.create({ data: { clinicId: null, roleId: superRole.id, username: "superadmin", email: "superadmin@kujdesi.test", passwordHash: pwHash, firstName: "Super", lastName: "Admin", isSuperAdmin: true } });
  await mk("admin", "CLINIC_ADMIN", "Albana", "Administratore", {}, ["REC"]);
  const doctors = [
    await mk("dr.gashi", "DOCTOR", "Besa", "Gashi", { title: "Dr.", specialty: "Mjeke e përgjithshme", licenseNumber: "KMK-0001", color: "#06b8b7" }, ["GEN", "INT"]),
    await mk("dr.rama", "DOCTOR", "Luan", "Rama", { title: "Dr.", specialty: "Kardiolog", licenseNumber: "KMK-0002", color: "#00bfff" }, ["CAR"]),
    await mk("dr.ukaj", "DOCTOR", "Vlora", "Ukaj", { title: "Dr.", specialty: "Pediatre", licenseNumber: "KMK-0003", color: "#7366ef" }, ["PED"]),
    await mk("dr.shala", "DOCTOR", "Drita", "Shala", { title: "Dr.", specialty: "Gjinekologe", licenseNumber: "KMK-0004", color: "#ff7000" }, ["GYN"]),
    await mk("dr.krasniqi", "DOCTOR", "Asdren", "Krasniqi", { title: "Dr.", specialty: "Fiziatër", licenseNumber: "KMK-0005", color: "#2bc871" }, ["PHY", "ORT"]),
    await mk("dr.osmani", "DOCTOR", "Teuta", "Osmani", { title: "Dr.", specialty: "Stomatologe", licenseNumber: "KMK-0006", color: "#11cecd" }, ["DEN"]),
    await mk("dr.berisha", "DOCTOR", "Fatos", "Berisha", { title: "Dr.", specialty: "Dermatolog", licenseNumber: "KMK-0007", color: "#b198dc" }, ["DER", "AES"]),
  ];
  const docDept: Record<string, string[]> = {
    [doctors[0].id]: ["GEN", "INT"], [doctors[1].id]: ["CAR"], [doctors[2].id]: ["PED"], [doctors[3].id]: ["GYN"], [doctors[4].id]: ["PHY", "ORT"], [doctors[5].id]: ["DEN"], [doctors[6].id]: ["DER", "AES"],
  };
  const nurse = await mk("infermierja", "NURSE", "Mimoza", "Hoxha", {}, ["GEN"]);
  const reception = await mk("recepsioni", "RECEPTIONIST", "Hana", "Rexhepi", {}, ["REC"]);
  const labTech = await mk("laboranti", "LAB_TECH", "Ilir", "Salihu", {}, ["LAB"]);
  await mk("kontabiliteti", "ACCOUNTANT", "Gresa", "Kastrati", {}, ["REC"]);
  void nurse;

  for (const d of doctors) {
    await prisma.doctorSchedule.createMany({ data: [1, 2, 3, 4, 5].map((w) => ({ userId: d.id, weekday: w, startTime: "08:00", endTime: "16:00" })).concat([{ userId: d.id, weekday: 6, startTime: "08:00", endTime: "13:00" }]) });
  }

  // ── examination templates
  const tplGen = await prisma.examTemplate.create({
    data: { clinicId: C, departmentId: dept.GEN, name: "Vizitë e përgjithshme", defaults: { physicalExam: "Gjendja e përgjithshme e mirë. Lëkura dhe mukozat me ngjyrë normale. Mushkëritë: frymëmarrje vezikulare, pa zhurma shtesë. Zemra: aksion ritmik, tone të qarta.", recommendations: "Hidratim i mjaftueshëm, pushim." }, customFields: [] },
  });
  await prisma.examTemplate.create({
    data: { clinicId: C, departmentId: dept.CAR, name: "Ekzaminim kardiologjik", defaults: { physicalExam: "Aksion kardiak ritmik, tone të qarta, pa zhurma. Pulset periferike të palpueshme.", diagnosticProcedures: "EKG: ritëm sinusal." }, customFields: [{ key: "ekg", label: "EKG", type: "text" }, { key: "ef", label: "EF (%)", type: "number" }] },
  });
  await prisma.examTemplate.create({
    data: { clinicId: C, departmentId: dept.PED, name: "Kontroll pediatrik", defaults: { physicalExam: "Fëmija i qetë, i hidratuar mirë. Fyti pa hiperemi. Veshët: membrana timpanike normale." }, customFields: [{ key: "percentile", label: "Percentili i peshës", type: "number" }, { key: "vaccines", label: "Vaksinimi sipas kalendarit", type: "select", options: ["Po", "Jo", "Pjesërisht"] }] },
  });
  await prisma.examTemplate.create({
    data: { clinicId: C, departmentId: dept.DEN, name: "Kartela dentare", defaults: { clinicalExam: "Higjiena orale e mirë." }, customFields: [{ key: "tooth", label: "Dhëmbi (FDI)", type: "text" }, { key: "procedure", label: "Procedura", type: "select", options: ["Kontroll", "Mbushje", "Nxjerrje", "Pastrim gurësh", "Trajtim kanali"] }] },
  });

  // ── document templates (customisable later in Settings)
  const DOC_TYPES: [string, string][] = [["EXAM_REPORT", "Raporti i mjekut"], ["PRESCRIPTION", "Recetë mjekësore"], ["LAB_REPORT", "Raport laboratorik"], ["CERTIFICATE", "Vërtetim mjekësor"], ["REFERRAL", "Udhëzim"], ["INVOICE", "Faturë"], ["RECEIPT", "Kupon pagese"], ["HISTORY", "Historia mjekësore e pacientit"], ["FINANCIAL_REPORT", "Raport financiar"], ["REPORT", "Raport"]];
  for (const [type, title] of DOC_TYPES) {
    await prisma.documentTemplate.create({ data: { clinicId: C, type, title, footerText: type === "LAB_REPORT" ? "Vlerat referente janë specifike për këtë laborator." : null } });
  }

  // ── patients
  const BLOOD = ["0+", "0-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
  const ALLERG = ["", "", "", "Penicilinë", "Polen", "Arra", "Laktozë", "Aspirinë"];
  const CHRONIC = ["", "", "", "Hipertension arterial", "Diabet mellitus tip 2", "Astmë bronkiale", "Hipotiroidizëm"];
  const patients: { id: string; gender: Gender; birth: Date; phone: string; name: string }[] = [];
  for (let i = 0; i < 64; i++) {
    const gender: Gender = rnd() < 0.52 ? "F" : "M";
    const firstName = pick(gender === "F" ? FIRST_F : FIRST_M);
    const lastName = pick(LAST);
    const birth = new Date(Date.UTC(int(1945, 2022), int(0, 11), int(1, 28)));
    const phone = `+383 4${pick(["4", "5", "8", "9"])} ${int(100, 999)} ${int(100, 999)}`;
    const pn = `1${int(10000000, 99999999)}`;
    const p = await prisma.patient.create({
      data: {
        clinicId: C, code: `P-${String(i + 1).padStart(6, "0")}`, firstName, lastName, parentName: pick(FIRST_M), gender, birthDate: birth,
        personalNumberEnc: encrypt(pn), personalNumberHash: blind(pn), phone, email: rnd() < 0.5 ? `${firstName}.${lastName}${i}@example.test`.toLowerCase().replace(/[ëç]/g, (c) => (c === "ë" ? "e" : "c")) : null,
        address: `${pick(STREETS)} ${int(1, 120)}`, city: pick(CITIES), occupation: pick(["Mësues/e", "Inxhinier/e", "Student/e", "Pensionist/e", "Ekonomist/e", "Shitës/e", "Nxënës/e", "Jurist/e"]),
        bloodGroup: pick(BLOOD), allergies: pick(ALLERG) || null, chronicDiseases: pick(CHRONIC) || null,
        familyHistory: rnd() < 0.4 ? pick(["Babai: hipertension.", "Nëna: diabet tip 2.", "Gjyshi: infarkt miokardi."]) : null,
        surgicalHistory: rnd() < 0.25 ? pick(["Apendektomi (2015).", "Kolecistektomi laparoskopike (2019).", "Tonsilektomi në fëmijëri."]) : null,
        heightCm: D(int(150, 192)), weightKg: D(int(48, 105)), createdAt: at(-int(5, 400), 9),
        consents: { create: [{ type: "TREATMENT", recordedById: reception.id }, { type: "DATA_PROCESSING", recordedById: reception.id }, ...(rnd() < 0.7 ? [{ type: "SMS_REMINDERS", recordedById: reception.id }] : [])] },
      },
    });
    patients.push({ id: p.id, gender, birth, phone, name: `${firstName} ${lastName}` });
  }
  await prisma.clinic.update({ where: { id: C }, data: { patientNextNumber: patients.length + 1 } });

  // ── appointments: last 45 days + next 14 days
  const DIAG_BY_DEPT: Record<string, string[]> = {
    GEN: ["J06.9", "J02.9", "R51", "I10", "Z00.0", "J20.9", "K29.7"], INT: ["E11.9", "K21.9", "E78.5", "D50.9"], CAR: ["I10", "I48.9", "I25.1", "I20.9"],
    PED: ["J03.9", "H66.9", "J00", "A09", "B01.9"], GYN: ["N80.9", "N76.0", "Z34.9", "N92.6"], PHY: ["M54.5", "M75.1", "M62.8", "M17.9"], ORT: ["S93.4", "M17.9"],
    DEN: ["K02.9", "K04.0", "K05.1", "Z01.2"], DER: ["L70.0", "L20.9", "L40.0", "B35.1"], AES: ["L81.4"],
  };
  const SVC_BY_DEPT: Record<string, string> = { GEN: "GEN-01", INT: "INT-01", CAR: "CAR-01", PED: "PED-01", GYN: "GYN-01", PHY: "PHY-01", ORT: "ORT-01", DEN: "DEN-01", DER: "DER-01", AES: "AES-01" };
  const meds = await prisma.medication.findMany();
  let invNo = 1, labNo = 1, rxNo = 0;
  const cashByDay = new Map<number, string>();
  const METHODS: PaymentMethod[] = ["CASH", "CASH", "CASH", "CARD", "CARD", "BANK_TRANSFER"];

  for (let day = -45; day <= 14; day++) {
    const date = at(day, 0);
    const wd = date.getDay(); // 0 = Sunday
    if (wd === 0) continue;
    const endHour = wd === 6 ? 13 : 16;
    let session: string | undefined;
    if (day <= 0) {
      const opened = await prisma.cashSession.create({ data: { clinicId: C, date: dayOnly(day), openingBalance: D(50), openedById: reception.id, openedAt: at(day, 7, 30), status: day < 0 ? "CLOSED" : "OPEN" } });
      await prisma.cashEntry.create({ data: { cashSessionId: opened.id, type: "OPENING", description: "Startimi i ditës", amount: D(50), createdAt: at(day, 7, 30) } });
      session = opened.id;
      cashByDay.set(day, opened.id);
    }
    for (const doc of doctors) {
      const depts = docDept[doc.id];
      const n = day > 0 ? int(1, 4) : int(2, 6);
      const used = new Set<number>();
      for (let k = 0; k < n; k++) {
        const slot = int(0, (endHour - 8) * 3 - 2); // 20-minute slots
        if (used.has(slot) || used.has(slot + 1)) continue;
        used.add(slot); used.add(slot + 1);
        const d = pick(depts);
        const service = svc[SVC_BY_DEPT[d]];
        const dur = service ? (await prisma.service.findUnique({ where: { id: service.id } }))!.durationMin : 20;
        const startsAt = at(day, 8 + Math.floor(slot / 3), (slot % 3) * 20);
        const endsAt = new Date(startsAt.getTime() + dur * 60_000);
        const patient = pick(patients);
        let status: AppointmentStatus;
        if (day < 0) status = rnd() < 0.86 ? "COMPLETED" : rnd() < 0.5 ? "CANCELLED" : "NO_SHOW";
        else if (day === 0) status = startsAt.getHours() < new Date().getHours() ? "COMPLETED" : rnd() < 0.5 ? "CONFIRMED" : "SCHEDULED";
        else status = rnd() < 0.5 ? "CONFIRMED" : "SCHEDULED";
        const appt = await prisma.appointment.create({
          data: {
            clinicId: C, patientId: patient.id, doctorId: doc.id, departmentId: dept[d], serviceId: service?.id, locationId: clinic.locations[0].id, startsAt, endsAt, status,
            notes: rnd() < 0.2 ? "Kontroll pas terapisë." : null, cancelReason: status === "CANCELLED" ? "Pacienti anuloi me telefon." : null,
            reminderAt: new Date(startsAt.getTime() - 24 * 3600_000), reminderSent: day <= 0, createdById: reception.id, createdAt: at(day - int(1, 10), 10),
          },
        });
        if (status !== "COMPLETED") continue;

        // examination
        const codes = DIAG_BY_DEPT[d] ?? ["Z00.0"];
        const code = pick(codes);
        const icd = ICD10.find((x) => x[0] === code)!;
        const h = int(150, 190), w = int(50, 100);
        const exam = await prisma.examination.create({
          data: {
            clinicId: C, patientId: patient.id, doctorId: doc.id, departmentId: dept[d], appointmentId: appt.id, templateId: d === "GEN" ? tplGen.id : null, examinedAt: startsAt,
            chiefComplaint: pick(["Dhimbje koke prej 3 ditësh.", "Kollë dhe temperaturë.", "Dhimbje në shpinë.", "Kontroll rutinë.", "Dhimbje fyti.", "Lodhje e theksuar.", "Dhimbje gjoksi gjatë mundimit."]),
            anamnesis: "Pacienti/ja paraqitet për ekzaminim. Nuk raporton ndryshime të tjera të rëndësishme.", presentIllness: "Simptomat filluan gradualisht.",
            physicalExam: "Gjendja e përgjithshme e mirë, i/e orientuar. Shenjat vitale brenda normës përveç sa shënohet.",
            bpSystolic: int(105, 165), bpDiastolic: int(65, 100), heartRate: int(58, 104), respiratoryRate: int(12, 20), temperatureC: D((36 + rnd() * 2.4).toFixed(1)), spo2: int(94, 100),
            heightCm: D(h), weightKg: D(w), bmi: D((w / ((h / 100) ** 2)).toFixed(2)),
            treatmentPlan: "Terapi simptomatike sipas recetës.", recommendations: "Kontroll pas 7 ditësh nëse simptomat vazhdojnë.",
            status: day < 0 || rnd() < 0.5 ? "FINALIZED" : "DRAFT", finalizedAt: day < 0 ? endsAt : null, finalizedById: day < 0 ? doc.id : null,
            diagnoses: { create: [{ icdCode: icd[0], description: icd[1], isPrimary: true }] },
          },
        });

        // prescription (≈45 %)
        if (rnd() < 0.45) {
          const m1 = pick(meds), m2 = pick(meds);
          rxNo++;
          await prisma.prescription.create({
            data: {
              clinicId: C, number: `RX-${String(rxNo).padStart(5, "0")}`, patientId: patient.id, doctorId: doc.id, examinationId: exam.id, status: day < 0 ? "FINALIZED" : "DRAFT", finalizedAt: day < 0 ? endsAt : null, createdAt: endsAt,
              items: { create: [m1, m2].filter((m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx).map((m) => ({ medicationId: m.id, medicationName: `${m.genericName}${m.brandName ? ` (${m.brandName})` : ""}`, form: m.form, strength: m.strength, dosage: "1 " + m.form, frequency: pick(["1 herë në ditë", "2 herë në ditë", "3 herë në ditë", "sipas nevojës"]), route: m.route, durationDays: pick([5, 7, 10, 14, 30]), instructions: pick(["Pas ushqimit.", "Para gjumit.", "", "Me shumë ujë."]) || null })) },
            },
          });
        }

        // lab order (≈25 %)
        if (rnd() < 0.25) {
          const tests = ["WBC", "HGB", "PLT", "GLU", "CRP", "CHOL", "CREA", "TSH"].filter(() => rnd() < 0.55);
          if (tests.length) {
            const n2 = labNo++;
            const ymd = startsAt.toISOString().slice(2, 10).replace(/-/g, "");
            const labTests = await prisma.labTest.findMany({ where: { id: { in: tests.map((t) => lab[t]) } }, include: { ranges: true } });
            const age = Math.floor((startsAt.getTime() - patient.birth.getTime()) / (365.25 * 86400_000));
            const done = day < -1;
            await prisma.labOrder.create({
              data: {
                clinicId: C, number: `LAB-${String(n2).padStart(6, "0")}`, sampleCode: `S${ymd}-${String(n2).padStart(4, "0")}`, patientId: patient.id, orderedById: doc.id, examinationId: exam.id,
                status: done ? "VERIFIED" : "SAMPLE_COLLECTED", sampleType: "Gjak", collectedAt: endsAt, collectedById: labTech.id, verifiedAt: done ? at(day + 1, 10) : null, verifiedById: done ? labTech.id : null, createdAt: endsAt,
                results: {
                  create: labTests.map((t) => {
                    const r = t.ranges.filter((x) => (x.sex == null || x.sex === patient.gender) && Number(x.ageMinYears) <= age && age < Number(x.ageMaxYears)).sort((a, b) => (a.sex ? 0 : 1) - (b.sex ? 0 : 1))[0];
                    if (!done) return { labTestId: t.id, unit: t.unit, refLow: r?.low ?? null, refHigh: r?.high ?? null };
                    const lo = Number(r?.low ?? 0), hi = Number(r?.high ?? lo * 2 + 10);
                    const v = lo + (hi - lo) * (rnd() * 1.4 - 0.15);
                    const val = D(v.toFixed(t.code === "WBC" || t.code === "GLU" || t.code === "TSH" || t.code === "CHOL" ? 2 : 0));
                    const flag = r?.low != null && val.lt(r.low) ? "L" : r?.high != null && val.gt(r.high) ? "H" : "N";
                    return { labTestId: t.id, value: val.toString(), numericValue: val, unit: t.unit, refLow: r?.low ?? null, refHigh: r?.high ?? null, flag, enteredById: labTech.id, enteredAt: at(day + 1, 9) };
                  }),
                },
              },
            });
          }
        }

        // invoice + payment
        if (!service) continue;
        const price = D(service.price);
        const total = price;
        const paidPart = rnd() < 0.82 ? total : rnd() < 0.5 ? total.div(2).toDecimalPlaces(2) : D(0);
        const method = pick(METHODS);
        const invoice = await prisma.invoice.create({
          data: {
            clinicId: C, number: `FAT-${startsAt.getFullYear()}-${String(invNo++).padStart(5, "0")}`, patientId: patient.id, doctorId: doc.id, issueDate: endsAt,
            subtotal: total, total, paidTotal: paidPart, status: paidPart.eq(total) ? "PAID" : paidPart.gt(0) ? "PARTIALLY_PAID" : "ISSUED",
            items: { create: [{ serviceId: service.id, description: service.name, quantity: D(1), unitPrice: price, lineTotal: price, doctorId: doc.id, departmentId: dept[d] }] },
          },
        });
        if (paidPart.gt(0)) {
          const cs = method === "CASH" ? cashByDay.get(day) : undefined;
          const pay = await prisma.payment.create({ data: { clinicId: C, invoiceId: invoice.id, patientId: patient.id, method, amount: paidPart, paidAt: endsAt, receivedById: reception.id, cashSessionId: cs } });
          if (cs) await prisma.cashEntry.create({ data: { cashSessionId: cs, type: "PAYMENT", description: `Vizitë - ${DEPARTMENTS.find((x) => x[0] === d)![1]} / ${patient.name}`, amount: paidPart, paymentId: pay.id, createdAt: endsAt } });
        }
      }
    }
    // expenses (some days)
    if (day <= 0 && rnd() < 0.35) {
      const amount = D(int(5, 80));
      const desc = pick(["Blerje dorëza", "Materiale higjienike", "Letër printeri", "Mirëmbajtje pajisjesh", "Ujë dhe kafe"]);
      const exp = await prisma.expense.create({ data: { clinicId: C, category: pick(["SUPPLIES", "SUPPLIES", "MAINTENANCE", "OTHER"]), description: desc, amount, method: "CASH", spentAt: at(day, 12), createdById: reception.id, cashSessionId: session } });
      if (session) await prisma.cashEntry.create({ data: { cashSessionId: session, type: "EXPENSE", description: `Shpenzim / ${desc}`, amount: amount.neg(), expenseId: exp.id, createdAt: at(day, 12) } });
    }
    // close past registers with computed balance
    if (session && day < 0) {
      const sum = await prisma.cashEntry.aggregate({ where: { cashSessionId: session }, _sum: { amount: true } });
      await prisma.cashSession.update({ where: { id: session }, data: { closingBalance: sum._sum.amount ?? D(0), countedCash: sum._sum.amount ?? D(0), closedById: reception.id, closedAt: at(day, endHour, 15) } });
    }
  }
  // monthly fixed expenses
  for (const m of [-1, 0]) {
    const d = new Date(); d.setMonth(d.getMonth() + m, 1); d.setHours(10, 0, 0, 0);
    await prisma.expense.create({ data: { clinicId: C, category: "RENT", description: "Qiraja e lokalit", amount: D(1200), method: "BANK_TRANSFER", spentAt: d, createdById: reception.id } });
    await prisma.expense.create({ data: { clinicId: C, category: "UTILITIES", description: "Rryma dhe uji", amount: D(185.4), method: "BANK_TRANSFER", spentAt: d, createdById: reception.id } });
  }
  await prisma.clinic.update({ where: { id: C }, data: { invoiceNextNumber: invNo, labNextNumber: labNo } });

  // waiting list
  for (let i = 0; i < 5; i++) {
    const doc = pick(doctors);
    await prisma.waitingListEntry.create({ data: { clinicId: C, patientId: pick(patients).id, doctorId: doc.id, departmentId: dept[docDept[doc.id][0]], preferredDate: dayOnly(int(1, 10)), priority: int(0, 2), notes: "Dëshiron termin herët në mëngjes." } });
  }

  // reminder queue for upcoming appointments (log-only provider in development)
  const upcoming = await prisma.appointment.findMany({ where: { clinicId: C, startsAt: { gt: new Date() }, status: { in: ["SCHEDULED", "CONFIRMED"] } }, include: { patient: true } });
  for (const a of upcoming) {
    if (!a.patient.phone) continue;
    const t = a.startsAt.toLocaleString("sq-AL", { timeZone: "Europe/Belgrade", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    await prisma.notification.create({ data: { clinicId: C, appointmentId: a.id, channel: "SMS", recipient: a.patient.phone, body: `Përshëndetje ${a.patient.firstName}, ju kujtojmë terminin tuaj më ${t} në ${clinic.name}.`, scheduledFor: a.reminderAt ?? a.startsAt } });
  }

  console.log(`Seeded clinic “${clinic.name}” with ${patients.length} fictional patients.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
