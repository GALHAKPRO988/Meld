import { Capacitor, registerPlugin } from "@capacitor/core";
import { liveQuery } from "dexie";
import { expandEvents } from "@/lib/calendar";
import { db, type Task } from "@/lib/db";
import { language } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

/** Native side: android/app/src/main/java/net/seacraft2/meld/WidgetsPlugin.java */
const plugin = registerPlugin<{
  update: (options: { data: string }) => Promise<void>;
  addListener: (event: "open", listener: (event: { target: string }) => void) => Promise<unknown>;
}>("MeldWidgets");

export const WIDGET_TARGETS = [
  "/",
  "/tareas",
  "/calendario",
  "/habitos",
  "/chat",
  "new-task",
  "new-page",
  "new-board",
] as const;
export type WidgetTarget = (typeof WIDGET_TARGETS)[number];

/** Android only reads #rrggbb, and Meld stores colors like oklch(0.7 0.16 350). */
function toHex(color: string): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!context) return "#808080";
  context.fillStyle = color.startsWith("var(")
    ? getComputedStyle(document.documentElement).getPropertyValue(color.slice(4, -1))
    : color;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Due first, then by priority: the order in which they should be done. */
export const byUrgency = (a: Task, b: Task) =>
  // Number.MAX_VALUE and not Infinity: Infinity - Infinity is not a number.
  (a.due ?? Number.MAX_VALUE) - (b.due ?? Number.MAX_VALUE) ||
  a.priority - b.priority ||
  a.order - b.order;

const DAY = 86_400_000;

async function readData() {
  const [tasks, events, habits, logs] = await Promise.all([
    db.tasks.filter((task) => !task.deletedAt && task.status === "todo").toArray(),
    db.events.toArray(),
    db.habits.filter((habit) => !habit.archived).toArray(),
    db.habitLogs.toArray(),
  ]);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const lastDays = new Map<string, string>();
  for (const log of logs)
    if (log.completed && log.date > (lastDays.get(log.habitId) ?? ""))
      lastDays.set(log.habitId, log.date);
  return {
    tasks: tasks
      .sort(byUrgency)
      .slice(0, 40)
      .map((task) => ({
        title: task.title.slice(0, 120),
        due: task.due ?? 0,
        hasTime: task.hasTime,
        color: toHex(`var(--prio-${task.priority})`),
      })),
    events: expandEvents(events, monthStart.getTime(), Date.now() + 60 * DAY)
      .slice(0, 150)
      .map(({ event, start, end }) => ({
        title: event.title.slice(0, 120),
        start,
        end,
        allDay: event.allDay,
        color: toHex(event.color),
      })),
    habits: habits.slice(0, 20).map((habit) => ({
      title: habit.title.slice(0, 80),
      icon: habit.icon,
      color: toHex(habit.color),
      lastDay: lastDays.get(habit.id) ?? "",
    })),
  };
}

/** Keeps the Android widgets up to date while Meld is open and opens what is tapped on them. */
export function startWidgets(open: (target: WidgetTarget) => void) {
  if (Capacitor.getPlatform() !== "android") return;
  let content: Awaited<ReturnType<typeof readData>> | undefined;
  let sent = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const send = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!content) return;
      const { theme, lockEnabled, lockScope } = useSettings.getState();
      const locked = lockEnabled && lockScope === "app";
      const data = JSON.stringify({
        locale: language,
        theme,
        locked,
        // With the app locked, nothing private leaves it: the home screen has no PIN.
        ...(locked ? {} : content),
      });
      if (data === sent) return;
      sent = data;
      plugin.update({ data }).catch((error) => {
        sent = "";
        console.error("Could not update the widgets:", error);
      });
    }, 800);
  };
  liveQuery(readData).subscribe({
    next: (next) => {
      content = next;
      send();
    },
    error: (error) => console.error("Could not read the data for the widgets:", error),
  });
  useSettings.subscribe(send);
  void plugin.addListener("open", ({ target }) => {
    const known = WIDGET_TARGETS.find((item) => item === target);
    if (known) open(known);
  });
}
