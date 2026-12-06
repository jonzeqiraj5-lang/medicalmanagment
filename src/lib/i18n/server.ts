import { cookies } from "next/headers";
import { makeT, type Locale } from "./index";

/** Locale from the user's cookie (set by the language switcher); Albanian by default. */
export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get("kj_lang")?.value;
  return v === "en" ? "en" : "sq";
}

export async function getT() {
  const locale = await getLocale();
  return { t: makeT(locale), locale };
}
