import { locale, t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { EventSheet } from "@/components/calendar/EventSheet";
import { MonthView, TimelineView, weekDays } from "@/components/calendar/Views";
import { GlassButton, GlassPill, GlassSegmented, GlassSheet } from "@/components/glass/Glass";
import { TaskCheckbox } from "@/components/tasks/TaskCheckbox";
import { PRIO_COLOR } from "@/components/tasks/TaskRow";
import {
  addDays,
  addMonths,
  dayKey,
  eventKindIcon,
  expandEvents,
  fmtTime,
  monthGrid,
  monthTitle,
  occurrencesOnDay,
  sameDay,
  startOfDay,
  startOfWeek,
  type Occurrence,
} from "@/lib/calendar";
import { db, type Task } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { toggleTask } from "@/lib/tasks";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { BookHeart, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
export const Route = createFileRoute("/calendario")({
  head: () => ({ meta: [{ title: t("Calendar · Meld") }] }),
  component: CalendarScreen,
});
type View = "month" | "week" | "day";
function CalendarScreen() {
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [dir, setDir] = useState(0);
  const [selectedDay, setSelectedDay] = useState<any>(null);
  const [draft, setDraft] = useState<any>(null);
  const journalEnabled = useSettings((s) => s.journalEnabled);
  const range = useMemo(() => {
    if (view === "month") {
      const g = monthGrid(cursor);
      // @ts-expect-error types lost in the 1.5.0 recovery
      return [g[0].getTime(), addDays(g[41], 1).getTime()];
    }
    if (view === "week") {
      const s = startOfWeek(cursor);
      return [s.getTime(), addDays(s, 7).getTime()];
    }
    return [cursor.getTime(), addDays(cursor, 1).getTime()];
  }, [view, cursor]);
  const events = useLiveQuery(() => db.events.toArray(), []) ?? [];
  const tasks =
    useLiveQuery(
      async () =>
        (await db.tasks.where("due").between(range[0], range[1], true, false).toArray()).filter(
          (task) => !task.deletedAt,
        ),
      [range[0], range[1]],
    ) ?? [];
  const journalKeys =
    useLiveQuery(
      async () => (journalEnabled ? await db.journal.toCollection().primaryKeys() : []),
      [journalEnabled],
    ) ?? [];
  const journalDays = useMemo(() => new Set(journalKeys), [journalKeys]);
  // @ts-expect-error types lost in the 1.5.0 recovery
  const occ = useMemo(() => expandEvents(events, range[0], range[1]), [events, range]);
  const shift = (n) => {
    setDir(n);
    setCursor((c) =>
      view === "month" ? addMonths(c, n) : addDays(c, view === "week" ? 7 * n : n),
    );
  };
  const title =
    view === "month"
      ? monthTitle(cursor)
      : view === "week"
        ? monthTitle(startOfWeek(cursor))
        : cursor.toLocaleDateString(locale, {
            weekday: "long",
            day: "numeric",
            month: "long",
          });
  const newAt = (start, allDay = false) =>
    setDraft({
      start,
      end: start + 36e5,
      allDay,
    });
  const openOcc = (o) =>
    setDraft({
      ...o.event,
    });
  const moveOcc = (o, delta) =>
    void db.events.update(o.event.id, {
      start: o.event.start + delta,
      end: o.event.end + delta,
      updatedAt: Date.now(),
    });
  const toggle = (t) => void toggleTask(t);
  return (
    <div className="pb-safe min-h-dvh pb-24">
      <PageHeader
        title={t("Calendar")}
        actions={
          <GlassPill
            className="h-11 rounded-full px-4"
            onClick={() => {
              setDir(0);
              setCursor(startOfDay(new Date()));
            }}
          >
            {t("Today")}
          </GlassPill>
        }
      />
      <div className="flex items-center justify-between gap-2 px-4 pb-3">
        <GlassSegmented
          layoutId="cal-view"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            {
              value: "month",
              label: t("Month"),
            },
            {
              value: "week",
              label: t("Week"),
            },
            {
              value: "day",
              label: t("Day"),
            },
          ]}
        />
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t("Previous")}
            onClick={() => shift(-1)}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={t("Next")}
            onClick={() => shift(1)}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
      <h2 className="px-5 pb-2 text-lg font-semibold first-letter:uppercase">{title}</h2>
      <div className="overflow-hidden px-2">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={`${view}-${cursor.getTime()}`}
            custom={dir}
            variants={{
              enter: (d) => ({
                x: d * 60,
                opacity: 0,
                filter: "blur(4px)",
              }),
              center: {
                x: 0,
                opacity: 1,
                filter: "blur(0px)",
              },
              exit: (d) => ({
                x: d * -60,
                opacity: 0,
                filter: "blur(4px)",
              }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              type: "spring" as const,
              stiffness: 380,
              damping: 34,
            }}
            drag={view === "month" ? "x" : false}
            dragConstraints={{
              left: 0,
              right: 0,
            }}
            dragElastic={0.25}
            onDragEnd={(_, info) => {
              if (info.offset.x < -70) shift(1);
              else if (info.offset.x > 70) shift(-1);
            }}
          >
            {view === "month" && (
              <MonthView
                cursor={cursor}
                occ={occ}
                tasks={tasks}
                journalDays={journalDays}
                onDay={(d) => setSelectedDay(d)}
              />
            )}
            {view === "week" && (
              <TimelineView
                days={weekDays(cursor)}
                occ={occ}
                tasks={tasks}
                onOpen={openOcc}
                onSlot={newAt}
                onMove={moveOcc}
                onToggleTask={toggle}
              />
            )}
            {view === "day" && (
              <TimelineView
                days={[cursor]}
                occ={occ}
                tasks={tasks}
                onOpen={openOcc}
                onSlot={newAt}
                onMove={moveOcc}
                onToggleTask={toggle}
              />
            )}
          </motion.div>
        </AnimatePresence>
        {view !== "month" && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {t("Tap a time to create · drag to move")}
          </p>
        )}
      </div>
      <div className="pb-safe app-col fixed inset-x-0 bottom-0 z-30 flex justify-end px-5 pb-5">
        <GlassButton
          aria-label={t("New event")}
          className="glass-strong"
          onClick={() => {
            const d = new Date(view === "month" && selectedDay ? selectedDay : cursor);
            const now = new Date();
            d.setHours(sameDay(d, now) ? now.getHours() + 1 : 9, 0, 0, 0);
            newAt(d.getTime());
          }}
        >
          <Plus className="h-7 w-7" />
        </GlassButton>
      </div>
      <DaySheet
        day={selectedDay}
        occ={selectedDay ? occurrencesOnDay(occ, selectedDay) : []}
        tasks={selectedDay ? tasks.filter((t) => t.due && sameDay(t.due, selectedDay)) : []}
        hasJournal={!!selectedDay && journalDays.has(dayKey(selectedDay))}
        journalEnabled={journalEnabled}
        onClose={() => setSelectedDay(null)}
        onOpen={(o) => {
          setSelectedDay(null);
          openOcc(o);
        }}
        onNew={() => {
          if (!selectedDay) return;
          const d = new Date(selectedDay);
          d.setHours(9, 0, 0, 0);
          setSelectedDay(null);
          newAt(d.getTime());
        }}
        onToggle={toggle}
      />
      <EventSheet draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
function DaySheet({
  day,
  occ,
  tasks,
  hasJournal,
  journalEnabled,
  onClose,
  onOpen,
  onNew,
  onToggle,
}: {
  day: Date | null;
  occ: Occurrence[];
  tasks: Task[];
  hasJournal: boolean;
  journalEnabled: boolean;
  onClose: () => void;
  onOpen: (o: Occurrence) => void;
  onNew: () => void;
  onToggle: (t: Task) => void;
}) {
  const label =
    day?.toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
    }) ?? "";
  return (
    <GlassSheet
      open={!!day}
      onClose={onClose}
      title={label.charAt(0).toUpperCase() + label.slice(1)}
    >
      <div className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">
        {occ.length === 0 && tasks.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("Free day.")}</p>
        )}
        {occ.map((o, i) => (
          <motion.button
            key={o.key}
            type="button"
            initial={{
              opacity: 0,
              y: 8,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              delay: i * 0.03,
            }}
            onClick={() => onOpen(o)}
            className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5 text-left"
          >
            <span
              className="h-8 w-1 shrink-0 rounded-full"
              style={{
                background: o.event.color,
              }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">
                {eventKindIcon(o.event.kind)} {o.event.title}
              </span>
              <span className="text-xs text-muted-foreground">
                {o.event.allDay ? t("All day") : `${fmtTime(o.start)} – ${fmtTime(o.end)}`}
              </span>
            </span>
          </motion.button>
        ))}
        {tasks.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-2xl px-3 py-2">
            <TaskCheckbox
              checked={t.status === "done"}
              onToggle={() => onToggle(t)}
              color={PRIO_COLOR[t.priority]}
              label={t.title}
            />
            <span className={t.status === "done" ? "text-muted-foreground line-through" : ""}>
              {t.title}
            </span>
          </div>
        ))}
        {journalEnabled && hasJournal && day && (
          <Link
            to="/diario"
            search={{
              dia: dayKey(day),
            }}
            className="flex items-center gap-2 rounded-2xl bg-coral/10 px-3 py-2.5 text-sm font-medium text-coral"
          >
            <BookHeart className="h-4 w-4" />
            {` ${t("View journal entry")}`}
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={onNew}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
      >
        <Plus className="h-4 w-4" />
        {` ${t("New event")}`}
      </button>
    </GlassSheet>
  );
}
