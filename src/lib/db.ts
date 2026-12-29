import { language, t } from "@/lib/i18n";
import Dexie, { type EntityTable } from "dexie";
export type Id = string;
export interface Page {
  id: Id;
  title: string;
  icon: string;
  cover?: string | null;
  html: string;
  markdown: string;
  folderId: Id | null;
  tagIds: Id[];
  pinned: 0 | 1;
  reminderAt?: number | null;
  reminderMessage?: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}
export type Priority = 1 | 2 | 3 | 4;
export type Repeat =
  "none" | "daily" | "weekdays" | "weekends" | "weekly" | "monthly" | "yearly" | "custom";
export interface Subtask {
  id: Id;
  title: string;
  done: boolean;
}
export interface Task {
  id: Id;
  title: string;
  notes: string;
  due: number | null; // epoch ms
  hasTime: boolean;
  priority: Priority;
  subtasks: Subtask[];
  pinned?: boolean;
  tagIds: Id[];
  folderId: Id | null;
  status: "todo" | "done";
  completedAt: number | null;
  repeat: Repeat;
  repeatEveryDays?: number;
  order: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}
export interface CalendarEvent {
  id: Id;
  title: string;
  kind?: "event" | "reminder";
  start: number;
  end: number;
  allDay: boolean;
  color: string;
  repeat: Repeat;
  description: string;
  tagIds: Id[];
  reminderMinutes: number | null;
  createdAt: number;
  updatedAt: number;
}
export interface Folder {
  id: Id;
  name: string;
  icon: string;
  color: string;
  parentId: Id | null;
  createdAt: number;
  updatedAt?: number;
}
export interface Tag {
  id: Id;
  name: string;
  color: string;
  createdAt: number;
}
export interface JournalEntry {
  id: string; // yyyy-mm-dd
  html: string;
  markdown: string;
  mood: string | null;
  updatedAt: number;
}
export interface Attachment {
  id: Id;
  blob: Blob;
  type: string;
  name: string;
  createdAt: number;
}
/** Something of Meld that a chat message points to with "@". */
export interface ItemRef {
  kind: "page" | "task" | "event" | "schedule" | "board";
  id: Id;
  title: string;
}
export interface StoredChatMessage {
  id: Id;
  role: "user" | "assistant";
  text: string;
  mentions?: ItemRef[];
}
export interface StoredChat {
  id: Id;
  title: string;
  messages: StoredChatMessage[];
  updatedAt: number;
}
export interface Template {
  id: Id;
  title: string;
  description: string;
  icon: string;
  category: string;
  html: string;
  markdown: string;
  isBuiltin: boolean;
  createdAt: number;
}
export interface SavedLink {
  id: Id;
  url: string;
  title: string;
  description: string;
  favicon?: string | null;
  image?: string | null;
  action?: string | null;
  timeframe?: string | null;
  targetDate?: number | null;
  done: boolean;
  tagIds?: Id[];
  createdAt: number;
  updatedAt: number;
}
/** Position and size are in board units. Lines and arrows can have a negative size. */
export interface BoardItem {
  id: Id;
  type: "stroke" | "note" | "text" | "image" | "rect" | "ellipse" | "arrow";
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Stroke width, or font size of a text. */
  size: number;
  text?: string;
  /** Strokes: x, y, x, y… relative to the position. */
  points?: number[];
  /** Images: "attachment:<id>". */
  src?: string;
}
export interface Board {
  id: Id;
  title: string;
  items: BoardItem[];
  createdAt: number;
  updatedAt: number;
}
/** How the user organizes an issue or pull request. Nothing of this is sent to GitHub. */
export interface GithubItem {
  /** "owner/repo#number" */
  id: string;
  priority: Priority;
  status: "todo" | "doing" | "done";
  updatedAt: number;
}
export interface Habit {
  id: Id;
  title: string;
  icon: string;
  color: string;
  targetDaysPerWeek: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}
export interface HabitLog {
  id: Id;
  habitId: Id;
  date: string; // yyyy-mm-dd
  completed: boolean;
  completedAt?: number;
  updatedAt?: number;
}
export interface Schedule {
  id: Id;
  title: string;
  description?: string;
  columns: string[];
  rows: { label: string; cells: string[] }[];
  aiRead: boolean;
  aiWrite: boolean;
  createdAt?: number;
  updatedAt: number;
}
export type TrashKind =
  "chat" | "habit" | "event" | "schedule" | "board" | "link" | "template" | "folder" | "tag";
/** Something deleted, with all it needs to come back. */
export interface TrashEntry {
  /** "kind:id" */
  id: string;
  kind: TrashKind;
  title: string;
  icon?: string | undefined;
  deletedAt: number;
  updatedAt: number;
  /** Deleted records of each table. */
  rows: Record<string, object[]>;
  /** Ids of what was inside the folder or had the tag, by table. */
  uses?: Record<string, Id[]>;
}
export interface SyncTombstone {
  id: string;
  table: string;
  recordId: Id;
  deletedAt: number;
}
/** First page of a new installation. */
const WELCOME_PAGE = {
  en: {
    html: `<h1>Welcome to Meld 👋</h1><p>Your personal organizer. Everything is saved locally; if you want, you can sync directly with your other devices from Settings.</p><h2>First steps</h2><ul><li><p>Type <strong>/</strong> in a page to insert headings, lists, tables, formulas…</p></li><li><p>Use <strong>[[</strong> to link to another page.</p></li><li><p>Organize everything with <strong>Folders</strong> and <strong>Tags</strong>.</p></li><li><p>Plan in <strong>Tasks</strong> and <strong>Calendar</strong>.</p></li><li><p>Turn on the <strong>Journal</strong> from the menu if you want to write every day.</p></li></ul><h2>AI assistant</h2><p>Add your key in <strong>Settings</strong> and ask it to create tasks, pages or events for you. Use the wrench to choose which sections it can access.</p><p>You can delete this page whenever you like.</p>`,
    markdown: `# Welcome to Meld 👋

Your personal organizer. Everything is saved locally; if you want, you can sync directly with your other devices from Settings.

## First steps
- Type **/** in a page to insert headings, lists, tables, formulas…
- Use **[[** to link to another page.
- Organize everything with **Folders** and **Tags**.
- Plan in **Tasks** and **Calendar**.
- Turn on the **Journal** from the menu if you want to write every day.

## AI assistant
Add your key in **Settings** and ask it to create tasks, pages or events for you. Use the wrench to choose which sections it can access.

You can delete this page whenever you like.`,
  },
  es: {
    html: `<h1>Bienvenido a Meld 👋</h1><p>Tu organizador personal. Todo se guarda localmente; si quieres, puedes sincronizar directamente con tus otros dispositivos desde Ajustes.</p><h2>Primeros pasos</h2><ul><li><p>Escribe <strong>/</strong> en una página para insertar títulos, listas, tablas, fórmulas…</p></li><li><p>Usa <strong>[[</strong> para enlazar a otra página.</p></li><li><p>Organiza todo en <strong>Carpetas</strong> y <strong>Tags</strong>.</p></li><li><p>Planifica en <strong>Tareas</strong> y <strong>Calendario</strong>.</p></li><li><p>Activa el <strong>Diario</strong> desde el menú si quieres escribir cada día.</p></li></ul><h2>Asistente IA</h2><p>Añade tu clave en <strong>Ajustes</strong> y pídele que cree tareas, páginas o eventos por ti. Con la llave inglesa eliges a qué secciones puede acceder.</p><p>Puedes borrar esta página cuando quieras.</p>`,
    markdown: `# Bienvenido a Meld 👋

Tu organizador personal. Todo se guarda localmente; si quieres, puedes sincronizar directamente con tus otros dispositivos desde Ajustes.

## Primeros pasos
- Escribe **/** en una página para insertar títulos, listas, tablas, fórmulas…
- Usa **[[** para enlazar a otra página.
- Organiza todo en **Carpetas** y **Tags**.
- Planifica en **Tareas** y **Calendario**.
- Activa el **Diario** desde el menú si quieres escribir cada día.

## Asistente IA
Añade tu clave en **Ajustes** y pídele que cree tareas, páginas o eventos por ti. Con la llave inglesa eliges a qué secciones puede acceder.

Puedes borrar esta página cuando quieras.`,
  },
};
export const BUILTIN_TEMPLATES: Omit<Template, "html" | "markdown">[] = [
  {
    id: "builtin-meeting-1-1",
    title: t("1:1 meeting"),
    description: t("Goals, topics, notes and action items."),
    icon: "🤝",
    category: t("Work"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-gratitude-journal",
    title: t("Gratitude and reflection journal"),
    description: t("Gratitude, the best moment and a lesson learned."),
    icon: "🌱",
    category: "Personal",
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-weekly-planning",
    title: t("Weekly planning"),
    description: t("Priorities, day-by-day plan and follow-up."),
    icon: "🗓️",
    category: t("Organization"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-recipe",
    title: t("Cooking recipe"),
    description: t("Time, servings, ingredients and preparation."),
    icon: "🍲",
    category: "Personal",
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-brainstorm",
    title: t("Brainstorming"),
    description: t("Trigger question, ideas, voting and next steps."),
    icon: "💡",
    category: t("Work"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-daily-planner",
    title: t("Daily planner"),
    description: t("Top three priorities, schedule and end-of-day review."),
    icon: "☀️",
    category: t("Organization"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-project",
    title: t("Project plan"),
    description: t("Goal, scope, milestones, risks and next steps."),
    icon: "🚀",
    category: t("Work"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-study-notes",
    title: t("Study notes"),
    description: t("Key ideas, questions and summary, Cornell style."),
    icon: "🎓",
    category: t("Study"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-reading-notes",
    title: t("Book notes"),
    description: t("Ideas, quotes and what you take from a book."),
    icon: "📚",
    category: t("Study"),
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-budget",
    title: t("Monthly budget"),
    description: t("Income, fixed costs, spending and savings."),
    icon: "💰",
    category: "Personal",
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-trip",
    title: t("Trip planner"),
    description: t("Bookings, day-by-day plan, luggage and costs."),
    icon: "✈️",
    category: "Personal",
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-workout",
    title: t("Workout log"),
    description: t("Weekly routine, sets, weights and progress."),
    icon: "🏋️",
    category: "Personal",
    isBuiltin: true,
    createdAt: 0,
  },
  {
    id: "builtin-decision",
    title: t("Decision record"),
    description: t("Options, pros and cons, and why you chose one."),
    icon: "⚖️",
    category: t("Work"),
    isBuiltin: true,
    createdAt: 0,
  },
];
export class MeldDB extends Dexie {
  declare pages: EntityTable<Page, "id">;
  declare tasks: EntityTable<Task, "id">;
  declare links: EntityTable<SavedLink, "id">;
  declare events: EntityTable<CalendarEvent, "id">;
  declare folders: EntityTable<Folder, "id">;
  declare tags: EntityTable<Tag, "id">;
  declare journal: EntityTable<JournalEntry, "id">;
  declare attachments: EntityTable<Attachment, "id">;
  declare chats: EntityTable<StoredChat, "id">;
  declare templates: EntityTable<Template, "id">;
  declare syncTombstones: EntityTable<SyncTombstone, "id">;
  declare habits: EntityTable<Habit, "id">;
  declare habitLogs: EntityTable<HabitLog, "id">;
  declare schedules: EntityTable<Schedule, "id">;
  declare boards: EntityTable<Board, "id">;
  declare githubItems: EntityTable<GithubItem, "id">;
  declare trash: EntityTable<TrashEntry, "id">;
  constructor() {
    super("meld");
    this.version(1).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt",
      events: "id, start, end, *tagIds",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
    });
    this.version(2).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt",
      events: "id, start, end, *tagIds",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
    });
    this.version(3).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
    });
    this.version(4).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
    });
    this.version(5).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
      syncTombstones: "id, table, recordId, deletedAt",
    });
    this.version(6).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      links: "++id, action, timeframe, folderId, *tagIds, done, createdAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
      syncTombstones: "id, table, recordId, deletedAt",
    });
    this.version(7).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      links: "++id, action, timeframe, folderId, *tagIds, done, createdAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
      syncTombstones: "id, table, recordId, deletedAt",
      habits: "id, archived, createdAt",
      habitLogs: "id, habitId, date, [habitId+date]",
    });
    this.version(8).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      links: "++id, action, timeframe, folderId, *tagIds, done, createdAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
      syncTombstones: "id, table, recordId, deletedAt",
      habits: "id, archived, createdAt, updatedAt",
      habitLogs: "id, habitId, date, [habitId+date], updatedAt",
    });
    this.version(9).stores({
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt",
      tasks: "id, status, due, priority, folderId, *tagIds, order, updatedAt, deletedAt",
      links: "++id, action, timeframe, folderId, *tagIds, done, createdAt",
      events: "id, start, end, *tagIds, updatedAt",
      folders: "id, parentId, name",
      tags: "id, &name",
      journal: "id, updatedAt",
      attachments: "id",
      chats: "id, updatedAt",
      templates: "id, title, category, isBuiltin, createdAt",
      syncTombstones: "id, table, recordId, deletedAt",
      habits: "id, archived, createdAt, updatedAt",
      habitLogs: "id, habitId, date, [habitId+date], updatedAt",
      schedules: "id, title, updatedAt",
    });
    this.version(10).stores({
      boards: "id, updatedAt",
      githubItems: "id",
      // Reminders are checked every 30 seconds: with the index, that no longer reads every page.
      pages: "id, title, folderId, *tagIds, pinned, updatedAt, deletedAt, reminderAt",
    });
    this.version(11).stores({ trash: "id, deletedAt" });
    this.on("populate", (tx) => {
      const now = Date.now();
      tx.table("pages").add(
        newPage({
          title: t("Welcome to Meld"),
          icon: "👋",
          ...WELCOME_PAGE[language],
          pinned: 1,
        }),
      );
      tx.table("tasks").bulkAdd([
        newTask({
          title: t("Explore Meld"),
          priority: 2,
          due: now,
          order: now,
        }),
        newTask({
          title: t("Set up your AI assistant in Settings"),
          priority: 3,
          order: now + 1,
        }),
      ]);
    });
  }
}
export const db = new MeldDB();
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
export function newPage(partial: Partial<Page> = {}): Page {
  const now = Date.now();
  return {
    id: uid(),
    title: "",
    icon: "📄",
    cover: null,
    html: "",
    markdown: "",
    folderId: null,
    tagIds: [],
    pinned: 0,
    reminderAt: null,
    reminderMessage: null,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}
export function newTask(partial: Partial<Task> = {}): Task {
  const now = Date.now();
  return {
    id: uid(),
    title: "",
    notes: "",
    due: null,
    hasTime: false,
    priority: 4,
    subtasks: [],
    pinned: false,
    tagIds: [],
    folderId: null,
    status: "todo",
    completedAt: null,
    repeat: "none",
    order: now,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}
export const GEM_COLORS = [
  {
    name: t("Emerald"),
    value: "#10b981",
  },
  {
    name: "Coral",
    value: "#ff7058",
  },
  {
    name: t("Cyan"),
    value: "#06b6d4",
  },
  {
    name: t("Amber Gold"),
    value: "#f59e0b",
  },
  {
    name: t("Purple"),
    value: "#d946ef",
  },
  {
    name: t("Cobalt"),
    value: "#3b82f6",
  },
  {
    name: t("Pink"),
    value: "#ec4899",
  },
  {
    name: t("Lime"),
    value: "#84cc16",
  },
  {
    name: t("Orange"),
    value: "#f97316",
  },
  {
    name: t("Frosted White"),
    value: "#f1f5f9",
  },
];
export const GEM_COLOR_VALUES = GEM_COLORS.map(({ value }) => value);
export const TAG_COLORS = [
  "oklch(0.72 0.15 40)",
  "oklch(0.78 0.14 75)",
  "oklch(0.72 0.14 155)",
  "oklch(0.7 0.11 240)",
  "oklch(0.68 0.15 300)",
  "oklch(0.7 0.16 350)",
  "oklch(0.65 0.02 150)",
  ...GEM_COLOR_VALUES,
];
export async function ensureTag(name: string): Promise<Tag> {
  const clean = name.trim().replace(/^#/, "");
  const existing = await db.tags.where("name").equalsIgnoreCase(clean).first();
  if (existing) return existing;
  const count = await db.tags.count();
  const tag: Tag = {
    id: uid(),
    name: clean,
    color: TAG_COLORS[count % TAG_COLORS.length] ?? "oklch(0.72 0.15 40)",
    createdAt: Date.now(),
  };
  await db.tags.add(tag);
  return tag;
}
