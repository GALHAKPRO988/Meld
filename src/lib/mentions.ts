import { db, type ItemRef } from "@/lib/db";
import { t } from "@/lib/i18n";

/** The text after an "@" that is being written right before the cursor, or null. */
export function mentionQuery(beforeCursor: string): string | null {
  return /(?:^|\s)@([^\s@]{0,40})$/.exec(beforeCursor)?.[1] ?? null;
}

const titled = (kind: ItemRef["kind"], items: { id: string; title: string }[]): ItemRef[] =>
  items.map(({ id, title }) => ({ kind, id, title: title || t("Untitled") }));

/** Pages, schedules, boards, pending tasks and events whose title has the text. */
export async function findItems(query: string, limit = 8): Promise<ItemRef[]> {
  const text = query.toLowerCase();
  const has = (item: { title: string }) => item.title.toLowerCase().includes(text);
  const [pages, schedules, boards, tasks, events] = await Promise.all([
    db.pages
      .orderBy("updatedAt")
      .reverse()
      .filter((page) => !page.deletedAt && has(page))
      .limit(limit)
      .toArray(),
    db.schedules.filter(has).limit(limit).toArray(),
    db.boards.filter(has).limit(limit).toArray(),
    db.tasks
      .filter((task) => !task.deletedAt && task.status === "todo" && has(task))
      .limit(limit)
      .toArray(),
    db.events.filter(has).limit(limit).toArray(),
  ]);
  const groups = [
    titled("page", pages),
    titled("schedule", schedules),
    titled("board", boards),
    titled("task", tasks),
    titled("event", events),
  ];
  // One of each kind at a time, so that many pages do not hide the only schedule.
  const found: ItemRef[] = [];
  for (let index = 0; index < limit; index++)
    for (const group of groups) if (group[index]) found.push(group[index]!);
  return found.slice(0, limit);
}
