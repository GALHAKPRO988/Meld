import { t } from "@/lib/i18n";
import { FolderPicker } from "@/components/FolderPicker";
import { GlassButton, GlassSegmented, GlassSheet } from "@/components/glass/Glass";
import { PageHeader } from "@/components/PageHeader";
import { TagPicker } from "@/components/TagPicker";
import { useAttachmentUrl } from "@/lib/attachments";
import { db, uid } from "@/lib/db";
import { cn } from "@/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, Check, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
const ACTIONS = {
  comprar: {
    label: t("Buy"),
    emoji: "🛒",
    color: "bg-coral/15 text-coral",
  },
  hacer: {
    label: t("Do"),
    emoji: "🛠️",
    color: "bg-amber-500/15 text-amber-500",
  },
  revisar: {
    label: t("Review"),
    emoji: "📖",
    color: "bg-indigo-500/15 text-indigo-400",
  },
  comparar: {
    label: t("Compare"),
    emoji: "⚖️",
    color: "bg-violet-500/15 text-violet-400",
  },
  inspiracion: {
    label: t("Inspiration"),
    emoji: "✨",
    color: "bg-emerald-500/15 text-emerald-400",
  },
};
const TIMEFRAMES = {
  hoy: t("Today"),
  semana: t("This week"),
  mes: t("This month"),
  indefinido: t("No date"),
};
const actionOptions = Object.entries(ACTIONS).map(([value, action]) => ({
  value,
  label: `${action.emoji} ${action.label}`,
}));
const timeframeOptions = Object.entries(TIMEFRAMES).map(([value, label]) => ({
  value,
  label,
}));
function faviconForUrl(value) {
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) return "";
    const domain = parsed.hostname;
    if (!domain || (!domain.includes(".") && domain !== "localhost")) return "";
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  } catch {
    return "";
  }
}
function NuevoEnlaceSheet({ open, link, onClose }: any) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [action, setAction] = useState("revisar");
  const [timeframe, setTimeframe] = useState("indefinido");
  const [targetDate, setTargetDate] = useState<any>(null);
  const [folderId, setFolderId] = useState<any>(null);
  const [tagIds, setTagIds] = useState<any>([]);
  const [favicon, setFavicon] = useState("");
  useEffect(() => {
    if (!open) return;
    setUrl(link?.url ?? "");
    setTitle(link?.title ?? "");
    setDescription(link?.description ?? "");
    setAction(link?.action ?? "revisar");
    setTimeframe(link?.timeframe ?? "indefinido");
    setTargetDate(link?.targetDate ?? null);
    setFolderId(link?.folderId ?? null);
    setTagIds(link?.tagIds ?? []);
    setFavicon(link?.favicon ?? (link ? "" : ""));
  }, [open, link]);
  const save = async (event) => {
    event.preventDefault();
    let parsed;
    try {
      parsed = new URL(url.trim());
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes("."))
        throw new Error(t("Invalid URL"));
    } catch {
      toast.error(t("Enter a valid URL starting with https:// or http://."));
      return;
    }
    const now = Date.now();
    const savedFavicon = faviconForUrl(parsed.toString()) || favicon;
    const record = {
      id: link?.id ?? uid(),
      url: parsed.toString(),
      title: title.trim() || parsed.hostname.replace(/^www\./, ""),
      description: description.trim(),
      ...(link?.image
        ? {
            image: link.image,
          }
        : {}),
      ...(savedFavicon
        ? {
            favicon: savedFavicon,
          }
        : {}),
      action,
      timeframe,
      targetDate,
      folderId,
      tagIds,
      done: link?.done ?? false,
      createdAt: link?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      await db.links.put(record);
      toast.success(link ? t("Link updated") : t("Link saved"));
      onClose();
    } catch (error) {
      console.error("Could not save the link:", error);
      toast.error(t("Could not save the link."));
    }
  };
  return (
    <GlassSheet open={open} onClose={onClose} title={link ? t("Edit link") : t("New link")}>
      <form
        onSubmit={(event) => void save(event)}
        className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto"
      >
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          URL
          <input
            autoFocus
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={url}
            onChange={(event) => {
              const next = event.target.value;
              setUrl(next);
              setFavicon(faviconForUrl(next));
            }}
            placeholder="https://ejemplo.com"
            className="glass h-11 rounded-2xl px-3 font-mono text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {`${t("Title")} `}
          <span className="font-normal text-muted-foreground">{t("· optional")}</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("The domain is used if you leave it empty")}
            className="glass h-11 rounded-2xl px-3 text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {`${t("Description")} `}
          <span className="font-normal text-muted-foreground">{t("· optional")}</span>
          <textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("Why do you want to save it?")}
            className="resize-y rounded-2xl bg-muted p-3 text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("Action")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {actionOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setAction(option.value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium",
                  action === option.value
                    ? ACTIONS[option.value].color
                    : "bg-muted text-muted-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("Timeframe")}
          </div>
          <GlassSegmented
            value={timeframe}
            onChange={setTimeframe}
            layoutId="link-timeframe"
            size="sm"
            options={timeframeOptions}
          />
          {timeframe !== "indefinido" && (
            <input
              type="date"
              value={
                targetDate
                  ? `${new Date(targetDate).getFullYear()}-${String(new Date(targetDate).getMonth() + 1).padStart(2, "0")}-${String(new Date(targetDate).getDate()).padStart(2, "0")}`
                  : ""
              }
              onChange={(event) =>
                setTargetDate(
                  event.target.value ? new Date(`${event.target.value}T12:00:00`).getTime() : null,
                )
              }
              aria-label={t("Target date")}
              className="h-10 w-full rounded-xl bg-muted px-3 text-sm outline-none [color-scheme:dark]"
            />
          )}
        </section>
        <div className="flex flex-wrap items-center gap-2">
          <FolderPicker value={folderId} onChange={setFolderId} />
          <TagPicker value={tagIds} onChange={setTagIds} />
        </div>
        <button
          type="submit"
          className="h-12 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
        >
          {link ? t("Save changes") : t("Save link")}
        </button>
      </form>
    </GlassSheet>
  );
}
function LinkCard({ link, onEdit }: any) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = useAttachmentUrl(link.image);
  const markDone = async () => {
    try {
      await db.links.update(link.id, {
        done: !link.done,
        updatedAt: Date.now(),
      });
    } catch (error) {
      console.error("Could not update the link:", error);
      toast.error(t("Could not update the link."));
    }
  };
  const remove = async () => {
    try {
      await db.links.delete(link.id);
      toast(t("Link deleted"), {
        action: {
          label: t("Undo"),
          onClick: () => {
            db.links.put(link).catch((error) => {
              console.error("Could not restore the link:", error);
              toast.error(t("Could not restore the link."));
            });
          },
        },
      });
    } catch (error) {
      console.error("Could not delete the link:", error);
      toast.error(t("Could not delete the link."));
    }
  };
  const actionInfo = ACTIONS[link.action];
  return (
    <motion.article
      layout
      initial={{
        opacity: 0,
        y: 10,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      className="glass glass-refract rounded-[26px] p-4"
    >
      <div className="relative z-10 flex min-w-0 flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-muted">
            {imageUrl ? (
              <img src={imageUrl} alt="" className="h-full w-full object-cover" />
            ) : link.favicon && !imageFailed ? (
              <img
                src={link.favicon}
                alt=""
                onError={() => setImageFailed(true)}
                className="h-7 w-7 object-contain"
              />
            ) : (
              <Bookmark className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              title={link.url}
              className={cn(
                "line-clamp-2 font-semibold leading-snug hover:text-primary",
                link.done && "text-muted-foreground line-through",
              )}
            >
              {link.title}
              <ExternalLink className="ml-1 inline h-3 w-3 align-baseline opacity-60" />
            </a>
            <div className="mt-1 truncate text-xs text-muted-foreground">
              {new URL(link.url).hostname}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void markDone()}
            aria-label={link.done ? t("Mark as pending") : t("Mark as completed")}
            title={link.done ? t("Mark as pending") : t("Complete")}
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors",
              link.done
                ? "bg-emerald-500/15 text-emerald-400"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Check className="h-4 w-4" />
          </button>
        </div>
        {link.description && (
          <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {link.description}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", actionInfo.color)}
          >
            {actionInfo.emoji} {actionInfo.label}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
            {TIMEFRAMES[link.timeframe]}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={onEdit}
              aria-label={t("Edit link")}
              className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              aria-label={t("Delete link")}
              className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
function LinksScreen() {
  const links = useLiveQuery(() => db.links.orderBy("createdAt").reverse().toArray(), []);
  const [filter, setFilter] = useState("todos");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const list = useMemo(() => {
    const all = links ?? [];
    if (filter === "completados") return all.filter((link) => link.done);
    if (filter === "comprar" || filter === "revisar")
      return all.filter((link) => !link.done && link.action === filter);
    if (filter === "semana") {
      const end = new Date();
      end.setDate(end.getDate() + 7);
      return all.filter(
        (link) =>
          !link.done &&
          (link.timeframe === "semana" ||
            (link.targetDate !== null &&
              link.targetDate !== undefined &&
              link.targetDate >= Date.now() &&
              link.targetDate <= end.getTime())),
      );
    }
    return all.filter((link) => !link.done);
  }, [links, filter]);
  const openNew = () => {
    setEditing(null);
    setSheetOpen(true);
  };
  const openEdit = (link) => {
    setEditing(link);
    setSheetOpen(true);
  };
  return (
    <div className="pb-safe min-h-dvh pb-28">
      <PageHeader
        title={t("Links")}
        subtitle={
          links
            ? links.length === 1
              ? t("1 saved link")
              : t("{0} saved links", links.length)
            : " "
        }
        primary={{
          label: t("Add link"),
          onClick: openNew,
        }}
        actions={
          <div className="no-scrollbar max-w-[calc(100vw-100px)] overflow-x-auto lg:max-w-none">
            <GlassSegmented
              value={filter}
              onChange={setFilter}
              layoutId="links-filter"
              size="sm"
              options={[
                {
                  value: "todos",
                  label: t("All links"),
                },
                {
                  value: "semana",
                  label: t("This week"),
                },
                {
                  value: "comprar",
                  label: t("Buy"),
                },
                {
                  value: "revisar",
                  label: t("Review"),
                },
                {
                  value: "completados",
                  label: t("Completed links"),
                },
              ]}
            />
          </div>
        }
      />
      {list.length ? (
        <div className="grid grid-cols-1 gap-3 px-4 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
          <AnimatePresence mode="popLayout">
            {list.map((link) => (
              <LinkCard key={link.id} link={link} onEdit={() => openEdit(link)} />
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <motion.div
          initial={{
            opacity: 0,
            y: 8,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          className="mx-4 mt-4 flex min-h-56 flex-col items-center justify-center rounded-[28px] border border-dashed border-border px-6 text-center"
        >
          <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
            {filter === "completados" ? (
              <Check className="h-5 w-5" />
            ) : (
              <Bookmark className="h-5 w-5" />
            )}
          </span>
          <p className="font-semibold">
            {filter === "completados"
              ? t("There are no completed links yet")
              : t("Save something you want to remember")}
          </p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">
            {t("Articles, products and ideas, organized so you can come back to them anytime.")}
          </p>
          {filter === "todos" && (
            <button
              type="button"
              onClick={openNew}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              {` ${t("Add link")}`}
            </button>
          )}
        </motion.div>
      )}
      <div className="pb-safe app-col fixed inset-x-0 bottom-0 z-30 flex justify-end px-5 pb-5 lg:hidden">
        <GlassButton
          aria-label={t("Add link")}
          onClick={openNew}
          className="glass-strong bg-primary text-primary-foreground"
        >
          <Plus className="h-6 w-6" />
        </GlassButton>
      </div>
      <NuevoEnlaceSheet
        open={sheetOpen}
        link={editing}
        onClose={() => {
          setSheetOpen(false);
          setEditing(null);
        }}
      />
    </div>
  );
}
export const Route = createFileRoute("/enlaces")({
  head: () => ({ meta: [{ title: t("Links · Meld") }] }),
  component: LinksScreen,
});
