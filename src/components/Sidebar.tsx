import { t } from "@/lib/i18n";
import { SECTION_ICONS } from "@/components/AccessList";
import { SECTION_ROUTES } from "@/components/MainMenu";
import { SECTION_LABELS, useSettings } from "@/lib/settings";
import { shortcutText } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  Flame,
  Github,
  History,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Table2,
  Trash2,
} from "lucide-react";
const active = {
  className: "bg-muted text-foreground",
};

/** Desktop-only navigation column (lg and up), collapsible to an icon rail. */
export function Sidebar() {
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const setCollapsed = useSettings((s) => s.setSidebarCollapsed);
  const shortcuts = useSettings((s) => s.shortcuts);
  const githubLogin = useSettings((s) => s.githubLogin);
  const item = cn(
    "flex shrink-0 items-center gap-3 rounded-2xl py-2.5 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
    collapsed ? "justify-center px-0" : "px-3",
  );
  const label = (t) => (collapsed ? <span className="sr-only">{t}</span> : t);
  return (
    <aside
      data-main-sidebar
      aria-label={t("Navigation")}
      className="glass glass-solid fixed inset-y-3 left-3 z-30 hidden w-[calc(var(--sidebar-w)-24px)] flex-col gap-1 rounded-[30px] p-3 transition-[width] duration-300 lg:flex"
    >
      <div className="no-scrollbar relative z-10 flex h-full flex-col gap-1 overflow-y-auto">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={cn(item, "mb-1")}
          aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          title={shortcutText(shortcuts.sidebar)}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-5 w-5" strokeWidth={1.7} />
          ) : (
            <PanelLeftClose className="h-5 w-5" strokeWidth={1.7} />
          )}
          {!collapsed && t("Collapse")}
        </button>
        <Link
          to="/"
          className={item}
          activeProps={active}
          activeOptions={{
            exact: true,
          }}
          title={t("Home")}
        >
          <House className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Home"))}
        </Link>
        <Link
          to="/buscar"
          search={{
            q: "",
          }}
          className={item}
          activeProps={active}
          title={t("Search")}
        >
          <Search className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Search"))}
        </Link>
        <Link to="/chats" className={item} activeProps={active} title={t("Previous Chats")}>
          <History className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Previous Chats"))}
        </Link>
        <div className="my-2 h-px bg-border" />
        {SIDEBAR_SECTION_ORDER.map((s) => {
          const Icon = SECTION_ICONS[s];
          return (
            <div key={s} className="contents">
              {s === "diario" && (
                <Link to="/habitos" className={item} activeProps={active} title={t("Habits")}>
                  <Flame className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Habits"))}
                </Link>
              )}
              <Link
                to={SECTION_ROUTES[s]}
                className={item}
                activeProps={active}
                title={SECTION_LABELS[s]}
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(SECTION_LABELS[s])}
              </Link>
              {s === "tareas" && (
                <Link to="/enlaces" className={item} activeProps={active} title={t("Saved links")}>
                  <Bookmark className="h-5 w-5 shrink-0" strokeWidth={1.7} />{" "}
                  {label(t("Saved links"))}
                </Link>
              )}
              {s === "calendario" && (
                <Link to="/horarios" className={item} activeProps={active} title={t("Schedules")}>
                  <Table2 className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Schedules"))}
                </Link>
              )}
            </div>
          );
        })}
        {githubLogin && (
          <Link to="/github" className={item} activeProps={active} title="GitHub">
            <Github className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label("GitHub")}
          </Link>
        )}
        <div className="flex-1" />
        <Link to="/ajustes" className={item} activeProps={active} title={t("Settings")}>
          <Settings className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Settings"))}
        </Link>
        <Link to="/papelera" className={item} activeProps={active} title={t("Trash")}>
          <Trash2 className="h-5 w-5 shrink-0" strokeWidth={1.7} /> {label(t("Trash"))}
        </Link>
      </div>
    </aside>
  );
}
export const SIDEBAR_SECTION_ORDER = [
  "carpetas",
  "calendario",
  "paginas",
  "canvas",
  "tareas",
  "tags",
  "diario",
];
