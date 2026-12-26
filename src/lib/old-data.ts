import Dexie from "dexie";
import { t } from "@/lib/i18n";
import { db, type Id } from "./db";
import { isDesktop, readOldData } from "./desktop";
import { createMergedSnapshot, recordDate, replaceDatabase, tableNames } from "./sync-p2p";
import { mergeTagIds } from "./tags";

const DONE_KEY = "meld-old-data";
const SETTINGS_KEY = "meld-settings";

interface OldRecord {
  id: Id;
  name?: string;
  tagIds?: Id[];
}
interface OldData {
  settings: { state: Record<string, unknown>; version: number } | null;
  tables: Record<string, OldRecord[]>;
  error?: string;
}

/** Why the data of the previous version could not be brought, to show it once the app is open. */
export let oldDataError: string | null = null;

/** Brings the data of the Electron versions (1.5.0 and earlier) once, the first time Meld opens. */
export async function bringOldData(onSlow: () => void) {
  if (!isDesktop || localStorage.getItem(DONE_KEY)) return;
  const timer = setTimeout(onSlow, 300);
  try {
    const text = await readOldData();
    if (!text) return;
    await importOldData(JSON.parse(text));
    localStorage.setItem(DONE_KEY, new Date().toISOString());
  } catch (error) {
    console.error("Could not bring the old data:", error);
    oldDataError = t(
      "Could not bring your data from the previous version. Close it and open Meld again. Your old data is still safe.",
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Adds the old data to the database. When a record is on both sides, the newest one stays. */
export async function importOldData({ settings, tables, error }: OldData) {
  if (error) throw new Error(error);
  if (!db.isOpen()) {
    const isNew = !(await Dexie.exists(db.name));
    await db.open();
    // The examples of a new database are not wanted next to the user's own data.
    if (isNew && tables.pages) await Promise.all([db.pages.clear(), db.tasks.clear()]);
  }

  // Two tags cannot share a name: keep the one that is already here.
  const current = new Map((await db.tags.toArray()).map((tag) => [tag.name, tag.id]));
  const isRepeated = ({ id, name }: OldRecord) => (current.get(name ?? "") ?? id) !== id;
  for (const tag of (tables.tags ?? []).filter(isRepeated))
    for (const record of Object.values(tables).flat())
      if (record.tagIds)
        record.tagIds = mergeTagIds(record.tagIds, tag.id, current.get(tag.name ?? "")!);
  tables.tags = (tables.tags ?? []).filter((tag) => !isRepeated(tag));

  await replaceDatabase(
    await createMergedSnapshot({
      app: "meld",
      schema: 2,
      // Versions before 1.5.0 had fewer tables.
      tables: Object.fromEntries(tableNames.map((name) => [name, tables[name] ?? []])) as Record<
        (typeof tableNames)[number],
        object[]
      >,
    }),
  );
  // Links are not part of sync.
  for (const link of tables.links ?? []) {
    const existing = await db.links.get(link.id);
    if (!existing || recordDate(link) > recordDate(existing)) await db.table("links").put(link);
  }

  if (settings?.state) {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    const state = {
      ...saved.state,
      ...settings.state,
      // Biometric keys only work at the address that created them. The PIN keeps working.
      biometricEnabled: false,
      biometricCredentialId: null,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, state }));
  }
}
