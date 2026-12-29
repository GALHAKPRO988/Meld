import { db, type Task } from "@/lib/db";
import { Node } from "@tiptap/core";
import { ReactNodeViewRenderer, type Editor } from "@tiptap/react";
import { TaskBlockView } from "./TaskBlockView";

export interface TaskBlockOptions {
  onOpen?: (id: string) => void;
  onChange?: () => void;
}

/** A task of the Tasks section inside a page: <div data-meld-task="ID">Title</div> */
export const TaskBlock = Node.create<TaskBlockOptions>({
  name: "taskBlock",
  group: "block",
  atom: true,
  addOptions() {
    return {};
  },
  addAttributes() {
    return {
      taskId: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-meld-task"),
        renderHTML: (attrs) => ({ "data-meld-task": attrs["taskId"] }),
      },
      title: {
        default: "",
        parseHTML: (el) => el.textContent,
        renderHTML: () => ({}),
      },
      done: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-checked") === "true",
        renderHTML: (attrs) => ({ "data-checked": String(attrs["done"]) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-meld-task]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", HTMLAttributes, String(node.attrs["title"])];
  },
  renderText({ node }) {
    return String(node.attrs["title"]);
  },
  addNodeView() {
    return ReactNodeViewRenderer(TaskBlockView, {
      // The editor must not take the clicks of the buttons: on a phone it would open the keyboard.
      stopEvent: ({ event }) => !!(event.target as Element | null)?.closest?.("button"),
    });
  },
});

const LISTS = ["bulletList", "orderedList", "taskList"];

/** Puts a task where the cursor is. It has its own checkbox, so it splits a list instead of nesting in it. */
export function insertTaskBlock(editor: Editor, task: Task) {
  // The cursor ends in the new line. On the block itself, the next key would replace the task.
  const content = [
    { type: "taskBlock", attrs: { taskId: task.id, title: task.title } },
    { type: "paragraph" },
  ];
  const { $from } = editor.state.selection;
  const list = Array.from({ length: $from.depth }, (_, i) => i + 1).find((depth) =>
    LISTS.includes($from.node(depth).type.name),
  );
  if (list && $from.parent.content.size) {
    editor.chain().focus().insertContentAt($from.after(list), content).run();
    return;
  }
  const lift = () =>
    editor.commands.liftListItem("taskItem") || editor.commands.liftListItem("listItem");
  while (LISTS.some((name) => editor.isActive(name)) && lift());
  editor.chain().focus().insertContent(content).run();
}

/**
 * Updates the title and state that the page keeps of its tasks. `silent` is for a page that has just been
 * opened: saving it then would mark it as edited and could win over a newer copy when syncing.
 */
export async function refreshTaskBlocks(editor: Editor, silent = false) {
  const ids = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === "taskBlock") ids.add(String(node.attrs["taskId"]));
  });
  if (!ids.size) return;
  const tasks = new Map((await db.tasks.bulkGet([...ids])).map((task) => [task?.id, task]));
  if (editor.isDestroyed) return;
  const { tr } = editor.state;
  editor.state.doc.descendants((node, pos) => {
    const task = node.type.name === "taskBlock" && tasks.get(String(node.attrs["taskId"]));
    if (!task) return;
    const done = task.status === "done";
    if (node.attrs["title"] !== task.title || node.attrs["done"] !== done)
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, title: task.title, done });
  });
  if (!tr.docChanged) return;
  tr.setMeta("addToHistory", false);
  if (silent) tr.setMeta("preventUpdate", true);
  editor.view.dispatch(tr);
}
