// Decision support only: flags possible conflicts between documented allergies and a medication.
// It is a keyword heuristic, never a substitute for the physician's judgement, and never blocks.
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ë/g, "e").replace(/ç/g, "c");

const CLASSES: { allergy: string[]; drugs: string[] }[] = [
  { allergy: ["penicilin", "penicillin"], drugs: ["penicilin", "amoksicilin", "amoxicillin", "ampicilin", "amoxiclav", "augmentin", "flukloksacilin", "piperacilin"] },
  { allergy: ["cefalosporin", "cephalosporin"], drugs: ["cefaleksin", "cefuroksim", "ceftriakson", "cefiksim", "cefazolin", "cef"] },
  { allergy: ["aspirin", "nsaid", "aine", "antiinflamator"], drugs: ["aspirin", "acetilsalicil", "ibuprofen", "diklofenak", "diclofenac", "naproksen", "ketoprofen", "nimesulid", "meloksikam"] },
  { allergy: ["sulfonamid", "sulfa"], drugs: ["sulfametoksazol", "kotrimoksazol", "trimetoprim-sulf"] },
  { allergy: ["makrolid", "macrolide"], drugs: ["azitromicin", "klaritromicin", "eritromicin"] },
  { allergy: ["kinolon", "quinolone"], drugs: ["ciprofloksacin", "levofloksacin", "moksifloksacin"] },
  { allergy: ["jod", "iod"], drugs: ["povidon", "jod"] },
  { allergy: ["metamizol", "analgin"], drugs: ["metamizol", "analgin"] },
];

export function allergyConflict(allergies: string | null | undefined, medication: string): string | null {
  if (!allergies || !medication.trim()) return null;
  const a = norm(allergies), m = norm(medication);
  for (const c of CLASSES) if (c.allergy.some((k) => a.includes(k)) && c.drugs.some((d) => m.includes(d))) return allergies;
  // Direct name match (e.g. allergy "Paracetamol" and medication "Paracetamol 500 mg").
  const words = a.split(/[^a-z0-9]+/).filter((w) => w.length >= 5);
  return words.some((w) => m.includes(w)) ? allergies : null;
}
