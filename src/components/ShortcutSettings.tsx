import { t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import {
  assignShortcut,
  canUseKey,
  DEFAULT_SHORTCUTS,
  SHORTCUT_IDS,
  SHORTCUTS,
  shortcutText,
  type ShortcutId,
} from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

export function ShortcutSettings() {
  const shortcuts = useSettings((s) => s.shortcuts);
  const setShortcuts = useSettings((s) => s.setShortcuts);
  const [choosing, setChoosing] = useState<ShortcutId | null>(null);
  const onKeyDown = (event: KeyboardEvent, id: ShortcutId) => {
    if (
      choosing !== id ||
      ["Control", "Meta", "Shift", "Alt", "AltGraph", "Tab"].includes(event.key)
    )
      return;
    event.preventDefault();
    if (event.key === "Escape") return setChoosing(null);
    // Ctrl is always part of the shortcut, so it does not matter whether it is pressed now.
    const key = event.key.toLowerCase();
    if (!canUseKey(key)) {
      toast.error(t("That key is reserved for copying, writing or the browser. Choose another."));
      return;
    }
    setShortcuts(assignShortcut(shortcuts, id, key));
    setChoosing(null);
  };
  return (
    <div>
      <p className="px-3 pb-1 pt-2 text-xs text-muted-foreground">
        {t("They always start with Ctrl. Click one and press the new key.")}
      </p>
      {SHORTCUT_IDS.map((id) => (
        <div key={id} className="flex items-center gap-3 px-3 py-1.5">
          <span className="min-w-0 flex-1 text-[15px] font-medium">{SHORTCUTS[id].label}</span>
          <button
            type="button"
            onClick={() => setChoosing(choosing === id ? null : id)}
            onKeyDown={(event) => onKeyDown(event, id)}
            onBlur={() => setChoosing(null)}
            aria-label={t("Change the shortcut: {0}", SHORTCUTS[id].label)}
            className={cn(
              "h-9 min-w-24 rounded-xl bg-muted px-3 font-mono text-xs transition-colors hover:text-coral",
              choosing === id && "text-coral outline outline-2 outline-ring",
            )}
          >
            {choosing === id ? t("Press a key…") : shortcutText(shortcuts[id])}
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setShortcuts(DEFAULT_SHORTCUTS)}
        className="px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        {t("Restore the default shortcuts")}
      </button>
    </div>
  );
}
