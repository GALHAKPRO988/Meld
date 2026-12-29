import { language, setLanguage, t } from "@/lib/i18n";
import { hasPhoneCalendar } from "@/lib/phone-calendar";
import { ask } from "@/lib/ui";
import { PhoneCalendarSettings } from "@/components/PhoneCalendarSettings";
import { GithubSettings } from "@/components/GithubSettings";
import { ShortcutSettings } from "@/components/ShortcutSettings";
import { AccessList } from "@/components/AccessList";
import {
  GlassButton,
  GlassSegmented,
  GlassSheet,
  GlassSurface,
  GlassSwitch,
} from "@/components/glass/Glass";
import { ProviderLogo } from "@/components/icons";
import { ReleaseNotesDialog } from "@/components/ReleaseNotesDialog";
import { SyncModal } from "@/components/sync/SyncModal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { notify } from "@/hooks/use-reminders";
import { PROVIDER_ORDER, PROVIDERS } from "@/lib/ai/providers";
import { downloadJson, downloadZip, importJson, wipeAll } from "@/lib/backup";
import { db } from "@/lib/db";
import {
  getNotificationPermission,
  requestNotificationPermission,
  syncNativeReminders,
  usesNativeNotifications,
} from "@/lib/native-notifications";
import { exchangeCodeForApiKey, startOpenRouterAuth } from "@/lib/openrouter-auth";
import { warnText } from "@/lib/reminders";
import { hashPin, hasPlatformAuthenticator, registerBiometric } from "@/lib/security";
import { useSettings } from "@/lib/settings";
import { APP_VERSION, checkForUpdate, UPDATE_AVAILABLE_EVENT } from "@/lib/updater";
import { cn } from "@/lib/utils";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  Clipboard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  FingerprintPattern,
  Github,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
export const Route = createFileRoute("/ajustes")({
  head: () => ({ meta: [{ title: t("Settings · Meld") }] }),
  component: Settings,
});
function Section({
  title,
  children,
  delay = 0,
}: {
  title: string;
  children: ReactNode;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{
        opacity: 0,
        y: 14,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        delay,
        type: "spring" as const,
        stiffness: 300,
        damping: 30,
      }}
    >
      <h2 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <GlassSurface className="p-2">{children}</GlassSurface>
    </motion.section>
  );
}
function NotificationsSection() {
  const hours = useSettings((s) => s.taskWarnHours);
  const setHours = useSettings((s) => s.setTaskWarnHours);
  const native = usesNativeNotifications();
  const [perm, setPerm] = useState("prompt");
  useEffect(() => {
    getNotificationPermission()
      .then(setPerm)
      .catch((error) => {
        console.error("Could not check the notification permission:", error);
        setPerm("unsupported");
      });
  }, []);
  const enable = async () => {
    try {
      const permission = await requestNotificationPermission();
      setPerm(permission);
      if (permission === "granted") {
        toast.success(t("Notifications enabled"));
        await notify("Meld", warnText(t("Sample task"), hours || 2));
        await syncNativeReminders(hours);
      } else if (permission === "unsupported")
        toast.error(t("This device does not support system notifications."));
      else if (permission === "denied")
        toast.error(
          native
            ? t("Permission denied. Enable Meld notifications in Android settings.")
            : t("Permission denied. Enable it in your browser settings."),
        );
      else toast.error(t("Notification permission was not granted."));
    } catch (error) {
      console.error("Could not enable notifications:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : t("Could not enable notifications on this device."),
      );
    }
  };
  return (
    <Section title={t("Notifications")} delay={0.14}>
      <Row
        label={t("System notifications")}
        hint={
          perm === "granted"
            ? t("Enabled")
            : perm === "denied"
              ? t("Blocked{0}", native ? ` ${t("on Android")}` : ` ${t("in the browser")}`)
              : perm === "unsupported"
                ? t("Not available on this device")
                : native
                  ? t("Enable local notifications on this device")
                  : t("Get notified even when you are not looking at the app")
        }
      >
        <button
          type="button"
          onClick={() => void enable()}
          className="glass rounded-full px-4 py-1.5 text-sm font-medium"
        >
          <span className="relative z-10">{perm === "granted" ? t("Test") : t("Enable")}</span>
        </button>
      </Row>
      <Row label={t("Notice before a task")} hint={hours ? warnText("…", hours) : t("Disabled")}>
        <GlassSegmented
          value={String(hours)}
          onChange={(v) => setHours(Number(v))}
          layoutId="warn-hours"
          size="sm"
          options={[
            {
              value: "0",
              label: "No",
            },
            {
              value: "1",
              label: "1h",
            },
            {
              value: "2",
              label: "2h",
            },
            {
              value: "24",
              label: "1d",
            },
          ]}
        />
      </Row>
    </Section>
  );
}
function SecuritySection() {
  const s = useSettings();
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  useEffect(() => {
    hasPlatformAuthenticator()
      .then(setBiometricAvailable)
      .catch(() => setBiometricAvailable(false));
  }, []);
  const savePin = async () => {
    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      toast.error(t("The PIN must have exactly 4 digits."));
      return;
    }
    if (pin !== confirmation) {
      toast.error(t("The PINs do not match."));
      return;
    }
    try {
      s.setPinHash(await hashPin(pin));
      s.setLockEnabled(true);
      setPin("");
      setConfirmation("");
      toast.success(t("PIN saved on this device"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not save the PIN"));
    }
  };
  const toggleBiometric = async (enabled) => {
    if (!enabled) {
      s.setBiometric(false, null);
      return;
    }
    if (!s.pinHash) {
      toast.error(t("Set up a 4-digit PIN first."));
      return;
    }
    try {
      const credentialId = await registerBiometric(s.deviceId);
      s.setBiometric(true, credentialId);
      toast.success(t("Biometrics set up"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not set up biometrics"));
    }
  };
  return (
    <Section title={t("Security and privacy")} delay={0.14}>
      <Row
        label={t("Lock app with PIN / biometrics")}
        hint={s.pinHash ? t("PIN set up on this device") : t("Set up a PIN to enable the lock")}
      >
        <GlassSwitch
          checked={s.lockEnabled}
          onChange={(enabled) => {
            if (enabled && !s.pinHash) toast.error(t("Set up a 4-digit PIN first."));
            else s.setLockEnabled(enabled);
          }}
          label={t("Lock app with PIN or biometrics")}
        />
      </Row>
      <div className="space-y-3 px-3 py-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <LockKeyhole className="h-4 w-4 text-primary" />
          {t("Set up a 4-digit PIN")}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder={t("New PIN")}
            aria-label={t("New 4-digit PIN")}
            className="h-11 rounded-2xl bg-muted px-3 text-center tracking-[0.4em] outline-none"
          />
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder={t("Repeat PIN")}
            aria-label={t("Repeat PIN")}
            className="h-11 rounded-2xl bg-muted px-3 text-center tracking-[0.4em] outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void savePin()}
          disabled={pin.length !== 4 || confirmation.length !== 4}
          className="h-10 w-full rounded-2xl bg-muted text-sm font-medium disabled:opacity-50"
        >
          {s.pinHash ? t("Change PIN") : t("Save PIN")}
        </button>
      </div>
      <Row label={t("Lock scope")} hint={t("Journal mode only protects that section")}>
        <GlassSegmented
          layoutId="lock-scope"
          size="sm"
          value={s.lockScope}
          onChange={s.setLockScope}
          options={[
            {
              value: "app",
              label: t("Whole app"),
            },
            {
              value: "journal",
              label: t("Journal only"),
            },
          ]}
        />
      </Row>
      <Row
        label={t("Allow fingerprint / Face ID")}
        hint={
          biometricAvailable
            ? t("The device authenticator is available")
            : t("No biometric authenticator was detected")
        }
      >
        <GlassSwitch
          checked={s.biometricEnabled}
          onChange={(enabled) => void toggleBiometric(enabled)}
          label={t("Allow biometrics")}
        />
      </Row>
      {s.biometricEnabled && (
        <p className="px-3 pb-2 text-xs text-muted-foreground">
          <FingerprintPattern className="mr-1 inline h-3.5 w-3.5" />
          {t("Biometric verification happens on the device and is never sent to Meld.")}
        </p>
      )}
      <Row label={t("Auto-lock timer")}>
        <GlassSegmented
          layoutId="auto-lock"
          size="sm"
          value={s.autoLock}
          onChange={s.setAutoLock}
          options={[
            {
              value: "immediate",
              label: t("Immediately"),
            },
            {
              value: "1",
              label: "1 min",
            },
            {
              value: "5",
              label: "5 min",
            },
          ]}
        />
      </Row>
    </Section>
  );
}
function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium">{label}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      {children}
    </div>
  );
}
function ApiSection() {
  const s = useSettings();
  const [tab, setTab] = useState(s.provider === "ollama" ? "anthropic" : s.provider);
  const [show, setShow] = useState(false);
  const [checkingLocal, setCheckingLocal] = useState(false);
  const [localModels, setLocalModels] = useState<any>([]);
  const [openAIAuth, setOpenAIAuth] = useState({
    connected: false,
  });
  const [openAIAuthBusy, setOpenAIAuthBusy] = useState(false);
  const [openRouterAuthBusy, setOpenRouterAuthBusy] = useState(false);
  const processedOpenRouterCode = useRef<any>(null);
  const openAIModels = s.openAIModels;
  const hasOpenAIAuthBridge = typeof window !== "undefined" && Boolean(window.meldOpenAIAuth);
  const info = PROVIDERS[tab];
  const choices = tab === "openai" && openAIModels.length ? openAIModels : info.models;
  const model = s.models[tab] ?? choices[0]?.id ?? "";
  const isCustom = !choices.some((m) => m.id === model);
  useEffect(() => {
    const code = new URL(window.location.href).searchParams.get("code");
    if (!code || processedOpenRouterCode.current === code) return;
    processedOpenRouterCode.current = code;
    let active = true;
    setOpenRouterAuthBusy(true);
    exchangeCodeForApiKey(code)
      .then((apiKey) => {
        if (!active) return;
        const settings = useSettings.getState();
        settings.setApiKey("openrouter", apiKey);
        settings.setProvider("openrouter");
        toast.success(t("OpenRouter connected successfully!"));
      })
      .catch((error) => {
        console.error("Could not connect to OpenRouter:", error);
        if (active) toast.error(t("Error connecting to OpenRouter"));
      })
      .finally(() => {
        window.history.replaceState({}, "", window.location.pathname);
        if (active) setOpenRouterAuthBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (tab !== "openai") return;
    let active = true;
    const auth = window.meldOpenAIAuth;
    if (!auth) {
      setOpenAIAuth({
        connected: false,
      });
      s.setOpenAIModels([]);
      return;
    }
    auth
      .getStatus()
      .then(async (status) => {
        if (!active) return;
        setOpenAIAuth(status);
        if (!status.connected) {
          useSettings.getState().setOpenAIModels([]);
          return;
        }
        try {
          const models = await auth.listModels();
          if (active && models.length) {
            useSettings.getState().setOpenAIModels(models);
            const current = useSettings.getState().models.openai;
            if (!models.some((item) => item.id === current))
              // @ts-expect-error types lost in the 1.5.0 recovery
              useSettings.getState().setModel("openai", models[0].id);
          }
        } catch (error) {
          console.error("Could not load the available ChatGPT models:", error);
        }
      })
      .catch((error) => {
        console.error("Could not check the ChatGPT account:", error);
      });
    return () => {
      active = false;
    };
  }, [tab, s.setOpenAIModels]);
  const connectOpenAI = async () => {
    if (!window.meldOpenAIAuth) {
      toast.error(t("Sign in with ChatGPT from the Meld desktop app."));
      return;
    }
    setOpenAIAuthBusy(true);
    try {
      const status = await window.meldOpenAIAuth.signIn();
      setOpenAIAuth(status);
      const models = await window.meldOpenAIAuth.listModels();
      useSettings.getState().setOpenAIModels(models);
      if (models.length && !models.some((item) => item.id === useSettings.getState().models.openai))
        // @ts-expect-error types lost in the 1.5.0 recovery
        useSettings.getState().setModel("openai", models[0].id);
      toast.success(t("ChatGPT connected to Meld"));
    } catch (error) {
      console.error("Could not connect ChatGPT:", error);
      toast.error(error instanceof Error ? error.message : t("Could not sign in with ChatGPT."));
    } finally {
      setOpenAIAuthBusy(false);
    }
  };
  const disconnectOpenAI = async () => {
    if (!window.meldOpenAIAuth) return;
    setOpenAIAuthBusy(true);
    try {
      const status = await window.meldOpenAIAuth.signOut();
      setOpenAIAuth(status);
      useSettings.getState().setOpenAIModels([]);
      toast.success(t("Signed out of ChatGPT on this device"));
    } catch (error) {
      console.error("Could not disconnect ChatGPT:", error);
      toast.error(t("Could not sign out of ChatGPT."));
    } finally {
      setOpenAIAuthBusy(false);
    }
  };
  const checkLocalConnection = async () => {
    const base = s.ollamaUrl.trim().replace(/\/+$/, "");
    if (!base) {
      toast.error(t("Enter the URL of the local server."));
      return;
    }
    const endpoint = `${base.endsWith("/v1") ? base : `${base}/v1`}/models`;
    setCheckingLocal(true);
    try {
      const response = await fetch(endpoint);
      if (!response.ok)
        throw new Error(t("The server responded with status {0}.", response.status));
      const payload = await response.json();
      const rows =
        typeof payload === "object" && payload !== null && "data" in payload
          ? payload.data
          : typeof payload === "object" && payload !== null && "models" in payload
            ? payload.models
            : null;
      if (!Array.isArray(rows))
        throw new Error(t("The server did not return a compatible model list."));
      const ids = rows
        .map((entry) =>
          typeof entry === "object" &&
          entry !== null &&
          "id" in entry &&
          typeof entry.id === "string"
            ? entry.id
            : typeof entry === "object" &&
                entry !== null &&
                "name" in entry &&
                typeof entry.name === "string"
              ? entry.name
              : null,
        )
        .filter((id) => Boolean(id));
      setLocalModels(ids);
      if (ids.length > 0 && !ids.includes(s.models.ollama)) s.setModel("ollama", ids[0]);
      if (!ids.length) toast(t("Connection OK, but there are no models installed."));
      else
        toast.success(
          ids.length === 1 ? t("1 local model found") : t("{0} local models found", ids.length),
        );
    } catch (error) {
      console.error("Could not check the connection to the local AI:", error);
      toast.error(
        error instanceof Error
          ? t("Could not connect: {0}", error.message)
          : t("Could not connect to the local AI. Check the URL and the CORS permissions."),
      );
    } finally {
      setCheckingLocal(false);
    }
  };
  const pasteApiKey = async () => {
    try {
      if (!navigator.clipboard?.readText)
        throw new Error(t("The clipboard is not available in this context."));
      const value = await navigator.clipboard.readText();
      if (!value.trim()) {
        toast.error(t("The clipboard is empty."));
        return;
      }
      s.setApiKey(tab, value);
      toast.success(t("Key pasted from the clipboard"));
    } catch (error) {
      console.error("Could not read the clipboard:", error);
      toast.error(error instanceof Error ? error.message : t("Could not read the clipboard."));
    }
  };
  return (
    <div className="flex flex-col gap-3 p-2">
      <div className="space-y-3 rounded-[24px] border border-primary/20 bg-gradient-to-br from-primary/10 via-coral/5 to-transparent p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
            <ProviderLogo provider="ollama" size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">{t("100% local AI (private and free)")}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t(
                "Your data never leaves your computer. No API key or internet connection required.",
              )}
            </p>
          </div>
        </div>
        <label className="block text-sm font-medium">
          {t("Base URL")}
          <input
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={s.ollamaUrl}
            onChange={(event) => {
              s.setOllamaUrl(event.target.value);
              setLocalModels([]);
            }}
            placeholder="http://localhost:11434/v1"
            className="glass mt-1.5 h-11 w-full rounded-2xl px-3 font-mono text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingLocal}
            onClick={() => void checkLocalConnection()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-muted px-4 text-sm font-medium disabled:opacity-60"
          >
            {checkingLocal ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {t("Check connection")}
          </button>
          <button
            type="button"
            onClick={() => {
              s.setProvider("ollama");
              toast.success(t("Local AI is now your default assistant"));
            }}
            disabled={s.provider === "ollama"}
            className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground"
          >
            {s.provider === "ollama" ? t("Local AI active") : t("Use local AI")}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            "If the connection is blocked, allow Meld's local origin in the CORS settings of Ollama or LocalAI.",
          )}
        </p>
        {localModels.length > 0 && (
          <label className="block text-sm font-medium">
            {t("Installed models")}
            <Select value={s.models.ollama} onValueChange={(value) => s.setModel("ollama", value)}>
              <SelectTrigger className="glass mt-1.5 h-11 rounded-2xl border-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
                {localModels.map((id) => (
                  <SelectItem key={id} value={id}>
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <GlassSegmented
          layoutId="settings-provider"
          size="sm"
          value={tab}
          onChange={(provider) => setTab(provider)}
          options={PROVIDER_ORDER.filter((provider) => provider !== "ollama").map((provider) => ({
            value: provider,
            label: PROVIDERS[provider].label,
          }))}
        />
      </div>
      {tab === "openai" ? (
        <div className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
          <div>
            <h3 className="text-sm font-semibold">{t("Connect your ChatGPT account")}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t(
                "Sign in with an eligible ChatGPT Plus or Pro account to use its quota in Meld. The Free plan cannot be shared with this connection. Meld stores the session encrypted on this device.",
              )}
            </p>
          </div>
          {openAIAuth.connected ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">
                {/* @ts-expect-error types lost in the 1.5.0 recovery */}
                {openAIAuth.email || openAIAuth.name || t("Account connected")}
              </span>
              <button
                type="button"
                onClick={() => void disconnectOpenAI()}
                disabled={openAIAuthBusy}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-muted px-3 text-sm font-medium disabled:opacity-60"
              >
                {openAIAuthBusy ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                {t("Disconnect")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void connectOpenAI()}
              disabled={openAIAuthBusy || !hasOpenAIAuthBridge}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {openAIAuthBusy ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {t("Continue with ChatGPT")}
            </button>
          )}
          {!hasOpenAIAuthBridge && (
            <p className="text-xs text-muted-foreground">
              {t("Available in the Meld desktop app.")}
            </p>
          )}
        </div>
      ) : (
        <>
          {tab === "openrouter" && (
            <div className="space-y-3 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-coral/5 to-transparent p-4">
              {s.apiKeys.openrouter ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full bg-success/15 px-3 py-1.5 text-sm font-medium text-success">
                    <CircleCheck className="h-4 w-4" />
                    {t("Connected to OpenRouter")}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const accepted = await ask({
                        title: t("Disconnect OpenRouter"),
                        text: t("Do you want to disconnect OpenRouter and delete the saved key?"),
                        action: t("Disconnect"),
                        danger: true,
                      });
                      if (accepted === null) return;
                      s.setApiKey("openrouter", "");
                      toast.success(t("OpenRouter disconnected"));
                    }}
                    className="rounded-full bg-muted px-3 py-1.5 text-sm font-medium"
                  >
                    {t("Disconnect")}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void startOpenRouterAuth().catch((error) => {
                        console.error("Could not start the connection with OpenRouter:", error);
                        toast.error(t("Could not start the connection with OpenRouter"));
                      })
                    }
                    disabled={openRouterAuthBusy}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/15 via-coral/10 to-primary/10 px-4 text-sm font-semibold transition-colors hover:from-primary/20 hover:via-coral/15 hover:to-primary/15 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" />
                    {openRouterAuthBusy
                      ? t("Connecting to OpenRouter…")
                      : t("Connect to OpenRouter in 1 click")}
                  </button>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                      "OpenRouter will open to authorize the key automatically and securely on this device.",
                    )}
                  </p>
                </>
              )}
            </div>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between px-1 text-sm font-medium">
              {`${t("API key for")} `}
              {info.label}
              <a
                href={info.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-coral"
              >
                {`${t("Get API key")} `}
                <ExternalLink className="h-3 w-3" />
              </a>
            </span>
            <div className="flex items-center gap-2 rounded-2xl bg-muted pr-2">
              <input
                type={show ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={s.apiKeys[tab] ?? ""}
                onChange={(e) => s.setApiKey(tab, e.target.value)}
                placeholder={info.keyHint}
                className="h-11 min-w-0 flex-1 bg-transparent px-3 font-mono text-sm outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => void pasteApiKey()}
                aria-label={t("Paste from clipboard")}
                title={t("Paste from clipboard")}
                className="p-1.5 text-muted-foreground"
              >
                <Clipboard className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? t("Hide key") : t("Show key")}
                className="p-1.5 text-muted-foreground"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <span className="px-1 text-xs text-muted-foreground">
              {`${t("It is stored only on this device and is only sent to")} `}
              {info.label}.
            </span>
          </label>
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="px-1 text-sm font-medium">{t("Model")}</span>
        <div className="flex flex-col">
          {choices.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => s.setModel(tab, m.id)}
              className={cn(
                "flex min-w-0 items-center gap-3 rounded-2xl px-3 py-2 text-left",
                model === m.id ? "bg-accent" : "hover:bg-muted",
              )}
            >
              <ProviderLogo provider={tab} size={18} />
              <span className="min-w-0 flex-1 truncate text-sm">{m.label}</span>
              <span className="max-w-[42%] truncate font-mono text-[10px] text-muted-foreground">
                {m.id}
              </span>
            </button>
          ))}
        </div>
        <input
          value={isCustom ? model : ""}
          onChange={(e) => s.setModel(tab, e.target.value.trim() || (info.models[0]?.id ?? ""))}
          placeholder={t("Custom model ID…")}
          className="glass h-10 rounded-2xl px-3 font-mono text-xs outline-none placeholder:text-muted-foreground"
        />
      </div>
      <button
        type="button"
        onClick={() => {
          s.setProvider(tab);
          toast.success(t("{0} is now your default AI", info.label));
        }}
        disabled={s.provider === tab || (tab === "openai" && !openAIAuth.connected)}
        className="h-11 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground"
      >
        {s.provider === tab ? t("Default provider") : t("Use {0} by default", info.label)}
      </button>
    </div>
  );
}
function Settings() {
  const s = useSettings();
  const trashCount = useLiveQuery(async () => {
    const [pages, tasks, others] = await Promise.all([
      db.pages.filter((page) => !!page.deletedAt).count(),
      db.tasks.filter((task) => !!task.deletedAt).count(),
      db.trash.count(),
    ]);
    return pages + tasks + others;
  }, []);
  const fileRef = useRef<any>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const searchUpdates = async () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    try {
      const info = await checkForUpdate(true);
      if (!info) {
        toast.info(t("You are on the latest version of Meld"));
        return;
      }
      if (typeof window !== "undefined")
        window.dispatchEvent(
          new CustomEvent(UPDATE_AVAILABLE_EVENT, {
            detail: info,
          }),
        );
    } catch {
      toast.error(t("Could not check for updates"));
    } finally {
      setCheckingUpdates(false);
    }
  };
  return (
    <div className="pb-safe min-h-dvh pb-10">
      <header className="pt-safe sticky top-0 z-30 px-[17px]">
        <div className="flex items-center gap-3 pt-[10px]">
          <Link to="/" aria-label={t("Back")}>
            <GlassButton size="md" tabIndex={-1}>
              <ArrowLeft className="h-5 w-5" />
            </GlassButton>
          </Link>
        </div>
      </header>
      <h1 className="px-5 pb-4 pt-4 text-[34px] font-bold tracking-tight">{t("Settings")}</h1>
      <div className="px-4">
        <Section title={t("Sync between devices")}>
          <SyncModal />
        </Section>
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-6 px-4 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Section title={t("Artificial intelligence")}>
            <ApiSection />
          </Section>
          <Section title={t("Default AI permissions")} delay={0.04}>
            <AccessList target="defaults" />
            <div className="px-2 pb-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  s.resetAccessToDefault();
                  toast.success(t("Permissions applied"));
                }}
                className="h-10 w-full rounded-2xl bg-muted text-sm font-medium"
              >
                {t("Apply to the chat now")}
              </button>
            </div>
          </Section>
          <Section title={t("Appearance")} delay={0.08}>
            <Row label={t("Theme")}>
              <GlassSegmented
                layoutId="theme"
                size="sm"
                value={s.theme}
                onChange={s.setTheme}
                options={[
                  {
                    value: "dark",
                    label: t("Dark"),
                  },
                  {
                    value: "light",
                    label: t("Light"),
                  },
                  {
                    value: "graphite",
                    label: "Graphite",
                  },
                  {
                    value: "aqua",
                    label: "Aqua",
                  },
                  {
                    value: "phoenix",
                    label: t("Phoenix"),
                  },
                ]}
              />
            </Row>
            <Row label={t("Reduce animations")} hint={t("Less motion across the app")}>
              <GlassSwitch
                checked={s.reduceMotion}
                onChange={s.setReduceMotion}
                label={t("Reduce animations")}
              />
            </Row>
            <Row label={t("App language")}>
              <GlassSegmented
                layoutId="language"
                size="sm"
                value={language}
                onChange={setLanguage}
                options={[
                  {
                    value: "en",
                    label: "English",
                  },
                  {
                    value: "es",
                    label: "Español",
                  },
                ]}
              />
            </Row>
          </Section>
        </div>
        <div className="flex flex-col gap-6">
          <SecuritySection />
          <NotificationsSection />
          <Section title={t("Journal")} delay={0.12}>
            <Row
              label={t("Enable journal")}
              hint={
                s.journalEnabled
                  ? t("Visible in the app and in the AI access list")
                  : t("Your entries are kept even if you turn it off")
              }
            >
              <GlassSwitch
                checked={s.journalEnabled}
                onChange={s.setJournalEnabled}
                label={t("Enable journal")}
              />
            </Row>
            <Row
              label={t("Lock past entries")}
              hint={t("Protects entries from previous days against accidental changes.")}
            >
              <GlassSwitch
                checked={s.lockPastJournalEntries}
                onChange={s.setLockPastJournalEntries}
                label={t("Lock past entries")}
              />
            </Row>
          </Section>
          <Section title={t("Your data")} delay={0.16}>
            <p className="px-3 pb-2 pt-1 text-xs text-muted-foreground">
              {t("Everything is stored on this device. Make a backup from time to time.")}
            </p>
            <Link
              to="/papelera"
              className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-muted"
            >
              <Trash2 className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1 text-[15px] font-medium">{t("Recycle bin")}</span>
              <span className="text-sm text-muted-foreground">{trashCount ?? 0}</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
            {hasPhoneCalendar && <PhoneCalendarSettings />}
            <div className="grid grid-cols-2 gap-2 p-1">
              <DataButton
                icon={<Download className="h-4 w-4" />}
                label={t("Export JSON")}
                onClick={() => void downloadJson()}
              />
              <DataButton
                icon={<FileArchive className="h-4 w-4" />}
                label={t("Export ZIP (.md)")}
                onClick={() => void downloadZip()}
              />
              <DataButton
                icon={<Upload className="h-4 w-4" />}
                label={t("Import JSON")}
                onClick={() => fileRef.current?.click()}
              />
              <DataButton
                icon={<Trash2 className="h-4 w-4" />}
                label={t("Delete everything")}
                danger
                onClick={() => setConfirmWipe(true)}
              />
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  await importJson(f);
                  toast.success(t("Data imported"));
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : t("Could not import"));
                }
              }}
            />
          </Section>
          <Section title="GitHub" delay={0.18}>
            <GithubSettings />
          </Section>
          {/* Phones have no Ctrl key. */}
          <div className="hidden lg:block">
            <Section title={t("Keyboard shortcuts")} delay={0.2}>
              <ShortcutSettings />
            </Section>
          </div>
        </div>
      </div>
      <div className="mt-6 px-4">
        <Section title={t("About")} delay={0.2}>
          <div className="grid gap-3 p-1 md:grid-cols-3">
            <div className="rounded-2xl border border-white/5 bg-muted/35 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Your space")}
              </p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-lg font-semibold tracking-tight">Meld</span>
                <span className="rounded-full bg-background/70 px-2.5 py-1 text-xs text-muted-foreground">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("Personal organization with AI, private and local.")}
              </p>
            </div>
            <div className="rounded-2xl border border-white/5 bg-muted/35 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Privacy and help")}
              </p>
              <p className="mt-3 text-sm text-muted-foreground">
                {t("Your data stays on the device. See how Meld works or contact support.")}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  onClick={() => setShowPrivacy(true)}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  {t("View policy")}
                </button>
                <a
                  href="mailto:soporte@seacraft2.net"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("Contact support")}
                </a>
              </div>
            </div>
            <div className="rounded-2xl border border-white/5 bg-muted/35 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("Community and updates")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href="https://github.com/GALHAKPRO988/Meld"
                  target="_blank"
                  rel="noreferrer"
                  className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors hover:text-coral"
                >
                  <Github className="h-4 w-4" />
                  GitHub
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void searchUpdates()}
                  disabled={checkingUpdates}
                  className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors hover:text-coral disabled:cursor-wait disabled:opacity-60"
                >
                  <RefreshCw className={cn("h-4 w-4", checkingUpdates && "animate-spin")} />
                  {checkingUpdates ? t("Checking...") : t("Check for updates")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReleaseNotes(true)}
                  className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors hover:text-coral"
                >
                  <FileText className="h-4 w-4" />
                  Changelog v{APP_VERSION}
                </button>
              </div>
            </div>
          </div>
          <p className="mx-1 mb-1 flex items-center gap-2 rounded-2xl bg-sage/10 px-3 py-2.5 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
            {t("Local data · Only syncs automatically with linked devices")}
          </p>
        </Section>
      </div>
      <GlassSheet
        open={confirmWipe}
        onClose={() => setConfirmWipe(false)}
        title={t("Delete all data?")}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          {t(
            "Pages, tasks, events, folders, tags and journal will be deleted from this device. This cannot be undone.",
          )}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmWipe(false)}
            className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={async () => {
              await wipeAll();
              setConfirmWipe(false);
              toast.success(t("Data deleted"));
            }}
            className="h-11 flex-1 rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground"
          >
            {t("Delete everything")}
          </button>
        </div>
      </GlassSheet>
      <GlassSheet
        open={showPrivacy}
        onClose={() => setShowPrivacy(false)}
        title={t("Privacy and local data")}
      >
        <div className="text-sm text-muted-foreground space-y-3.5 leading-relaxed">
          <p>
            <strong className="font-medium text-foreground">
              {t("Local-first architecture:")}
            </strong>
            {` ${t("All your data (pages, tasks, journal, events and attachments) is stored in IndexedDB on your device. Meld does not run a cloud database. P2P sync is optional and only connects devices you link. Once linked, changes are transferred automatically while they are connected. The connection uses a public signaling service to exchange metadata and a STUN server to establish it; the content travels encrypted directly between the devices, and those services neither receive nor store it.")}`}
          </p>
          <p>
            <strong className="font-medium text-foreground">{t("No telemetry:")}</strong>
            {` ${t("The app does not collect metrics, analytics cookies or usage data.")}`}
          </p>
          <p>
            <strong className="font-medium text-foreground">{t("Artificial intelligence:")}</strong>
            {` ${t("API keys are stored on your device and calls go directly from it to your AI provider (Anthropic, OpenAI, Google or OpenRouter). Meld never intercepts your queries or your keys.")}`}
          </p>
          <p>
            <strong className="font-medium text-foreground">{t("Updates:")}</strong>
            {` ${t("Meld periodically checks the public GitHub releases (")}`}
            <span className="font-mono">api.github.com</span>
            {t(") to let you know about new versions.")}
          </p>
          <p>
            <strong className="font-medium text-foreground">{t("Ownership and contact:")}</strong>{" "}
            {t("Independent project operated under the domain")}{" "}
            <span className="font-mono">seacraft2.net</span>
            {t(". For any question or suggestion:")}{" "}
            <a href="mailto:soporte@seacraft2.net" className="text-primary hover:underline">
              soporte@seacraft2.net
            </a>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPrivacy(false)}
          className="mt-4 h-11 w-full rounded-2xl bg-muted text-sm font-medium text-foreground"
        >
          {t("Got it")}
        </button>
      </GlassSheet>
      <ReleaseNotesDialog open={showReleaseNotes} onOpenChange={setShowReleaseNotes} />
    </div>
  );
}
function DataButton({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{
        scale: 0.96,
      }}
      onClick={onClick}
      className={cn(
        "flex h-12 items-center justify-center gap-2 rounded-2xl bg-muted text-sm font-medium",
        danger && "text-destructive",
      )}
    >
      {icon}
      {label}
    </motion.button>
  );
}
