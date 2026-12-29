import { t } from "@/lib/i18n";
import type { Editor } from "@tiptap/react";
import {
  Bell,
  CircleCheck,
  CircleCheckBig,
  CodeXml,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  OctagonX,
  Quote,
  Sigma,
  SquareChevronRight,
  SquareSigma,
  Table,
  TriangleAlert,
  Type,
  type LucideIcon,
} from "lucide-react";
export type SlashAction =
  | {
      type: "run";
      run: (e: Editor) => void;
    }
  | {
      type: "image";
    }
  | {
      type: "math";
      kind: "inline" | "block";
    }
  | {
      type: "pageLink";
    }
  | {
      type: "task";
    }
  | {
      type: "reminder";
    };
export interface SlashItem {
  id: string;
  label: string;
  hint: string;
  keywords: string;
  icon: LucideIcon;
  action: SlashAction;
}
const run = (fn: (e: Editor) => void): SlashAction => ({
  type: "run",
  run: fn,
});
export const SLASH_ITEMS: SlashItem[] = [
  {
    id: "p",
    label: t("Text"),
    hint: t("Normal paragraph"),
    keywords: "texto parrafo paragraph text",
    icon: Type,
    action: run((e) => e.chain().focus().setParagraph().run()),
  },
  {
    id: "h1",
    label: t("Heading 1"),
    hint: t("Large heading"),
    keywords: "titulo h1 heading",
    icon: Heading1,
    action: run((e) =>
      e
        .chain()
        .focus()
        .setHeading({
          level: 1,
        })
        .run(),
    ),
  },
  {
    id: "h2",
    label: t("Heading 2"),
    hint: t("Medium heading"),
    keywords: "titulo h2 heading",
    icon: Heading2,
    action: run((e) =>
      e
        .chain()
        .focus()
        .setHeading({
          level: 2,
        })
        .run(),
    ),
  },
  {
    id: "h3",
    label: t("Heading 3"),
    hint: t("Small heading"),
    keywords: "titulo h3 heading",
    icon: Heading3,
    action: run((e) =>
      e
        .chain()
        .focus()
        .setHeading({
          level: 3,
        })
        .run(),
    ),
  },
  {
    id: "ul",
    label: t("List"),
    hint: t("Bulleted list"),
    keywords: "lista puntos vinetas list bullets bullet",
    icon: List,
    action: run((e) => e.chain().focus().toggleBulletList().run()),
  },
  {
    id: "ol",
    label: t("Numbered list"),
    hint: "1, 2, 3…",
    keywords: "lista numerada ordered numbered list",
    icon: ListOrdered,
    action: run((e) => e.chain().focus().toggleOrderedList().run()),
  },
  {
    id: "task",
    label: t("Task"),
    hint: t("Also in your tasks"),
    keywords: "tarea pendiente task todo",
    icon: CircleCheckBig,
    action: {
      type: "task",
    },
  },
  {
    id: "todo",
    label: t("Task list"),
    hint: "Checklist",
    keywords: "tareas checklist todo tasks",
    icon: ListChecks,
    action: run((e) => e.chain().focus().toggleTaskList().run()),
  },
  {
    id: "quote",
    label: t("Quote"),
    hint: t("Quote block"),
    keywords: "cita quote",
    icon: Quote,
    action: run((e) => e.chain().focus().toggleBlockquote().run()),
  },
  {
    id: "code",
    label: t("Code"),
    hint: t("Highlighted block"),
    keywords: "codigo code",
    icon: CodeXml,
    action: run((e) => e.chain().focus().toggleCodeBlock().run()),
  },
  {
    id: "table",
    label: t("Table"),
    hint: t("3 × 3 with header"),
    keywords: "tabla table",
    icon: Table,
    action: run((e) =>
      e
        .chain()
        .focus()
        .insertTable({
          rows: 3,
          cols: 3,
          withHeaderRow: true,
        })
        .run(),
    ),
  },
  {
    id: "c-info",
    label: t("Info callout"),
    hint: t("Blue callout"),
    keywords: "callout info aviso nota note",
    icon: Info,
    action: run((e) => e.chain().focus().setCallout("info").run()),
  },
  {
    id: "c-warn",
    label: t("Warning callout"),
    hint: t("Amber callout"),
    keywords: "callout warning cuidado caution",
    icon: TriangleAlert,
    action: run((e) => e.chain().focus().setCallout("warning").run()),
  },
  {
    id: "c-ok",
    label: t("Success callout"),
    hint: t("Green callout"),
    keywords: "callout success exito",
    icon: CircleCheck,
    action: run((e) => e.chain().focus().setCallout("success").run()),
  },
  {
    id: "c-err",
    label: t("Error callout"),
    hint: t("Red callout"),
    keywords: "callout error peligro danger",
    icon: OctagonX,
    action: run((e) => e.chain().focus().setCallout("error").run()),
  },
  {
    id: "toggle",
    label: t("Toggle"),
    hint: t("Collapsible content"),
    keywords: "toggle desplegable details",
    icon: SquareChevronRight,
    action: run((e) => e.chain().focus().setDetails().run()),
  },
  {
    id: "math",
    label: t("Formula"),
    hint: t("Inline LaTeX"),
    keywords: "formula math latex katex",
    icon: Sigma,
    action: {
      type: "math",
      kind: "inline",
    },
  },
  {
    id: "mathb",
    label: t("Block formula"),
    hint: t("Centered LaTeX"),
    keywords: "formula bloque math latex block",
    icon: SquareSigma,
    action: {
      type: "math",
      kind: "block",
    },
  },
  {
    id: "img",
    label: t("Image"),
    hint: t("From your device"),
    keywords: "imagen foto image photo picture",
    icon: ImagePlus,
    action: {
      type: "image",
    },
  },
  {
    id: "reminder",
    label: t("Reminder"),
    hint: t("Callout for this page"),
    keywords: "recordatorio aviso alarma campana reminder alarm bell",
    icon: Bell,
    action: {
      type: "reminder",
    },
  },
  {
    id: "hr",
    label: t("Divider"),
    hint: t("Horizontal line"),
    keywords: "linea separador hr divider line",
    icon: Minus,
    action: run((e) => e.chain().focus().setHorizontalRule().run()),
  },
  {
    id: "link",
    label: t("Link to page"),
    hint: t("You can also type [["),
    keywords: "enlace pagina link interno internal page",
    icon: FileText,
    action: {
      type: "pageLink",
    },
  },
];
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
export function filterSlash(query: string): SlashItem[] {
  const q = norm(query);
  if (!q) return SLASH_ITEMS;
  return SLASH_ITEMS.filter((i) => norm(i.label).includes(q) || norm(i.keywords).includes(q));
}
