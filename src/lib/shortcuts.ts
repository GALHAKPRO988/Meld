import { t } from "@/lib/i18n";

/** Shortcuts always need Ctrl (Cmd on Mac), so only the key is stored. */
export const SHORTCUTS = {
  search: { label: t("Search everything"), key: "f" },
  chat: { label: t("Open or close the AI chat"), key: "j" },
  newTask: { label: t("New task"), key: "k" },
  newPage: { label: t("New page"), key: "p" },
  newBoard: { label: t("New board"), key: "o" },
  calendar: { label: t("Open the calendar"), key: "g" },
  sidebar: { label: t("Collapse or expand the sidebar"), key: "\\" },
  settings: { label: t("Open settings"), key: "," },
} as const;

export type ShortcutId = keyof typeof SHORTCUTS;

export const SHORTCUT_IDS = Object.keys(SHORTCUTS) as ShortcutId[];

export const DEFAULT_SHORTCUTS = Object.fromEntries(
  SHORTCUT_IDS.map((id) => [id, SHORTCUTS[id].key]),
) as Record<ShortcutId, string>;

/** Copy, paste, undo and text formatting, plus the keys that browsers keep for themselves. */
const RESERVED_KEYS = "acvxyzbiuentwr";

export const canUseKey = (key: string) =>
  key.length === 1 && key.trim() !== "" && !RESERVED_KEYS.includes(key.toLowerCase());

type KeyPress = Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "key" | "code">;

export function shortcutFor(
  event: KeyPress,
  shortcuts: Record<ShortcutId, string>,
): ShortcutId | undefined {
  if (!(event.ctrlKey || event.metaKey)) return undefined;
  // Many layouts, the Spanish one included, only type "\" with AltGr, which arrives as Ctrl + Alt.
  const key = event.code === "Backslash" ? "\\" : event.key.toLowerCase();
  if (key !== "\\" && (event.altKey || event.shiftKey)) return undefined;
  return SHORTCUT_IDS.find((id) => shortcuts[id] === key);
}

/** Two actions never share a key: the action that had it gets the old key of this one. */
export function assignShortcut(
  shortcuts: Record<ShortcutId, string>,
  id: ShortcutId,
  key: string,
): Record<ShortcutId, string> {
  const next = { ...shortcuts };
  const other = SHORTCUT_IDS.find((item) => item !== id && shortcuts[item] === key);
  if (other) next[other] = shortcuts[id];
  next[id] = key;
  return next;
}

export const shortcutText = (key: string) =>
  `${/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl"} + ${key.toUpperCase()}`;
