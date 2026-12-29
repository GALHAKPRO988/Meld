import { locale, t } from "@/lib/i18n";
import { RichEditor } from "@/components/editor/RichEditor";
import { FolderPicker } from "@/components/FolderPicker";
import { GlassButton, GlassSheet } from "@/components/glass/Glass";
import { IconPicker } from "@/components/IconPicker";
import { PageReminderSheet } from "@/components/PageReminderSheet";
import { TagPicker } from "@/components/TagPicker";
import { saveAttachment, useAttachmentUrl } from "@/lib/attachments";
import { db, type Page } from "@/lib/db";
import { countWords, htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import { saveTemplate } from "@/lib/templates";
import { moveToTrash, restoreFromTrash } from "@/lib/trash";
import { useUi } from "@/lib/ui";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  BookmarkPlus,
  Check,
  CodeXml,
  Copy,
  Eye,
  Image,
  ImagePlus,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
export const Route = createFileRoute("/paginas/$pageId")({
  head: () => ({ meta: [{ title: t("Page · Meld") }] }),
  component: PageScreen,
});
function PageScreen() {
  const { pageId } = Route.useParams();
  const page = useLiveQuery(() => db.pages.get(pageId), [pageId], null);
  if (page === null)
    return (
      <div className="grid min-h-dvh place-items-center">
        <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!page)
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="mb-4 text-muted-foreground">{t("This page does not exist.")}</p>
          <Link
            to="/paginas"
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            {t("View pages")}
          </Link>
        </div>
      </div>
    );
  if (page.deletedAt)
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="mb-4 text-muted-foreground">{t("This page is in the trash.")}</p>
          <Link
            to="/papelera"
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            {t("Open trash")}
          </Link>
        </div>
      </div>
    );
  return <PageEditorView key={page.id} initial={page} />;
}
function PageCoverImage({ src, className }: { src: string; className: string }) {
  const url = useAttachmentUrl(src);
  if (!url) return <div className={`${className} animate-pulse bg-muted/40`} />;
  return <img src={url} alt="" className={className} />;
}
function PageEditorView({ initial }: { initial: Page }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(initial.title);
  const [icon, setIcon] = useState(initial.icon);
  const [cover, setCover] = useState(initial.cover ?? null);
  const [tagIds, setTagIds] = useState(initial.tagIds);
  const [folderId, setFolderId] = useState(initial.folderId);
  const [reminderAt, setReminderAt] = useState(initial.reminderAt ?? null);
  const [reminderMessage, setReminderMessage] = useState(initial.reminderMessage ?? "");
  const [html, setHtml] = useState(initial.html);
  const [mode, setMode] = useState("visual");
  const [source, setSource] = useState(initial.markdown);
  const [editorKey, setEditorKey] = useState(0);
  const [words, setWords] = useState(0);
  const [saveState, setSaveState] = useState("saved");
  const [copied, setCopied] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateTitle, setTemplateTitle] = useState(initial.title || t("New template"));
  const [templateDescription, setTemplateDescription] = useState("");
  const timer = useRef<any>(null);
  const titleRef = useRef<any>(null);
  const fileInputRef = useRef<any>(null);
  const pending = useRef({});
  const saving = useRef(false);
  const flush = useCallback(async () => {
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) return;
    saving.current = true;
    try {
      await db.pages.update(initial.id, {
        ...patch,
        updatedAt: Date.now(),
      });
    } finally {
      saving.current = false;
    }
    setSaveState("saved");
  }, [initial.id]);
  const schedule = useCallback(
    (patch) => {
      pending.current = {
        ...pending.current,
        ...patch,
      };
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    },
    [flush],
  );
  useEffect(() => () => void flush(), [flush]);
  const setOpenItem = useUi((state) => state.setOpenItem);
  useEffect(() => {
    setOpenItem({ kind: "page", id: initial.id, title });
    return () => setOpenItem(null);
  }, [initial.id, title, setOpenItem]);
  // The AI or another device changed the page while it is open. What is being typed wins.
  const shownHtml = useRef(html);
  shownHtml.current = html;
  useEffect(() => {
    if (saving.current || Object.keys(pending.current).length) return;
    setTitle(initial.title);
    setIcon(initial.icon);
    if (initial.html === shownHtml.current) return;
    setHtml(initial.html);
    setSource(initial.markdown);
    setEditorKey((key) => key + 1);
  }, [initial.title, initial.icon, initial.html, initial.markdown]);
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);
  useEffect(() => {
    if (!initial.title && !initial.html) titleRef.current?.focus();
  }, [initial.title, initial.html]);
  const switchMode = () => {
    if (mode === "visual") {
      setSource(htmlToMarkdown(html));
      setMode("source");
    } else {
      const next = markdownToHtml(source);
      setHtml(next);
      schedule({
        html: next,
        markdown: htmlToMarkdown(next),
      });
      setEditorKey((k) => k + 1);
      setMode("visual");
    }
  };
  const handleCopyMarkdown = async () => {
    try {
      const textToCopy = mode === "source" ? source : htmlToMarkdown(html);
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success(t("Copied to clipboard as Markdown"));
      setTimeout(() => setCopied(false), 2e3);
    } catch {
      toast.error(t("Could not copy the text"));
    }
  };
  return (
    <div className="pb-safe min-h-dvh">
      <header className="pt-safe sticky top-0 z-30 px-[17px]">
        <div className="flex items-center justify-between gap-2 pt-[10px]">
          <Link to="/paginas" aria-label={t("Back to pages")}>
            <GlassButton size="md" tabIndex={-1}>
              <ArrowLeft className="h-5 w-5" />
            </GlassButton>
          </Link>
          <div className="flex items-center gap-2">
            <AnimatePresence mode="wait">
              <motion.span
                key={saveState}
                initial={{
                  opacity: 0,
                  y: 4,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                exit={{
                  opacity: 0,
                  y: -4,
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
              >
                {saveState === "saving" ? (
                  <LoaderCircle className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                {saveState === "saving" ? t("Saving") : t("Saved")}
              </motion.span>
            </AnimatePresence>
            <GlassButton
              size="md"
              aria-label={mode === "visual" ? t("View Markdown") : t("View visual mode")}
              onClick={switchMode}
            >
              {mode === "visual" ? <CodeXml className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </GlassButton>
            <GlassButton
              size="md"
              onClick={handleCopyMarkdown}
              aria-label={t("Copy as Markdown")}
              title={t("Copy as Markdown")}
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 text-muted-foreground hover:text-foreground" />
              )}
            </GlassButton>
            <GlassButton
              size="md"
              onClick={() => {
                setTemplateTitle(title || t("New template"));
                setSaveTemplateOpen(true);
              }}
              aria-label={t("Save this page as a template")}
              title={t("Save as template")}
            >
              <BookmarkPlus className="h-4 w-4" />
            </GlassButton>
            <GlassButton
              size="md"
              aria-label={t("Delete page")}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-[18px] w-[18px]" />
            </GlassButton>
          </div>
        </div>
      </header>
      <motion.article
        initial={{
          opacity: 0,
          y: 12,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        className="px-5 pt-6"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const { id } = await saveAttachment(file, file.name);
              const nextCover = `attachment:${id}`;
              setCover(nextCover);
              schedule({
                cover: nextCover,
              });
            } catch {
              toast.error(t("Could not load the image"));
            } finally {
              e.target.value = "";
            }
          }}
        />
        {cover ? (
          <div className="group relative mb-5 h-44 w-full overflow-hidden rounded-3xl border border-white/10 sm:h-56">
            {cover.startsWith("linear-gradient") ? (
              <div
                className="h-full w-full"
                style={{
                  background: cover,
                }}
              />
            ) : (
              <PageCoverImage src={cover} className="h-full w-full object-cover" />
            )}
            <div className="absolute right-3 top-3 flex items-center gap-1.5 opacity-90 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="glass inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs text-foreground shadow-md backdrop-blur-md"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {t("Change")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCover(null);
                  schedule({
                    cover: null,
                  });
                }}
                className="glass inline-flex items-center rounded-xl p-1 text-xs text-destructive hover:bg-destructive/10"
                title={t("Remove cover")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
        <motion.button
          type="button"
          whileTap={{
            scale: 0.9,
            rotate: -6,
          }}
          onClick={() => setEmojiOpen(true)}
          className="mb-2 text-5xl"
          aria-label={t("Change icon")}
        >
          {icon}
        </motion.button>
        {!cover && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mb-3 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          >
            <Image className="h-3.5 w-3.5" />
            {t("Add cover")}
          </button>
        )}
        <textarea
          ref={titleRef}
          rows={1}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            schedule({
              title: e.target.value,
            });
          }}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder={t("Untitled")}
          className="w-full resize-none overflow-hidden bg-transparent text-[32px] font-bold leading-tight tracking-tight outline-none placeholder:text-muted-foreground/50"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <FolderPicker
            value={folderId}
            onChange={(id) => {
              setFolderId(id);
              schedule({
                folderId: id,
              });
            }}
          />
          <TagPicker
            value={tagIds}
            onChange={(ids) => {
              setTagIds(ids);
              schedule({
                tagIds: ids,
              });
            }}
          />
          {reminderAt !== null && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary"
              title={t("Reminder: {0}", new Date(reminderAt).toLocaleString(locale))}
            >
              <Bell className="h-3.5 w-3.5" />
              {new Date(reminderAt).toLocaleString(locale, {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>
        <div className="mb-4 mt-2 text-xs text-muted-foreground">
          {((count) => (count === 1 ? t("1 word") : t("{0} words", count)))(
            mode === "visual" ? words : countWords(source),
          )}
        </div>
        {mode === "visual" ? (
          <RichEditor
            key={editorKey}
            currentPageId={initial.id}
            onReminder={() => setReminderOpen(true)}
            html={html}
            onChange={({ html: next, words: w }) => {
              setWords(w);
              if (next === html) return;
              setHtml(next);
              schedule({
                html: next,
                markdown: htmlToMarkdown(next),
              });
            }}
          />
        ) : (
          <textarea
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              const next = markdownToHtml(e.target.value);
              schedule({
                html: next,
                markdown: e.target.value,
              });
            }}
            spellCheck={false}
            className="min-h-[60vh] w-full resize-none rounded-2xl bg-muted p-4 font-mono text-[13px] leading-relaxed outline-none"
          />
        )}
      </motion.article>
      <GlassSheet open={emojiOpen} onClose={() => setEmojiOpen(false)} title={t("Icon")}>
        <IconPicker
          value={icon}
          onPick={(nextIcon) => {
            setIcon(nextIcon);
            schedule({
              icon: nextIcon,
            });
            setEmojiOpen(false);
          }}
        />
      </GlassSheet>
      <PageReminderSheet
        open={reminderOpen}
        reminderAt={reminderAt}
        reminderMessage={reminderMessage}
        onClose={() => setReminderOpen(false)}
        onSave={async (timestamp, message) => {
          if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
          }
          const nextMessage = timestamp === null ? "" : message.trim();
          pending.current = {
            ...pending.current,
            reminderAt: timestamp,
            reminderMessage: nextMessage || null,
          };
          setSaveState("saving");
          await flush();
          setReminderAt(timestamp);
          setReminderMessage(nextMessage);
        }}
      />
      <GlassSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t("Delete this page?")}
      >
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmDelete(false)}
            className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={async () => {
              await flush();
              await moveToTrash("page", initial.id);
              toast.success(t("Page moved to trash"), {
                action: {
                  label: t("Undo"),
                  onClick: () => void restoreFromTrash("page", initial.id),
                },
              });
              navigate({
                to: "/paginas",
              });
            }}
            className="h-11 flex-1 rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground"
          >
            {t("Delete")}
          </button>
        </div>
      </GlassSheet>
      <GlassSheet
        open={saveTemplateOpen}
        onClose={() => setSaveTemplateOpen(false)}
        title={t("Save as template")}
      >
        <div className="space-y-3">
          <label className="block text-sm font-medium">
            {t("Name")}
            <input
              value={templateTitle}
              onChange={(e) => setTemplateTitle(e.target.value)}
              maxLength={80}
              className="mt-1.5 h-11 w-full rounded-2xl bg-muted px-3 outline-none"
            />
          </label>
          <label className="block text-sm font-medium">
            {t("Description")}
            <textarea
              value={templateDescription}
              onChange={(e) => setTemplateDescription(e.target.value)}
              maxLength={180}
              rows={2}
              className="mt-1.5 w-full resize-none rounded-2xl bg-muted px-3 py-2 outline-none"
            />
          </label>
          <button
            type="button"
            disabled={!templateTitle.trim()}
            onClick={async () => {
              try {
                await flush();
                await saveTemplate({
                  title: templateTitle.trim(),
                  description: templateDescription.trim(),
                  icon,
                  category: t("Custom"),
                  html: mode === "source" ? markdownToHtml(source) : html,
                  markdown: mode === "source" ? source : htmlToMarkdown(html),
                  isBuiltin: false,
                });
                setSaveTemplateOpen(false);
                setTemplateDescription("");
                toast.success(t("Template saved"));
              } catch (error) {
                console.error("Could not save the template:", error);
                toast.error(t("Could not save the template"));
              }
            }}
            className="h-11 w-full rounded-2xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {t("Save template")}
          </button>
        </div>
      </GlassSheet>
    </div>
  );
}
