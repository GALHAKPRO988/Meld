import { t } from "@/lib/i18n";
import { withoutSyncHooks } from "@/lib/sync-service";
import type { DataConnection } from "peerjs";
import { db } from "./db";
export type SyncStrategy = "copy" | "overwrite" | "merge";
export type SyncTableName =
  | "pages"
  | "tasks"
  | "events"
  | "folders"
  | "tags"
  | "journal"
  | "attachments"
  | "chats"
  | "templates"
  | "habits"
  | "habitLogs"
  | "schedules"
  | "boards"
  | "githubItems"
  | "trash"
  | "syncTombstones";
export interface SyncSnapshot {
  app: "meld";
  schema: 2;
  tables: Record<SyncTableName, object[]>;
}
export interface SyncDeviceInfo {
  id: string;
  name: string;
  peerId: string;
}
export type SyncPacket =
  | {
      type: "hello";
      strategy: SyncStrategy;
      device: SyncDeviceInfo;
      snapshot?: SyncSnapshot;
    }
  | {
      type: "sync";
      device: SyncDeviceInfo;
      snapshot: SyncSnapshot;
    }
  | {
      type: "done";
      device: SyncDeviceInfo;
    }
  | {
      type: "chunk";
      transferId: string;
      index: number;
      total: number;
      data: string;
    };
export const tableNames: SyncTableName[] = [
  "pages",
  "tasks",
  "events",
  "folders",
  "tags",
  "journal",
  "attachments",
  "chats",
  "templates",
  "habits",
  "habitLogs",
  "schedules",
  "boards",
  "githubItems",
  "trash",
  "syncTombstones",
];
const MAX_SNAPSHOT_BYTES = 104857600;
const CHUNK_SIZE = 12e3;
export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const stride = 32768;
  for (let i = 0; i < bytes.length; i += stride)
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + stride, bytes.length)));
  return btoa(binary);
}
export function base64ToBlob(value: string, type: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], {
    type,
  });
}
export async function createSyncSnapshot(): Promise<SyncSnapshot> {
  const [
    pages,
    tasks,
    events,
    folders,
    tags,
    journal,
    attachments,
    chats,
    templates,
    habits,
    habitLogs,
    schedules,
    boards,
    githubItems,
    trash,
    syncTombstones,
  ] = await Promise.all([
    db.pages.toArray(),
    db.tasks.toArray(),
    db.events.toArray(),
    db.folders.toArray(),
    db.tags.toArray(),
    db.journal.toArray(),
    db.attachments.toArray(),
    db.chats.toArray(),
    db.templates.toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.schedules.toArray(),
    db.boards.toArray(),
    db.githubItems.toArray(),
    db.trash.toArray(),
    db.syncTombstones.toArray(),
  ]);
  return {
    app: "meld",
    schema: 2,
    tables: {
      pages,
      tasks,
      events,
      folders,
      tags,
      journal,
      attachments: await Promise.all(
        attachments.map(async (attachment) => ({
          id: attachment.id,
          type: attachment.type,
          name: attachment.name,
          createdAt: attachment.createdAt,
          data: bytesToBase64(new Uint8Array(await attachment.blob.arrayBuffer())),
        })),
      ),
      chats,
      templates,
      habits,
      habitLogs,
      schedules,
      boards,
      githubItems,
      trash,
      syncTombstones,
    },
  };
}
function validateSnapshot(snapshot: SyncSnapshot) {
  if (!snapshot || snapshot.app !== "meld" || snapshot.schema !== 2 || !snapshot.tables)
    throw new Error(t("The received copy is not valid."));
  for (const name of tableNames) {
    const optionalForOlderDevices = [
      "habits",
      "habitLogs",
      "schedules",
      "boards",
      "githubItems",
      "trash",
    ].includes(name);
    if (!Array.isArray(snapshot.tables[name]) && !optionalForOlderDevices)
      throw new Error(t("The received copy does not contain the {0} table.", name));
    if ((snapshot.tables[name]?.length ?? 0) > 1e5)
      throw new Error(t("The {0} table exceeds the allowed limit.", name));
  }
}
export function recordDate(record: object) {
  const value =
    Reflect.get(record, "updatedAt") ??
    Reflect.get(record, "createdAt") ??
    Reflect.get(record, "completedAt") ??
    Reflect.get(record, "start") ??
    0;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
function mergeRecords(local: object[], remote: object[]) {
  const byId = new Map();
  for (const item of [...local, ...remote]) {
    const id = Reflect.get(item, "id");
    if (typeof id !== "string") continue;
    const previous = byId.get(id);
    if (
      !previous ||
      recordDate(item) > recordDate(previous) ||
      (recordDate(item) === recordDate(previous) && JSON.stringify(item) > JSON.stringify(previous))
    )
      byId.set(id, item);
  }
  return [...byId.values()];
}
export function mergeSnapshots(local: SyncSnapshot, remote: SyncSnapshot): SyncSnapshot {
  validateSnapshot(local);
  validateSnapshot(remote);
  return {
    app: "meld",
    schema: 2,
    // @ts-expect-error types lost in the 1.5.0 recovery
    tables: Object.fromEntries(
      tableNames.map((name) => {
        if (name !== "syncTombstones")
          return [name, mergeRecords(local.tables[name] ?? [], remote.tables[name] ?? [])];
        const byId = new Map();
        for (const marker of [...local.tables[name], ...remote.tables[name]]) {
          const id = Reflect.get(marker, "id");
          const deletedAt = Reflect.get(marker, "deletedAt");
          if (typeof id !== "string" || typeof deletedAt !== "number") continue;
          const previous = byId.get(id);
          if (!previous || deletedAt > Reflect.get(previous, "deletedAt")) byId.set(id, marker);
        }
        return [name, [...byId.values()]];
      }),
    ),
  };
}
export async function replaceDatabase(snapshot: SyncSnapshot) {
  validateSnapshot(snapshot);
  const attachments = snapshot.tables.attachments.map((entry) => {
    const data = Reflect.get(entry, "data");
    const type = Reflect.get(entry, "type");
    if (typeof data !== "string" || typeof type !== "string")
      throw new Error(t("An attachment with an invalid format was received."));
    return {
      ...Object.fromEntries(Object.entries(entry).filter(([key]) => key !== "data")),
      blob: base64ToBlob(data, type),
    };
  });
  await withoutSyncHooks(() =>
    db.transaction("rw", db.tables, async () => {
      // An older device does not know the newest tables: its copy must not empty them.
      for (const name of tableNames) if (snapshot.tables[name]) await db.table(name).clear();
      for (const name of tableNames) {
        const entries = name === "attachments" ? attachments : (snapshot.tables[name] ?? []);
        if (entries.length) await db.table(name).bulkPut(entries);
      }
      for (const marker of snapshot.tables.syncTombstones) {
        const tableName = Reflect.get(marker, "table");
        const recordId = Reflect.get(marker, "recordId");
        const deletedAt = Reflect.get(marker, "deletedAt");
        if (
          typeof tableName !== "string" ||
          // @ts-expect-error types lost in the 1.5.0 recovery
          !changeTableNames.includes(tableName) ||
          typeof recordId !== "string" ||
          typeof deletedAt !== "number"
        )
          throw new Error(t("The copy contains an invalid deletion marker."));
        const record = await db.table(tableName).get(recordId);
        if (record && recordDate(record) <= deletedAt) await db.table(tableName).delete(recordId);
      }
    }),
  );
}
export async function createMergedSnapshot(remote: SyncSnapshot) {
  return mergeSnapshots(await createSyncSnapshot(), remote);
}
export async function sendSyncPacket(
  connection: DataConnection,
  packet: Exclude<
    SyncPacket,
    {
      type: "chunk";
    }
  >,
) {
  const serialized = JSON.stringify(packet);
  if (new Blob([serialized]).size > MAX_SNAPSHOT_BYTES)
    throw new Error(t("The sync exceeds the 100 MB maximum."));
  const transferId = crypto.randomUUID();
  const total = Math.ceil(serialized.length / CHUNK_SIZE);
  for (let index = 0; index < total; index++) {
    connection.send({
      type: "chunk",
      transferId,
      index,
      total,
      data: serialized.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
    } satisfies SyncPacket);
    if (index % 64 === 63) await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
export const SyncPacketAssembler = class {
  transfers = new Map();
  add(value) {
    if (!value || typeof value !== "object")
      throw new Error(t("An invalid fragment was received."));
    if (Reflect.get(value, "type") !== "chunk")
      throw new Error(t("An unknown P2P message type was received."));
    const transferId = Reflect.get(value, "transferId");
    const index = Reflect.get(value, "index");
    const total = Reflect.get(value, "total");
    const data = Reflect.get(value, "data");
    if (
      typeof transferId !== "string" ||
      transferId.length > 128 ||
      typeof index !== "number" ||
      !Number.isInteger(index) ||
      typeof total !== "number" ||
      !Number.isInteger(total) ||
      total < 1 ||
      total > 1e4 ||
      index < 0 ||
      index >= total ||
      typeof data !== "string"
    )
      throw new Error(t("An invalid sync fragment was received."));
    let transfer = this.transfers.get(transferId);
    if (!transfer) {
      transfer = {
        parts: new Array(total),
        received: 0,
        total,
        size: 0,
      };
      this.transfers.set(transferId, transfer);
    }
    if (transfer.total !== total) throw new Error(t("The sync fragments do not match."));
    if (transfer.parts[index] === undefined) {
      transfer.size += new Blob([data]).size;
      if (transfer.size > MAX_SNAPSHOT_BYTES) {
        this.transfers.delete(transferId);
        throw new Error(t("The received copy exceeds the 100 MB maximum."));
      }
      transfer.parts[index] = data;
      transfer.received++;
    }
    if (transfer.received !== transfer.total) return null;
    this.transfers.delete(transferId);
    const packet = JSON.parse(transfer.parts.join(""));
    if (
      !packet ||
      typeof packet !== "object" ||
      !["hello", "sync", "done", "change"].includes(packet.type ?? "")
    )
      throw new Error(t("The received sync message is not valid."));
    return packet;
  }
};

/** Tables whose changes are sent one by one; deletions travel as changes too. */
export const changeTableNames = tableNames.filter((name) => name !== "syncTombstones");
export const peerOptions = {
  config: {
    iceServers: [
      {
        urls: "stun:stun.l.google.com:19302",
      },
    ],
  },
  debug: 0 as const,
};
export function isDeviceInfo(value: unknown): value is SyncDeviceInfo {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof Reflect.get(value, "id") === "string" &&
    typeof Reflect.get(value, "name") === "string" &&
    typeof Reflect.get(value, "peerId") === "string",
  );
}
