import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { db, type Id, type TrashEntry, type TrashKind } from "./db";

/** Table of each kind. Pages and tasks are not here: they stay in theirs, marked with `deletedAt`. */
const TABLES: Record<TrashKind, string> = {
  chat: "chats",
  habit: "habits",
  event: "events",
  schedule: "schedules",
  board: "boards",
  link: "links",
  template: "templates",
  folder: "folders",
  tag: "tags",
};
const RESTORABLE = [...Object.values(TABLES), "habitLogs"];

export interface TrashItem {
  kind: "page" | "task" | TrashKind;
  id: string;
  title: string;
  icon?: string | undefined;
  deletedAt: number;
}

export async function moveToTrash(kind: "page" | "task", id: string) {
  const changes = { deletedAt: Date.now() };
  if (kind === "page") await db.pages.update(id, changes);
  else await db.tasks.update(id, changes);
}

/** Moves anything that is not a page or a task to the trash. Returns an undo. */
export async function discard(kind: TrashKind, id: Id): Promise<() => Promise<void>> {
  const now = Date.now();
  const entryId = `${kind}:${id}`;
  await db.transaction("rw", db.tables, async () => {
    const record = await db.table(TABLES[kind]).get(id);
    if (!record) return;
    const entry: TrashEntry = {
      id: entryId,
      kind,
      title: record.title || record.name || "",
      icon: kind === "habit" || kind === "template" ? record.icon : undefined,
      deletedAt: now,
      updatedAt: now,
      rows: { [TABLES[kind]]: [record] },
    };
    if (kind === "habit") {
      const logs = db.habitLogs.where("habitId").equals(id);
      entry.rows["habitLogs"] = await logs.toArray();
      await logs.delete();
    }
    if (kind === "folder") {
      // Its content moves up to the parent folder, and goes back if the folder is restored.
      const parent = record.parentId ?? null;
      const folders = db.folders.where("parentId").equals(id);
      const pages = db.pages.where("folderId").equals(id);
      const tasks = db.tasks.where("folderId").equals(id);
      entry.uses = {
        folders: await folders.primaryKeys(),
        pages: await pages.primaryKeys(),
        tasks: await tasks.primaryKeys(),
      };
      await folders.modify({ parentId: parent, updatedAt: now });
      await pages.modify({ folderId: parent });
      await tasks.modify({ folderId: parent });
    }
    if (kind === "tag") {
      entry.uses = {};
      for (const name of ["pages", "tasks", "events"]) {
        const tagged = db.table(name).where("tagIds").equals(id);
        entry.uses[name] = (await tagged.primaryKeys()) as Id[];
        await tagged.modify((item) => {
          item.tagIds = item.tagIds.filter((tagId: Id) => tagId !== id);
        });
      }
    }
    await db.trash.put(entry);
    await db.table(TABLES[kind]).delete(id);
  });
  return () => restoreEntry(entryId);
}

/** Moves the whole calendar to the trash as one item. */
export async function discardAllEvents() {
  const now = Date.now();
  await db.transaction("rw", [db.events, db.trash], async () => {
    const events = await db.events.toArray();
    if (!events.length) return;
    await db.trash.put({
      id: `event:all-${now}`,
      kind: "event",
      title: t("Calendar before importing ({0} events)", events.length),
      icon: undefined,
      deletedAt: now,
      updatedAt: now,
      rows: { events },
    });
    await db.events.bulkDelete(events.map((event) => event.id));
  });
}

async function restoreEntry(entryId: string) {
  await db.transaction("rw", db.tables, async () => {
    const entry = await db.trash.get(entryId);
    if (!entry) return;
    const now = Date.now();
    for (const [name, records] of Object.entries(entry.rows)) {
      // The entry may come from another device.
      if (!RESTORABLE.includes(name)) continue;
      await db.table(name).bulkPut(await prepare(name, records, now));
    }
    const [record] = entry.rows[TABLES[entry.kind]] ?? [];
    if (entry.kind === "folder" && record) await putBackInFolder(entry, record);
    if (entry.kind === "tag" && record) {
      const name = String(Reflect.get(record, "name"));
      const tag = await db.tags.where("name").equals(name).first();
      if (tag) await putBackTag(entry, tag.id);
    }
    await db.trash.delete(entryId);
  });
}

async function prepare(name: string, records: object[], now: number): Promise<object[]> {
  const fresh = records.map((record) => ({ ...record, updatedAt: now }));
  if (name === "tags") {
    // Two tags cannot have the same name: if there is a new one, it takes the place of the old.
    const names = new Set((await db.tags.toArray()).map((tag) => tag.name));
    return fresh.filter((record) => !names.has(String(Reflect.get(record, "name"))));
  }
  if (name === "folders") {
    const ids = new Set<unknown>(await db.folders.toCollection().primaryKeys());
    return fresh.map((record) =>
      ids.has(Reflect.get(record, "parentId")) ? record : { ...record, parentId: null },
    );
  }
  return fresh;
}

/** Only what is still where the folder left it: the user may have moved the rest. */
async function putBackInFolder(entry: TrashEntry, folder: object) {
  const id = String(Reflect.get(folder, "id"));
  const parent = Reflect.get(folder, "parentId") ?? null;
  for (const [name, field] of [
    ["folders", "parentId"],
    ["pages", "folderId"],
    ["tasks", "folderId"],
  ] as const)
    await db
      .table(name)
      .where("id")
      .anyOf(entry.uses?.[name] ?? [])
      .modify((item) => {
        if ((item[field] ?? null) === parent) item[field] = id;
      });
}

async function putBackTag(entry: TrashEntry, tagId: Id) {
  for (const name of ["pages", "tasks", "events"])
    await db
      .table(name)
      .where("id")
      .anyOf(entry.uses?.[name] ?? [])
      .modify((item) => {
        item.tagIds = [...new Set([...(item.tagIds ?? []), tagId])];
      });
}

/** Moves something to the trash and offers to undo it. Returns whether it worked. */
export async function discardWithUndo(kind: TrashKind, id: Id): Promise<boolean> {
  try {
    const undo = await discard(kind, id);
    toast.success(t("Moved to the trash"), {
      action: {
        label: t("Undo"),
        onClick: () =>
          void undo().catch((error) => {
            console.error("Could not restore the item:", error);
            toast.error(t("Could not restore the item"));
          }),
      },
    });
    return true;
  } catch (error) {
    console.error("Could not move the item to the trash:", error);
    toast.error(t("Could not delete the item"));
    return false;
  }
}

export async function restoreFromTrash(kind: TrashItem["kind"], id: string) {
  if (kind === "page") await db.pages.update(id, { deletedAt: null });
  else if (kind === "task") await db.tasks.update(id, { deletedAt: null });
  else await restoreEntry(id);
}

export async function permanentlyDelete(kind: TrashItem["kind"], id: string) {
  if (kind === "page") await db.pages.delete(id);
  else if (kind === "task") await db.tasks.delete(id);
  else await db.trash.delete(id);
}

export async function emptyTrash() {
  await db.transaction("rw", [db.pages, db.tasks, db.trash], async () => {
    const [pagesToDelete, tasksToDelete, entries] = await Promise.all([
      db.pages.filter((page) => !!page.deletedAt).primaryKeys(),
      db.tasks.filter((task) => !!task.deletedAt).primaryKeys(),
      db.trash.toCollection().primaryKeys(),
    ]);
    // bulkDelete and not clear(): only that one tells the other devices.
    await Promise.all([
      db.pages.bulkDelete(pagesToDelete),
      db.tasks.bulkDelete(tasksToDelete),
      db.trash.bulkDelete(entries),
    ]);
  });
}

export async function getTrashItems(): Promise<TrashItem[]> {
  const [pages, tasks, entries] = await Promise.all([
    db.pages.filter((page) => !!page.deletedAt).toArray(),
    db.tasks.filter((task) => !!task.deletedAt).toArray(),
    db.trash.toArray(),
  ]);
  return [
    ...pages.map((item) => ({
      kind: "page" as const,
      id: item.id,
      title: item.title || t("Untitled"),
      icon: item.icon,
      deletedAt: item.deletedAt!,
    })),
    ...tasks.map((item) => ({
      kind: "task" as const,
      id: item.id,
      title: item.title || t("Untitled"),
      deletedAt: item.deletedAt!,
    })),
    ...entries.map(({ kind, id, title, icon, deletedAt }) => ({
      kind,
      id,
      title: title || t("Untitled"),
      icon,
      deletedAt,
    })),
  ].sort((a, b) => b.deletedAt - a.deletedAt);
}

/** Before 2.0.0 habits were archived, with no way to see them again. They belong in the trash. */
export async function discardArchivedHabits() {
  const archived = await db.habits.filter((habit) => habit.archived).toArray();
  for (const habit of archived) {
    await db.habits.update(habit.id, { archived: false });
    await discard("habit", habit.id);
  }
}
