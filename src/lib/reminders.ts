import { t } from "@/lib/i18n";
import { expandEvents } from "./calendar";
import type { CalendarEvent, Task } from "./db";
export interface DueReminder {
  key: string;
  title: string;
  at: number; // when the reminder fires
  start: number; // when the event/task happens
  kind: "event" | "task" | "warn" | "page" | "reminder";
  message?: string;
}

/** Advance warnings ("you have X hours left") for open timed tasks whose due - hours falls in (since, now]. */
export function taskWarnings(
  tasks: Task[],
  hours: number,
  since: number,
  now: number,
): DueReminder[] {
  if (hours <= 0) return [];
  const lead = hours * 36e5;
  const out: any[] = [];
  for (const t of tasks) {
    if (t.status === "done" || !t.hasTime || t.due === null) continue;
    const at = t.due - lead;
    if (at > since && at <= now)
      out.push({
        key: `warn:${t.id}:${t.due}`,
        title: t.title,
        at,
        start: t.due,
        kind: "warn",
      });
  }
  return out;
}
export function warnText(title: string, hours: number) {
  return hours === 1
    ? t("Hey, you have 1 hour left to do “{0}”", title)
    : t("Hey, you have {0} hours left to do “{1}”", hours, title);
}

/** Reminders whose fire time falls in (since, now]. Events use reminderMinutes; timed tasks fire at their due time. */
export function dueReminders(
  events: CalendarEvent[],
  tasks: Task[],
  since: number,
  now: number,
): DueReminder[] {
  const out: any[] = [];
  const withReminder = events.filter((e) => e.reminderMinutes !== null);
  const maxLead = Math.max(0, ...withReminder.map((e) => e.reminderMinutes ?? 0)) * 6e4;
  for (const o of expandEvents(withReminder, since, now + maxLead + 1)) {
    const at = o.start - (o.event.reminderMinutes ?? 0) * 6e4;
    if (at > since && at <= now)
      out.push({
        key: o.key,
        title: o.event.title,
        at,
        start: o.start,
        kind: "event",
      });
  }
  for (const t of tasks) {
    if (t.status === "done" || !t.hasTime || t.due === null) continue;
    if (t.due > since && t.due <= now)
      out.push({
        key: `task:${t.id}:${t.due}`,
        title: t.title,
        at: t.due,
        start: t.due,
        kind: "task",
      });
  }
  return out.sort((a, b) => a.at - b.at);
}
export function pageReminders(pages, since, now) {
  const out: any[] = [];
  for (const page of pages) {
    const at = page.reminderAt;
    if (page.deletedAt || at == null || !Number.isFinite(at) || at <= since || at > now) continue;
    const message = page.reminderMessage?.trim();
    out.push({
      key: `page:${page.id}:${at}`,
      title: page.title.trim() || t("Untitled page"),
      at,
      start: at,
      kind: "page",
      ...(message
        ? {
            message,
          }
        : {}),
    });
  }
  return out.sort((a, b) => a.at - b.at);
}
