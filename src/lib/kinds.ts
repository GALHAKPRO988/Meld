import type { ItemRef } from "@/lib/db";
import type { SectionId } from "@/lib/settings";

/** Section that each kind of item belongs to, for its icon, its name and the access of the AI. */
export const KIND_SECTION: Record<ItemRef["kind"], SectionId> = {
  page: "paginas",
  task: "tareas",
  event: "calendario",
  schedule: "horarios",
  board: "canvas",
};
