import { locale, t } from "@/lib/i18n";
import { desktopNotify, isDesktop } from "@/lib/desktop";
import { db } from "@/lib/db";
import {
  CHANNEL_ID,
  ensureAndroidChannel,
  getNotificationPermission,
  nextImmediateNotificationId,
  installNotificationRefreshHooks,
  cancelNativeRefresh,
  scheduleNativeRefresh,
  usesNativeNotifications,
} from "@/lib/native-notifications";
import { dueReminders, pageReminders, taskWarnings, warnText } from "@/lib/reminders";
import { useSettings } from "@/lib/settings";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useEffect } from "react";
import { toast } from "sonner";
export async function notify(title: string, body: string) {
  if (isDesktop) return desktopNotify(title, body);
  if (usesNativeNotifications()) {
    if ((await getNotificationPermission()) !== "granted") return;
    await ensureAndroidChannel();
    const notification = {
      id: nextImmediateNotificationId(),
      title,
      body,
      schedule: {
        at: new Date(Date.now() + 250),
      },
      ...(Capacitor.getPlatform() === "android"
        ? {
            channelId: CHANNEL_ID,
          }
        : {}),
    };
    await LocalNotifications.schedule({
      notifications: [notification],
    });
    return;
  }
  if (typeof Notification !== "undefined" && Notification.permission === "granted")
    new Notification(title, {
      body,
      icon: "/icons/icon-512.png",
    });
}

/** While the app is open, checks every 30s for reminders and advance task warnings. */
export function useReminders() {
  const taskWarnHours = useSettings((settings) => settings.taskWarnHours);
  useEffect(() => {
    let since = Date.now();
    const seen = new Set();
    const tick = async () => {
      const now = Date.now();
      try {
        const [events, allTasks, pages] = await Promise.all([
          db.events.toArray(),
          db.tasks.toArray(),
          db.pages.where("reminderAt").above(since).toArray(),
        ]);
        const tasks = allTasks.filter((task) => !task.deletedAt);
        for (const reminder of [
          ...taskWarnings(tasks, taskWarnHours, since, now),
          ...dueReminders(events, tasks, since, now),
          ...pageReminders(pages, since, now),
        ]) {
          if (seen.has(reminder.key)) continue;
          seen.add(reminder.key);
          if (reminder.kind === "warn") {
            const text = warnText(reminder.title, taskWarnHours);
            toast(text, {
              duration: 1e4,
            });
            if (!usesNativeNotifications())
              notify("Meld", text).catch((error) => {
                console.error("Could not show the notification:", error);
              });
            continue;
          }
          const when = new Date(reminder.start).toLocaleTimeString(locale, {
            hour: "2-digit",
            minute: "2-digit",
          });
          const description =
            reminder.kind === "page" && reminder.message
              ? reminder.message
              : `${reminder.kind === "event" ? t("Event") : reminder.kind === "page" ? t("Page") : t("Task")} · ${when}`;
          toast(reminder.title, {
            description,
            duration: 1e4,
          });
          if (!usesNativeNotifications())
            notify(reminder.title, description).catch((error) => {
              console.error("Could not show the notification:", error);
            });
        }
        since = now;
      } catch (error) {
        console.error("Could not check the reminders:", error);
        toast.error(t("Could not check the reminders."));
      }
    };
    installNotificationRefreshHooks();
    getNotificationPermission()
      .then((permission) => {
        if (permission === "granted") scheduleNativeRefresh();
      })
      .catch((error) => {
        console.error("Could not check the notification permission:", error);
      });
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") scheduleNativeRefresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    const id = setInterval(() => void tick(), 3e4);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cancelNativeRefresh();
    };
  }, [taskWarnHours]);
}
