import { locale, t } from "@/lib/i18n";
import { GlassButton } from "@/components/glass/Glass";
import { Composer } from "@/components/home/Composer";
import { MainMenu } from "@/components/MainMenu";
import {
  addDays,
  dayKey,
  expandEvents,
  fmtTime,
  startOfWeek,
  WEEKDAYS_SHORT,
} from "@/lib/calendar";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, CalendarDays, Settings } from "lucide-react";
import { useMemo, useState } from "react";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: t("Meld · Your personal space") }] }),
  component: Home,
});
function Home() {
  const [menu, setMenu] = useState(false);
  const [selectedPreviewDay, setSelectedPreviewDay] = useState(() => dayKey(new Date()));
  const navigate = useNavigate();
  const events = useLiveQuery(() => db.events.toArray(), []);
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
        .sort((a, b) => a.start - b.start)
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
