import { BoardEditor } from "@/components/canvas/BoardEditor";
import { PageHeader } from "@/components/PageHeader";
import { db } from "@/lib/db";
import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";

function BoardPage() {
  const { boardId } = Route.useParams();
  const board = useLiveQuery(
    async () => (await db.boards.get(boardId)) ?? null,
    [boardId],
    undefined,
  );
  if (board === undefined) return null;
  // The query still holds the previous board for a moment when the address changes.
  if (board && board.id !== boardId) return null;
  if (!board)
    return (
      <div className="min-h-dvh">
        <PageHeader title="Canvas" />
        <p className="px-5 text-sm text-muted-foreground lg:px-8">
          {t("This board does not exist.")}
        </p>
      </div>
    );
  return <BoardEditor key={board.id} board={board} />;
}

export const Route = createFileRoute("/canvas/$boardId")({
  head: () => ({ meta: [{ title: "Canvas · Meld" }] }),
  component: BoardPage,
});
