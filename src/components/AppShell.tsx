import { t } from "@/lib/i18n";
import { AskSheet } from "@/components/AskSheet";
import { Shortcuts } from "@/components/Shortcuts";
import { Sidebar } from "@/components/Sidebar";
import { TitleBar } from "@/components/TitleBar";
import { UpdateButton } from "@/components/UpdateButton";
import { GlassFilters, Halo } from "@/components/glass/Backdrop";
import { LockScreen } from "@/components/security/LockScreen";
import { Toaster } from "@/components/ui/sonner";
import { useReminders } from "@/hooks/use-reminders";
import { defaultCalendarEvents } from "@/lib/calendar";
import { db } from "@/lib/db";
import { useSettings, type Theme } from "@/lib/settings";
import { shortcutText } from "@/lib/shortcuts";
import { discardArchivedHabits } from "@/lib/trash";
import { useUi } from "@/lib/ui";
import { continuousSyncService, installSyncHooks } from "@/lib/sync-service";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { oldDataError } from "@/lib/old-data";
const ChatSidebar = lazy(() => import("@/components/ChatSidebar"));

/** Background of each theme for the browser and the phone status bar. */
const THEME_COLORS: Record<Theme, string> = {
  dark: "#171717",
  light: "#f2f2ef",
  graphite: "#22252a",
  aqua: "#071d22",
  phoenix: "#180707",
};

function useSettingsHydration() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useSettings.persist.onFinishHydration(() => setHydrated(true));
    useSettings.persist.rehydrate();
    if (useSettings.persist.hasHydrated()) setHydrated(true);
    return unsub;
  }, []);
  return hydrated;
}
function Splash({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[100] grid place-items-center bg-background"
          initial={{
            opacity: 1,
          }}
          exit={{
            opacity: 0,
            filter: "blur(8px)",
          }}
          transition={{
            duration: 0.45,
            ease: "easeOut",
          }}
        >
          <div className="relative">
            <div className="absolute inset-[-40px] rounded-full bg-coral/15 blur-3xl" aria-hidden />
            <motion.div
              initial={{
                opacity: 0,
                scale: 0.92,
                letterSpacing: "0.2em",
              }}
              animate={{
                opacity: 1,
                scale: 1,
                letterSpacing: "-0.02em",
              }}
              transition={{
                duration: 0.6,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative text-5xl font-semibold text-foreground"
            >
              Meld
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const hydrated = useSettingsHydration();
  const theme = useSettings((s) => s.theme);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const shortcuts = useSettings((s) => s.shortcuts);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const lockEnabled = useSettings((s) => s.lockEnabled);
  const lockScope = useSettings((s) => s.lockScope);
  const autoLock = useSettings((s) => s.autoLock);
  const deviceId = useSettings((s) => s.deviceId);
  const peerId = useSettings((s) => s.peerId);
  const deviceName = useSettings((s) => s.deviceName);
  const linkedDevices = useSettings((s) => s.linkedDevices);
  const [locked, setLocked] = useState(false);
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const previousPath = useRef(location.pathname);
  const lockInitialized = useRef(false);
  const journalActive = location.pathname.startsWith("/diario");
  useEffect(() => {
    const desktop = Boolean(window.meldWindow);
    setIsDesktopApp(desktop);
    document.documentElement.classList.toggle("desktop-titlebar", desktop);
    return () => document.documentElement.classList.remove("desktop-titlebar");
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    installSyncHooks();
    return () => continuousSyncService.stop();
  }, [hydrated]);
  useEffect(() => {
    if (oldDataError) toast.error(oldDataError, { id: "old-data", duration: Infinity });
  }, []);
  useEffect(() => {
    import("@/lib/templates")
      .then((module) => module.ensureBuiltinTemplates())
      .catch((error) => {
        console.error("Could not load the built-in templates:", error);
        toast.error(t("Could not load the built-in templates"));
      });
  }, []);
  useEffect(() => {
    (async () => {
      const year = new Date().getFullYear();
      await discardArchivedHabits();
      const defaults = defaultCalendarEvents(year);
      const correctedDefaults = (await db.events.toArray())
        .filter(
          (event) =>
            event.id.startsWith("default-") &&
            ["Default Meld event.", "Evento predeterminado de Meld."].includes(event.description) &&
            event.allDay,
        )
        .flatMap((event) => {
          const date = new Date(event.start);
          date.setHours(0, 0, 0, 0);
          const start = date.getTime();
          const nextDate = new Date(date);
          nextDate.setDate(nextDate.getDate() + 1);
          const end = nextDate.getTime();
          const eventYear = Number(event.id.split("-")[1]);
          const repeat =
            event.id.endsWith("-Día de la Madre") || eventYear !== year ? "none" : event.repeat;
          if (
            event.start === start &&
            event.end === end &&
            event.color === "#ffffff" &&
            event.repeat === repeat
          )
            return [];
          return [
            {
              ...event,
              start,
              end,
              color: "#ffffff",
              repeat,
              updatedAt: Date.now(),
            },
          ];
        });
      if (correctedDefaults.length) await db.events.bulkPut(correctedDefaults);
      // The ones the user deleted do not come back.
      const deleted = new Set(
        (await db.syncTombstones.bulkGet(defaults.map((event) => `events:${event.id}`))).map(
          (marker) => marker?.recordId,
        ),
      );
      const existing = await db.events.bulkGet(defaults.map((event) => event.id));
      const kept = defaults.filter((event, index) => existing[index] || !deleted.has(event.id));
      // @ts-expect-error types lost in the 1.5.0 recovery
      await db.events.bulkPut(kept);
    })().catch((error) => {
      console.error("Could not load the default events:", error);
      toast.error(t("Could not load the default events"));
    });
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    continuousSyncService.configure(
      {
        id: deviceId,
        name: deviceName,
        peerId,
      },
      linkedDevices,
    );
  }, [hydrated, deviceId, deviceName, peerId, linkedDevices]);
  useEffect(() => {
    if (!hydrated) return;
    if (!lockInitialized.current) {
      lockInitialized.current = true;
      if (lockEnabled && (lockScope === "app" || journalActive)) setLocked(true);
      return;
    }
    if (!lockEnabled) setLocked(false);
  }, [hydrated, lockEnabled, lockScope, journalActive]);
  useEffect(() => {
    if (
      lockScope === "journal" &&
      location.pathname.startsWith("/diario") &&
      !previousPath.current.startsWith("/diario")
    )
      setLocked(true);
    previousPath.current = location.pathname;
  }, [location.pathname, lockScope]);
  useEffect(() => {
    if (!lockEnabled || (lockScope === "journal" && !journalActive)) return;
    let timer: any = null;
    const cancelTimer = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const scheduleLock = () => {
      cancelTimer();
      const delay = autoLock === "immediate" ? 0 : Number(autoLock) * 6e4;
      timer = setTimeout(() => setLocked(true), delay);
    };
    const onVisibilityChange = () => (document.hidden ? scheduleLock() : cancelTimer());
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", scheduleLock);
    window.addEventListener("focus", cancelTimer);
    if (document.hidden) scheduleLock();
    return () => {
      cancelTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", scheduleLock);
      window.removeEventListener("focus", cancelTimer);
    };
  }, [lockEnabled, lockScope, autoLock, journalActive]);
  const chatOpen = useUi((s) => s.chatOpen);
  const setChatOpen = useUi((s) => s.setChatOpen);
  const isLocked = hydrated && lockEnabled && (lockScope === "app" || journalActive) && locked;
  // The full screen chat is the same conversation, so both are never on screen together.
  const showChat = chatOpen && !isLocked && location.pathname !== "/chat";
  useEffect(() => {
    document.documentElement.classList.toggle("chat-open", showChat);
  }, [showChat]);
  useEffect(() => {
    document.documentElement.classList.toggle("sidebar-collapsed", collapsed);
  }, [collapsed]);
  const [splash, setSplash] = useState(true);
  useReminders();
  useEffect(() => {
    // The moving background keeps the graphics card busy, so it rests while Meld is not in use.
    const update = () =>
      document.documentElement.classList.toggle("app-resting", !document.hasFocus());
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => setSplash(false), 650);
    return () => clearTimeout(t);
  }, [hydrated]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme !== "light");
    root.classList.toggle("theme-graphite", theme === "graphite");
    root.classList.toggle("theme-aqua", theme === "aqua");
    root.classList.toggle("theme-phoenix", theme === "phoenix");
    root.classList.toggle("reduce-motion", reduceMotion);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_COLORS[theme]);
  }, [theme, reduceMotion]);
  useEffect(() => {
    // @ts-expect-error types lost in the 1.5.0 recovery
    if (navigator.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand)))
      document.documentElement.classList.add("refract");
  }, []);
  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
      <GlassFilters />
      <Halo />
      <TitleBar />
      <Sidebar />
      <div
        className={`app-col relative min-h-dvh${isDesktopApp ? " pt-9" : ""}`}
        style={
          isDesktopApp
            ? {
                // @ts-expect-error types lost in the 1.5.0 recovery
                "--app-content-height": "calc(100dvh - 2.25rem)",
              }
            : undefined
        }
      >
        {children}
      </div>
      <UpdateButton />
      <Shortcuts disabled={!hydrated || isLocked} />
      <AnimatePresence>
        {showChat && (
          <Suspense key="chat">
            <ChatSidebar />
          </Suspense>
        )}
      </AnimatePresence>
      {hydrated && !chatOpen && !isLocked && !["/", "/chat"].includes(location.pathname) && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label={t("Open the AI chat")}
          title={`${t("Open the AI chat")} (${shortcutText(shortcuts.chat)})`}
          className="glass glass-solid fixed right-0 top-1/2 z-30 grid h-14 w-5 -translate-y-1/2 lg:w-8 place-items-center rounded-l-2xl rounded-r-none text-muted-foreground transition-colors hover:text-foreground"
        >
          <Sparkles className="relative z-10 h-4 w-4" />
        </button>
      )}
      {isLocked && <LockScreen onUnlock={() => setLocked(false)} />}
      <Splash show={splash} />
      <AskSheet />
      <Toaster
        position="top-center"
        swipeDirections={["left", "right", "top"]}
        closeButton
        theme={theme === "light" ? "light" : "dark"}
        style={{
          // @ts-expect-error types lost in the 1.5.0 recovery
          "--normal-bg": "var(--glass-bg-solid)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "20px",
        }}
      />
    </MotionConfig>
  );
}
