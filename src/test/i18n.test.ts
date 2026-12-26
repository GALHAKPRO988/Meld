import { afterEach, describe, expect, it, vi } from "vitest";
import { es } from "@/lib/i18n.es";

const load = async (language: string | null) => {
  if (language) localStorage.setItem("meld-language", language);
  vi.resetModules();
  return import("@/lib/i18n");
};

describe("language", () => {
  afterEach(() => localStorage.clear());

  it("uses English by default and Spanish when chosen", async () => {
    expect((await load(null)).t("{0} items", 3)).toBe("3 items");
    const spanish = await load("es");
    expect(spanish.t("{0} items", 3)).toBe("3 elementos");
    expect(spanish.t("Not in the dictionary")).toBe("Not in the dictionary");
  });

  it("has a Spanish translation for every text", () => {
    const sources = import.meta.glob<string>("../**/*.{ts,tsx}", {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const missing = Object.values(sources).flatMap((source) =>
      [...source.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)]
        .map((match) => JSON.parse(match[1]!) as string)
        .filter((text) => !(text in es) && text !== "Not in the dictionary"),
    );
    expect(missing).toEqual([]);
  });

  it("keeps the same placeholders in every translation", () => {
    const placeholders = (text: string) => (text.match(/\{\d\}/g) ?? []).sort();
    for (const [english, spanish] of Object.entries(es))
      expect(placeholders(spanish), english).toEqual(placeholders(english));
  });

  it("keeps the ids of the default events when the language changes", async () => {
    await load(null);
    const english = (await import("@/lib/calendar")).defaultCalendarEvents(2026);
    await load("es");
    const spanish = (await import("@/lib/calendar")).defaultCalendarEvents(2026);
    expect(english.map((event) => event.id)).toEqual(spanish.map((event) => event.id));
    expect(spanish.map((event) => event.id)).toEqual(
      spanish.map((event) => event.id.replace(/[^-]+$/, event.title)),
    );
  });
});
