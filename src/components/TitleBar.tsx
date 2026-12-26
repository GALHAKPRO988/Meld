import { t } from "@/lib/i18n";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
export function TitleBar() {
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  useEffect(() => {
    const api = window.meldWindow;
    if (!api) return;
    setIsDesktopApp(true);
    api.isMaximized().then(setIsMaximized);
    return api.onMaximizeChange(setIsMaximized);
  }, []);
  if (!isDesktopApp) return null;
  return (
    <div
      className="fixed inset-x-0 top-0 z-50 flex h-9 select-none items-center justify-between border-b border-white/[0.06] bg-background/80 px-3 backdrop-blur-md"
      data-tauri-drag-region
    >
      <div className="pointer-events-none flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className="h-2 w-2 rounded-full bg-coral shadow-[0_0_8px_var(--coral)]" />
        Meld
      </div>
      <div className="flex h-full items-center gap-1">
        <button
          type="button"
          onClick={() => window.meldWindow?.minimize()}
          className="grid h-7 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
          aria-label={t("Minimize")}
          title={t("Minimize")}
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => window.meldWindow?.toggleMaximize()}
          className="grid h-7 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
          aria-label={isMaximized ? t("Restore") : t("Maximize")}
          title={isMaximized ? t("Restore") : t("Maximize")}
        >
          {isMaximized ? <Copy className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => window.meldWindow?.close()}
          className="grid h-7 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-red-500/25 hover:text-red-400"
          aria-label={t("Close")}
          title={t("Close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
