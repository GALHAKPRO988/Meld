import { t } from "@/lib/i18n";
import { FolderPicker } from "@/components/FolderPicker";
import { GlassSegmented, GlassSheet } from "@/components/glass/Glass";
import { TagPicker } from "@/components/TagPicker";
import { db, ensureTag, newTask, uid, type Task } from "@/lib/db";
import { parseQuickTask } from "@/lib/nlp";
import { PRIORITY_LABELS } from "@/lib/tasks";
import { moveToTrash, restoreFromTrash } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { CalendarClock, Flag, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { TaskCheckbox } from "./TaskCheckbox";
import { PRIO_COLOR } from "./TaskRow";
export function QuickAddSheet({
  open,
  onClose,
  defaultToday,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  defaultToday?: boolean;
  onCreated?: (task: Task) => void;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dateChoice, setDateChoice] = useState(defaultToday ? "today" : "auto");
  const [customDue, setCustomDue] = useState("");
  const [hasTime, setHasTime] = useState(false);
  const [priority, setPriority] = useState(4);
  const [priorityChosen, setPriorityChosen] = useState(false);
  const [folderId, setFolderId] = useState<any>(null);
  const [tagIds, setTagIds] = useState<any>([]);
  const notesRef = useRef<any>(null);
  const parsed = useMemo(() => parseQuickTask(title), [title]);
  useEffect(() => {
    if (!open) {
      setTitle("");
      setNotes("");
      if (notesRef.current) notesRef.current.style.height = "";
      setDateChoice(defaultToday ? "today" : "auto");
      setCustomDue("");
      setHasTime(false);
      setPriority(4);
      setPriorityChosen(false);
      setFolderId(null);
      setTagIds([]);
    }
  }, [open, defaultToday]);
  const submit = async () => {
    if (!parsed.title) return;
    try {
      const parsedTagIds = await Promise.all(parsed.tags.map(async (t) => (await ensureTag(t)).id));
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      let due = dateChoice === "auto" ? parsed.due : null;
      if (dateChoice === "today") due = today.getTime();
      else if (dateChoice === "tomorrow") {
        today.setDate(today.getDate() + 1);
        due = today.getTime();
      } else if (dateChoice === "weekend") {
        today.setDate(today.getDate() + ((6 - today.getDay() + 7) % 7));
        due = today.getTime();
      } else if (dateChoice === "custom" && customDue) due = new Date(customDue).getTime();
      const task = newTask({
        title: parsed.title,
        notes: notes.trim(),
        due,
        hasTime: dateChoice === "custom" ? hasTime : parsed.hasTime,
        tagIds: [...new Set([...tagIds, ...parsedTagIds])],
        folderId,
        // @ts-expect-error types lost in the 1.5.0 recovery
        priority: priorityChosen ? priority : (parsed.priority ?? priority),
      });
      await db.tasks.add(task);
      onCreated?.(task);
      onClose();
    } catch (error) {
      console.error("Could not create the task:", error);
      toast.error(t("Could not create the task."));
    }
  };
  return (
    <GlassSheet open={open} onClose={onClose} title={t("New task")}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto"
      >
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("Task title")}
          className="glass h-12 rounded-2xl px-3.5 text-[15px] outline-none placeholder:text-muted-foreground"
        />
        <textarea
          ref={notesRef}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            event.currentTarget.style.height = "auto";
            event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={t("Notes or description…")}
          rows={3}
          className="no-scrollbar min-h-20 resize-none rounded-2xl bg-muted p-3 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" />
            {` ${t("Date and time")}`}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["auto", "none", "today", "tomorrow", "weekend", "custom"].map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setDateChoice(choice)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium",
                  dateChoice === choice
                    ? "bg-coral/15 text-coral"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {choice === "auto"
                  ? t("Automatic")
                  : choice === "none"
                    ? t("No date")
                    : choice === "today"
                      ? t("Today")
                      : choice === "tomorrow"
                        ? t("Tomorrow")
                        : choice === "weekend"
                          ? t("Weekends")
                          : t("Custom")}
              </button>
            ))}
          </div>
          {dateChoice === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type={hasTime ? "datetime-local" : "date"}
                value={customDue}
                onChange={(event) => setCustomDue(event.target.value)}
                className="h-10 min-w-0 flex-1 rounded-xl bg-muted px-3 text-sm outline-none [color-scheme:dark]"
              />
              <button
                type="button"
                onClick={() => {
                  if (hasTime) {
                    setHasTime(false);
                    if (customDue.length > 10) setCustomDue(customDue.slice(0, 10));
                  } else {
                    setHasTime(true);
                    if (customDue.length === 10) setCustomDue(`${customDue}T09:00`);
                  }
                }}
                className={cn(
                  "rounded-xl px-3 py-2 text-xs",
                  hasTime ? "bg-coral/15 text-coral" : "bg-muted",
                )}
              >
                {hasTime ? t("With time") : t("Add time")}
              </button>
            </div>
          )}
        </section>
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("Priority")}
          </div>
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((value) => (
              <motion.button
                key={value}
                type="button"
                whileTap={{
                  scale: 0.92,
                }}
                onClick={() => {
                  setPriority(value);
                  setPriorityChosen(true);
                }}
                aria-label={t("Priority {0}", PRIORITY_LABELS[value])}
                className={cn(
                  "flex h-9 flex-1 items-center justify-center gap-1 rounded-xl text-xs font-medium",
                  priority === value ? "bg-accent" : "bg-muted",
                )}
                style={{
                  color: PRIO_COLOR[value],
                }}
              >
                <Flag className="h-3.5 w-3.5" fill={priority === value ? "currentColor" : "none"} />
                P{value}
              </motion.button>
            ))}
          </div>
        </section>
        <div className="flex flex-wrap items-center gap-1.5">
          <FolderPicker value={folderId} onChange={setFolderId} />
          <TagPicker value={tagIds} onChange={setTagIds} />
        </div>
        <button
          type="submit"
          disabled={!parsed.title}
          className="h-12 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-40"
        >
          {t("Create task")}
        </button>
      </form>
    </GlassSheet>
  );
}
const toLocalInput = (ms: number | null, withTime: boolean) => {
  if (!ms) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date}T${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
};
export function TaskEditSheet({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const [draft, setDraft] = useState(task);
  const [sub, setSub] = useState("");
  useEffect(() => setDraft(task), [task]);
  const update = (patch) => {
    if (!draft) return;
    const next = {
      ...draft,
      ...patch,
      updatedAt: Date.now(),
    };
    setDraft(next);
    db.tasks.put(next);
  };
  return (
    <GlassSheet open={!!task} onClose={onClose}>
      {draft && (
        <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto">
          <div className="flex items-start gap-3">
            <div className="pt-1.5">
              <TaskCheckbox
                checked={draft.status === "done"}
                color={PRIO_COLOR[draft.priority]}
                label={t("Task done")}
                onToggle={() =>
                  update({
                    status: draft.status === "done" ? "todo" : "done",
                    completedAt: draft.status === "done" ? null : Date.now(),
                  })
                }
              />
            </div>
            <textarea
              value={draft.title}
              rows={1}
              onChange={(e) =>
                update({
                  title: e.target.value,
                })
              }
              className="min-h-10 flex-1 resize-none bg-transparent text-xl font-semibold outline-none"
            />
          </div>
          <textarea
            value={draft.notes}
            onChange={(e) =>
              update({
                notes: e.target.value,
              })
            }
            placeholder={t("Notes (Markdown)…")}
            rows={3}
            className="resize-none rounded-2xl bg-muted p-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("Due date")}
            </span>
            <div className="flex items-center gap-2">
              <input
                type={draft.hasTime ? "datetime-local" : "date"}
                value={toLocalInput(draft.due, draft.hasTime)}
                onChange={(e) =>
                  update({
                    due: e.target.value ? new Date(e.target.value).getTime() : null,
                  })
                }
                className="h-10 flex-1 rounded-2xl bg-muted px-3 text-sm outline-none [color-scheme:dark]"
              />
              <button
                type="button"
                onClick={() =>
                  update({
                    hasTime: !draft.hasTime,
                  })
                }
                className={cn(
                  "h-10 rounded-2xl px-3 text-xs font-medium",
                  draft.hasTime ? "bg-accent text-coral" : "bg-muted",
                )}
              >
                {t("Time")}
              </button>
              {draft.due && (
                <button
                  type="button"
                  aria-label={t("Remove date")}
                  onClick={() =>
                    update({
                      due: null,
                    })
                  }
                  className="grid h-10 w-10 place-items-center rounded-2xl bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("Priority")}
            </span>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((p) => (
                <motion.button
                  key={p}
                  type="button"
                  whileTap={{
                    scale: 0.92,
                  }}
                  onClick={() =>
                    update({
                      priority: p,
                    })
                  }
                  className={cn(
                    "flex h-10 flex-1 items-center justify-center gap-1 rounded-2xl text-xs font-medium",
                    draft.priority === p ? "bg-accent" : "bg-muted",
                  )}
                  style={{
                    color: PRIO_COLOR[p],
                  }}
                >
                  <Flag
                    className="h-3.5 w-3.5"
                    fill={draft.priority === p ? "currentColor" : "none"}
                  />{" "}
                  P{p}
                </motion.button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("Repeat")}
            </span>
            <div className="no-scrollbar overflow-x-auto">
              <GlassSegmented
                layoutId="repeat"
                size="sm"
                value={draft.repeat}
                onChange={(repeat) =>
                  update({
                    repeat,
                  })
                }
                options={[
                  {
                    value: "none",
                    label: t("Never"),
                  },
                  {
                    value: "daily",
                    label: t("Every day"),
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
                    value: "custom",
                    label: t("Every…"),
                  },
                ]}
              />
            </div>
            {draft.repeat === "custom" && (
              <label className="flex items-center gap-2 text-sm">
                {t("Every")}
                <input
                  type="number"
                  min={1}
                  value={draft.repeatEveryDays ?? 2}
                  onChange={(e) =>
                    update({
                      repeatEveryDays: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="h-9 w-16 rounded-xl bg-muted px-2 text-center outline-none"
                />
                {t("days")}
              </label>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("Subtasks")}
            </span>
            {draft.subtasks.map((s) => (
              <div key={s.id} className="flex items-center gap-2.5">
                <TaskCheckbox
                  checked={s.done}
                  color="var(--sage)"
                  label={s.title}
                  onToggle={() =>
                    update({
                      subtasks: draft.subtasks.map((x) =>
                        x.id === s.id
                          ? {
                              ...x,
                              done: !x.done,
                            }
                          : x,
                      ),
                    })
                  }
                />
                <span
                  className={cn("flex-1 text-sm", s.done && "text-muted-foreground line-through")}
                >
                  {s.title}
                </span>
                <button
                  type="button"
                  aria-label={t("Remove subtask")}
                  onClick={() =>
                    update({
                      subtasks: draft.subtasks.filter((x) => x.id !== s.id),
                    })
                  }
                  className="text-muted-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sub.trim()) return;
                update({
                  subtasks: [
                    ...draft.subtasks,
                    {
                      id: uid(),
                      title: sub.trim(),
                      done: false,
                    },
                  ],
                });
                setSub("");
              }}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4 text-muted-foreground" />
              <input
                value={sub}
                onChange={(e) => setSub(e.target.value)}
                placeholder={t("Add subtask")}
                className="h-9 flex-1 bg-transparent text-sm outline-none"
              />
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <FolderPicker
              value={draft.folderId}
              onChange={(folderId) =>
                update({
                  folderId,
                })
              }
            />
            <TagPicker
              value={draft.tagIds}
              onChange={(tagIds) =>
                update({
                  tagIds,
                })
              }
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await moveToTrash("task", draft.id);
              toast.success(t("Task moved to trash"), {
                action: {
                  label: t("Undo"),
                  onClick: () => void restoreFromTrash("task", draft.id),
                },
              });
              onClose();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-destructive/10 text-sm font-medium text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            {` ${t("Delete task")}`}
          </button>
        </div>
      )}
    </GlassSheet>
  );
}
