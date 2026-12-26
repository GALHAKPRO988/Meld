import { t } from "@/lib/i18n";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import {
  changeTableNames,
  isDeviceInfo,
  peerOptions,
  base64ToBlob,
  bytesToBase64,
  createMergedSnapshot,
  createSyncSnapshot,
  recordDate,
  replaceDatabase,
  sendSyncPacket,
  SyncPacketAssembler,
  tableNames,
} from "@/lib/sync-p2p";
import { toast } from "sonner";
let incomingSyncDepth = 0;
export const ignoredHookKeys = new Set();
let hooksInstalled = false;
export const ignoredHookKey = (table, id) => `${table}:${id}`;
export function isIncomingSync() {
  return incomingSyncDepth > 0;
}
export async function withoutSyncHooks(callback) {
  incomingSyncDepth++;
  try {
    return await callback();
  } finally {
    incomingSyncDepth--;
  }
}
export async function serializeSyncChange(change) {
  if (change.table !== "attachments" || !change.record) return change;
  const attachment = change.record;
  if (!(attachment.blob instanceof Blob)) throw new Error(t("The local attachment is not valid."));
  return {
    ...change,
    record: {
      ...change.record,
      data: bytesToBase64(new Uint8Array(await attachment.blob.arrayBuffer())),
      blob: undefined,
    },
  };
}
export async function applySyncChange(change) {
  if (
    change.type !== "change" ||
    !changeTableNames.includes(change.table) ||
    typeof change.id !== "string" ||
    !change.id ||
    !Number.isFinite(change.changedAt) ||
    (!change.deleted && (!change.record || Reflect.get(change.record, "id") !== change.id))
  )
    throw new Error(t("The received P2P change is not valid."));
  const table = db.table(change.table);
  return withoutSyncHooks(() =>
    db.transaction("rw", table, db.syncTombstones, async () => {
      const tombstoneId = `${change.table}:${change.id}`;
      const marker = await db.syncTombstones.get(tombstoneId);
      const current = await table.get(change.id);
      const currentDate = Math.max(current ? recordDate(current) : 0, marker?.deletedAt ?? 0);
      if (change.changedAt < currentDate) return false;
      if (
        change.changedAt === currentDate &&
        !change.deleted &&
        current &&
        JSON.stringify(change.record) <= JSON.stringify(current)
      )
        return false;
      if (change.deleted) {
        await db.syncTombstones.put({
          id: tombstoneId,
          table: change.table,
          recordId: change.id,
          deletedAt: change.changedAt,
        });
        if (current && recordDate(current) <= change.changedAt) await table.delete(change.id);
        return true;
      }
      if (marker && marker.deletedAt >= change.changedAt) return false;
      let record = {
        ...change.record,
        updatedAt: change.changedAt,
      };
      if (change.table === "attachments") {
        const data = Reflect.get(record, "data");
        const type = Reflect.get(record, "type");
        if (typeof data !== "string" || typeof type !== "string")
          throw new Error(t("The received attachment is not valid."));
        record = {
          ...Object.fromEntries(Object.entries(record).filter(([key]) => key !== "data")),
          blob: base64ToBlob(data, type),
        };
      }
      await table.put(record);
      if (marker) await db.syncTombstones.delete(tombstoneId);
      return true;
    }),
  );
}
export function installSyncHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  for (const name of changeTableNames) {
    const table = db.table(name);
    table.hook("creating", (primaryKey, object, transaction) => {
      const id = String(primaryKey ?? Reflect.get(object, "id"));
      if (ignoredHookKeys.has(ignoredHookKey(name, id)) || isIncomingSync()) return;
      transaction.on("complete", () => {
        publishLocalChange(name, id).catch(reportLocalSyncError);
      });
    });
    table.hook("updating", (_modifications, primaryKey, _object, transaction) => {
      const id = String(primaryKey);
      if (ignoredHookKeys.has(ignoredHookKey(name, id)) || isIncomingSync()) return;
      transaction.on("complete", () => {
        publishLocalChange(name, id).catch(reportLocalSyncError);
      });
    });
    table.hook("deleting", (primaryKey, _object, transaction) => {
      const id = String(primaryKey);
      if (ignoredHookKeys.has(ignoredHookKey(name, id)) || isIncomingSync()) return;
      const marker = {
        id: `${name}:${id}`,
        table: name,
        recordId: id,
        deletedAt: Date.now(),
      };
      transaction.on("complete", () => {
        db.syncTombstones
          .put(marker)
          .then(() =>
            window.dispatchEvent(
              new CustomEvent("meld:local-sync-change", {
                detail: {
                  type: "change",
                  table: name,
                  id,
                  changedAt: marker.deletedAt,
                  deleted: true,
                },
              }),
            ),
          )
          .catch(reportLocalSyncError);
      });
    });
  }
}
export function reportLocalSyncError(error) {
  console.error("Could not prepare a local change for sync:", error);
  window.dispatchEvent(
    new CustomEvent("meld:sync-error", {
      detail: error instanceof Error ? error.message : t("Could not prepare a change for sync."),
    }),
  );
}
export async function publishLocalChange(table, id) {
  const record = await db.table(table).get(id);
  if (!record) return;
  const changedAt = Math.max(Date.now(), recordDate(record) + 1);
  const key = ignoredHookKey(table, id);
  ignoredHookKeys.add(key);
  try {
    await db.table(table).update(id, {
      updatedAt: changedAt,
    });
  } finally {
    ignoredHookKeys.delete(key);
  }
  const current = await db.table(table).get(id);
  if (!current) return;
  window.dispatchEvent(
    new CustomEvent("meld:local-sync-change", {
      detail: {
        type: "change",
        table,
        id,
        changedAt,
        record: current,
      },
    }),
  );
}
export function isSyncChange(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    Reflect.get(value, "type") === "change" &&
    typeof Reflect.get(value, "table") === "string" &&
    typeof Reflect.get(value, "id") === "string" &&
    typeof Reflect.get(value, "changedAt") === "number",
  );
}
export const ContinuousSyncService = class {
  peer: any = null;
  localDevice: any = null;
  linkedDevices = [];
  connections = new Map();
  paused = false;
  starting = false;
  reconnectTimer: any = null;
  seenChanges = new Set();
  hooksInstalled = false;
  onLocalChange = (event) => {
    const change = event.detail;
    if (isSyncChange(change)) this.broadcastChange(change, null);
  };
  onSyncError = (event) => {
    const message = event.detail;
    toast.error(message || t("Could not prepare a change for sync."));
  };
  configure(device, linkedDevices) {
    this.localDevice = device;
    this.linkedDevices = linkedDevices;
    if (!this.hooksInstalled) {
      window.addEventListener("meld:local-sync-change", this.onLocalChange);
      window.addEventListener("meld:sync-error", this.onSyncError);
      this.hooksInstalled = true;
    }
    const trustedIds = new Set(linkedDevices.map((linked) => linked.id));
    for (const [id, connection] of this.connections)
      if (!trustedIds.has(id)) {
        connection.close();
        this.connections.delete(id);
      }
    if (this.paused || linkedDevices.length === 0) {
      if (linkedDevices.length === 0) this.stopPeer();
      return;
    }
    this.ensurePeer();
  }
  pause() {
    this.paused = true;
    this.stopPeer();
  }
  resume() {
    this.paused = false;
    if (this.localDevice && this.linkedDevices.length > 0) this.ensurePeer();
  }
  stop() {
    this.stopPeer();
    this.paused = false;
    window.removeEventListener("meld:local-sync-change", this.onLocalChange);
    window.removeEventListener("meld:sync-error", this.onSyncError);
    this.hooksInstalled = false;
  }
  async ensurePeer() {
    if (
      this.starting ||
      this.peer ||
      this.paused ||
      !this.localDevice ||
      !this.linkedDevices.length
    )
      return;
    this.starting = true;
    try {
      const { Peer } = await import("peerjs");
      if (this.paused || this.peer || !this.localDevice) return;
      const peer = new Peer(this.localDevice.peerId, peerOptions);
      this.peer = peer;
      peer.on("open", () => {
        this.connectTrustedDevices();
        this.reconnectTimer ??= setInterval(() => this.connectTrustedDevices(), 5e3);
      });
      peer.on("connection", (connection) => {
        // @ts-expect-error types lost in the 1.5.0 recovery
        const remote = this.linkedDevices.find((device) => device.peerId === connection.peer);
        // @ts-expect-error types lost in the 1.5.0 recovery
        if (!remote || this.localDevice.id.localeCompare(remote.id) < 0) {
          connection.close();
          return;
        }
        this.bindConnection(connection, remote, "host");
      });
      peer.on("error", (error) => {
        console.error("P2P sync service error:", error);
        if (error.type === "unavailable-id") {
          this.stopPeer();
          window.setTimeout(() => void this.ensurePeer(), 5e3);
          return;
        }
        if (error.type === "network" || error.type === "server-error")
          try {
            peer.reconnect();
          } catch (reconnectError) {
            console.error("Could not restore P2P signaling:", reconnectError);
          }
      });
    } catch (error) {
      console.error("Could not start automatic sync:", error);
      toast.error(t("Could not start automatic sync"));
    } finally {
      this.starting = false;
    }
  }
  connectTrustedDevices() {
    if (!this.peer || !this.localDevice || !this.peer.open) return;
    for (const device of this.linkedDevices)
      // @ts-expect-error types lost in the 1.5.0 recovery
      if (this.localDevice.id.localeCompare(device.id) < 0 && !this.connections.has(device.id))
        this.bindConnection(
          // @ts-expect-error types lost in the 1.5.0 recovery
          this.peer.connect(device.peerId, {
            reliable: true,
          }),
          device,
          "join",
        );
  }
  bindConnection(connection, remote, role) {
    const previous = this.connections.get(remote.id);
    if (previous && previous !== connection) {
      connection.close();
      return;
    }
    this.connections.set(remote.id, connection);
    const assembler = new SyncPacketAssembler();
    connection.on("open", () => {
      if (role !== "join" || !this.localDevice) return;
      (async () => {
        await sendSyncPacket(connection, {
          type: "hello",
          strategy: "merge",
          device: this.localDevice,
          snapshot: await createSyncSnapshot(),
        });
      })().catch((error) => this.reportConnectionError(error));
    });
    connection.on("data", (data) => {
      try {
        const packet = assembler.add(data);
        if (packet) this.handlePacket(connection, remote, role, packet);
      } catch (error) {
        this.reportConnectionError(error);
      }
    });
    connection.on("error", (error) => this.reportConnectionError(error));
    connection.on("close", () => {
      if (this.connections.get(remote.id) === connection) this.connections.delete(remote.id);
    });
  }
  async handlePacket(connection, remote, role, packet) {
    try {
      if (packet.type === "hello" && role === "host") {
        if (!isDeviceInfo(packet.device) || packet.device.id !== remote.id)
          throw new Error(t("The identity of the linked device does not match."));
        if (packet.strategy !== "merge" || !packet.snapshot)
          throw new Error(t("Automatic sync requires a copy to merge."));
        const merged = await createMergedSnapshot(packet.snapshot);
        await replaceDatabase(merged);
        await sendSyncPacket(connection, {
          type: "sync",
          device: this.localDevice,
          snapshot: merged,
        });
        this.remember(remote);
        return;
      }
      if (packet.type === "sync" && role === "join") {
        if (!isDeviceInfo(packet.device) || packet.device.id !== remote.id)
          throw new Error(t("The identity of the linked device does not match."));
        await replaceDatabase(packet.snapshot);
        this.remember(remote);
        await sendSyncPacket(connection, {
          type: "done",
          device: this.localDevice,
        });
        return;
      }
      if (packet.type === "done") {
        if (!isDeviceInfo(packet.device) || packet.device.id !== remote.id)
          throw new Error(t("The identity of the linked device does not match."));
        this.remember(remote);
        return;
      }
      if (packet.type === "change") {
        if (!isSyncChange(packet)) throw new Error(t("The received P2P change is not valid."));
        const changeKey = `${packet.table}:${packet.id}:${packet.changedAt}`;
        if (this.seenChanges.has(changeKey)) return;
        this.rememberSeen(changeKey);
        await applySyncChange(packet);
        this.remember(remote);
        await this.broadcastChange(packet, connection);
        return;
      }
      throw new Error(t("An unexpected response was received during sync."));
    } catch (error) {
      this.reportConnectionError(error);
    }
  }
  async broadcastChange(change, except) {
    try {
      const packet = await serializeSyncChange(change);
      const changeKey = `${packet.table}:${packet.id}:${packet.changedAt}`;
      this.rememberSeen(changeKey);
      for (const [deviceId, connection] of this.connections)
        if (connection !== except && connection.open) {
          await sendSyncPacket(connection, packet);
          // @ts-expect-error types lost in the 1.5.0 recovery
          const device = this.linkedDevices.find((linked) => linked.id === deviceId);
          if (device) this.remember(device);
        }
    } catch (error) {
      this.reportConnectionError(error);
    }
  }
  rememberSeen(key) {
    this.seenChanges.add(key);
    if (this.seenChanges.size > 2e3) {
      const oldest = this.seenChanges.values().next().value;
      if (oldest) this.seenChanges.delete(oldest);
    }
  }
  remember(device) {
    useSettings.getState().saveLinkedDevice({
      ...device,
      lastSyncedAt: Date.now(),
    });
  }
  reportConnectionError(error) {
    console.error("Error during automatic sync:", error);
    toast.error(error instanceof Error ? error.message : t("Could not sync the device"));
  }
  stopPeer() {
    if (this.reconnectTimer) clearInterval(this.reconnectTimer);
    this.reconnectTimer = null;
    for (const connection of this.connections.values()) connection.close();
    this.connections.clear();
    this.peer?.destroy();
    this.peer = null;
  }
};
export const continuousSyncService = new ContinuousSyncService();
