import { GlassSegmented, GlassSheet } from "@/components/glass/Glass";
import { locale, t } from "@/lib/i18n";
import { importPhoneCalendars, readPhoneCalendars, type PhoneCalendar } from "@/lib/phone-calendar";
import { useSettings } from "@/lib/settings";
import { CalendarArrowDown, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

function showError(error: unknown) {
  console.error("Could not import the calendar of the phone:", error);
  const denied = error instanceof Object && Reflect.get(error, "code") === "DENIED";
  toast.error(
    denied
      ? t("Meld needs permission to read your calendar. Allow it in the settings of Android.")
      : t("Could not import the calendar of the phone."),
  );
}

export function PhoneCalendarSettings() {
  const deviceId = useSettings((state) => state.deviceId);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [calendars, setCalendars] = useState<PhoneCalendar[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<"merge" | "replace">("merge");

  const start = async () => {
    setBusy(true);
    try {
      const found = await readPhoneCalendars();
      if (!found.length) {
        toast(t("There are no calendars on this phone."));
        return;
      }
      setCalendars(found);
      setSelected(found.filter((calendar) => calendar.visible).map((calendar) => calendar.id));
      setMode("merge");
      setOpen(true);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      const count = await importPhoneCalendars(selected, mode, deviceId);
      setOpen(false);
      toast.success(
        count === 1
          ? t("1 event imported")
          : t("{0} events imported", count.toLocaleString(locale)),
      );
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void start()}
        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-muted disabled:opacity-60"
      >
        <CalendarArrowDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">{t("Import the phone calendar")}</span>
          <span className="block text-xs text-muted-foreground">
            {t("Copies its events to Meld. The calendar of the phone does not change.")}
          </span>
        </span>
        {busy && <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />}
      </button>
      <GlassSheet
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t("Import the phone calendar")}
      >
        <div className="flex flex-col gap-4">
          <div className="no-scrollbar flex max-h-[40dvh] flex-col gap-1 overflow-y-auto">
            {calendars.map((calendar) => (
              <label
                key={calendar.id}
                className="flex items-center gap-3 rounded-2xl bg-muted/50 px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(calendar.id)}
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, calendar.id]
                        : current.filter((id) => id !== calendar.id),
                    )
                  }
                  className="h-5 w-5 shrink-0"
                  style={{ accentColor: calendar.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">
                    {calendar.name || t("Untitled")}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {calendar.account}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <GlassSegmented
            layoutId="phone-calendar-mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "merge", label: t("Merge") },
              { value: "replace", label: t("Replace") },
            ]}
          />
          <p className="text-sm text-muted-foreground">
            {mode === "merge"
              ? t("Adds the events of the phone to the ones in Meld, without repeating them.")
              : t(
                  "The events in Meld move to the trash and the ones of the phone take their place.",
                )}
          </p>
          <button
            type="button"
            disabled={busy || !selected.length}
            onClick={() => void run()}
            className={`h-11 rounded-2xl text-sm font-semibold disabled:opacity-40 ${
              mode === "replace"
                ? "bg-destructive text-destructive-foreground"
                : "bg-primary text-primary-foreground"
            }`}
          >
            {busy ? t("Importing…") : t("Import")}
          </button>
        </div>
      </GlassSheet>
    </>
  );
}
