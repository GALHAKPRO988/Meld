import { t } from "@/lib/i18n";
import { GlassSheet } from "@/components/glass/Glass";
import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
export const pad = (value) => String(value).padStart(2, "0");
export function toInputValue(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
export function tomorrowAtNine() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return toInputValue(date.getTime());
}
export function PageReminderSheet({ open, reminderAt, reminderMessage, onClose, onSave }: any) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValue(toInputValue(reminderAt ?? Date.now() + 36e5));
    setMessage(reminderMessage);
  }, [open, reminderAt, reminderMessage]);
  const persist = async (timestamp, nextMessage) => {
    setSaving(true);
    try {
      await onSave(timestamp, timestamp === null ? "" : nextMessage.trim());
      toast.success(timestamp === null ? t("Reminder deleted") : t("Reminder saved"));
      onClose();
    } catch (error) {
      console.error("Could not save the page reminder:", error);
      toast.error(t("Could not save the reminder"));
    } finally {
      setSaving(false);
    }
  };
  const save = () => {
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
      toast.error(t("Choose a future date and time"));
      return;
    }
    persist(timestamp, message);
  };
  return (
    <GlassSheet open={open} onClose={onClose} title={t("Page reminder")}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t("You will get a notification at the chosen time.")}
        </p>
        <label className="block text-sm font-medium">
          {t("Date and time")}
          <input
            autoFocus
            type="datetime-local"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="glass mt-1.5 h-11 w-full rounded-2xl px-3 text-sm outline-none [color-scheme:dark]"
          />
        </label>
        <label className="block text-sm font-medium">
          {t("Message (optional)")}
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t("E.g. Call Martha")}
            rows={3}
            className="glass mt-1.5 w-full resize-y rounded-2xl px-3 py-2 text-sm outline-none"
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            {t("It will appear in the notification next to the page title.")}
          </span>
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setValue(toInputValue(Date.now() + 36e5))}
            className="h-9 rounded-xl bg-muted px-3 text-xs font-medium"
          >
            {t("In one hour")}
          </button>
          <button
            type="button"
            onClick={() => setValue(tomorrowAtNine())}
            className="h-9 rounded-xl bg-muted px-3 text-xs font-medium"
          >
            {t("Tomorrow, 9:00")}
          </button>
        </div>
        <div className="flex gap-2">
          {reminderAt !== null && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist(null, "")}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-muted text-sm font-medium"
            >
              <BellOff className="h-4 w-4" />
              {t("Remove")}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Bell className="h-4 w-4" />
            {t("Save")}
          </button>
        </div>
      </div>
    </GlassSheet>
  );
}
