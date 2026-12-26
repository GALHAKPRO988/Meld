import { locale, t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { GlassButton, GlassSegmented } from "@/components/glass/Glass";
import { TemplatePicker } from "@/components/templates/TemplatePicker";
import { useAttachmentUrl } from "@/lib/attachments";
import { db, newPage } from "@/lib/db";
import { cn } from "@/lib/utils";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, LayoutGrid, List, Pin, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
export const Route = createFileRoute("/paginas/")({
  head: () => ({ meta: [{ title: t("Pages · Meld") }] }),
  component: PagesList,
});
const rel = (ms) => {
  const diff = (Date.now() - ms) / 1e3;
  if (diff < 60) return t("just now");
  if (diff < 3600) return t("{0} min ago", Math.floor(diff / 60));
  if (diff < 86400) return t("{0} h ago", Math.floor(diff / 3600));
  return new Date(ms).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });
};
const preview = (md: string) =>
  md
    .replace(/<[^>]+>/g, "")
    .replace(/[#*_`>\-[\]|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
function PageThumbnail({ cover, alt }: { cover: string; alt: string }) {
  const url = useAttachmentUrl(cover);
  if (cover.startsWith("linear-gradient"))
    return (
      <div
        className="h-full w-full"
        style={{
          background: cover,
        }}
      />
    );
  if (!url) return <div className="h-full w-full animate-pulse bg-muted/40" />;
  return <img src={url} alt={alt} className="h-full w-full object-cover" />;
}
function PagesList() {
  const pages = useLiveQuery(
    async () => (await db.pages.toArray()).filter((page) => !page.deletedAt),
    [],
  );
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState("cards");
  const navigate = useNavigate();
  const list = useMemo(() => {
    const ql = q.toLowerCase();
    const filtered = (pages ?? []).filter(
      (p) => !ql || p.title.toLowerCase().includes(ql) || p.markdown.toLowerCase().includes(ql),
    );
    filtered.sort(
      (a, b) =>
        b.pinned - a.pinned ||
        (sort === "recent"
          ? b.updatedAt - a.updatedAt
          : (a.title || "￿").localeCompare(b.title || "￿", locale)),
    );
    return filtered;
  }, [pages, q, sort]);
  const create = async (template) => {
    const p = newPage(
      template
        ? {
            ...template,
          }
        : {},
    );
    await db.pages.add(p);
    navigate({
      to: "/paginas/$pageId",
      params: {
        pageId: p.id,
      },
    });
  };
  const togglePin = (p) =>
    db.pages.update(p.id, {
      pinned: p.pinned ? 0 : 1,
      updatedAt: Date.now(),
    });
  return (
    <div className="pb-safe min-h-dvh pb-28">
      <PageHeader
        primary={{
          label: t("New page"),
          // @ts-expect-error types lost in the 1.5.0 recovery
          onClick: () => void create(),
        }}
        title={t("Pages")}
        subtitle={pages ? `${pages.length} ${pages.length === 1 ? t("page") : t("pages")}` : " "}
        actions={
          <>
            <TemplatePicker onSelect={(template) => void create(template)} />
            <GlassButton
              size="md"
              aria-label={view === "cards" ? t("List view") : t("Card view")}
              onClick={() => setView((v) => (v === "cards" ? "list" : "cards"))}
            >
              {view === "cards" ? <List className="h-5 w-5" /> : <LayoutGrid className="h-5 w-5" />}
            </GlassButton>
          </>
        }
      />
      <div className="flex flex-col gap-3 px-4">
        <div className="glass flex items-center gap-2 rounded-2xl px-3">
          <Search className="relative z-10 h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search pages…")}
            className="relative z-10 h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
          />
        </div>
        <GlassSegmented
          layoutId="pages-sort"
          size="sm"
          value={sort}
          onChange={setSort}
          options={[
            {
              value: "recent",
              label: t("Recent"),
            },
            {
              value: "alpha",
              label: "A–Z",
            },
          ]}
        />
        {pages === undefined ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-3xl bg-muted" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <motion.div
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            className="py-16 text-center"
          >
            <div className="mb-2 text-4xl">📝</div>
            <p className="text-muted-foreground">
              {q ? t("Nothing matches your search.") : t("You have no pages yet.")}
            </p>
          </motion.div>
        ) : (
          <motion.ul
            layout
            className={cn(
              view === "cards"
                ? "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
                : "flex flex-col gap-2",
            )}
          >
            <AnimatePresence>
              {list.map((p, i) => (
                <motion.li
                  key={p.id}
                  layout
                  initial={{
                    opacity: 0,
                    y: 14,
                    scale: 0.97,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.9,
                  }}
                  transition={{
                    delay: Math.min(i, 10) * 0.03,
                    type: "spring" as const,
                    stiffness: 380,
                    damping: 30,
                  }}
                  className="relative"
                >
                  <Link
                    to="/paginas/$pageId"
                    params={{
                      pageId: p.id,
                    }}
                    className={cn(
                      "glass block rounded-3xl p-3.5 transition-transform active:scale-[0.98]",
                      view === "cards"
                        ? p.cover
                          ? "min-h-52"
                          : "h-36"
                        : "flex items-center gap-3",
                    )}
                  >
                    {view === "cards" && p.cover && (
                      <div className="relative z-10 mb-2 h-24 w-full overflow-hidden rounded-2xl">
                        <PageThumbnail cover={p.cover} alt={p.title || t("Page cover")} />
                        <div className="absolute bottom-2 left-2 grid h-9 w-9 place-items-center rounded-xl border border-white/15 bg-background/45 text-xl shadow-sm backdrop-blur-md">
                          <span className="relative z-10">{p.icon}</span>
                        </div>
                      </div>
                    )}
                    <div
                      className={cn(
                        "relative z-10",
                        view === "list" && "flex min-w-0 flex-1 items-center gap-3",
                      )}
                    >
                      {view === "list" && p.cover && (
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/10">
                          <PageThumbnail cover={p.cover} alt={p.title || t("Page cover")} />
                        </div>
                      )}
                      {(!p.cover || view === "list") && (
                        <div className={cn("text-2xl", view === "cards" && "mb-1.5")}>{p.icon}</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5 pr-6">
                          <div className="truncate text-[15px] font-semibold">
                            {p.title || t("Untitled")}
                          </div>
                          {p.reminderAt != null && (
                            <Bell
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              aria-label={t(
                                "Reminder: {0}",
                                new Date(p.reminderAt).toLocaleString(locale),
                              )}
                            />
                          )}
                        </div>
                        {view === "cards" ? (
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {preview(p.markdown) || t("Empty")}
                          </p>
                        ) : (
                          <p className="truncate text-xs text-muted-foreground">
                            {rel(p.updatedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                    {view === "cards" && (
                      <div className="relative z-10 mt-1 text-[11px] text-muted-foreground">
                        {rel(p.updatedAt)}
                      </div>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void togglePin(p)}
                    aria-label={p.pinned ? t("Unpin") : t("Pin")}
                    className={cn(
                      "absolute right-2.5 top-2.5 z-20 rounded-full p-1.5",
                      p.pinned ? "text-coral" : "text-muted-foreground/50",
                    )}
                  >
                    <Pin className="h-3.5 w-3.5" fill={p.pinned ? "currentColor" : "none"} />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>
      <div className="pb-safe app-col fixed inset-x-0 bottom-0 z-30 flex lg:hidden items-center justify-end gap-2 px-5 pb-5">
        <GlassButton
          aria-label={t("New page")}
          // @ts-expect-error types lost in the 1.5.0 recovery
          onClick={() => void create()}
          className="glass-strong"
        >
          <Plus className="h-7 w-7" />
        </GlassButton>
      </div>
    </div>
  );
}
