import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, newPage, newTask } from "@/lib/db";
import { importOldData } from "@/lib/old-data";

const attachment = { id: "a", type: "text/plain", name: "a.txt", createdAt: 1, data: btoa("hi") };
const old = () => ({
  settings: {
    version: 2,
    state: { theme: "light", pinHash: "hash", biometricEnabled: true, biometricCredentialId: "x" },
  },
  tables: {
    pages: [newPage({ id: "p", title: "Old", tagIds: ["old-tag"], updatedAt: 10 })],
    tasks: [newTask({ id: "t" })],
    tags: [{ id: "old-tag", name: "Work", color: "red", createdAt: 1 }],
    habits: [{ id: "h", name: "Read", createdAt: 1, updatedAt: 1 }],
    schedules: [{ id: "s", title: "Class", updatedAt: 1 }],
    links: [{ id: "l", title: "Link", createdAt: 1, updatedAt: 1 }],
    attachments: [attachment],
    syncTombstones: [],
  },
});

describe("data of the previous version", () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.delete({ disableAutoOpen: false });
    db.close();
  });

  it("fills a new database, without its examples", async () => {
    await importOldData(old());
    expect((await db.pages.toArray()).map((page) => page.title)).toEqual(["Old"]);
    expect(await db.tasks.count()).toBe(1);
    expect(await db.habits.count()).toBe(1);
    expect(await db.schedules.count()).toBe(1);
    expect(await db.links.count()).toBe(1);
    expect((await db.attachments.get("a"))?.name).toBe("a.txt");
    const { state } = JSON.parse(localStorage.getItem("meld-settings")!);
    expect(state).toEqual({
      theme: "light",
      pinHash: "hash",
      biometricEnabled: false,
      biometricCredentialId: null,
    });
  });

  it("keeps newer records and joins tags with the same name", async () => {
    await db.open();
    await db.pages.bulkPut([
      newPage({ id: "p", title: "Newer", updatedAt: 20 }),
      newPage({ id: "mine", title: "Mine" }),
    ]);
    await db.table("tags").put({ id: "new-tag", name: "Work", color: "blue", createdAt: 2 });
    const data = old();
    data.tables.pages.push(newPage({ id: "p2", tagIds: ["old-tag"] }));
    await importOldData(data);
    expect((await db.pages.get("p"))?.title).toBe("Newer");
    expect(await db.pages.get("mine")).toBeDefined();
    expect((await db.pages.get("p2"))?.tagIds).toEqual(["new-tag"]);
    expect(await db.tags.count()).toBe(1);
  });

  it("changes nothing when the old data could not be read", async () => {
    await expect(importOldData({ settings: null, tables: {}, error: "broken" })).rejects.toThrow();
    expect(localStorage.getItem("meld-settings")).toBeNull();
  });
});
