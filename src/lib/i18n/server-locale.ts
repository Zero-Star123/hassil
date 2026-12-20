import { cookies } from "next/headers";
import type { Locale } from "./dictionaries";

export const LOCALE_COOKIE = "hassil_locale";

export async function getServerLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const value = cookieStore.get(LOCALE_COOKIE)?.value;
  return value === "en" ? "en" : "ar";
}
