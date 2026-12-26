import { t } from "@/lib/i18n";
import { Sidebar } from "@/components/Sidebar";
import { TitleBar } from "@/components/TitleBar";
import { UpdateButton } from "@/components/UpdateButton";
import { GlassFilters, Halo } from "@/components/glass/Backdrop";
import { LockScreen } from "@/components/security/LockScreen";
import { Toaster } from "@/components/ui/sonner";
import { useReminders } from "@/hooks/use-reminders";
import { defaultCalendarEvents } from "@/lib/calendar";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { continuousSyncService, installSyncHooks } from "@/lib/sync-service";
import { ensureBuiltinTemplates } from "@/lib/templates";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { oldDataError } from "@/lib/old-data";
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
    ensureBuiltinTemplates().catch((error) => {
      console.error("Could not load the built-in templates:", error);
      toast.error(t("Could not load the built-in templates"));
    });
  }, []);
  useEffect(() => {
    (async () => {
      const year = new Date().getFullYear();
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
      // @ts-expect-error types lost in the 1.5.0 recovery
      await db.events.bulkPut(defaults);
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
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        navigate({
          to: "/buscar",
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);
  useEffect(() => {
    document.documentElement.classList.toggle("sidebar-collapsed", collapsed);
  }, [collapsed]);
  const [splash, setSplash] = useState(true);
  useReminders();
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => setSplash(false), 650);
    return () => clearTimeout(t);
  }, [hydrated]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("reduce-motion", reduceMotion);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#171717" : "#f2f2ef");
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
      {hydrated && lockEnabled && (lockScope === "app" || journalActive) && locked && (
        <LockScreen onUnlock={() => setLocked(false)} />
      )}
      <Splash show={splash} />
      <Toaster
        position="top-center"
        swipeDirections={["left", "right", "top"]}
        closeButton
        theme={theme}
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
