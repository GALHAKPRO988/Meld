import { locale, t } from "@/lib/i18n";
import { db, ensureTag, newPage, newTask, uid, type Task } from "@/lib/db";
import { assertJournalEditable } from "@/lib/journal";
import { htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import type { AccessMap } from "@/lib/settings";
import { discard, moveToTrash, restoreFromTrash } from "@/lib/trash";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
export interface AiAction {
  id: string;
  title: string;
  detail: string;
  undo: () => Promise<void>;
}
type Report = (a: Omit<AiAction, "id">) => void;
const fmt = (ms: number | null, withTime = true) =>
  ms == null
    ? null
    : new Date(ms).toLocaleString(
        locale,
        withTime
          ? {
              dateStyle: "medium",
              timeStyle: "short",
            }
          : {
              dateStyle: "medium",
            },
      );
function taskView(t: Task) {
  return {
    id: t.id,
    titulo: t.title,
    estado: t.status === "done" ? "completada" : "pendiente",
    vence: t.due ? new Date(t.due).toISOString() : null,
    prioridad: t.priority,
    notas: t.notes || undefined,
    subtareas: t.subtasks.length
      ? t.subtasks.map((s) => `${s.done ? "[x]" : "[ ]"} ${s.title}`)
      : undefined,
  };
}
const parseDate = (s?: string | null) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
};

/** Builds the toolset strictly from the sections the user granted. */
export function buildTools(access: AccessMap, report: Report): ToolSet {
  const tools = {};
  const can = (s) => access[s].enabled;
  const canWrite = (s) => access[s].enabled && access[s].mode === "write";
  if (can("tareas")) {
    tools["listar_tareas"] = tool({
      description:
        "Lists the user's tasks. Filters: hoy (today), proximas (upcoming), todas (all), completadas (completed). Optionally searches by text.",
      inputSchema: z.object({
        filtro: z.enum(["hoy", "proximas", "todas", "completadas"]).default("todas"),
        busqueda: z.string().optional(),
      }),
      execute: async ({ filtro, busqueda }: any) => {
        const all = (await db.tasks.toArray()).filter((task) => !task.deletedAt);
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        let list = all.filter((t) =>
          filtro === "completadas" ? t.status === "done" : t.status !== "done",
        );
        if (filtro === "hoy") list = list.filter((t) => t.due && t.due <= end.getTime());
        if (filtro === "proximas") list = list.filter((t) => t.due && t.due > end.getTime());
        if (busqueda)
          list = list.filter((t) => t.title.toLowerCase().includes(busqueda.toLowerCase()));
        return list.slice(0, 50).map(taskView);
      },
    });
    if (canWrite("tareas")) {
      tools["crear_tarea"] = tool({
        description: "Creates a task. fecha (date) in ISO 8601, with time if given.",
        inputSchema: z.object({
          titulo: z.string(),
          fecha: z.string().nullable().optional(),
          con_hora: z.boolean().optional(),
          prioridad: z.number().int().min(1).max(4).optional(),
          notas: z.string().optional(),
        }),
        execute: async ({ titulo, fecha, con_hora, prioridad, notas }: any) => {
          const task = newTask({
            title: titulo,
            due: parseDate(fecha),
            hasTime: !!con_hora,
            priority: prioridad ?? 4,
            notes: notas ?? "",
          });
          await db.tasks.add(task);
          report({
            title: t("Task created"),
            detail: `${titulo}${task.due ? ` · ${fmt(task.due, task.hasTime)}` : ""}`,
            undo: () => moveToTrash("task", task.id),
          });
          return {
            ok: true,
            id: task.id,
          };
        },
      });
      tools["completar_tarea"] = tool({
        description: "Marks a task as completed (or pending if completada=false).",
        inputSchema: z.object({
          id: z.string(),
          completada: z.boolean().default(true),
        }),
        execute: async ({ id, completada }: any) => {
          const before = await db.tasks.get(id);
          if (!before || before.deletedAt)
            return {
              ok: false,
              error: t("It does not exist"),
            };
          await db.tasks.update(id, {
            status: completada ? "done" : "todo",
            completedAt: completada ? Date.now() : null,
            updatedAt: Date.now(),
          });
          report({
            title: completada ? t("Task completed") : t("Task reopened"),
            detail: before.title,
            undo: async () => void (await db.tasks.put(before)),
          });
          return {
            ok: true,
          };
        },
      });
      tools["editar_tarea"] = tool({
        description: "Edits the title, date, priority or notes of an existing task.",
        inputSchema: z.object({
          id: z.string(),
          titulo: z.string().optional(),
          fecha: z.string().nullable().optional(),
          prioridad: z.number().int().min(1).max(4).optional(),
          notas: z.string().optional(),
        }),
        execute: async ({ id, titulo, fecha, prioridad, notas }: any) => {
          const before = await db.tasks.get(id);
          if (!before || before.deletedAt)
            return {
              ok: false,
              error: t("It does not exist"),
            };
          await db.tasks.update(id, {
            ...(titulo !== undefined && {
              title: titulo,
            }),
            ...(fecha !== undefined && {
              due: parseDate(fecha),
            }),
            ...(prioridad !== undefined && {
              priority: prioridad,
            }),
            ...(notas !== undefined && {
              notes: notas,
            }),
            updatedAt: Date.now(),
          });
          report({
            title: t("Task edited"),
            detail: titulo ?? before.title,
            undo: async () => void (await db.tasks.put(before)),
          });
          return {
            ok: true,
          };
        },
      });
      tools["eliminar_tarea"] = tool({
        description: "Moves a task to the trash.",
        inputSchema: z.object({
          id: z.string(),
        }),
        execute: async ({ id }: any) => {
          const before = await db.tasks.get(id);
          if (!before || before.deletedAt)
            return {
              ok: false,
              error: t("It does not exist"),
            };
          await moveToTrash("task", id);
          report({
            title: t("Task moved to trash"),
            detail: before.title,
            undo: async () => void (await restoreFromTrash("task", id)),
          });
          return {
            ok: true,
          };
        },
      });
    }
  }
  if (can("paginas")) {
    tools["buscar_paginas"] = tool({
      description: "Searches pages by title or content. Returns id, title and an excerpt.",
      inputSchema: z.object({
        consulta: z.string().default(""),
      }),
      execute: async ({ consulta }: any) => {
        const q = consulta.toLowerCase();
        return (await db.pages.orderBy("updatedAt").reverse().toArray())
          .filter((page) => !page.deletedAt)
          .filter(
            (p) => !q || p.title.toLowerCase().includes(q) || p.markdown.toLowerCase().includes(q),
          )
          .slice(0, 20)
          .map((p) => ({
            id: p.id,
            titulo: p.title || t("Untitled"),
            fragmento: p.markdown.slice(0, 200),
          }));
      },
    });
    tools["leer_pagina"] = tool({
      description: "Reads the full Markdown content of a page.",
      inputSchema: z.object({
        id: z.string(),
      }),
      execute: async ({ id }: any) => {
        const p = await db.pages.get(id);
        return p && !p.deletedAt
          ? {
              id: p.id,
              titulo: p.title,
              markdown: p.markdown,
            }
          : {
              error: t("It does not exist"),
            };
      },
    });
    if (canWrite("paginas")) {
      tools["crear_pagina"] = tool({
        description:
          "Creates a new page with Markdown content. Always choose an emoji that represents the topic as its icon.",
        inputSchema: z.object({
          titulo: z.string(),
          markdown: z.string().default(""),
          icono: z.string().optional(),
        }),
        execute: async ({ titulo, markdown, icono }: any) => {
          const html = markdownToHtml(markdown);
          const p = newPage({
            title: titulo,
            html,
            markdown: htmlToMarkdown(html),
            icon: icono ?? "📄",
          });
          await db.pages.add(p);
          report({
            title: t("Page created"),
            detail: titulo,
            undo: () => moveToTrash("page", p.id),
          });
          return {
            ok: true,
            id: p.id,
          };
        },
      });
      tools["cambiar_icono_pagina"] = tool({
        description: "Changes the icon (an emoji) of an existing page.",
        inputSchema: z.object({
          id: z.string(),
          icono: z.string().min(1).max(16),
        }),
        execute: async ({ id, icono }: any) => {
          const before = await db.pages.get(id);
          if (!before || before.deletedAt)
            return {
              ok: false,
              error: t("It does not exist"),
            };
          await db.pages.update(id, {
            icon: icono,
            updatedAt: Date.now(),
          });
          report({
            title: t("Icon changed"),
            detail: `${icono} ${before.title || t("Untitled")}`,
            undo: async () =>
              void (await db.pages.update(id, {
                icon: before.icon,
              })),
          });
          return {
            ok: true,
          };
        },
      });
      tools["anadir_a_pagina"] = tool({
        description: "Appends Markdown content to the end of an existing page.",
        inputSchema: z.object({
          id: z.string(),
          markdown: z.string(),
        }),
        execute: async ({ id, markdown }: any) => {
          const before = await db.pages.get(id);
          if (!before || before.deletedAt)
            return {
              ok: false,
              error: t("It does not exist"),
            };
          const html = before.html + markdownToHtml(markdown);
          await db.pages.update(id, {
            html,
            markdown: htmlToMarkdown(html),
            updatedAt: Date.now(),
          });
          report({
            title: t("Page updated"),
            detail: before.title || t("Untitled"),
            undo: async () => void (await db.pages.put(before)),
          });
          return {
            ok: true,
          };
        },
      });
    }
  }
  if (can("calendario")) {
    tools["listar_eventos"] = tool({
      description: "Lists calendar events between two ISO dates.",
      inputSchema: z.object({
        desde: z.string(),
        hasta: z.string(),
      }),
      execute: async ({ desde, hasta }: any) => {
        const a = parseDate(desde) ?? 0;
        const b = parseDate(hasta) ?? Date.now() + 2592e6;
        return (await db.events.where("start").between(a, b, true, true).toArray()).map((e) => ({
          id: e.id,
          titulo: e.title,
          inicio: new Date(e.start).toISOString(),
          fin: new Date(e.end).toISOString(),
          todo_el_dia: e.allDay,
        }));
      },
    });
    if (canWrite("calendario"))
      tools["crear_evento"] = tool({
        description: "Creates a calendar event. Dates in ISO 8601.",
        inputSchema: z.object({
          titulo: z.string(),
          inicio: z.string(),
          fin: z.string().optional(),
          todo_el_dia: z.boolean().optional(),
          descripcion: z.string().optional(),
        }),
        execute: async ({ titulo, inicio, fin, todo_el_dia, descripcion }: any) => {
          const start = parseDate(inicio) ?? Date.now();
          const now = Date.now();
          const ev = {
            id: uid(),
            title: titulo,
            start,
            end: parseDate(fin) ?? start + 36e5,
            allDay: !!todo_el_dia,
            color: "oklch(0.72 0.15 40)",
            repeat: "none",
            description: descripcion ?? "",
            tagIds: [],
            reminderMinutes: null,
            createdAt: now,
            updatedAt: now,
          };
          // @ts-expect-error types lost in the 1.5.0 recovery
          await db.events.add(ev);
          report({
            title: t("Event created"),
            detail: `${titulo} · ${fmt(start, !todo_el_dia)}`,
            undo: async () => void (await discard("event", ev.id)),
          });
          return {
            ok: true,
            id: ev.id,
          };
        },
      });
    if (can("horarios")) {
      tools["listar_horarios"] = tool({
        description: "Lists the user's schedules that the AI is allowed to read.",
        inputSchema: z.object({}),
        execute: async () => {
          return (await db.schedules.toArray())
            .filter((schedule) => schedule.aiRead)
            .map(({ id, title, description, columns, rows }) => ({
              id,
              titulo: title,
              descripcion: description,
              columnas: columns,
              filas: rows.map((row) => ({
                hora: row.label,
                dias: row.cells,
              })),
            }));
        },
      });
      if (canWrite("horarios"))
        tools["editar_horario"] = tool({
          description: "Edits a cell of a schedule that the AI is allowed to edit.",
          inputSchema: z.object({
            id: z.string(),
            fila: z.number().int().min(0),
            columna: z.number().int().min(0),
            contenido: z.string(),
          }),
          execute: async ({ id, fila, columna, contenido }: any) => {
            const before = await db.schedules.get(id);
            if (!before || !before.aiWrite)
              return {
                ok: false,
                error: t("It does not exist or cannot be edited"),
              };
            const rows = before.rows.map((row, rowIndex) =>
              rowIndex === fila
                ? {
                    ...row,
                    cells: row.cells.map((cell, cellIndex) =>
                      cellIndex === columna ? contenido : cell,
                    ),
                  }
                : row,
            );
            await db.schedules.update(id, {
              rows,
              updatedAt: Date.now(),
            });
            report({
              title: t("Schedule updated"),
              detail: before.title,
              undo: async () => void (await db.schedules.put(before)),
            });
            return {
              ok: true,
            };
          },
        });
    }
  }
  if (can("carpetas")) {
    tools["listar_carpetas"] = tool({
      description: "Lists the user's folders.",
      inputSchema: z.object({}),
      execute: async () =>
        (await db.folders.toArray()).map((f) => ({
          id: f.id,
          nombre: f.name,
          padre: f.parentId,
        })),
    });
    if (canWrite("carpetas"))
      tools["crear_carpeta"] = tool({
        description: "Creates a folder.",
        inputSchema: z.object({
          nombre: z.string(),
          icono: z.string().optional(),
          padre_id: z.string().nullable().optional(),
        }),
        execute: async ({ nombre, icono, padre_id }: any) => {
          const now = Date.now();
          const f = {
            id: uid(),
            name: nombre,
            icon: icono ?? "📁",
            color: "oklch(0.72 0.15 40)",
            parentId: padre_id ?? null,
            createdAt: now,
            updatedAt: now,
          };
          await db.folders.add(f);
          report({
            title: t("Folder created"),
            detail: nombre,
            undo: async () => void (await discard("folder", f.id)),
          });
          return {
            ok: true,
            id: f.id,
          };
        },
      });
  }
  if (can("tags")) {
    tools["listar_tags"] = tool({
      description: "Lists the tags.",
      inputSchema: z.object({}),
      execute: async () =>
        (await db.tags.toArray()).map((t) => ({
          id: t.id,
          nombre: t.name,
        })),
    });
    if (canWrite("tags"))
      tools["crear_tag"] = tool({
        description: "Creates a tag.",
        inputSchema: z.object({
          nombre: z.string(),
        }),
        execute: async ({ nombre }: any) => {
          const existed = await db.tags.where("name").equalsIgnoreCase(nombre).first();
          const task = await ensureTag(nombre);
          if (!existed)
            report({
              title: t("Tag created"),
              detail: `#${task.name}`,
              undo: async () => void (await discard("tag", task.id)),
            });
          return {
            ok: true,
            id: task.id,
          };
        },
      });
  }
  if (can("diario")) {
    tools["leer_diario"] = tool({
      description: "Reads the journal entry of a day (yyyy-mm-dd).",
      inputSchema: z.object({
        fecha: z.string(),
      }),
      execute: async ({ fecha }: any) => {
        const e = await db.journal.get(fecha);
        return e
          ? {
              fecha,
              animo: e.mood,
              markdown: e.markdown,
            }
          : {
              fecha,
              vacio: true,
            };
      },
    });
    if (canWrite("diario"))
      tools["escribir_diario"] = tool({
        description: "Appends Markdown text to the journal entry of a day (yyyy-mm-dd).",
        inputSchema: z.object({
          fecha: z.string(),
          markdown: z.string(),
        }),
        execute: async ({ fecha, markdown }: any) => {
          assertJournalEditable(fecha);
          const before = await db.journal.get(fecha);
          const html = (before?.html ?? "") + markdownToHtml(markdown);
          assertJournalEditable(fecha);
          await db.journal.put({
            id: fecha,
            html,
            markdown: htmlToMarkdown(html),
            mood: before?.mood ?? null,
            updatedAt: Date.now(),
          });
          report({
            title: t("Journal updated"),
            detail: fecha,
            undo: async () => {
              assertJournalEditable(fecha);
              if (before) await db.journal.put(before);
              else await db.journal.delete(fecha);
            },
          });
          return {
            ok: true,
          };
        },
      });
  }
  return tools;
}
export const TOOL_LABELS: Record<string, string> = {
  listar_tareas: t("Checking tasks"),
  crear_tarea: t("Creating task"),
  completar_tarea: t("Completing task"),
  editar_tarea: t("Editing task"),
  eliminar_tarea: t("Deleting task"),
  buscar_paginas: t("Searching pages"),
  leer_pagina: t("Reading page"),
  crear_pagina: t("Creating page"),
  cambiar_icono_pagina: t("Changing icon"),
  anadir_a_pagina: t("Editing page"),
  leer_elemento: t("Reading"),
  editar_pagina: t("Editing page"),
  editar_tarea_elegida: t("Editing task"),
  editar_evento: t("Editing event"),
  listar_horarios: t("Reading schedules"),
  editar_horario: t("Editing schedule"),
  editar_horario_completo: t("Editing schedule"),
  listar_pizarras: t("Reading boards"),
  editar_pizarra: t("Editing board"),
  listar_eventos: t("Checking calendar"),
  crear_evento: t("Creating event"),
  listar_carpetas: t("Checking folders"),
  crear_carpeta: t("Creating folder"),
  listar_tags: t("Checking tags"),
  crear_tag: t("Creating tag"),
  leer_diario: t("Reading journal"),
  escribir_diario: t("Writing in the journal"),
};
