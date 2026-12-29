import { t } from "@/lib/i18n";
import { GlassSegmented, GlassSheet, GlassSwitch } from "@/components/glass/Glass";
import { GlassColorPicker } from "@/components/GlassColorPicker";
import { TagPicker } from "@/components/TagPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { db, uid, type CalendarEvent } from "@/lib/db";
import { discardWithUndo } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { Bell, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
export type EventDraft = Partial<CalendarEvent> & {
  start: number;
  end: number;
};
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toTime = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const combine = (date, time) => new Date(`${date}T${time || "00:00"}`).getTime();
const REMINDERS: {
  value: number | null;
  label: string;
}[] = [
  {
    value: null,
    label: t("No reminder"),
  },
  {
    value: 0,
    label: t("At the time of the event"),
  },
  {
    value: 10,
    label: t("10 min before"),
  },
  {
    value: 30,
    label: t("30 min before"),
  },
  {
    value: 60,
    label: t("1 h before"),
  },
  {
    value: 1440,
    label: t("1 day before"),
  },
];
export function EventSheet({ draft, onClose }: { draft: EventDraft | null; onClose: () => void }) {
  const [ev, setEv] = useState<any>(null);
  const isNew = !draft?.id;
  useEffect(() => {
    if (!draft) return setEv(null);
    const now = Date.now();
    setEv({
      id: draft.id ?? uid(),
      title: draft.title ?? "",
      kind: draft.kind ?? "event",
      start: draft.start,
      end: draft.end,
      allDay: draft.allDay ?? false,
      color: draft.color ?? "#ff7058",
      repeat: draft.repeat ?? "none",
      description: draft.description ?? "",
      tagIds: draft.tagIds ?? [],
      reminderMinutes: draft.reminderMinutes ?? null,
      createdAt: draft.createdAt ?? now,
      updatedAt: now,
    });
  }, [draft]);
  const patch = (p) =>
    setEv((e) =>
      e
        ? {
            ...e,
            ...p,
          }
        : e,
    );
  const save = async () => {
    if (!ev || !ev.title.trim()) return;
    const fixed = {
      ...ev,
      title: ev.title.trim(),
      end: Math.max(ev.end, ev.start),
      updatedAt: Date.now(),
    };
    await db.events.put(fixed);
    onClose();
  };
  return (
    <GlassSheet open={!!draft} onClose={onClose} title={isNew ? t("New event") : t("Edit event")}>
      {ev && (
        <div className="flex max-h-[72vh] flex-col gap-4 overflow-y-auto pb-1">
          <input
            autoFocus={isNew}
            value={ev.title}
            onChange={(e) =>
              patch({
                title: e.target.value,
              })
            }
            placeholder={t("Title")}
            className="h-12 rounded-2xl bg-muted px-3.5 text-[16px] font-medium outline-none placeholder:text-muted-foreground"
          />
          <label className="block text-sm font-medium">
            {t("Event type")}
            <Select
              value={ev.kind ?? "event"}
              onValueChange={(value) => {
                const kind = value === "birthday" || value === "anniversary" ? value : "event";
                patch({
                  kind,
                  repeat:
                    kind === "event"
                      ? ev.kind === "birthday" || ev.kind === "anniversary"
                        ? "none"
                        : ev.repeat
                      : "yearly",
                });
              }}
            >
              <SelectTrigger className="glass mt-1.5 h-10 rounded-2xl border-0 bg-muted">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
                <SelectItem value="event">{t("Event")}</SelectItem>
                <SelectItem value="birthday">{t("🎂 Birthday")}</SelectItem>
                <SelectItem value="anniversary">{t("💞 Anniversary")}</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-medium">{t("All day")}</span>
            <GlassSwitch
              checked={ev.allDay}
              onChange={(allDay) =>
                patch({
                  allDay,
                })
              }
              label={t("All day")}
            />
          </div>
          {["start", "end"].map((k) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-12 px-1 text-sm text-muted-foreground">
                {k === "start" ? t("Start") : t("End")}
              </span>
              <input
                type="date"
                value={toDate(ev[k])}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const v = combine(e.target.value, toTime(ev[k]));
                  if (k === "start")
                    patch({
                      start: v,
                      end: v + (ev.end - ev.start),
                    });
                  else
                    patch({
                      end: v,
                    });
                }}
                className="h-10 flex-1 rounded-2xl bg-muted px-3 text-sm outline-none [color-scheme:dark]"
              />
              {!ev.allDay && (
                <input
                  type="time"
                  value={toTime(ev[k])}
                  onChange={(e) => {
                    const v = combine(toDate(ev[k]), e.target.value);
                    if (k === "start")
                      patch({
                        start: v,
                        end: v + (ev.end - ev.start),
                      });
                    else
                      patch({
                        end: v,
                      });
                  }}
                  className="h-10 w-24 rounded-2xl bg-muted px-3 text-sm outline-none [color-scheme:dark]"
                />
              )}
            </div>
          ))}
          <div className="px-1">
            <GlassColorPicker
              value={ev.color}
              onChange={(color) =>
                patch({
                  color,
                })
              }
            />
          </div>
          <div className="no-scrollbar overflow-x-auto">
            <GlassSegmented
              layoutId="ev-repeat"
              size="sm"
              value={ev.repeat}
              onChange={(repeat) =>
                patch({
                  repeat,
                })
              }
              options={[
                {
                  value: "none",
                  label: t("Does not repeat"),
                },
                {
                  value: "daily",
                  label: t("Daily"),
                },
                {
                  value: "weekdays",
                  label: t("Weekdays"),
                },
                {
                  value: "weekends",
                  label: t("Weekends"),
                },
                {
                  value: "weekly",
                  label: t("Weekly"),
                },
                {
                  value: "monthly",
                  label: t("Monthly"),
                },
                {
                  value: "yearly",
                  label: t("Yearly"),
                },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Bell className="h-3 w-3" />
              {` ${t("Reminder")}`}
            </span>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {REMINDERS.map((r) => (
                <button
                  key={String(r.value)}
                  type="button"
                  onClick={() =>
                    patch({
                      reminderMinutes: r.value,
                    })
                  }
                  className={cn(
                    "h-8 shrink-0 rounded-full px-3 text-xs font-medium",
                    ev.reminderMinutes === r.value ? "bg-accent text-coral" : "bg-muted",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={ev.description}
            onChange={(e) =>
              patch({
                description: e.target.value,
              })
            }
            placeholder={t("Description")}
            rows={2}
            className="resize-none rounded-2xl bg-muted p-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          <TagPicker
            value={ev.tagIds}
            onChange={(tagIds) =>
              patch({
                tagIds,
              })
            }
          />
          <div className="flex gap-2">
            {!isNew && (
              <button
                type="button"
                aria-label={t("Delete event")}
                onClick={async () => {
                  if (await discardWithUndo("event", ev.id)) onClose();
                }}
                className="grid h-11 w-11 place-items-center rounded-2xl bg-destructive/10 text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              disabled={!ev.title.trim()}
              onClick={() => void save()}
              className="h-11 flex-1 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-40"
            >
              {t("Save")}
            </button>
          </div>
        </div>
      )}
    </GlassSheet>
  );
}
