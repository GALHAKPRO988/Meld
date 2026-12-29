import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, newPage, newTask } from "@/lib/db";
import {
  discard,
  emptyTrash,
  getTrashItems,
  moveToTrash,
  permanentlyDelete,
  restoreFromTrash,
} from "@/lib/trash";

describe("trash", () => {
  beforeEach(async () => {
    await Promise.all([db.pages.clear(), db.tasks.clear()]);
  });

  afterAll(async () => {
    db.close();
    await db.delete();
  });

  it("moves and restores pages and tasks without deleting their data", async () => {
    await db.pages.add(newPage({ id: "page", title: "Página" }));
    await db.tasks.add(newTask({ id: "task", title: "Tarea" }));

    await moveToTrash("page", "page");
    await moveToTrash("task", "task");

    const trashed = await getTrashItems();
    expect(new Set(trashed.map((item) => item.id))).toEqual(new Set(["page", "task"]));
    expect((await db.pages.get("page"))?.title).toBe("Página");
    expect((await db.tasks.get("task"))?.title).toBe("Tarea");

    await restoreFromTrash("page", "page");
    expect((await db.pages.get("page"))?.deletedAt).toBeNull();
    expect((await getTrashItems()).map((item) => item.id)).toEqual(["task"]);
  });

  it("permanently deletes a selected item and empties the remaining trash", async () => {
    await db.pages.add(newPage({ id: "page" }));
    await db.tasks.bulkAdd([newTask({ id: "task-1" }), newTask({ id: "task-2" })]);
    await Promise.all([
      moveToTrash("page", "page"),
      moveToTrash("task", "task-1"),
      moveToTrash("task", "task-2"),
    ]);

    await permanentlyDelete("page", "page");
    await emptyTrash();

    expect(await db.pages.get("page")).toBeUndefined();
    expect(await db.tasks.count()).toBe(0);
    expect(await getTrashItems()).toEqual([]);
  });

  it("moves a habit with its record and brings both back", async () => {
    const now = Date.now();
    await db.habits.add({
      id: "habit",
      title: "Leer",
      icon: "📚",
      color: "#10b981",
      targetDaysPerWeek: 7,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    await db.habitLogs.add({ id: "log", habitId: "habit", date: "2026-12-28", completed: true });

    const undo = await discard("habit", "habit");
    expect(await db.habits.count()).toBe(0);
    expect(await db.habitLogs.count()).toBe(0);
    expect((await getTrashItems())[0]).toMatchObject({ kind: "habit", title: "Leer" });

    await undo();
    expect((await db.habits.get("habit"))?.title).toBe("Leer");
    expect(await db.habitLogs.count()).toBe(1);
    expect(await getTrashItems()).toEqual([]);
  });

  it("puts back only what is still where the deleted folder left it", async () => {
    const now = Date.now();
    const folder = { icon: "📁", color: "#10b981", createdAt: now, updatedAt: now };
    await db.folders.bulkAdd([
      { ...folder, id: "a", name: "A", parentId: null },
      { ...folder, id: "b", name: "B", parentId: null },
    ] as never[]);
    await db.pages.bulkAdd([
      newPage({ id: "stays", folderId: "a" }),
      newPage({ id: "moved", folderId: "a" }),
    ]);
    const undo = await discard("folder", "a");
    expect((await db.pages.get("stays"))?.folderId).toBeNull();
    await db.pages.update("moved", { folderId: "b" });
    await undo();
    expect((await db.pages.get("stays"))?.folderId).toBe("a");
    expect((await db.pages.get("moved"))?.folderId).toBe("b");
  });

  it("gives a restored tag to the new one with the same name", async () => {
    await db.tags.add({ id: "old", name: "casa", color: "#10b981" } as never);
    await db.pages.add(newPage({ id: "page", tagIds: ["old"] }));
    const undo = await discard("tag", "old");
    await db.tags.add({ id: "new", name: "casa", color: "#10b981" } as never);
    await undo();
    expect(await db.tags.count()).toBe(1);
    expect((await db.pages.get("page"))?.tagIds).toEqual(["new"]);
  });
});
