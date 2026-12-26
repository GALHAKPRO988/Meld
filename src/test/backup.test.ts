import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { exportAll, importJson, wipeAll } from "@/lib/backup";
import { db, newPage, newTask } from "@/lib/db";

describe("backup", () => {
  it("restores every table from an exported file", async () => {
    await wipeAll();
    await db.pages.put(newPage({ id: "p", title: "Page" }));
    await db.tasks.put(newTask({ id: "t", title: "Task" }));
    await db.habits.put({
      id: "h",
      title: "Read",
      icon: "📚",
      color: "#fff",
      targetDaysPerWeek: 7,
      archived: false,
      createdAt: 1,
      updatedAt: 1,
    });
    await db.habitLogs.put({ id: "l", habitId: "h", date: "2026-01-01", completed: true });
    await db.schedules.put({
      id: "s",
      title: "Class",
      columns: ["Mon"],
      rows: [{ label: "9:00", cells: ["Math"] }],
      aiRead: false,
      aiWrite: false,
      updatedAt: 1,
    });
    const { exportedAt: _, ...before } = await exportAll();
    const file = { text: async () => JSON.stringify(before) } as File;

    await wipeAll();
    expect(await db.habits.count()).toBe(0);
    await importJson(file);

    const { exportedAt: __, ...after } = await exportAll();
    expect(after).toEqual(before);
    expect(after.habits).toHaveLength(1);
  });

  it("imports files from Meld 1.5.0, which have no habits or timetables", async () => {
    await wipeAll();
    const file = {
      text: async () =>
        JSON.stringify({ app: "meld", version: 1, pages: [newPage({ id: "old" })] }),
    } as File;
    await importJson(file);
    expect(await db.pages.count()).toBe(1);
  });
});
