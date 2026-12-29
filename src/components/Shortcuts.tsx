import { newBoard } from "@/lib/boards";
import { db, newPage } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { shortcutFor, type ShortcutId } from "@/lib/shortcuts";
import { useUi } from "@/lib/ui";
import { Capacitor } from "@capacitor/core";
import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";

type Navigate = ReturnType<typeof useNavigate>;

const QuickAddSheet = lazy(() =>
  import("@/components/tasks/TaskSheets").then((module) => ({ default: module.QuickAddSheet })),
);

const createPage = async (navigate: Navigate) => {
  const page = newPage();
  await db.pages.add(page);
  await navigate({ to: "/paginas/$pageId", params: { pageId: page.id } });
};
const createBoard = async (navigate: Navigate) => {
  const board = newBoard();
  await db.boards.add(board);
  await navigate({ to: "/canvas/$boardId", params: { boardId: board.id } });
};

/** Runs the Ctrl shortcuts of the settings on every screen, and what the phone widgets ask for. */
export function Shortcuts({ disabled }: { disabled: boolean }) {
  const navigate = useNavigate();
  const addingTask = useUi((state) => state.addingTask);
  const setAddingTask = useUi((state) => state.setAddingTask);
  useEffect(() => {
    if (disabled) return;
    const run: Record<ShortcutId, () => unknown> = {
      search: () => navigate({ to: "/buscar" }),
      chat: () => useUi.getState().setChatOpen(!useUi.getState().chatOpen),
      newTask: () => setAddingTask(true),
      newPage: () => createPage(navigate),
      newBoard: () => createBoard(navigate),
      calendar: () => navigate({ to: "/calendario" }),
      sidebar: () => {
        const { sidebarCollapsed, setSidebarCollapsed } = useSettings.getState();
        setSidebarCollapsed(!sidebarCollapsed);
      },
      settings: () => navigate({ to: "/ajustes" }),
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // The text editor, or the settings while choosing a key, already used it.
      if (event.defaultPrevented || event.repeat) return;
      const id = shortcutFor(event, useSettings.getState().shortcuts);
      if (!id) return;
      event.preventDefault();
      void run[id]();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, navigate, setAddingTask]);
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    void import("@/lib/widgets").then(({ startWidgets }) =>
      startWidgets((target) => {
        if (target === "new-task") setAddingTask(true);
        else if (target === "new-page") void createPage(navigate);
        else if (target === "new-board") void createBoard(navigate);
        else void navigate({ to: target });
      }),
    );
  }, [navigate, setAddingTask]);
  return addingTask ? (
    <Suspense>
      <QuickAddSheet open onClose={() => setAddingTask(false)} />
    </Suspense>
  ) : null;
}
