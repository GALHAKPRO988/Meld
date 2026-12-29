import { t } from "@/lib/i18n";
import { GlassSheet, GlassSwitch } from "@/components/glass/Glass";
import { MobileMenuButton } from "@/components/PageHeader";
import { db, uid } from "@/lib/db";
import { discardWithUndo } from "@/lib/trash";
import { ask, useUi } from "@/lib/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
const weekColumns = [
  t("Time"),
  t("Monday"),
  t("Tuesday"),
  t("Wednesday"),
  t("Thursday"),
  t("Friday"),
  t("Saturday"),
  t("Sunday"),
];
function SchedulesScreen() {
  const schedules =
    useLiveQuery(() => db.schedules.orderBy("updatedAt").reverse().toArray(), []) ?? [];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);
  const [viewingId, setViewing] = useState<string | null>(null);
  // Read from the database, so that what the AI changes shows up while it is open.
  const viewing: any = schedules.find((schedule) => schedule.id === viewingId) ?? null;
  const setOpenItem = useUi((state) => state.setOpenItem);
  const viewingTitle = viewing?.title;
  useEffect(() => {
    if (!viewingId) return;
    setOpenItem({ kind: "schedule", id: viewingId, title: viewingTitle ?? "" });
    return () => setOpenItem(null);
  }, [viewingId, viewingTitle, setOpenItem]);
  const newSchedule = () => {
    const now = Date.now();
    setDraft({
      id: uid(),
      title: "",
      description: "",
      columns: weekColumns,
      rows: [
        "08:00",
        "09:00",
        "10:00",
        "11:00",
        "12:00",
        "13:00",
        "14:00",
        "15:00",
        "16:00",
        "17:00",
        "18:00",
      ].map((hour) => ({
        id: uid(),
        label: hour,
        cells: Array(7).fill(""),
      })),
      aiRead: true,
      aiWrite: false,
      createdAt: now,
      updatedAt: now,
    });
    setOpen(true);
  };
  const edit = (schedule) => {
    setDraft({
      ...schedule,
      rows: schedule.rows.map((row) => ({
        ...row,
        cells: [...row.cells],
      })),
    });
    setOpen(true);
  };
  const save = async (event) => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.title.trim()) {
      toast.error(t("Enter a title for the schedule."));
      return;
    }
    await db.schedules.put({
      ...draft,
      title: draft.title.trim(),
      updatedAt: Date.now(),
    });
    setOpen(false);
    toast.success(t("Schedule saved"));
  };
  const remove = async (schedule) => {
    const accepted = await ask({
      title: t("Delete schedule"),
      text: t("“{0}” will move to the trash.", schedule.title),
      action: t("Delete"),
      danger: true,
    });
    if (accepted !== null) await discardWithUndo("schedule", schedule.id);
  };
  return (
    <main className="pb-safe min-h-dvh px-4 pb-10 pt-5 lg:px-8 lg:pt-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MobileMenuButton />
            <div>
              <p className="text-sm text-muted-foreground">{t("Organize your routines")}</p>
              <h1 className="text-3xl font-bold tracking-tight">{t("Schedules")}</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={newSchedule}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" />
            {` ${t("New schedule")}`}
          </button>
        </header>
        {schedules.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {schedules.map((schedule) => (
              <article key={schedule.id} className="glass glass-refract rounded-[26px] p-4">
                <button
                  type="button"
                  onClick={() => setViewing(schedule.id)}
                  className="relative z-10 w-full text-left"
                >
                  <h2 className="font-semibold">{schedule.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {schedule.description || `${schedule.rows.length} franjas horarias`}
                  </p>
                  <div className="mt-3 flex gap-2 text-xs">
                    <span
                      className={schedule.aiRead ? "text-emerald-400" : "text-muted-foreground"}
                    >
                      {schedule.aiRead ? t("AI can read") : t("AI cannot read")}
                    </span>
                    <span className={schedule.aiWrite ? "text-coral" : "text-muted-foreground"}>
                      {schedule.aiWrite ? t("AI can edit") : t("AI cannot edit")}
                    </span>
                  </div>
                </button>
                <div className="relative z-10 mt-3 flex gap-1">
                  <button
                    type="button"
                    onClick={() => edit(schedule)}
                    aria-label={t("Edit {0}", schedule.title)}
                    title={t("Edit schedule")}
                    className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(schedule)}
                    aria-label={t("Delete {0}", schedule.title)}
                    title={t("Delete schedule")}
                    className="rounded-xl p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <section className="glass glass-refract grid min-h-56 place-items-center rounded-[28px] p-6 text-center">
            <div className="relative z-10">
              <span className="text-5xl">🗓️</span>
              <h2 className="mt-3 text-lg font-semibold">{t("Create your first schedule")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("Organize classes, work, routines or workouts.")}
              </p>
              <button
                type="button"
                onClick={newSchedule}
                className="mt-4 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                {t("Create schedule")}
              </button>
            </div>
          </section>
        )}
        <GlassSheet
          open={!!viewing}
          onClose={() => setViewing(null)}
          title={viewing?.title || t("Schedule")}
          className="lg:max-w-[980px]"
        >
          {viewing && (
            <div className="space-y-4">
              {viewing.description && (
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {viewing.description}
                </p>
              )}
              <div className="flex flex-wrap gap-2 text-xs">
                <span
                  className={
                    viewing.aiRead
                      ? "rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-400"
                      : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"
                  }
                >
                  {viewing.aiRead ? t("AI can read") : t("AI cannot read")}
                </span>
                <span
                  className={
                    viewing.aiWrite
                      ? "rounded-full bg-coral/10 px-2.5 py-1 text-coral"
                      : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"
                  }
                >
                  {viewing.aiWrite ? t("AI can edit") : t("AI cannot edit")}
                </span>
              </div>
              <div className="no-scrollbar max-h-[58dvh] overflow-auto rounded-2xl border border-white/10">
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr>
                      {viewing.columns.map((column) => (
                        <th
                          key={column}
                          className="border-b border-r border-white/10 bg-muted/80 px-2 py-2 text-xs last:border-r-0"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {viewing.rows.map((row) => (
                      <tr key={row.id}>
                        <th
                          scope="row"
                          className="border-b border-r border-white/10 bg-muted/30 p-2 text-left font-medium"
                        >
                          {row.label}
                        </th>
                        {viewing.columns.slice(1).map((column, index) => (
                          <td
                            key={`${row.id}:${column}`}
                            className="min-w-24 border-b border-r border-white/10 p-2 last:border-r-0"
                          >
                            {row.cells[index] || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={() => useUi.getState().setChatOpen(true)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-muted text-sm font-semibold"
              >
                <Sparkles className="h-4 w-4" />
                {t("Ask the AI")}
              </button>
              <button
                type="button"
                onClick={() => {
                  edit(viewing);
                  setViewing(null);
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
              >
                <Pencil className="h-4 w-4" />
                {t("Edit schedule")}
              </button>
            </div>
          )}
        </GlassSheet>
        <GlassSheet
          open={open}
          onClose={() => setOpen(false)}
          title={draft?.title ? t("Edit schedule") : t("New schedule")}
          className="lg:max-w-[980px]"
        >
          {draft && (
            <form
              onSubmit={(event) => void save(event)}
              className="flex max-h-[78vh] flex-col gap-4 overflow-y-auto"
            >
              <input
                autoFocus
                value={draft.title}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    title: event.target.value,
                  })
                }
                placeholder={t("Schedule title")}
                className="h-12 rounded-2xl bg-muted px-3.5 text-[16px] font-medium outline-none"
              />
              <textarea
                value={draft.description}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    description: event.target.value,
                  })
                }
                placeholder={t("Description")}
                rows={2}
                className="resize-none rounded-2xl bg-muted p-3 text-sm outline-none"
              />
              <div className="flex gap-6 px-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{t("AI can read")}</span>
                  <GlassSwitch
                    checked={draft.aiRead}
                    onChange={(aiRead) =>
                      setDraft({
                        ...draft,
                        aiRead,
                      })
                    }
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm">{t("AI can edit")}</span>
                  <GlassSwitch
                    checked={draft.aiWrite}
                    onChange={(aiWrite) =>
                      setDraft({
                        ...draft,
                        aiWrite,
                      })
                    }
                  />
                </div>
              </div>
              <div className="no-scrollbar overflow-auto rounded-2xl border border-white/10">
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr>
                      {draft.columns.map((column) => (
                        <th
                          key={column}
                          className="border-b border-r border-white/10 bg-muted/80 px-2 py-2 text-xs last:border-r-0"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {draft.rows.map((row, rowIndex) => (
                      <tr key={row.id}>
                        <td className="border-b border-r border-white/10 p-1">
                          <input
                            value={row.label}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                rows: draft.rows.map((item, index) =>
                                  index === rowIndex
                                    ? {
                                        ...item,
                                        label: event.target.value,
                                      }
                                    : item,
                                ),
                              })
                            }
                            className="h-9 w-20 rounded-xl bg-muted px-2 outline-none"
                          />
                        </td>
                        {row.cells.map((cell, cellIndex) => (
                          <td
                            key={cellIndex}
                            className="border-b border-r border-white/10 p-1 last:border-r-0"
                          >
                            <input
                              value={cell}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  rows: draft.rows.map((item, index) =>
                                    index === rowIndex
                                      ? {
                                          ...item,
                                          cells: item.cells.map((value, ci) =>
                                            ci === cellIndex ? event.target.value : value,
                                          ),
                                        }
                                      : item,
                                  ),
                                })
                              }
                              className="h-9 w-full min-w-24 rounded-xl bg-transparent px-2 outline-none focus:bg-muted"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="submit"
                className="h-11 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
              >
                {t("Save schedule")}
              </button>
            </form>
          )}
        </GlassSheet>
      </div>
    </main>
  );
}
export const Route = createFileRoute("/horarios")({
  component: SchedulesScreen,
});
