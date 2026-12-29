import { t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { GlassSheet } from "@/components/glass/Glass";
import {
  emptyTrash,
  getTrashItems,
  permanentlyDelete,
  restoreFromTrash,
  type TrashItem,
} from "@/lib/trash";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
export const Route = createFileRoute("/papelera")({
  head: () => ({ meta: [{ title: t("Trash · Meld") }] }),
  component: TrashScreen,
});
const KIND_ICONS: Record<TrashItem["kind"], string> = {
  page: "📄",
  task: "☑️",
  chat: "💬",
  habit: "🔥",
  event: "📅",
  schedule: "🗓️",
  board: "🎨",
  link: "🔖",
  template: "📋",
  folder: "📁",
  tag: "🏷️",
};
const KIND_NAMES: Record<TrashItem["kind"], string> = {
  page: t("Page"),
  task: t("Task"),
  chat: t("Chat"),
  habit: t("Habit"),
  event: t("Event"),
  schedule: t("Schedule"),
  board: t("Board"),
  link: t("Link"),
  template: t("Template"),
  folder: t("Folder"),
  tag: t("Tag"),
};
function relativeDeletionDate(timestamp: number) {
  const days = Math.floor((Date.now() - timestamp) / 864e5);
  if (days <= 0) return t("Deleted today");
  if (days === 1) return t("Deleted 1 day ago");
  if (days < 30) return t("Deleted {0} days ago", days);
  if (days < 365)
    return t(
      "Deleted {0} {1} ago",
      Math.floor(days / 30),
      Math.floor(days / 30) === 1 ? t("month") : t("months"),
    );
  const years = Math.floor(days / 365);
  return t("Deleted {0} {1} ago", years, years === 1 ? t("year") : t("years"));
}
function TrashScreen() {
  const items = useLiveQuery(getTrashItems, []) ?? [];
  const [confirm, setConfirm] = useState<any>(null);
  const isEmpty = confirm === "empty";
  const restore = async (item) => {
    try {
      await restoreFromTrash(item.kind, item.id);
      toast.success(t("Restored"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not restore the item"));
    }
  };
  return (
    <div className="pb-safe min-h-dvh pb-10">
      <PageHeader
        title={t("Trash")}
        subtitle={t(
          "{0} {1} · Kept locally until you decide to empty it",
          items.length,
          items.length === 1 ? t("item") : t("items"),
        )}
        actions={
          items.length > 0 ? (
            <button
              type="button"
              onClick={() => setConfirm("empty")}
              className="glass inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-destructive sm:h-11 sm:px-4"
              aria-label={t("Empty trash")}
              title={t("Empty trash")}
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("Empty trash")}</span>
            </button>
          ) : undefined
        }
      />
      {items.length === 0 ? (
        <motion.div
          initial={{
            opacity: 0,
            y: 10,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          className="px-5 py-20 text-center"
        >
          <div className="mb-3 text-5xl opacity-70">🗑️</div>
          <p className="font-medium text-muted-foreground">{t("The trash is empty")}</p>
        </motion.div>
      ) : (
        <ul className="flex flex-col gap-2 px-4">
          <AnimatePresence>
            {items.map((entry) => (
              <motion.li
                key={`${entry.kind}:${entry.id}`}
                layout
                initial={{
                  opacity: 0,
                  y: 8,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                }}
                className="glass rounded-2xl p-3.5"
              >
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-xl">
                      {entry.icon || KIND_ICONS[entry.kind]}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{entry.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {KIND_NAMES[entry.kind]} · {relativeDeletionDate(entry.deletedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void restore(entry)}
                      aria-label={t("Restore {0}", entry.title)}
                      title={t("Restore")}
                      className="glass grid h-9 w-9 place-items-center rounded-xl text-foreground hover:bg-muted"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirm(entry)}
                      aria-label={t("Permanently delete {0}", entry.title)}
                      title={t("Delete permanently")}
                      className="glass grid h-9 w-9 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <GlassSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={isEmpty ? t("Empty the trash?") : t("Delete permanently?")}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          {isEmpty
            ? t(
                "All pages and tasks in the trash will be permanently deleted. This action cannot be undone.",
              )
            : t(
                "“{0}” will be permanently deleted and cannot be recovered.",
                confirm && typeof confirm !== "string" ? confirm.title : "",
              )}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                if (isEmpty) {
                  await emptyTrash();
                  toast.success(t("Trash emptied"));
                } else if (confirm) {
                  await permanentlyDelete(confirm.kind, confirm.id);
                  toast.success(t("Item permanently deleted"));
                }
                setConfirm(null);
              } catch (error) {
                toast.error(
                  error instanceof Error ? error.message : t("Could not delete the item"),
                );
              }
            }}
            className="h-11 flex-1 rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground"
          >
            {isEmpty ? t("Empty trash") : t("Delete permanently")}
          </button>
        </div>
      </GlassSheet>
    </div>
  );
}
