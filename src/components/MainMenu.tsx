import { t } from "@/lib/i18n";
import { SECTION_ICONS } from "@/components/AccessList";
import { SECTION_LABELS, SECTION_ORDER, useSettings, type SectionId } from "@/lib/settings";
import { Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, Flame, Github, History, House, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
export const SECTION_ROUTES: Record<
  SectionId,
  | "/calendario"
  | "/paginas"
  | "/tareas"
  | "/carpetas"
  | "/tags"
  | "/diario"
  | "/horarios"
  | "/canvas"
> = {
  calendario: "/calendario",
  paginas: "/paginas",
  tareas: "/tareas",
  carpetas: "/carpetas",
  tags: "/tags",
  diario: "/diario",
  horarios: "/horarios",
  canvas: "/canvas",
};

/** Main menu that melts out of the top-left button. */
export function MainMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const githubLogin = useSettings((s) => s.githubLogin);
  useEffect(() => {
    if (!open) setQ("");
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="bg-scrim fixed inset-0 z-40"
            initial={{
              opacity: 0,
            }}
            animate={{
              opacity: 1,
            }}
            exit={{
              opacity: 0,
            }}
            onClick={onClose}
          />
          <motion.nav
            aria-label={t("Main menu")}
            initial={{
              opacity: 0,
              scale: 0.18,
              borderRadius: 40,
              filter: "blur(12px)",
            }}
            animate={{
              opacity: 1,
              scale: 1,
              borderRadius: 30,
              filter: "blur(0px)",
            }}
            exit={{
              opacity: 0,
              scale: 0.2,
              filter: "blur(10px)",
            }}
            transition={{
              type: "spring" as const,
              stiffness: 380,
              damping: 32,
            }}
            style={{
              transformOrigin: "32px 32px",
            }}
            className="glass glass-solid glass-refract fixed lg:hidden left-[17px] top-[calc(env(safe-area-inset-top)+10px)] z-50 w-[calc(100%-34px)] max-w-[396px] p-3"
          >
            <div className="relative z-10">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onClose();
                  navigate({
                    to: "/buscar",
                    search: {
                      q,
                    },
                  });
                }}
                className="mb-3 flex items-center gap-2 rounded-2xl bg-muted px-3"
              >
                <Search className="h-4 w-4 text-muted-foreground" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("Search everything…")}
                  aria-label={t("Global search")}
                  className="h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                />
              </form>
              <div className="grid grid-cols-2 gap-1.5">
                {SECTION_ORDER.flatMap((s, i) => {
                  const Icon = SECTION_ICONS[s];
                  const sectionTile = (
                    <motion.div
                      key={s}
                      initial={{
                        opacity: 0,
                        y: 10,
                        scale: 0.9,
                      }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        scale: 1,
                      }}
                      transition={{
                        delay: 0.05 + i * 0.035,
                        type: "spring" as const,
                        stiffness: 400,
                        damping: 28,
                      }}
                    >
                      <Link
                        to={SECTION_ROUTES[s]}
                        onClick={onClose}
                        className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-[0.98]"
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                        {SECTION_LABELS[s]}
                      </Link>
                    </motion.div>
                  );
                  if (s !== "calendario") return [sectionTile];
                  return [
                    sectionTile,
                    <motion.div
                      key="habitos"
                      initial={{
                        opacity: 0,
                        y: 10,
                        scale: 0.9,
                      }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        scale: 1,
                      }}
                      transition={{
                        delay: 0.05 + i * 0.035,
                        type: "spring" as const,
                        stiffness: 400,
                        damping: 28,
                      }}
                    >
                      <Link
                        to="/habitos"
                        onClick={onClose}
                        className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-[0.98]"
                      >
                        <Flame className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                        {t("Habits")}
                      </Link>
                    </motion.div>,
                  ];
                })}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-border/60 pt-2">
                <Link
                  to="/chats"
                  onClick={onClose}
                  className="col-span-2 flex h-10 items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <History className="h-4 w-4" strokeWidth={1.7} />
                  {` ${t("Previous Chats")}`}
                </Link>
                {githubLogin && (
                  <Link
                    to="/github"
                    onClick={onClose}
                    className="col-span-2 flex h-10 items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Github className="h-4 w-4" strokeWidth={1.7} />
                    GitHub
                  </Link>
                )}
                <Link
                  to="/enlaces"
                  onClick={onClose}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Bookmark className="h-4 w-4" strokeWidth={1.7} />
                  {` ${t("Links")}`}
                </Link>
                <Link
                  to="/papelera"
                  onClick={onClose}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.7} />
                  {` ${t("Trash")}`}
                </Link>
                <Link
                  to="/"
                  onClick={onClose}
                  className="col-span-2 flex h-9 items-center justify-center gap-2 rounded-xl text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <House className="h-4 w-4" />
                  {` ${t("Home")}`}
                </Link>
              </div>
            </div>
          </motion.nav>
        </>
      )}
    </AnimatePresence>
  );
}
