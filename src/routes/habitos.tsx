import { locale, t } from "@/lib/i18n";
import { WEEKDAYS_SHORT } from "@/lib/calendar";
import { GlassSheet } from "@/components/glass/Glass";
import { GlassColorPicker } from "@/components/GlassColorPicker";
import { IconPicker } from "@/components/IconPicker";
import { MobileMenuButton } from "@/components/PageHeader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { db, uid } from "@/lib/db";
import { buildHeatmapWeeks, calculateStreak, localDateString, toggleHabitDay } from "@/lib/habits";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { Archive, Flame, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
function dateLabel(date) {
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  });
}
function HabitHeatmap({ habitId, color, logs, months = 6 }: any) {
  const [selectedDate, setSelectedDate] = useState<any>(null);
  const today = localDateString();
  const completed = useMemo(
    () =>
      new Set(
        logs.filter((log) => log.habitId === habitId && log.completed).map((log) => log.date),
      ),
    [habitId, logs],
  );
  const weeks = useMemo(() => buildHeatmapWeeks(today, months), [months, today]);
  const selected = selectedDate ? new Date(`${selectedDate}T12:00:00`) : null;
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-1">
        <div
          aria-hidden="true"
          className="grid shrink-0 grid-rows-[repeat(7,7px)] gap-0.5 pt-0.5 text-[8px] leading-[7px] text-muted-foreground/70 sm:grid-rows-[repeat(7,10px)]"
        >
          {WEEKDAYS_SHORT.map((weekday, index) => (
            <span key={`${weekday}-${index}`} className="h-[7px] w-3 text-center sm:h-[10px]">
              {weekday}
            </span>
          ))}
        </div>
        <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto pb-1">
          <div className="grid w-max grid-flow-col auto-cols-[7px] gap-0.5 sm:auto-cols-[10px]">
            {weeks.map((week, weekIndex) => (
              <div
                key={weekIndex}
                className="grid grid-rows-[repeat(7,7px)] gap-0.5 sm:grid-rows-[repeat(7,10px)]"
              >
                {week.map((date) => {
                  const dateString = localDateString(date);
                  const future = dateString > today;
                  const done = completed.has(dateString);
                  const isToday = dateString === today;
                  return (
                    <button
                      key={dateString}
                      type="button"
                      title={`${dateLabel(date)} · ${done ? `✓ ${t("Completed")}` : t("No record")}`}
                      aria-label={`${dateLabel(date)} · ${done ? t("Completed") : t("No record")}`}
                      disabled={future}
                      onMouseEnter={() => setSelectedDate(dateString)}
                      onMouseLeave={() => setSelectedDate(null)}
                      onFocus={() => setSelectedDate(dateString)}
                      onBlur={() => setSelectedDate(null)}
                      onClick={() => setSelectedDate(dateString)}
                      className={[
                        "size-[7px] rounded-[2px] transition-all focus-visible:outline focus-visible:outline-1 focus-visible:outline-white sm:size-[10px] sm:rounded-[3px]",
                        done ? "" : "border border-white/[0.06] bg-white/[0.04] hover:bg-white/10",
                        isToday ? "ring-1 ring-white/60" : "",
                        future ? "pointer-events-none opacity-20" : "",
                      ].join(" ")}
                      style={
                        done
                          ? {
                              backgroundColor: color,
                              boxShadow: `0 0 8px ${color}88`,
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex min-h-5 items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {selected
            ? `${dateLabel(selected)} · ${selectedDate && completed.has(selectedDate) ? `✓ ${t("Completed")}` : t("No record")}`
            : t("Last {0} months", months)}
        </span>
        <span className="flex items-center gap-1">
          {`${t("Less")} `}
          <i className="h-2.5 w-2.5 rounded-[3px] border border-white/10 bg-white/[0.04]" />
          <i
            className="h-2.5 w-2.5 rounded-[3px]"
            style={{
              backgroundColor: color,
            }}
          />
          {` ${t("More")}`}
        </span>
      </div>
    </div>
  );
}
function HabitCard({ habit, logs, onToggle, onEdit, onArchive }: any) {
  const [celebrating, setCelebrating] = useState(false);
  const streak = useMemo(() => calculateStreak(habit.id, logs), [habit.id, logs]);
  const today = localDateString();
  const todayDone = logs.some(
    (log) => log.habitId === habit.id && log.date === today && log.completed,
  );
  return (
    <motion.article
      layout
      className="glass glass-refract rounded-[26px] p-4"
      style={{
        borderColor: `${habit.color}44`,
      }}
    >
      <div className="relative z-10">
        <div className="flex items-start gap-3">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/[0.05] text-2xl"
            style={{
              boxShadow: `0 0 18px ${habit.color}44`,
              color: habit.color,
            }}
          >
            {habit.icon}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{habit.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                {streak.current} {streak.current === 1 ? t("day") : t("days")}
              </span>
              <span>
                {habit.targetDaysPerWeek}
                {` ${t("days/week")}`}
              </span>
              {streak.longest > 0 && (
                <span>
                  {`${t("Record:")} `}
                  {streak.longest}
                  {` ${t("days")}`}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onEdit(habit)}
            aria-label={t("Edit {0}", habit.title)}
            title={t("Edit habit")}
            className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onArchive(habit)}
            aria-label={t("Archive {0}", habit.title)}
            title={t("Archive habit")}
            className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Archive className="h-4 w-4" />
          </button>
        </div>
        <motion.button
          type="button"
          whileTap={{
            scale: 0.98,
          }}
          onClick={() => {
            if (!todayDone) {
              setCelebrating(true);
              window.setTimeout(() => setCelebrating(false), 900);
            }
            onToggle(habit.id, today);
          }}
          aria-pressed={todayDone}
          aria-label={todayDone ? t("Uncheck today's habit") : t("Mark habit as completed today")}
          className={`mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-colors ${todayDone ? "border-white/20 text-emerald-100" : "border-white/10 bg-white/[0.06] text-foreground hover:bg-white/10"}`}
          style={
            todayDone
              ? {
                  backgroundColor: `${habit.color}30`,
                  boxShadow: `0 0 18px ${habit.color}33`,
                }
              : {}
          }
        >
          <Flame
            className={`h-4 w-4 ${todayDone ? "text-orange-400" : "text-muted-foreground"}`}
            fill={todayDone ? "currentColor" : "none"}
          />
          {todayDone ? t("Done today") : t("Complete today")}
        </motion.button>
        <AnimatePresence>
          {celebrating && (
            <motion.div
              initial={{
                opacity: 0,
                scale: 0.2,
                y: 30,
              }}
              animate={{
                opacity: 1,
                scale: 1.15,
                y: 0,
              }}
              exit={{
                opacity: 0,
                scale: 1.8,
                y: -20,
              }}
              transition={{
                type: "spring" as const,
                stiffness: 360,
                damping: 18,
              }}
              className="pointer-events-none fixed left-1/2 top-1/2 z-[80] -translate-x-1/2 -translate-y-1/2"
            >
              <div className="grid h-28 w-28 place-items-center rounded-full bg-orange-500/20 text-7xl blur-[0.2px] drop-shadow-[0_0_28px_rgba(251,146,60,0.85)]">
                🔥
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-3 border-t border-white/10 pt-3">
          <HabitHeatmap habitId={habit.id} color={habit.color} logs={logs} />
        </div>
      </div>
    </motion.article>
  );
}
const EMPTY_HABIT = {
  title: "",
  icon: "🌱",
  color: "#10b981",
  targetDaysPerWeek: 7,
};
function HabitsScreen() {
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const logs = useLiveQuery(() => db.habitLogs.toArray(), []);
  const [editing, setEditing] = useState<any>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY_HABIT);
  const activeHabits = (habits ?? []).filter((habit) => !habit.archived);
  const availableLogs = logs ?? [];
  const openNewHabit = () => {
    setEditing(null);
    setDraft(EMPTY_HABIT);
    setAdding(true);
  };
  const openEditHabit = (habit) => {
    setEditing(habit);
    setDraft({
      title: habit.title,
      icon: habit.icon,
      color: habit.color,
      targetDaysPerWeek: habit.targetDaysPerWeek,
    });
    setAdding(true);
  };
  const saveHabit = async (event) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      toast.error(t("Enter a name for the habit."));
      return;
    }
    if (!/^#[\da-f]{6}$/i.test(draft.color)) {
      toast.error(t("Choose a valid hex color."));
      return;
    }
    try {
      if (editing) {
        await db.habits.put({
          ...editing,
          ...draft,
          title,
          targetDaysPerWeek: Math.max(1, Math.min(7, draft.targetDaysPerWeek)),
        });
        toast.success(t("Habit updated"));
      } else {
        // @ts-expect-error types lost in the 1.5.0 recovery
        await db.habits.add({
          id: uid(),
          ...draft,
          title,
          targetDaysPerWeek: Math.max(1, Math.min(7, draft.targetDaysPerWeek)),
          createdAt: Date.now(),
        });
        toast.success(t("Habit created"));
      }
      setAdding(false);
    } catch (error) {
      console.error("Could not save the habit:", error);
      toast.error(t("Could not save the habit."));
    }
  };
  const handleToggleDay = async (habitId, date) => {
    try {
      await toggleHabitDay(habitId, date);
    } catch (error) {
      console.error("Could not update the habit:", error);
      toast.error(t("Could not update the habit."));
    }
  };
  const archiveHabit = async (habit) => {
    if (!window.confirm(t("Do you want to archive the habit “{0}”?", habit.title))) return;
    try {
      await db.habits.update(habit.id, {
        archived: true,
      });
      toast.success(t("Habit archived"));
    } catch (error) {
      console.error("Could not archive the habit:", error);
      toast.error(t("Could not archive the habit."));
    }
  };
  return (
    <main className="pb-safe min-h-dvh px-4 pb-10 pt-5 lg:px-8 lg:pt-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <MobileMenuButton className="shrink-0" />
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{t("Small steps, big changes")}</p>
              <h1 className="text-3xl font-bold tracking-tight">{t("Habits")}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {activeHabits.length}{" "}
                {activeHabits.length === 1 ? t("active habit") : t("active habits")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openNewHabit}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              {` ${t("New Habit")}`}
            </button>
          </div>
        </header>
        {activeHabits.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {activeHabits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                logs={availableLogs}
                onToggle={handleToggleDay}
                onEdit={openEditHabit}
                onArchive={archiveHabit}
              />
            ))}
          </div>
        ) : (
          <section className="glass glass-refract grid min-h-56 place-items-center rounded-[28px] p-6 text-center">
            <div className="relative z-10 max-w-sm">
              <span className="text-5xl">🌱</span>
              <h2 className="mt-3 text-lg font-semibold">{t("Start with a small habit")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  "Log your days and celebrate every streak. You can sync your habits between devices from Settings.",
                )}
              </p>
              <button
                type="button"
                onClick={openNewHabit}
                className="mt-4 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                {t("Create my first habit")}
              </button>
            </div>
          </section>
        )}
        <GlassSheet
          open={adding}
          onClose={() => setAdding(false)}
          title={editing ? t("Edit habit") : t("New habit")}
          className="max-h-[92dvh] overflow-y-auto"
        >
          <form onSubmit={(event) => void saveHabit(event)} className="space-y-4">
            <label className="block text-sm font-medium">
              {t("Name")}
              <input
                autoFocus
                value={draft.title}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    title: event.target.value,
                  })
                }
                maxLength={70}
                placeholder={t("E.g. Read for 10 minutes")}
                className="glass mt-1.5 h-11 w-full rounded-2xl px-3 text-sm outline-none"
              />
            </label>
            <div className="space-y-2">
              <span className="text-sm font-medium">{t("Icon")}</span>
              <IconPicker
                value={draft.icon}
                onPick={(icon) =>
                  setDraft({
                    ...draft,
                    icon,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <span className="text-sm font-medium">Color</span>
              <GlassColorPicker
                value={draft.color}
                onChange={(color) =>
                  setDraft({
                    ...draft,
                    color,
                  })
                }
              />
            </div>
            <label className="block text-sm font-medium">
              {t("Weekly goal")}
              <Select
                value={String(draft.targetDaysPerWeek)}
                onValueChange={(value) =>
                  setDraft({
                    ...draft,
                    targetDaysPerWeek: Number(value),
                  })
                }
              >
                <SelectTrigger className="glass mt-1.5 h-11 rounded-2xl border-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
                  {Array.from(
                    {
                      length: 7,
                    },
                    (_, index) => index + 1,
                  ).map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {days} {days === 1 ? t("day") : t("days")}
                      {` ${t("per week")}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <button
              type="submit"
              className="h-11 w-full rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
            >
              {editing ? t("Save changes") : t("Create habit")}
            </button>
          </form>
        </GlassSheet>
      </div>
    </main>
  );
}
export const Route = createFileRoute("/habitos")({
  head: () => ({ meta: [{ title: t("Habits · Meld") }] }),
  component: HabitsScreen,
});
