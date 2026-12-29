import { t } from "@/lib/i18n";
import { db } from "@/lib/db";
import { formatDue, toggleTask } from "@/lib/tasks";
import { restoreFromTrash } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarClock } from "lucide-react";
import { TaskCheckbox } from "../tasks/TaskCheckbox";
import { PRIO_COLOR } from "../tasks/TaskRow";
import type { TaskBlockOptions } from "./task-block";

/** A task inside a page. It shows the task itself, so a change here or in Tasks is seen in both. */
export function TaskBlockView({ node, extension, selected, deleteNode, editor }: NodeViewProps) {
  const id = String(node.attrs["taskId"]);
  const { onOpen, onChange } = extension.options as TaskBlockOptions;
  // undefined while it loads, null when it does not exist.
  const task = useLiveQuery(async () => (await db.tasks.get(id)) ?? null, [id]);
  const title = task?.title || String(node.attrs["title"]) || t("Untitled");
  const gone = task === null || !!task?.deletedAt;
  const done = task ? task.status === "done" : !!node.attrs["done"];
  const due = task && !gone ? formatDue(task) : "";
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={cn(
        "my-2 flex items-center gap-3 rounded-2xl border border-border bg-muted/50 px-3 py-2.5",
        selected && "ring-2 ring-ring",
      )}
    >
      {!gone && (
        <TaskCheckbox
          checked={done}
          onToggle={() => {
            if (task) void toggleTask(task).then(onChange);
          }}
          color={PRIO_COLOR[task?.priority ?? 4]}
          label={t("Complete {0}", title)}
        />
      )}
      <button
        type="button"
        disabled={gone}
        onClick={() => onOpen?.(id)}
        className="min-w-0 flex-1 text-left"
      >
        <span
          className={cn(
            "block break-words text-[15px]",
            (done || gone) && "text-muted-foreground line-through",
          )}
        >
          {title}
        </span>
        {(due || gone) && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            {gone ? (
              t(task ? "In the trash" : "This task no longer exists")
            ) : (
              <>
                <CalendarClock className="h-3 w-3" /> {due}
              </>
            )}
          </span>
        )}
      </button>
      {gone && (task || editor.isEditable) && (
        <button
          type="button"
          onClick={() => (task ? void restoreFromTrash("task", id) : deleteNode())}
          className="shrink-0 rounded-full bg-muted px-3 py-1.5 text-xs font-medium"
        >
          {t(task ? "Restore" : "Remove")}
        </button>
      )}
    </NodeViewWrapper>
  );
}
