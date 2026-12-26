import { es } from "./i18n.es";

export type Language = "en" | "es";

const STORAGE_KEY = "meld-language";

export const language: Language =
  typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_KEY) === "es" ? "es" : "en";

/** Locale for dates and numbers. */
export const locale = language === "es" ? "es-ES" : "en-US";

if (typeof document !== "undefined") document.documentElement.lang = language;

/** Reloads the app so that every string, including module constants, uses the new language. */
export function setLanguage(next: Language) {
  localStorage.setItem(STORAGE_KEY, next);
  window.location.reload();
}

/** Translates an English text. `{0}`, `{1}`… are replaced with `values`. */
export function t(text: string, ...values: unknown[]): string {
  const translated = language === "es" ? (es[text] ?? text) : text;
  return translated.replace(/\{(\d)\}/g, (match, index) =>
    index in values ? String(values[index]) : match,
  );
}
