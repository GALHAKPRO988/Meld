import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { t } from "@/lib/i18n";

/** Rust errors arrive as "message" or "message|detail"; only the message is translated. */
async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    const [message = "", detail] = String(error).split("|", 2);
    throw new Error(detail ? `${t(message)} (${t(detail)})` : t(message));
  }
}

/** Turns Tauri's async unlisten into the sync cleanup function React effects expect. */
function cleanup(unlisten: Promise<() => void>) {
  return () => void unlisten.then((stop) => stop());
}

export const isDesktop = isTauri();

export const desktopNotify = (title: string, body: string) => call<void>("notify", { title, body });

/** The data of Meld 1.5.0 or earlier as JSON, or an empty text when there is none. */
export const readOldData = async () =>
  new TextDecoder().decode(await call<ArrayBuffer>("read_old_data"));

if (isDesktop) {
  const current = getCurrentWindow();
  window.meldWindow = {
    minimize: () => void current.minimize(),
    toggleMaximize: () => void current.toggleMaximize(),
    close: () => void current.close(),
    isMaximized: () => current.isMaximized(),
    onMaximizeChange: (callback) =>
      cleanup(current.onResized(() => void current.isMaximized().then(callback))),
  };
  window.meldUpdater = {
    installLatest: () => call("install_latest"),
    onDownloadProgress: (callback) =>
      cleanup(listen<number>("update-progress", ({ payload }) => callback({ percent: payload }))),
  };
  window.meldOpenAIAuth = {
    signIn: () => call("openai_sign_in"),
    getStatus: () => call("openai_status"),
    getAccessToken: () => call("openai_access_token"),
    listModels: () => call("openai_list_models"),
    signOut: () => call("openai_sign_out"),
  };
}
