import { locale, t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  BookHeart,
  Presentation,
  CalendarDays,
  FileText,
  Search,
  SquareCheckBig,
  Tag,
} from "lucide-react";
import { useState, type ReactNode } from "react";
export const Route = createFileRoute("/buscar")({
  validateSearch: (search): { q?: string } =>
    typeof search["q"] === "string" ? { q: search["q"] } : {},
  head: () => ({ meta: [{ title: t("Search · Meld") }] }),
  component: SearchScreen,
});
function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <motion.section
      initial={{
        opacity: 0,
        y: 8,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
    >
      <h2 className="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </h2>
      <div className="glass rounded-3xl p-1.5">
        <div className="relative z-10 flex flex-col">{children}</div>
      </div>
    </motion.section>
  );
}
const rowCls = "block truncate rounded-2xl px-3 py-2.5 text-[15px] hover:bg-muted";
function SearchScreen() {
  const { q: initial } = Route.useSearch();
  const [q, setQ] = useState(initial ?? "");
  const journalEnabled = useSettings((s) => s.journalEnabled);
  const query = q.trim().toLowerCase();
  const results = useLiveQuery(async () => {
    if (!query) return null;
    const has = (s) => s.toLowerCase().includes(query);
    const [pages, tasks, events, tags, boards, journal] = await Promise.all([
      db.pages.toArray(),
      db.tasks.toArray(),
      db.events.toArray(),
      db.tags.toArray(),
      db.boards.toArray(),
      journalEnabled ? db.journal.toArray() : Promise.resolve([]),
    ]);
    return {
      pages: pages.filter((p) => !p.deletedAt && (has(p.title) || has(p.markdown))).slice(0, 10),
      tasks: tasks.filter((t) => !t.deletedAt && (has(t.title) || has(t.notes))).slice(0, 10),
      events: events.filter((e) => has(e.title) || has(e.description)).slice(0, 10),
      tags: tags.filter((t) => has(t.name)).slice(0, 10),
      boards: boards
        .filter((board) => has(board.title) || board.items.some((item) => has(item.text ?? "")))
        .slice(0, 10),
      journal: journal.filter((j) => has(j.markdown)).slice(0, 10),
    };
  }, [query, journalEnabled]);
  const empty = results && Object.values(results).every((r) => r.length === 0);
  return (
    <div className="min-h-dvh pb-10">
      <PageHeader title={t("Search")} />
      <div className="px-4">
        <div className="glass mb-5 flex items-center gap-2 rounded-2xl px-3">
          <Search className="relative z-10 h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search everything here…")}
            className="relative z-10 h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex flex-col gap-5">
          {results?.pages.length ? (
            <Group title={t("Pages")} icon={<FileText className="h-3.5 w-3.5" />}>
              {results.pages.map((p) => (
                <Link
                  key={p.id}
                  to="/paginas/$pageId"
                  params={{
                    pageId: p.id,
                  }}
                  className={rowCls}
                >
                  {p.icon} {p.title || t("Untitled")}
                </Link>
              ))}
            </Group>
          ) : null}
          {results?.tasks.length ? (
            <Group title={t("Tasks")} icon={<SquareCheckBig className="h-3.5 w-3.5" />}>
              {results.tasks.map((t) => (
                <Link key={t.id} to="/tareas" className={rowCls}>
                  {t.status === "done" ? "✓ " : ""}
                  {t.title}
                </Link>
              ))}
            </Group>
          ) : null}
          {results?.events.length ? (
            <Group title={t("Events")} icon={<CalendarDays className="h-3.5 w-3.5" />}>
              {results.events.map((e) => (
                <Link key={e.id} to="/calendario" className={rowCls}>
                  {e.title}
                  {" · "}
                  {new Date(e.start).toLocaleDateString(locale)}
                </Link>
              ))}
            </Group>
          ) : null}
          {results?.tags.length ? (
            <Group title="Tags" icon={<Tag className="h-3.5 w-3.5" />}>
              {results.tags.map((t) => (
                <Link key={t.id} to="/tags" className={rowCls}>
                  #{t.name}
                </Link>
              ))}
            </Group>
          ) : null}
          {results?.boards.length ? (
            <Group title="Canvas" icon={<Presentation className="h-3.5 w-3.5" />}>
              {results.boards.map((board) => (
                <Link
                  key={board.id}
                  to="/canvas/$boardId"
                  params={{ boardId: board.id }}
                  className={rowCls}
                >
                  {board.title || t("Untitled board")}
                </Link>
              ))}
            </Group>
          ) : null}
          {results?.journal.length ? (
            <Group title={t("Journal")} icon={<BookHeart className="h-3.5 w-3.5" />}>
              {results.journal.map((j) => (
                <Link key={j.id} to="/diario" className={rowCls}>
                  {j.id}
                </Link>
              ))}
            </Group>
          ) : null}
          {empty && (
            <p className="py-10 text-center text-muted-foreground">
              {t("No results for “")}
              {q}”.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
