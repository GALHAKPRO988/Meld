import { locale, t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { RichEditor } from "@/components/editor/RichEditor";
import { GlassButton, GlassPill, GlassSheet } from "@/components/glass/Glass";
import {
  addDays,
  addMonths,
  dayKey,
  fromDayKey,
  monthGrid,
  monthTitle,
  startOfMonth,
  WEEKDAYS_SHORT,
} from "@/lib/calendar";
import { db } from "@/lib/db";
import {
  currentStreak,
  entryHasContent,
  isDayKey,
  longestStreak,
  moodEmoji,
  MOODS,
  saveJournal,
} from "@/lib/journal";
import { htmlToMarkdown } from "@/lib/markdown";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookHeart,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  LoaderCircle,
  Lock,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
interface JournalSearch {
  dia?: string;
}
export const Route = createFileRoute("/diario")({
  validateSearch: (s) =>
    isDayKey(s["dia"])
      ? {
          dia: s["dia"],
        }
      : {},
  head: () => ({ meta: [{ title: t("Journal · Meld") }] }),
  component: Journal,
});
const FEATURES = [
  {
    icon: BookHeart,
    title: t("One entry a day"),
    text: t("With the same editor as your pages."),
  },
  {
    icon: Flame,
    title: t("Streak and mood"),
    text: t("See how you feel and keep the habit going."),
  },
  {
    icon: Lock,
    title: t("Truly private"),
    text: t("It stays on your device. The AI only sees it if you allow it."),
  },
];
function Journal() {
  const enabled = useSettings((s) => s.journalEnabled);
  const setEnabled = useSettings((s) => s.setJournalEnabled);
  if (enabled) return <JournalHome />;
  return (
    <div className="min-h-dvh pb-10">
      <PageHeader title={t("Journal")} />
      <div className="px-4">
        <motion.div
          initial={{
            opacity: 0,
            scale: 0.94,
            filter: "blur(8px)",
          }}
          animate={{
            opacity: 1,
            scale: 1,
            filter: "blur(0px)",
          }}
          transition={{
            type: "spring" as const,
            stiffness: 260,
            damping: 26,
          }}
          className="glass glass-refract overflow-hidden rounded-[32px] p-6"
        >
          <div className="relative z-10">
            <div className="relative mb-5 grid h-16 w-16 place-items-center">
              <div className="absolute inset-0 rounded-full bg-coral/30 blur-xl" />
              <Sparkles className="relative h-8 w-8 text-coral" strokeWidth={1.6} />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">{t("Your space to think")}</h2>
            <p className="mt-2 text-[15px] text-muted-foreground">
              {t(
                "The journal is optional. Write about how your day went, what you learned or what is on your mind.",
              )}
            </p>
            <ul className="mt-6 flex flex-col gap-4">
              {FEATURES.map((f, i) => (
                <motion.li
                  key={f.title}
                  initial={{
                    opacity: 0,
                    x: -10,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                  }}
                  transition={{
                    delay: 0.15 + i * 0.07,
                  }}
                  className="flex gap-3"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-muted">
                    <f.icon className="h-5 w-5" strokeWidth={1.7} />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold">{f.title}</span>
                    <span className="block text-sm text-muted-foreground">{f.text}</span>
                  </span>
                </motion.li>
              ))}
            </ul>
            <motion.button
              whileTap={{
                scale: 0.96,
              }}
              onClick={() => setEnabled(true)}
              className="mt-7 h-12 w-full rounded-2xl bg-primary text-[15px] font-semibold text-primary-foreground"
            >
              {t("Enable journal")}
            </motion.button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {t("You can turn it off in Settings at any time.")}
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
const longDate = (key: string) => {
  const s = fromDayKey(key).toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
function JournalHome() {
  const { dia } = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = dayKey(new Date());
  const day = dia && dia <= today ? dia : today;
  const locked = useSettings((s) => s.lockPastJournalEntries) && day < today;
  const [calOpen, setCalOpen] = useState(false);
  const entries = useLiveQuery(() => db.journal.toArray(), []);
  const moods = useMemo(() => new Map((entries ?? []).map((e) => [e.id, e.mood])), [entries]);
  const keys = useMemo(() => (entries ?? []).map((e) => e.id), [entries]);
  const streak = currentStreak(keys);
  const best = longestStreak(keys);
  const thisMonth = keys.filter((k) => k.startsWith(today.slice(0, 7))).length;
  const mood = moods.get(day) ?? null;
  const go = (key) =>
    void navigate({
      search:
        key === today
          ? {}
          : {
              dia: key,
            },
      replace: true,
    });
  const shift = (n) => go(dayKey(addDays(fromDayKey(day), n)));
  return (
    <div className="pb-safe min-h-dvh pb-24">
      <PageHeader
        title={t("Journal")}
        subtitle={
          <span className="inline-flex items-center gap-1">
            <Flame className={cn("h-3.5 w-3.5", streak > 0 && "text-coral")} />
            {streak === 0
              ? t("Start your streak today")
              : t("{0} {1} streak", streak, streak === 1 ? t("day") : t("days"))}
          </span>
        }
        actions={
          <GlassButton
            size="md"
            aria-label={t("Journal calendar")}
            onClick={() => setCalOpen(true)}
          >
            <CalendarDays className="h-5 w-5" />
          </GlassButton>
        }
      />
      <div className="px-4">
        <div className="mb-3 grid grid-cols-3 gap-2">
          {[
            {
              icon: Flame,
              label: t("Streak"),
              value: streak,
            },
            {
              icon: Flame,
              label: t("Best streak"),
              value: best,
            },
            {
              icon: BookHeart,
              label: t("This month"),
              value: thisMonth,
            },
          ].map((s) => (
            <div key={s.label} className="glass rounded-2xl px-3 py-2.5">
              <div className="relative z-10">
                <s.icon className="mb-1 h-4 w-4 text-coral" />
                <div className="text-xl font-bold leading-none">{s.value}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">{s.label}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between px-4 pb-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-coral/25 bg-coral/10 px-3 py-1 backdrop-blur-md">
            <Flame className="h-4 w-4 animate-pulse text-coral" />
            <span className="text-xs font-semibold text-coral">
              {streak > 0
                ? t("{0} {1} streak", streak, streak === 1 ? t("day") : t("days"))
                : t("Start your streak today")}
            </span>
            {best > 0 && (
              <span className="border-l border-coral/20 pl-2 text-[11px] text-coral/80">
                {`${t("Record:")} `}
                {best}
              </span>
            )}
          </div>
          {entryHasContent({
            markdown: htmlToMarkdown(entries?.find((e) => e.id === today)?.html ?? ""),
            mood: moods.get(today) ?? null,
          }) && (
            <span className="text-xs font-medium text-emerald-400">
              {t("✓ Today's entry completed")}
            </span>
          )}
        </div>
        <div className="glass mb-3 flex items-center gap-1 rounded-3xl p-1.5">
          <button
            type="button"
            aria-label={t("Previous day")}
            onClick={() => shift(-1)}
            className="relative z-10 grid h-9 w-9 place-items-center rounded-full hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={day}
              initial={{
                opacity: 0,
                y: 6,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              exit={{
                opacity: 0,
                y: -6,
              }}
              className="relative z-10 flex-1 text-center"
            >
              <div className="text-[15px] font-semibold">
                {day === today ? t("Today") : longDate(day)}
              </div>
              {day === today && (
                <div className="text-xs text-muted-foreground">{longDate(day)}</div>
              )}
            </motion.div>
          </AnimatePresence>
          <button
            type="button"
            aria-label={t("Next day")}
            disabled={day >= today}
            onClick={() => shift(1)}
            className="relative z-10 grid h-9 w-9 place-items-center rounded-full hover:bg-muted disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        {day !== today && (
          <div className="mb-3 flex justify-center">
            <GlassPill onClick={() => go(today)}>{t("Back to today")}</GlassPill>
          </div>
        )}
        <div className="mb-4">
          <p className="mb-2 px-1 text-sm text-muted-foreground">{t("How are you feeling?")}</p>
          <div className="flex justify-between gap-1.5">
            {MOODS.map((m) => (
              <motion.button
                key={m.id}
                type="button"
                whileTap={{
                  scale: 0.85,
                }}
                aria-label={m.label}
                aria-pressed={mood === m.id}
                disabled={locked}
                onClick={() =>
                  void saveJournal(day, {
                    mood: mood === m.id ? null : m.id,
                  }).catch((error) =>
                    toast.error(
                      error instanceof Error ? error.message : t("Could not save the entry."),
                    ),
                  )
                }
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  mood === m.id ? "glass glass-strong" : "bg-muted/60",
                )}
              >
                <motion.span
                  animate={{
                    scale: mood === m.id ? 1.18 : 1,
                  }}
                  className="relative z-10 text-2xl"
                >
                  {m.emoji}
                </motion.span>
                <span
                  className={cn(
                    "relative z-10 text-[11px]",
                    mood === m.id ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {m.label}
                </span>
              </motion.button>
            ))}
          </div>
        </div>
        {locked && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-2xl bg-muted px-3 py-2.5 text-sm text-muted-foreground"
          >
            <Lock className="h-4 w-4 shrink-0" />
            <span>{t("This entry is protected. You can allow changes in Settings.")}</span>
          </div>
        )}
        <JournalEditor key={`${day}-${locked}`} day={day} locked={locked} />
      </div>
      <JournalCalendar
        open={calOpen}
        onClose={() => setCalOpen(false)}
        selected={day}
        today={today}
        moods={moods}
        onPick={(k) => {
          go(k);
          setCalOpen(false);
        }}
      />
    </div>
  );
}
function JournalEditor({ day, locked }: { day: string; locked: boolean }) {
  const entry = useLiveQuery(() => db.journal.get(day), [day], null);
  if (entry === null)
    return (
      <div className="grid h-40 place-items-center">
        <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  return <JournalEditorInner day={day} initialHtml={entry?.html ?? ""} locked={locked} />;
}
function JournalEditorInner({
  day,
  initialHtml,
  locked,
}: {
  day: string;
  initialHtml: string;
  locked: boolean;
}) {
  const [state, setState] = useState("saved");
  const [words, setWords] = useState(0);
  const last = useRef(initialHtml);
  const pending = useRef<any>(null);
  const timer = useRef<any>(null);
  const flush = useCallback(async () => {
    const html = pending.current;
    pending.current = null;
    if (html === null) return;
    try {
      await saveJournal(day, {
        html,
        markdown: htmlToMarkdown(html),
      });
      setState("saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not save the entry."));
    }
  }, [day]);
  useEffect(() => () => void flush(), [flush]);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between px-1 text-xs text-muted-foreground">
        <span>{words === 1 ? t("1 word") : t("{0} words", words)}</span>
        <span className="inline-flex items-center gap-1">
          {state === "saving" ? (
            <LoaderCircle className="h-3 w-3 animate-spin" />
          ) : (
            <Check className="h-3 w-3" />
          )}
          {state === "saving" ? t("Saving") : t("Saved")}
        </span>
      </div>
      {/* @ts-expect-error types lost in the 1.5.0 recovery */}
      <RichEditor
        html={initialHtml}
        readOnly={locked}
        placeholder={t("How was your day? Write anything you want…")}
        onChange={({ html, words: w }) => {
          if (locked) return;
          setWords(w);
          if (html === last.current) return;
          last.current = html;
          pending.current = html;
          setState("saving");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), 500);
        }}
      />
    </div>
  );
}
function JournalCalendar({
  open,
  onClose,
  selected,
  today,
  moods,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  selected: string;
  today: string;
  moods: Map<string, string | null>;
  onPick: (key: string) => void;
}) {
  const [cursor, setCursor] = useState(() => startOfMonth(fromDayKey(selected)));
  useEffect(() => {
    if (open) setCursor(startOfMonth(fromDayKey(selected)));
  }, [open, selected]);
  const grid = monthGrid(cursor);
  const month = cursor.getMonth();
  const written = grid.filter((d) => d.getMonth() === month && moods.has(dayKey(d))).length;
  return (
    <GlassSheet open={open} onClose={onClose} title={monthTitle(cursor)}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {written === 1 ? t("1 entry") : t("{0} entries", written)}
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={t("Previous month")}
            onClick={() => setCursor((c) => addMonths(c, -1))}
            className="grid h-9 w-9 place-items-center rounded-full bg-muted"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={t("Next month")}
            disabled={dayKey(addMonths(cursor, 1)) > today}
            onClick={() => setCursor((c) => addMonths(c, 1))}
            className="grid h-9 w-9 place-items-center rounded-full bg-muted disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS_SHORT.map((w, index) => (
          <div key={index} className="py-1">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {grid.map((d) => {
          const k = dayKey(d);
          const has = moods.has(k);
          const emoji = moodEmoji(moods.get(k));
          const future = k > today;
          return (
            <button
              key={k}
              type="button"
              disabled={future}
              onClick={() => onPick(k)}
              aria-label={longDate(k)}
              className={cn(
                "relative flex aspect-square flex-col items-center justify-center rounded-2xl text-sm",
                d.getMonth() !== month && "opacity-30",
                future && "opacity-20",
                k === selected
                  ? "bg-primary text-primary-foreground"
                  : has
                    ? "bg-accent"
                    : "hover:bg-muted",
                k === today && k !== selected && "ring-1 ring-coral",
              )}
            >
              {emoji ? (
                <span className="text-lg leading-none">{emoji}</span>
              ) : (
                <span>{d.getDate()}</span>
              )}
              {has && !emoji && (
                <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-coral" />
              )}
            </button>
          );
        })}
      </div>
    </GlassSheet>
  );
}
