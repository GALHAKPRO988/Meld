import { BoardItemView } from "@/components/canvas/BoardItemView";
import { GlassButton } from "@/components/glass/Glass";
import { PageHeader } from "@/components/PageHeader";
import { boardBounds, newBoard } from "@/lib/boards";
import { db, type Board } from "@/lib/db";
import { locale, t } from "@/lib/i18n";
import { discardWithUndo } from "@/lib/trash";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Presentation, Trash2 } from "lucide-react";

const PREVIEW = { w: 300, h: 150 };

function BoardPreview({ board }: { board: Board }) {
  const bounds = boardBounds(board.items);
  if (!bounds) return <Presentation className="h-8 w-8 text-muted-foreground/50" />;
  const scale = Math.min(1, PREVIEW.w / (bounds.w || 1), PREVIEW.h / (bounds.h || 1));
  return (
    <div
      aria-hidden
      className="pointer-events-none relative"
      style={{ width: bounds.w * scale, height: bounds.h * scale }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ transform: `scale(${scale}) translate(${-bounds.x}px, ${-bounds.y}px)` }}
      >
        {board.items.map((item) => (
          <BoardItemView key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

function BoardsPage() {
  const navigate = useNavigate();
  const boards = useLiveQuery(() => db.boards.orderBy("updatedAt").reverse().toArray(), []);
  const create = async () => {
    const board = newBoard();
    await db.boards.add(board);
    await navigate({ to: "/canvas/$boardId", params: { boardId: board.id } });
  };
  return (
    <div className="pb-safe min-h-dvh pb-28">
      <PageHeader
        title="Canvas"
        subtitle={t("Boards to draw, stick photos and leave post-its.")}
        primary={{ label: t("New board"), onClick: () => void create() }}
      />
      <div className="grid grid-cols-1 gap-3 px-4 sm:grid-cols-2 lg:px-8 xl:grid-cols-3">
        {boards?.map((board) => (
          <div key={board.id} className="glass group relative rounded-[24px]">
            <Link
              to="/canvas/$boardId"
              params={{ boardId: board.id }}
              className="relative z-10 block p-3"
            >
              <span className="grid h-[174px] place-items-center overflow-hidden rounded-2xl bg-muted/50 p-3">
                <BoardPreview board={board} />
              </span>
              <span className="block truncate px-1 pr-10 pt-3 text-[15px] font-medium">
                {board.title || t("Untitled board")}
              </span>
              <span className="block px-1 pb-1 text-xs text-muted-foreground">
                {new Date(board.updatedAt).toLocaleDateString(locale, {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => void discardWithUndo("board", board.id)}
              aria-label={t("Delete {0}", board.title || t("Untitled board"))}
              className="absolute bottom-4 right-3 z-20 grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {boards && !boards.length && (
          <button
            type="button"
            onClick={() => void create()}
            className="col-span-full flex flex-col items-center gap-3 py-20 text-sm text-muted-foreground"
          >
            <Presentation className="h-9 w-9 opacity-60" />
            {t("No boards yet. Create the first one.")}
          </button>
        )}
      </div>
      <div className="pb-safe app-col fixed inset-x-0 bottom-0 z-30 flex justify-end px-5 pb-5 lg:hidden">
        <GlassButton
          aria-label={t("New board")}
          onClick={() => void create()}
          className="glass-strong"
        >
          <Plus className="h-7 w-7" />
        </GlassButton>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/canvas/")({
  head: () => ({ meta: [{ title: "Canvas · Meld" }] }),
  component: BoardsPage,
});
