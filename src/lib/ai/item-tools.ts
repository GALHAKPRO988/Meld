import { boardBounds } from "@/lib/boards";
import { db, uid, type BoardItem, type ItemRef } from "@/lib/db";
import { t } from "@/lib/i18n";
import { KIND_SECTION } from "@/lib/kinds";
import { htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import type { AccessMap } from "@/lib/settings";
import { tool, type Tool, type ToolSet } from "ai";
import { z } from "zod";
import type { AiAction } from "./tools";

/** `tool` cannot infer optional fields with exactOptionalPropertyTypes: the input type comes from here. */
const define = <S extends z.ZodTypeAny>(config: {
  description: string;
  inputSchema: S;
  execute: (input: z.infer<S>) => Promise<unknown>;
}) => tool(config as never) as Tool;

const NOTE_COLORS = ["#f7d774", "#ff7a59", "#8ccf8f", "#6cc3e8", "#a99bf5", "#f29ac2"] as const;

/** Applies exact replacements. Returns null when a text is not there, so nothing is half changed. */
export function replaceTexts(
  source: string,
  changes: { buscar: string; reemplazar: string }[],
): string | null {
  let next = source;
  for (const { buscar, reemplazar } of changes) {
    if (!buscar || !next.includes(buscar)) return null;
    next = next.replace(buscar, () => reemplazar);
  }
  return next;
}

/**
 * Tools that read and change one specific item. The items in `refs` (the one on screen and the ones
 * the user mentioned with "@") can always be edited; the rest follow the access of their section.
 */
export function buildItemTools(
  access: AccessMap,
  refs: ItemRef[],
  report: (action: Omit<AiAction, "id">) => void,
): ToolSet {
  const tools: ToolSet = {};
  const chosen = (kind: ItemRef["kind"], id: string) =>
    refs.some((ref) => ref.kind === kind && ref.id === id);
  const sectionWrites = (kind: ItemRef["kind"]) => {
    const section = access[KIND_SECTION[kind]];
    return section.enabled && section.mode === "write";
  };
  const offers = (kind: ItemRef["kind"]) =>
    sectionWrites(kind) || refs.some((ref) => ref.kind === kind);
  const denied = () => ({ ok: false, error: t("It does not exist or cannot be edited") });

  if (refs.length)
    tools["leer_elemento"] = define({
      description:
        "Reads the current content of an item from the list of open or mentioned items. Always read before editing.",
      inputSchema: z.object({ id: z.string() }),
      execute: async ({ id }) => {
        const ref = refs.find((item) => item.id === id);
        if (ref?.kind === "page") {
          const page = await db.pages.get(id);
          return page && { titulo: page.title, icono: page.icon, html: page.html };
        }
        if (ref?.kind === "task") return db.tasks.get(id);
        if (ref?.kind === "event") {
          const event = await db.events.get(id);
          return (
            event && {
              titulo: event.title,
              inicio: new Date(event.start).toISOString(),
              fin: new Date(event.end).toISOString(),
              todo_el_dia: event.allDay,
              descripcion: event.description,
            }
          );
        }
        if (ref?.kind === "schedule") {
          const schedule = await db.schedules.get(id);
          return (
            schedule && {
              titulo: schedule.title,
              descripcion: schedule.description,
              columnas: schedule.columns.slice(1),
              filas: schedule.rows.map((row) => ({ hora: row.label, celdas: row.cells })),
            }
          );
        }
        if (ref?.kind === "board") {
          const board = await db.boards.get(id);
          return (
            board && {
              titulo: board.title,
              textos: board.items
                .filter((item) => item.type === "note" || item.type === "text")
                .map((item) => ({ id: item.id, tipo: item.type, texto: item.text })),
              dibujos: board.items.filter((item) => item.type === "stroke").length,
              fotos: board.items.filter((item) => item.type === "image").length,
            }
          );
        }
        return denied();
      },
    });

  if (offers("page"))
    tools["editar_pagina"] = define({
      description:
        'Edits an existing page. For small changes use `cambios`: exact fragments of its HTML and their replacement. Use `contenido_markdown` only to rewrite the whole page. A `<div data-meld-task="ID">` is a task of the user shown in the page: keep it, and in Markdown write it as `- [ ] [Title](/tareas#ID)`.',
      inputSchema: z.object({
        id: z.string(),
        titulo: z.string().optional(),
        icono: z.string().optional().describe("One emoji"),
        cambios: z.array(z.object({ buscar: z.string(), reemplazar: z.string() })).optional(),
        contenido_markdown: z.string().optional(),
      }),
      execute: async ({ id, titulo, icono, cambios, contenido_markdown }) => {
        const before = await db.pages.get(id);
        if (!before || before.deletedAt || !(chosen("page", id) || sectionWrites("page")))
          return denied();
        const html =
          contenido_markdown === undefined
            ? replaceTexts(before.html, cambios ?? [])
            : markdownToHtml(contenido_markdown);
        if (html === null)
          return {
            ok: false,
            error: "A `buscar` text is not in the HTML. Read the page again and copy it exactly.",
          };
        await db.pages.update(id, {
          title: titulo ?? before.title,
          icon: icono ?? before.icon,
          html,
          markdown: htmlToMarkdown(html),
          updatedAt: Date.now(),
        });
        report({
          title: t("Page updated"),
          detail: titulo ?? (before.title || t("Untitled")),
          undo: async () => void (await db.pages.put(before)),
        });
        return { ok: true };
      },
    });

  if (offers("task"))
    tools["editar_tarea_elegida"] = define({
      description: "Edits a task that the user mentioned.",
      inputSchema: z.object({
        id: z.string(),
        titulo: z.string().optional(),
        notas: z.string().optional(),
        vence: z.string().datetime({ local: true, offset: true }).nullable().optional(),
        prioridad: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
        completada: z.boolean().optional(),
      }),
      execute: async ({ id, titulo, notas, vence, prioridad, completada }) => {
        const before = await db.tasks.get(id);
        if (!before || before.deletedAt || !(chosen("task", id) || sectionWrites("task")))
          return denied();
        await db.tasks.update(id, {
          title: titulo ?? before.title,
          notes: notas ?? before.notes,
          priority: prioridad ?? before.priority,
          ...(vence === undefined
            ? {}
            : { due: vence ? new Date(vence).getTime() : null, hasTime: Boolean(vence) }),
          ...(completada === undefined
            ? {}
            : {
                status: completada ? ("done" as const) : ("todo" as const),
                completedAt: completada ? Date.now() : null,
              }),
          updatedAt: Date.now(),
        });
        report({
          title: t("Task updated"),
          detail: titulo ?? before.title,
          undo: async () => void (await db.tasks.put(before)),
        });
        return { ok: true };
      },
    });

  if (offers("event"))
    tools["editar_evento"] = define({
      description: "Edits a calendar event. Dates are ISO 8601.",
      inputSchema: z.object({
        id: z.string(),
        titulo: z.string().optional(),
        descripcion: z.string().optional(),
        inicio: z.string().datetime({ local: true, offset: true }).optional(),
        fin: z.string().datetime({ local: true, offset: true }).optional(),
      }),
      execute: async ({ id, titulo, descripcion, inicio, fin }) => {
        const before = await db.events.get(id);
        if (!before || !(chosen("event", id) || sectionWrites("event"))) return denied();
        const start = inicio ? new Date(inicio).getTime() : before.start;
        // Moving only the start keeps the duration.
        const end = fin ? new Date(fin).getTime() : start + (before.end - before.start);
        if (end < start) return { ok: false, error: "`fin` is before `inicio`." };
        await db.events.update(id, {
          title: titulo ?? before.title,
          description: descripcion ?? before.description,
          start,
          end,
          updatedAt: Date.now(),
        });
        report({
          title: t("Event updated"),
          detail: titulo ?? before.title,
          undo: async () => void (await db.events.put(before)),
        });
        return { ok: true };
      },
    });

  if (offers("schedule"))
    tools["editar_horario_completo"] = define({
      description:
        "Edits a schedule: its title, several cells at once, and its rows. Row and column numbers start at 0; column 0 is Monday.",
      inputSchema: z.object({
        id: z.string(),
        titulo: z.string().optional(),
        descripcion: z.string().optional(),
        celdas: z
          .array(
            z.object({
              fila: z.number().int().min(0),
              columna: z.number().int().min(0),
              contenido: z.string(),
            }),
          )
          .optional(),
        filas_nuevas: z.array(z.string()).optional().describe("Time of each row to add"),
        filas_a_borrar: z.array(z.number().int().min(0)).optional(),
      }),
      execute: async ({ id, titulo, descripcion, celdas, filas_nuevas, filas_a_borrar }) => {
        const before = await db.schedules.get(id);
        if (!before || !(chosen("schedule", id) || (sectionWrites("schedule") && before.aiWrite)))
          return denied();
        const width = before.columns.length - 1;
        const rows = [
          ...before.rows.map((row) => ({ ...row, cells: [...row.cells] })),
          ...(filas_nuevas ?? []).map((label) => ({
            id: uid(),
            label,
            cells: Array<string>(width).fill(""),
          })),
        ];
        for (const { fila, columna, contenido } of celdas ?? []) {
          const row = rows[fila];
          if (!row || columna >= width)
            return { ok: false, error: `There is no cell at row ${fila}, column ${columna}.` };
          row.cells[columna] = contenido;
        }
        await db.schedules.update(id, {
          title: titulo ?? before.title,
          description: descripcion ?? before.description ?? "",
          rows: rows.filter((_, index) => !filas_a_borrar?.includes(index)),
          updatedAt: Date.now(),
        });
        report({
          title: t("Schedule updated"),
          detail: titulo ?? before.title,
          undo: async () => void (await db.schedules.put(before)),
        });
        return { ok: true };
      },
    });

  if (access.canvas.enabled)
    tools["listar_pizarras"] = define({
      description: "Lists the user's boards (canvas) with the text written on them.",
      inputSchema: z.object({}),
      execute: async () =>
        (await db.boards.toArray()).map((board) => ({
          id: board.id,
          titulo: board.title,
          textos: board.items.flatMap((item) => (item.text ? [item.text] : [])),
        })),
    });

  if (offers("board"))
    tools["editar_pizarra"] = define({
      description:
        "Edits a board: its title, and adds, changes or deletes post-its and texts. It cannot draw.",
      inputSchema: z.object({
        id: z.string(),
        titulo: z.string().optional(),
        anadir: z
          .array(
            z.object({
              tipo: z.enum(["note", "text"]).default("note"),
              texto: z.string(),
              color: z.enum(NOTE_COLORS).optional(),
            }),
          )
          .optional(),
        cambiar: z.array(z.object({ id: z.string(), texto: z.string() })).optional(),
        borrar: z.array(z.string()).optional().describe("Ids of the post-its or texts"),
      }),
      execute: async ({ id, titulo, anadir, cambiar, borrar }) => {
        const before = await db.boards.get(id);
        if (!before || !(chosen("board", id) || sectionWrites("board"))) return denied();
        const bounds = boardBounds(before.items);
        const left = bounds ? bounds.x + bounds.w + 40 : 0;
        const added = (anadir ?? []).map(({ tipo, texto, color }, index): BoardItem => ({
          id: uid(),
          type: tipo,
          x: left + (index % 3) * 200,
          y: (bounds?.y ?? 0) + Math.floor(index / 3) * 200,
          w: 180,
          h: 180,
          color: color ?? (tipo === "note" ? NOTE_COLORS[0] : "var(--foreground)"),
          size: 16,
          text: texto,
        }));
        const texts = new Map(cambiar?.map((change) => [change.id, change.texto]));
        await db.boards.update(id, {
          title: titulo ?? before.title,
          items: [
            ...before.items
              .filter((item) => item.text === undefined || !borrar?.includes(item.id))
              .map((item) =>
                item.text !== undefined && texts.has(item.id)
                  ? { ...item, text: texts.get(item.id)! }
                  : item,
              ),
            ...added,
          ],
          updatedAt: Date.now(),
        });
        report({
          title: t("Board updated"),
          detail: titulo ?? (before.title || t("Untitled board")),
          undo: async () => void (await db.boards.put(before)),
        });
        return { ok: true };
      },
    });

  return tools;
}
