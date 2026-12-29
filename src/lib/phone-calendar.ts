import { Capacitor, registerPlugin } from "@capacitor/core";
import { db, type CalendarEvent, type Repeat } from "@/lib/db";
import { t } from "@/lib/i18n";
import { discardAllEvents } from "@/lib/trash";

export interface PhoneCalendar {
  id: string;
  name?: string;
  account?: string;
  color: string;
  visible: boolean;
}
export interface PhoneEvent {
  id: string;
  syncId?: string | null;
  title?: string | null;
  description?: string | null;
  location?: string | null;
  start: number;
  end?: number;
  /** Repeating events have this instead of an end, like "P3600S" or "P1D". */
  duration?: string | null;
  allDay: boolean;
  rrule?: string | null;
  rdate?: string | null;
  exdate?: string | null;
  /** The repeating event that this one changes on a single date. */
  originalId?: string | null;
  color: string;
  canceled: boolean;
}
export interface PhoneEvents {
  events: PhoneEvent[];
  /** Each date of the repeating events. */
  dates: { id: string; start: number; end: number }[];
}

/** Native side: android/app/src/main/java/net/seacraft2/meld/CalendarPlugin.java */
const plugin = registerPlugin<{
  calendars: () => Promise<{ calendars: PhoneCalendar[] }>;
  events: (options: { ids: string[]; from: number; to: number }) => Promise<PhoneEvents>;
}>("MeldCalendar");

export const hasPhoneCalendar = Capacitor.getPlatform() === "android";

const YEAR = 365 * 864e5;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/** Asks for the permission the first time. */
export async function readPhoneCalendars() {
  return (await plugin.calendars()).calendars;
}

function durationMs(duration: string): number {
  const match = /^P(?:(\d+)W)?(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration);
  if (!match) return 0;
  const [weeks, days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return (
    ((((weeks ?? 0) * 7 + (days ?? 0)) * 24 + (hours ?? 0)) * 3600 +
      (minutes ?? 0) * 60 +
      (seconds ?? 0)) *
    1000
  );
}

/** Android keeps all-day events at midnight UTC, and Meld at midnight of the device. */
function utcDayToLocal(time: number): number {
  const date = new Date(time);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()).getTime();
}

/** The repetition of Meld that means the same as the rule, or null if there is none. */
export function simpleRepeat(rrule: string, start: Date): Repeat | null {
  const rule = Object.fromEntries(rrule.split(";").map((part) => part.split("=")));
  const { FREQ, INTERVAL = "1", WKST: _week, BYDAY, BYMONTHDAY, BYMONTH, ...others } = rule;
  if (INTERVAL !== "1" || Object.keys(others).length) return null;
  if (BYMONTHDAY && BYMONTHDAY !== String(start.getDate())) return null;
  if (BYMONTH && (FREQ !== "YEARLY" || BYMONTH !== String(start.getMonth() + 1))) return null;
  if (FREQ === "WEEKLY" && !BYMONTHDAY) {
    if (!BYDAY || BYDAY === WEEKDAYS[start.getDay()]) return "weekly";
    if (BYDAY.split(",").sort().join() === "FR,MO,TH,TU,WE") return "weekdays";
    return null;
  }
  if (BYDAY) return null;
  if (FREQ === "DAILY" && !BYMONTHDAY) return "daily";
  // Not every month has these days, and each calendar solves it in its own way.
  if (start.getDate() > 28) return null;
  return FREQ === "MONTHLY" ? "monthly" : FREQ === "YEARLY" ? "yearly" : null;
}

/** `deviceId` keeps apart the events of two phones that only exist on them. */
export function toMeldEvents(data: PhoneEvents, deviceId: string, now = Date.now()) {
  const changed = new Set(data.events.map((event) => event.originalId).filter(Boolean));
  const dates = new Map<string, PhoneEvents["dates"]>();
  for (const date of data.dates) dates.set(date.id, [...(dates.get(date.id) ?? []), date]);
  const result = new Map<string, CalendarEvent>();
  for (const event of data.events) {
    if (event.canceled) continue;
    const add = (id: string, from: number, to: number, repeat: Repeat) => {
      const start = event.allDay ? utcDayToLocal(from) : from;
      result.set(id, {
        id,
        title: event.title?.trim() || t("Untitled"),
        kind: "event",
        start,
        end: Math.max(start, event.allDay ? utcDayToLocal(to) : to),
        allDay: event.allDay,
        color: event.color,
        repeat,
        description: [event.location, event.description].filter(Boolean).join("\n"),
        tagIds: [],
        reminderMinutes: null,
        createdAt: now,
        updatedAt: now,
      });
    };
    const id = `phone:${event.syncId || `${deviceId}:${event.id}`}`;
    const end = event.end ?? event.start + durationMs(event.duration ?? "");
    if (!event.rrule && !event.rdate) {
      add(id, event.start, end, "none");
      continue;
    }
    const first = new Date(event.allDay ? utcDayToLocal(event.start) : event.start);
    const repeat =
      event.rrule && !event.rdate && !event.exdate && !changed.has(event.id)
        ? simpleRepeat(event.rrule, first)
        : null;
    if (repeat) {
      add(id, event.start, end, repeat);
      continue;
    }
    // shortcut: rules that Meld does not have become separate events, from one year ago to two years
    // ahead; add those rules to Repeat if people need them for longer.
    for (const date of dates.get(event.id) ?? [])
      add(`${id}:${new Date(date.start).toISOString().slice(0, 10)}`, date.start, date.end, "none");
  }
  return [...result.values()];
}

/** Puts the events in Meld and answers how many there are. */
export async function saveImportedEvents(events: CalendarEvent[], mode: "merge" | "replace") {
  // Nothing to put in its place: the calendar of Meld stays as it is.
  if (!events.length) return 0;
  if (mode === "replace") {
    await db.transaction("rw", db.tables, async () => {
      await discardAllEvents();
      await db.events.bulkPut(events);
    });
    return events.length;
  }
  return db.transaction("rw", db.events, async () => {
    const current = await db.events.toArray();
    const byId = new Map(current.map((event) => [event.id, event]));
    const sameEvent = (event: CalendarEvent) =>
      `${event.title.trim().toLowerCase()}|${event.start}|${event.allDay}`;
    const known = new Set(current.map(sameEvent));
    const merged = events.flatMap((event) => {
      const previous = byId.get(event.id);
      // Imported before: the phone decides what it knows, and the tags and reminders stay.
      if (previous) {
        const { title, start, end, allDay, repeat, description, updatedAt } = event;
        return [{ ...previous, title, start, end, allDay, repeat, description, updatedAt }];
      }
      return known.has(sameEvent(event)) ? [] : [event];
    });
    await db.events.bulkPut(merged);
    return merged.length;
  });
}

export async function importPhoneCalendars(
  ids: string[],
  mode: "merge" | "replace",
  deviceId: string,
) {
  const now = Date.now();
  const data = await plugin.events({ ids, from: now - YEAR, to: now + 2 * YEAR });
  return saveImportedEvents(toMeldEvents(data, deviceId, now), mode);
}
