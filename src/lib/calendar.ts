import { language, locale, t } from "@/lib/i18n";
import { GEM_COLOR_VALUES } from "@/lib/db";

import type { CalendarEvent } from "./db";
import { nextDue } from "./tasks";
export const WEEKDAYS_SHORT =
  language === "es" ? ["L", "M", "X", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"];
export const WEEKDAYS_MED =
  language === "es"
    ? ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]
    : ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const EVENT_COLORS = [...GEM_COLOR_VALUES];
export function startOfDay(d: Date | number) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}
export function addDays(d: Date | number, n: number) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}
/** Monday-based week start. */
export function startOfWeek(d: Date | number) {
  const c = startOfDay(d);
  return addDays(c, -((c.getDay() + 6) % 7));
}
export function startOfMonth(d: Date | number) {
  const c = startOfDay(d);
  c.setDate(1);
  return c;
}
export function addMonths(d: Date | number, n: number) {
  const c = startOfMonth(d);
  c.setMonth(c.getMonth() + n);
  return c;
}
export function sameDay(a: Date | number, b: Date | number) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}
export function dayKey(d: Date | number) {
  const c = new Date(d);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${c.getFullYear()}-${p(c.getMonth() + 1)}-${p(c.getDate())}`;
}
export function fromDayKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** 6×7 grid of days covering the month of `cursor`, Monday first. */
export function monthGrid(cursor: Date | number): Date[] {
  const first = startOfWeek(startOfMonth(cursor));
  return Array.from(
    {
      length: 42,
    },
    (_, i) => addDays(first, i),
  );
}
export interface Occurrence {
  key: string;
  event: CalendarEvent;
  start: number;
  end: number;
}

/** Expands repeating events into concrete occurrences overlapping [from, to). */
export function expandEvents(events: CalendarEvent[], from: number, to: number): Occurrence[] {
  const out: any[] = [];
  for (const ev of events) {
    const dur = Math.max(0, ev.end - ev.start);
    const allDayDuration = Math.max(1, Math.round(dur / 864e5));
    let start = ev.start;
    let guard = 0;
    while (start < to && guard++ < 2e3) {
      const end = ev.allDay ? addDays(start, allDayDuration).getTime() : start + dur;
      if (end >= from || (dur === 0 && start >= from)) {
        if (start < to && (end > from || start >= from))
          out.push({
            key: `${ev.id}:${start}`,
            event: ev,
            start,
            end,
          });
      }
      if (ev.repeat === "none") break;
      start = nextDue(start, ev.repeat, 2);
    }
  }
  return out.sort((a, b) => Number(b.event.allDay) - Number(a.event.allDay) || a.start - b.start);
}
export function occurrencesOnDay(occ: Occurrence[], day: Date | number) {
  const a = startOfDay(day).getTime();
  const b = addDays(a, 1).getTime();
  return occ.filter((o) => o.start < b && (o.end > a || (o.start >= a && o.start < b)));
}
export const fmtTime = (ms: number) =>
  new Date(ms).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
export const monthTitle = (d: Date) => {
  const s = d.toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export function eventKindIcon(kind) {
  if (kind === "birthday") return "🎂";
  if (kind === "anniversary") return "💞";
  return "";
}
export function defaultCalendarEvents(year = new Date().getFullYear()) {
  const date = (month, day) => new Date(year, month - 1, day).getTime();
  const firstSundayOfMay = 1 + ((7 - new Date(year, 4, 1).getDay()) % 7);
  const now = Date.now();
  // The id keeps the original Spanish name, so changing the language never duplicates an event.
  const make = (key, title, month, day, repeat = "yearly") => ({
    id: `default-${year}-${month}-${day}-${key}`,
    title,
    kind: "event",
    start: date(month, day),
    end: new Date(year, month - 1, day + 1).getTime(),
    allDay: true,
    color: "#ffffff",
    repeat,
    description: t("Default Meld event."),
    tagIds: [],
    reminderMinutes: null,
    createdAt: now,
    updatedAt: now,
  });
  return [
    make("Día de Año Nuevo", t("New Year's Day"), 1, 1),
    make("Día de Reyes", t("Epiphany"), 1, 6),
    make("San Valentín", t("Valentine's Day"), 2, 14),
    make("Día de San Patricio", t("St. Patrick's Day"), 3, 17),
    make("Día del Libro", t("World Book Day"), 4, 23),
    make("Día del Trabajo", t("Labor Day"), 5, 1),
    make("Día de la Madre", t("Mother's Day"), 5, firstSundayOfMay, "none"),
    make("Día del Padre", t("Father's Day"), 3, 19),
    make("Día de la Hispanidad", t("Hispanic Day"), 10, 12),
    make("Halloween", "Halloween", 10, 31),
    make("Día de Todos los Santos", t("All Saints' Day"), 11, 1),
    make("Día de la Constitución", t("Constitution Day"), 12, 6),
    make("Día de la Inmaculada", t("Immaculate Conception"), 12, 8),
    make("Nochebuena", t("Christmas Eve"), 12, 24),
    make("Navidad", t("Christmas Day"), 12, 25),
    make("Nochevieja", t("New Year's Eve"), 12, 31),
  ];
}
