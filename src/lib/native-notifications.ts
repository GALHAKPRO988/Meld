import { locale, t } from "@/lib/i18n";
import { isDesktop } from "@/lib/desktop";
import { db } from "@/lib/db";
import { dueReminders, pageReminders, taskWarnings, warnText } from "@/lib/reminders";
import { useSettings } from "@/lib/settings";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { toast } from "sonner";
let refreshHooksInstalled = false;
let refreshTimeout: ReturnType<typeof setTimeout> | null = null;
export function scheduleNativeRefresh() {
  if (refreshTimeout) clearTimeout(refreshTimeout);
  refreshTimeout = setTimeout(() => {
    refreshTimeout = null;
    syncNativeReminders(useSettings.getState().taskWarnHours).catch((error) => {
      console.error("Could not update the local reminders:", error);
      toast.error(t("Could not update the calendar reminders."));
    });
  }, 400);
}
export function cancelNativeRefresh() {
  if (refreshTimeout) clearTimeout(refreshTimeout);
  refreshTimeout = null;
}
export function installNotificationRefreshHooks() {
  if (refreshHooksInstalled) return;
  refreshHooksInstalled = true;
  for (const name of ["events", "tasks", "pages"]) {
    const table = db.table(name);
    table.hook("creating", (_key, _record, transaction) => {
      transaction.on("complete", scheduleNativeRefresh);
    });
    table.hook("updating", (_changes, _key, _record, transaction) => {
      transaction.on("complete", scheduleNativeRefresh);
    });
    table.hook("deleting", (_key, _record, transaction) => {
      transaction.on("complete", scheduleNativeRefresh);
    });
  }
}
export const CHANNEL_ID = "meld-reminders";
export const SCHEDULE_WINDOW_DAYS = 45;
export const MAX_SCHEDULED_REMINDERS = 60;
export const MANAGED_MARKER = "meld-reminder";
let channelCreated = false;
let immediateNotificationId = 15e8;
export function nextImmediateNotificationId() {
  immediateNotificationId =
    immediateNotificationId >= 2147483647 ? 15e8 : immediateNotificationId + 1;
  return immediateNotificationId;
}
export function usesNativeNotifications() {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}
export async function getNotificationPermission() {
  if (isDesktop) return "granted";
  if (usesNativeNotifications()) return (await LocalNotifications.checkPermissions()).display;
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission === "default" ? "prompt" : Notification.permission;
}
export async function requestNotificationPermission() {
  if (isDesktop) return "granted";
  if (usesNativeNotifications()) return (await LocalNotifications.requestPermissions()).display;
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.requestPermission().then((permission) =>
    permission === "default" ? "prompt" : permission,
  );
}
export async function ensureAndroidChannel() {
  if (!usesNativeNotifications() || Capacitor.getPlatform() !== "android" || channelCreated) return;
  const { channels } = await LocalNotifications.listChannels();
  if (!channels.some((channel) => channel.id === CHANNEL_ID))
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: t("Meld reminders"),
      description: t("Notifications for your calendar events and tasks"),
      importance: 4,
      vibration: true,
    });
  channelCreated = true;
}
export function stableNotificationId(key, used) {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index++) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  let id = (hash >>> 0) % 1e9 || 1;
  while (used.has(id)) id = (id % 1e9) + 1;
  used.add(id);
  return id;
}
export function isManagedNotification(extra) {
  return Boolean(
    extra && typeof extra === "object" && Reflect.get(extra, "managedBy") === MANAGED_MARKER,
  );
}
export async function syncNativeReminders(taskWarnHours) {
  if (!usesNativeNotifications() || (await getNotificationPermission()) !== "granted") return;
  await ensureAndroidChannel();
  const now = Date.now();
  const until = now + SCHEDULE_WINDOW_DAYS * 864e5;
  const [events, storedTasks, storedPages] = await Promise.all([
    db.events.toArray(),
    db.tasks.toArray(),
    db.pages.where("reminderAt").above(now).toArray(),
  ]);
  const tasks = storedTasks.filter((task) => !task.deletedAt);
  const pages = storedPages.filter((page) => !page.deletedAt);
  const reminders = [
    ...dueReminders(events, tasks, now, until),
    ...pageReminders(pages, now, until),
    ...taskWarnings(tasks, taskWarnHours, now, until),
  ]
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED_REMINDERS);
  const previous = (await LocalNotifications.getPending()).notifications.filter((notification) =>
    isManagedNotification(notification.extra),
  );
  if (previous.length)
    await LocalNotifications.cancel({
      notifications: previous.map(({ id }) => ({
        id,
      })),
    });
  if (!reminders.length) return;
  const usedIds = new Set();
  const notifications = reminders.map((reminder) => {
    const time = new Date(reminder.start).toLocaleString(locale, {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      id: stableNotificationId(reminder.key, usedIds),
      title: reminder.kind === "warn" ? t("Meld · upcoming task") : reminder.title,
      body:
        reminder.kind === "warn"
          ? warnText(reminder.title, taskWarnHours)
          : reminder.kind === "page" && reminder.message
            ? reminder.message
            : `${reminder.kind === "event" ? t("Event") : reminder.kind === "page" ? t("Page") : t("Task")} · ${time}`,
      schedule: {
        at: new Date(reminder.at),
      },
      isExactNotification: false,
      extra: {
        managedBy: MANAGED_MARKER,
        key: reminder.key,
      },
      ...(Capacitor.getPlatform() === "android"
        ? {
            channelId: CHANNEL_ID,
          }
        : {}),
    };
  });
  await LocalNotifications.schedule({
    notifications,
  });
}
