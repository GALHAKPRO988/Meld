import { t } from "@/lib/i18n";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ModelOption, ProviderId } from "./ai/providers";
import { PROVIDERS } from "./ai/providers";
import { DEFAULT_SHORTCUTS, type ShortcutId } from "./shortcuts";
export type SectionId =
  "calendario" | "paginas" | "tareas" | "carpetas" | "tags" | "diario" | "horarios" | "canvas";
export type AccessMode = "read" | "write";
export interface SectionAccess {
  enabled: boolean;
  mode: AccessMode;
}
export type AccessMap = Record<SectionId, SectionAccess>;
export interface LinkedDevice {
  id: string;
  name: string;
  peerId: string;
  lastSyncedAt: number;
}
const localId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
function defaultDeviceName() {
  if (typeof navigator === "undefined") return t("My device");
  if (/iPhone/i.test(navigator.userAgent)) return "iPhone";
  if (/iPad/i.test(navigator.userAgent)) return "iPad";
  if (/Android/i.test(navigator.userAgent)) return t("Android phone");
  if (/Windows/i.test(navigator.userAgent)) return t("Windows PC");
  if (/Mac/i.test(navigator.userAgent)) return "Mac";
  return t("My device");
}
export const SECTION_LABELS: Record<SectionId, string> = {
  calendario: t("Calendar"),
  paginas: t("Pages"),
  tareas: t("Tasks"),
  carpetas: t("Folders"),
  tags: "Tags",
  diario: t("Journal"),
  horarios: t("Schedules"),
  canvas: "Canvas",
};
export const SECTION_ORDER: SectionId[] = [
  "calendario",
  "paginas",
  "tareas",
  "carpetas",
  "tags",
  "diario",
  "horarios",
  "canvas",
];
export const DEFAULT_ACCESS: AccessMap = {
  calendario: {
    enabled: true,
    mode: "read",
  },
  paginas: {
    enabled: true,
    mode: "read",
  },
  tareas: {
    enabled: true,
    mode: "write",
  },
  carpetas: {
    enabled: true,
    mode: "read",
  },
  tags: {
    enabled: true,
    mode: "read",
  },
  diario: {
    enabled: false,
    mode: "read",
  },
  horarios: {
    enabled: true,
    mode: "read",
  },
  canvas: {
    enabled: true,
    mode: "read",
  },
};
export type Theme = "dark" | "light" | "graphite" | "aqua" | "phoenix";
interface SettingsState {
  openAIModels: ModelOption[];
  setOpenAIModels: (models: ModelOption[]) => void;
  ollamaUrl: string;
  setOllamaUrl: (url: string) => void;
  provider: ProviderId;
  models: Record<ProviderId, string>;
  apiKeys: Partial<Record<ProviderId, string>>;
  theme: Theme;
  /** Key of each shortcut. They always need Ctrl (Cmd on Mac). */
  shortcuts: Record<ShortcutId, string>;
  setShortcuts: (shortcuts: Record<ShortcutId, string>) => void;
  /** Personal access token, only stored on this device. Empty while GitHub is not connected. */
  githubToken: string;
  githubLogin: string;
  setGithub: (githubToken: string, githubLogin: string) => void;
  journalEnabled: boolean;
  lockPastJournalEntries: boolean;
  reduceMotion: boolean;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  /** Hours before a timed task's due time to send the "you have X hours left" warning; 0 = off. */
  taskWarnHours: number;
  setTaskWarnHours: (h: number) => void;
  deviceId: string;
  peerId: string;
  deviceName: string;
  linkedDevices: LinkedDevice[];
  setDeviceName: (name: string) => void;
  setPeerId: (peerId: string) => void;
  saveLinkedDevice: (device: LinkedDevice) => void;
  removeLinkedDevice: (id: string) => void;
  lockEnabled: boolean;
  lockScope: "app" | "journal";
  pinHash: string | null;
  biometricEnabled: boolean;
  biometricCredentialId: string | null;
  autoLock: "immediate" | "1" | "5";
  setLockEnabled: (v: boolean) => void;
  setLockScope: (v: "app" | "journal") => void;
  setPinHash: (v: string | null) => void;
  setBiometric: (enabled: boolean, credentialId: string | null) => void;
  setAutoLock: (v: "immediate" | "1" | "5") => void;
  access: AccessMap;
  defaultAccess: AccessMap;
  setProvider: (p: ProviderId) => void;
  setModel: (p: ProviderId, m: string) => void;
  setApiKey: (p: ProviderId, key: string) => void;
  setTheme: (theme: Theme) => void;
  setJournalEnabled: (v: boolean) => void;
  setLockPastJournalEntries: (locked: boolean) => void;
  setReduceMotion: (v: boolean) => void;
  setAccess: (s: SectionId, patch: Partial<SectionAccess>) => void;
  setDefaultAccess: (s: SectionId, patch: Partial<SectionAccess>) => void;
  resetAccessToDefault: () => void;
}
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      provider: "anthropic",
      models: {
        anthropic: PROVIDERS.anthropic.models[0]?.id ?? "",
        openai: PROVIDERS.openai.models[0]?.id ?? "",
        google: PROVIDERS.google.models[0]?.id ?? "",
        openrouter: PROVIDERS.openrouter.models[0]?.id ?? "",
        ollama: PROVIDERS.ollama.models[0]?.id ?? "",
      },
      openAIModels: [],
      apiKeys: {},
      ollamaUrl: "http://localhost:11434/v1",
      setOllamaUrl: (ollamaUrl) =>
        set({
          ollamaUrl,
        }),
      theme: "dark",
      shortcuts: DEFAULT_SHORTCUTS,
      setShortcuts: (shortcuts) =>
        set({
          shortcuts,
        }),
      githubToken: "",
      githubLogin: "",
      setGithub: (githubToken, githubLogin) =>
        set({
          githubToken,
          githubLogin,
        }),
      journalEnabled: false,
      lockPastJournalEntries: true,
      reduceMotion: false,
      sidebarCollapsed: false,
      setSidebarCollapsed: (sidebarCollapsed) =>
        set({
          sidebarCollapsed,
        }),
      taskWarnHours: 2,
      setTaskWarnHours: (taskWarnHours) =>
        set({
          taskWarnHours,
        }),
      deviceId: localId(),
      peerId: `meld-${localId()
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 40)}`,
      deviceName: defaultDeviceName(),
      linkedDevices: [],
      setDeviceName: (deviceName) =>
        set({
          deviceName: deviceName.trim().slice(0, 40) || t("My device"),
        }),
      setPeerId: (peerId) =>
        set({
          peerId,
        }),
      saveLinkedDevice: (device) =>
        set((s) => ({
          linkedDevices: [
            {
              ...device,
              lastSyncedAt: Date.now(),
            },
            ...s.linkedDevices.filter((existing) => existing.id !== device.id),
          ],
        })),
      removeLinkedDevice: (id) =>
        set((s) => ({
          linkedDevices: s.linkedDevices.filter((device) => device.id !== id),
        })),
      lockEnabled: false,
      lockScope: "app",
      pinHash: null,
      biometricEnabled: false,
      biometricCredentialId: null,
      autoLock: "immediate",
      setLockEnabled: (lockEnabled) =>
        set({
          lockEnabled,
        }),
      setLockScope: (lockScope) =>
        set({
          lockScope,
        }),
      setPinHash: (pinHash) =>
        set({
          pinHash,
        }),
      setBiometric: (biometricEnabled, biometricCredentialId) =>
        set({
          biometricEnabled,
          biometricCredentialId,
        }),
      setAutoLock: (autoLock) =>
        set({
          autoLock,
        }),
      access: DEFAULT_ACCESS,
      defaultAccess: DEFAULT_ACCESS,
      setProvider: (provider) =>
        set({
          provider,
        }),
      setModel: (p, m) =>
        set((s) => ({
          models: {
            ...s.models,
            [p]: m,
          },
        })),
      setOpenAIModels: (openAIModels) =>
        set({
          openAIModels,
        }),
      setApiKey: (p, key) =>
        set((s) => ({
          apiKeys: {
            ...s.apiKeys,
            [p]: key.trim(),
          },
        })),
      setTheme: (theme) =>
        set({
          theme,
        }),
      setJournalEnabled: (journalEnabled) =>
        set({
          journalEnabled,
        }),
      setLockPastJournalEntries: (lockPastJournalEntries) =>
        set({
          lockPastJournalEntries,
        }),
      setReduceMotion: (reduceMotion) =>
        set({
          reduceMotion,
        }),
      setAccess: (sec, patch) =>
        set((s) => ({
          access: {
            ...s.access,
            [sec]: {
              ...s.access[sec],
              ...patch,
            },
          },
        })),
      setDefaultAccess: (sec, patch) =>
        set((s) => ({
          defaultAccess: {
            ...s.defaultAccess,
            [sec]: {
              ...s.defaultAccess[sec],
              ...patch,
            },
          },
        })),
      resetAccessToDefault: () =>
        set((s) => ({
          access: s.defaultAccess,
        })),
    }),
    {
      name: "meld-settings",
      version: 2,
      migrate: (persistedState) => persistedState,
      merge: mergePersistedSettings,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

/** Sections the AI may see, honouring the journal opt-in. */
export function effectiveAccess(access: AccessMap, journalEnabled: boolean): AccessMap {
  return {
    ...access,
    diario: journalEnabled
      ? access.diario
      : {
          enabled: false,
          mode: "read",
        },
  };
}
export function mergeAccessMap(value) {
  const saved = value && typeof value === "object" ? value : {};
  return Object.fromEntries(
    SECTION_ORDER.map((section) => {
      const current = saved[section];
      return [
        section,
        {
          ...DEFAULT_ACCESS[section],
          ...(current && typeof current === "object" ? current : {}),
        },
      ];
    }),
  );
}
export function mergePersistedSettings(persistedState, currentState) {
  const saved = persistedState && typeof persistedState === "object" ? persistedState : {};
  return {
    ...currentState,
    ...saved,
    models: {
      ...currentState.models,
      ...saved.models,
    },
    apiKeys: {
      ...currentState.apiKeys,
      ...saved.apiKeys,
    },
    shortcuts: {
      ...currentState.shortcuts,
      ...saved.shortcuts,
    },
    access: mergeAccessMap(saved.access),
    defaultAccess: mergeAccessMap(saved.defaultAccess),
  };
}
