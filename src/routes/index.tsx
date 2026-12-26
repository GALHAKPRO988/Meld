import { locale, t } from "@/lib/i18n";
import { GlassButton } from "@/components/glass/Glass";
import { Composer } from "@/components/home/Composer";
import { MainMenu } from "@/components/MainMenu";
import { TaskCheckbox } from "@/components/tasks/TaskCheckbox";
import { PRIO_COLOR } from "@/components/tasks/TaskRow";
import { useAttachmentUrl } from "@/lib/attachments";
import {
  addDays,
  dayKey,
  expandEvents,
  fmtTime,
  startOfWeek,
  WEEKDAYS_SHORT,
} from "@/lib/calendar";
import { db } from "@/lib/db";
import { calculateStreak, localDateString } from "@/lib/habits";
import { currentStreak, entryHasContent } from "@/lib/journal";
import { toggleTask } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookHeart,
  Bookmark,
  CalendarDays,
  CircleCheck,
  ExternalLink,
  Flame,
  MessageCircle,
  Sparkles,
  SquareCheckBig,
  Settings,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: t("Meld · Your personal space") }] }),
  component: Home,
});
function Home() {
  const [menu, setMenu] = useState(false);
  const [selectedPreviewDay, setSelectedPreviewDay] = useState(() => dayKey(new Date()));
  const navigate = useNavigate();
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const events = useLiveQuery(() => db.events.toArray(), []);
  const pages = useLiveQuery(() => db.pages.toArray(), []);
  const journal = useLiveQuery(() => db.journal.toArray(), []);
  const links = useLiveQuery(() => db.links.toArray(), []);
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []);
  const activeHabits = (habits ?? []).filter((habit) => !habit.archived);
  const today = localDateString();
  const weeklyHabitProgress = useMemo(() => {
    const weekStart = new Date(`${today}T12:00:00`);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekStartKey = localDateString(weekStart);
    const target = activeHabits.reduce((sum, habit) => sum + habit.targetDaysPerWeek, 0);
    const completed = activeHabits.reduce(
      (sum, habit) =>
        sum +
        new Set(
          (habitLogs ?? [])
            .filter(
              (log) =>
                log.habitId === habit.id &&
                log.completed &&
                log.date >= weekStartKey &&
                log.date <= today,
            )
            .map((log) => log.date),
        ).size,
      0,
    );
    return {
      target,
      completed,
      percent: target ? Math.min(100, Math.round((completed / target) * 100)) : 0,
    };
  }, [activeHabits, habitLogs, today]);
  const todayKey = dayKey(new Date());
  const todayTasks = useMemo(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const records = (tasks ?? []).filter((task) => !task.deletedAt);
    return {
      pending: records
        .filter((task) => task.status !== "done" && task.due !== null && task.due <= end.getTime())
        .sort((a, b) => a.priority - b.priority || a.order - b.order),
      completed: records.filter(
        (task) =>
          task.status === "done" &&
          task.completedAt !== null &&
          task.completedAt >= start.getTime() &&
          task.completedAt <= end.getTime(),
      ).length,
    };
  }, [tasks]);
  const note = useMemo(() => {
    const available = (pages ?? []).filter((page) => !page.deletedAt);
    if (!available.length) return null;
    return available[Math.floor(Math.random() * available.length)] ?? null;
  }, [pages]);
  const entryToday = (journal ?? []).find((entry) => entry.id === todayKey);
  const hasEntry = entryToday ? entryHasContent(entryToday) : false;
  const streak = currentStreak((journal ?? []).filter(entryHasContent).map((entry) => entry.id));
  const linkToReview = useMemo(
    () =>
      (links ?? []).find(
        (link) => !link.done && (link.action === "revisar" || link.action === "comprar"),
      ),
    [links],
  );
  const previewStart = startOfWeek(new Date());
  const previewEnd = addDays(previewStart, 21);
  const previewDays = Array.from(
    {
      length: 21,
    },
    (_, index) => addDays(previewStart, index),
  );
  const upcomingEvents = useMemo(
    () =>
      expandEvents(events ?? [], Date.now(), previewEnd.getTime())
        .slice(0, 3)
        .map((occurrence) => ({
          id: occurrence.key,
          title: occurrence.event.title,
          start: occurrence.start,
          allDay: occurrence.event.allDay,
          color: occurrence.event.color,
        })),
    [events, previewEnd],
  );
  const completeTask = async (task) => {
    try {
      await toggleTask(task);
    } catch (error) {
      console.error("Could not complete the task from home:", error);
      toast.error(t("Could not update the task."));
    }
  };
  return (
    <div className="relative flex h-[var(--app-content-height,100dvh)] min-h-0 flex-col overflow-hidden">
      <header className="pt-safe sticky top-0 z-30 px-4 lg:px-8">
        <div className="flex items-center justify-between gap-3 pt-3 lg:pt-6">
          <div className="flex min-w-0 items-center gap-3">
            <GlassButton
              size="md"
              aria-label={t("Open menu")}
              className="lg:hidden"
              onClick={() => setMenu(true)}
            >
              <span className="grid h-5 w-5 grid-cols-2 gap-0.5">
                <i className="rounded-sm bg-current" />
                <i className="rounded-sm bg-current" />
                <i className="rounded-sm bg-current" />
                <i className="rounded-sm bg-current" />
              </span>
            </GlassButton>
            <div className="min-w-0">
              <p className="truncate text-sm text-muted-foreground">
                {new Date().toLocaleDateString(locale, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/ajustes" aria-label={t("Settings")}>
              <GlassButton size="md">
                <Settings className="h-5 w-5" />
              </GlassButton>
            </Link>
          </div>
        </div>
      </header>
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-10 pt-5 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-6xl">
          <div className="mb-5 lg:mb-7">
            <p className="text-sm text-muted-foreground">
              {greeting(new Date())}
              {" ·"}{" "}
              {new Date().toLocaleDateString(locale, {
                day: "numeric",
                month: "long",
              })}
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight lg:text-4xl">
              {t("Your space, at your own pace.")}
            </h1>
          </div>
          <section className="glass glass-refract mb-4 rounded-[24px] p-4">
            <div className="relative z-10">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold">{t("Calendar")}</h2>
                  <span className="text-xs text-muted-foreground">{t("3 weeks")}</span>
                </div>
                <Link
                  to="/calendario"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  {`${t("Open")} `}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="grid grid-cols-7 gap-x-1 gap-y-2">
                {WEEKDAYS_SHORT.map((weekday, index) => (
                  <span
                    key={index}
                    className="pb-0.5 text-center text-[10px] text-muted-foreground"
                  >
                    {weekday}
                  </span>
                ))}
                {previewDays.map((date) => {
                  const key = dayKey(date);
                  const selected = selectedPreviewDay === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedPreviewDay(key)}
                      aria-label={date.toLocaleDateString(locale, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                      aria-pressed={selected}
                      className="grid h-8 place-items-center rounded-full text-xs transition-colors hover:bg-muted"
                    >
                      <span
                        className={cn(
                          "grid h-7 w-7 place-items-center rounded-full",
                          selected && "bg-foreground font-semibold text-background",
                        )}
                      >
                        {date.getDate()}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 border-t border-border/60 pt-3">
                <p className="mb-2 text-xs font-semibold">{t("Upcoming Events")}</p>
                {upcomingEvents.length ? (
                  <div className="space-y-1">
                    {upcomingEvents.map((event) => (
                      <Link
                        key={event.id}
                        to="/calendario"
                        className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-muted/70"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: event.color,
                          }}
                        />
                        <span className="min-w-0 flex-1 truncate">{event.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {new Date(event.start).toLocaleDateString(locale, {
                            day: "numeric",
                            month: "short",
                          })}
                          {!event.allDay ? ` · ${fmtTime(event.start)}` : ""}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="px-2 py-1 text-sm text-muted-foreground">
                    {t("No upcoming events.")}
                  </p>
                )}
              </div>
            </div>
          </section>
          <div className="mx-auto mb-5 max-w-4xl">
            <Composer
              onSend={() =>
                void navigate({
                  to: "/chat",
                })
              }
            />
          </div>
          <div className="hidden grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            <DashboardCard>
              <CardHeading
                icon={<SquareCheckBig className="h-4 w-4" />}
                title={t("Today's tasks")}
                href="/tareas"
              />
              <div className="mb-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold">{todayTasks.pending.length}</span>
                <span className="text-sm text-muted-foreground">{t("pending")}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {todayTasks.completed}
                  {" completadas"}
                </span>
              </div>
              <div className="space-y-1">
                {todayTasks.pending.slice(0, 2).map((task) => (
                  <div key={task.id} className="flex items-center gap-2 rounded-xl py-1.5">
                    <TaskCheckbox
                      checked={false}
                      color={PRIO_COLOR[task.priority]}
                      label={t("Complete {0}", task.title)}
                      onToggle={() => void completeTask(task)}
                    />
                    <Link
                      to="/tareas"
                      className="min-w-0 flex-1 truncate text-sm hover:text-primary"
                    >
                      {task.title}
                    </Link>
                  </div>
                ))}
                {!todayTasks.pending.length && (
                  <p className="py-2 text-sm text-muted-foreground">
                    {t("All caught up. Take a moment for yourself.")}
                  </p>
                )}
              </div>
              <Link
                to="/tareas"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary"
              >
                {`${t("View tasks")} `}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </DashboardCard>
            <DashboardCard>
              <CardHeading
                icon={<Sparkles className="h-4 w-4" />}
                title={t("Rediscover a note")}
                href="/paginas"
              />
              {note ? (
                <Link
                  to="/paginas/$pageId"
                  params={{
                    pageId: note.id,
                  }}
                  className="block"
                >
                  <NoteCover page={note} />
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-xl">{note.icon}</span>
                    <h3 className="truncate font-semibold">{note.title || t("Untitled page")}</h3>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {t("Want to review it or add new ideas?")}
                  </p>
                </Link>
              ) : (
                <div className="flex min-h-24 flex-col justify-center">
                  <p className="text-sm text-muted-foreground">
                    {t("Your ideas start on a new page.")}
                  </p>
                  <Link
                    to="/paginas"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary"
                  >
                    {`${t("Explore pages")} `}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </DashboardCard>
            <DashboardCard className={!hasEntry ? "border border-coral/25" : undefined}>
              <CardHeading
                icon={<BookHeart className="h-4 w-4" />}
                title={t("Journal status")}
                href="/diario"
              />
              <Link to="/diario" className="flex min-h-24 items-center gap-3">
                <span
                  className={cn(
                    "grid h-12 w-12 shrink-0 place-items-center rounded-2xl",
                    hasEntry ? "bg-emerald-500/15 text-emerald-400" : "bg-coral/10 text-coral",
                  )}
                >
                  {hasEntry ? (
                    <CircleCheck className="h-6 w-6" />
                  ) : (
                    <BookHeart className="h-6 w-6" />
                  )}
                </span>
                <span>
                  {hasEntry ? (
                    <>
                      <span className="block text-sm font-semibold text-emerald-400">
                        {t("Day logged ✓")}
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <Flame className="h-3 w-3 text-coral" />
                        {`${t("Active streak:")} `}
                        {streak} {streak === 1 ? t("day") : t("days")}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="block text-sm font-semibold">
                        {t("Today's entry is waiting for you.")}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {t("Log how you feel and close the day with intention.")}
                      </span>
                    </>
                  )}
                </span>
              </Link>
            </DashboardCard>
            <DashboardCard>
              <CardHeading
                icon={<Bookmark className="h-4 w-4" />}
                title={t("Link to review")}
                href="/enlaces"
              />
              {linkToReview ? (
                <a
                  href={linkToReview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-3 rounded-2xl bg-muted/60 p-3 transition-colors hover:bg-muted"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    {linkToReview.action === "comprar" ? (
                      <Bookmark className="h-4 w-4" />
                    ) : (
                      <ExternalLink className="h-4 w-4" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">
                      {linkToReview.title}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {linkToReview.action === "comprar" ? `🛒 ${t("Buy")}` : `📖 ${t("Review")}`}
                    </span>
                  </span>
                </a>
              ) : (
                <Link
                  to="/enlaces"
                  className="flex min-h-20 items-center gap-3 text-sm text-muted-foreground hover:text-foreground"
                >
                  <Bookmark className="h-5 w-5" />
                  {t("Save links to come back to them anytime.")}
                </Link>
              )}
              <Link
                to="/enlaces"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary"
              >
                {`${t("Go to Links")} `}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </DashboardCard>
            <DashboardCard className="p-4">
              <CardHeading
                icon={<Flame className="h-4 w-4 text-coral" />}
                title={t("Habit tracking")}
                href="/habitos"
              />
              {activeHabits.length ? (
                <>
                  <p className="mb-2 text-xs text-muted-foreground">
                    {`${t("This week ·")} `}
                    {weeklyHabitProgress.completed}/{weeklyHabitProgress.target}
                    {` ${t("days")}`}
                  </p>
                  <div
                    className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
                    role="progressbar"
                    aria-label={t("This week's habit progress")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={weeklyHabitProgress.percent}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{
                        width: `${weeklyHabitProgress.percent}%`,
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    {activeHabits.slice(0, 2).map((habit) => {
                      const current = calculateStreak(habit.id, habitLogs ?? []).current;
                      const done = (habitLogs ?? []).some(
                        (log) => log.habitId === habit.id && log.date === today && log.completed,
                      );
                      return (
                        <Link
                          key={habit.id}
                          to="/habitos"
                          className="flex items-center gap-2 rounded-lg py-1 text-sm"
                        >
                          <span>{habit.icon}</span>
                          <span className="min-w-0 flex-1 truncate">{habit.title}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {done ? t("Done") : t("{0} days", current)}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </>
              ) : (
                <Link
                  to="/habitos"
                  className="block text-sm text-muted-foreground hover:text-foreground"
                >
                  {t("Add a habit to calmly keep track of your week.")}
                </Link>
              )}
              <Link
                to="/habitos"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary"
              >
                {`${t("View habits")} `}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </DashboardCard>
            <DashboardCard className="lg:col-span-3">
              <div className="flex items-center gap-3">
                <Sparkles className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{t("Shall we shape an idea?")}</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {t("Use the assistant to sort out your thoughts or make plans.")}
                  </p>
                </div>
                <Link
                  to="/chat"
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("Open assistant")}</span>
                  <span className="sm:hidden">{t("Open")}</span>
                </Link>
              </div>
            </DashboardCard>
          </div>
        </div>
      </main>
      <MainMenu open={menu} onClose={() => setMenu(false)} />
    </div>
  );
}
function greeting(date) {
  const hour = date.getHours();
  return hour < 12 ? t("Good morning") : hour < 19 ? t("Good afternoon") : t("Good evening");
}
function DashboardCard({ children, className }: any) {
  return (
    <motion.section
      initial={{
        opacity: 0,
        y: 12,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        type: "spring" as const,
        stiffness: 300,
        damping: 30,
      }}
      className={cn("glass glass-refract rounded-[24px] p-4", className)}
    >
      <div className="relative z-10 h-full">{children}</div>
    </motion.section>
  );
}
function CardHeading({ icon, title, href }: any) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <span className="text-primary">{icon}</span>
        {title}
      </h2>
      <Link
        to={href}
        aria-label={t("Open {0}", title)}
        className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
function NoteCover({ page }: any) {
  const coverUrl = useAttachmentUrl(page.cover);
  if (!page.cover) return null;
  if (page.cover.startsWith("linear-gradient"))
    return (
      <div
        className="h-24 rounded-2xl"
        style={{
          background: page.cover,
        }}
      />
    );
  return coverUrl ? (
    <img src={coverUrl} alt="" className="h-24 w-full rounded-2xl object-cover" />
  ) : null;
}
