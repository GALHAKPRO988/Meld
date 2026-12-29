import { t } from "@/lib/i18n";
import { GlassSegmented, GlassSwitch } from "@/components/glass/Glass";
import { SECTION_LABELS, SECTION_ORDER, useSettings, type SectionId } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import {
  BookHeart,
  CalendarDays,
  FileText,
  Folder,
  Presentation,
  SquareCheckBig,
  Table2,
  Tag,
  type LucideIcon,
} from "lucide-react";
export const SECTION_ICONS: Record<SectionId, LucideIcon> = {
  calendario: CalendarDays,
  paginas: FileText,
  tareas: SquareCheckBig,
  carpetas: Folder,
  tags: Tag,
  diario: BookHeart,
  horarios: Table2,
  canvas: Presentation,
};

/** Per-section AI access switches. Edits live access by default, or the defaults when `target="defaults"`. */
export function AccessList({ target = "live" }: { target?: "live" | "defaults" }) {
  const journalEnabled = useSettings((s) => s.journalEnabled);
  const access = useSettings((s) => (target === "live" ? s.access : s.defaultAccess));
  const setAccess = useSettings((s) => (target === "live" ? s.setAccess : s.setDefaultAccess));
  const sections = SECTION_ORDER.filter((s) => s !== "diario" || journalEnabled);
  return (
    <ul className="flex flex-col">
      {sections.map((s, i) => {
        const Icon = SECTION_ICONS[s];
        const a = access[s];
        return (
          <motion.li
            key={s}
            initial={{
              opacity: 0,
              y: 6,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              delay: i * 0.035,
            }}
            className="flex items-center gap-3 rounded-2xl px-3 py-2"
          >
            <Icon
              className={cn(
                "h-[18px] w-[18px] shrink-0 transition-colors",
                a.enabled ? "text-foreground" : "text-muted-foreground",
              )}
            />
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "text-[15px] font-medium transition-colors",
                  !a.enabled && "text-muted-foreground",
                )}
              >
                {SECTION_LABELS[s]}
              </div>
              <motion.div
                initial={false}
                animate={{
                  height: a.enabled ? "auto" : 0,
                  opacity: a.enabled ? 1 : 0,
                }}
                className="overflow-hidden"
              >
                <div className="pt-1">
                  <GlassSegmented
                    size="sm"
                    layoutId={`mode-${target}-${s}`}
                    value={a.mode}
                    onChange={(mode) =>
                      setAccess(s, {
                        mode,
                      })
                    }
                    options={[
                      {
                        value: "read",
                        label: t("Read only"),
                      },
                      {
                        value: "write",
                        label: t("Read and write"),
                      },
                    ]}
                  />
                </div>
              </motion.div>
            </div>
            <GlassSwitch
              checked={a.enabled}
              onChange={(enabled) =>
                setAccess(s, {
                  enabled,
                })
              }
              label={t("Access to {0}", SECTION_LABELS[s])}
            />
          </motion.li>
        );
      })}
    </ul>
  );
}
