import { t } from "@/lib/i18n";
import { GlassSheet } from "@/components/glass/Glass";
import { ReleaseNotesContent } from "@/components/ReleaseNotesDialog";
import {
  APP_VERSION,
  checkForUpdate,
  fetchLatestRelease,
  UPDATE_AVAILABLE_EVENT,
} from "@/lib/updater";
import { Download, ExternalLink, LoaderCircle, RotateCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

/** Subtle top pill shown only when a newer GitHub release exists; changelog opens on tap. */
export function UpdateButton() {
  const [info, setInfo] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState("");
  const [releasePageUrl, setReleasePageUrl] = useState("");
  const [electronUpdater, setElectronUpdater] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const loadNotes = useCallback(() => {
    setNotesLoading(true);
    setNotesError("");
    // @ts-expect-error types lost in the 1.5.0 recovery
    fetchLatestRelease()
      .then((release) => {
        setNotes(release.body);
        setReleasePageUrl(release.htmlUrl);
      })
      .catch((error) => {
        setNotesError(error instanceof Error ? error.message : t("Could not load the notes."));
      })
      .finally(() => setNotesLoading(false));
  }, []);
  useEffect(() => {
    checkForUpdate()
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);
  useEffect(() => {
    setElectronUpdater(typeof window.meldUpdater !== "undefined");
    return window.meldUpdater?.onDownloadProgress(({ percent }) => setDownloadProgress(percent));
  }, []);
  useEffect(() => {
    const showUpdate = (event) => {
      if (!(event instanceof CustomEvent)) return;
      const updateInfo = event.detail;
      setInfo(updateInfo);
      setOpen(true);
      loadNotes();
    };
    window.addEventListener(UPDATE_AVAILABLE_EVENT, showUpdate);
    return () => window.removeEventListener(UPDATE_AVAILABLE_EVENT, showUpdate);
  }, [loadNotes]);
  if (!info) return null;
  const installLatest = async () => {
    if (!window.meldUpdater || installing) return;
    setInstalling(true);
    setDownloadProgress(0);
    try {
      if (!(await window.meldUpdater.installLatest()))
        toast.info(t("No new Windows update was found."));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Could not install the update."));
    } finally {
      setInstalling(false);
    }
  };
  const actionLabel =
    info.platform === "ios"
      ? t("View release")
      : info.platform === "android"
        ? t("Download APK")
        : t("Download update");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          loadNotes();
        }}
        className="glass fixed left-1/2 top-[calc(env(safe-area-inset-top,0px)+10px)] z-50 flex h-9 -translate-x-1/2 items-center gap-2 rounded-full px-4 text-sm font-medium"
      >
        <span className="relative z-10 flex items-center gap-2">
          <Download className="h-4 w-4 text-coral" />
          {` ${t("New version")}`}
        </span>
      </button>
      <GlassSheet open={open} onClose={() => setOpen(false)} title={`Meld ${info.version}`}>
        <p className="mb-3 text-xs text-muted-foreground">
          {`${t("You have")} `}
          {APP_VERSION}
          {t(". Your data is kept when you update.")}
        </p>
        {info.platform === "ios" && (
          <p className="mb-3 text-xs text-muted-foreground">
            {t(
              "On iOS, updates are distributed through the App Store or TestFlight; an IPA cannot be installed from GitHub.",
            )}
          </p>
        )}
        {info.platform === "android" && (
          <p className="mb-3 text-xs text-muted-foreground">
            {t("After downloading the APK, Android will ask you to confirm the installation.")}
          </p>
        )}
        {installing && (
          <p className="mb-3 text-xs text-muted-foreground">
            {`${t("Downloading Windows update:")} `}
            {Math.round(downloadProgress)}%
          </p>
        )}
        <div className="mb-4 max-h-[50vh] overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
          {notesError ? (
            <div className="flex min-h-32 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">{notesError}</p>
              <button
                type="button"
                onClick={loadNotes}
                className="glass inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm"
              >
                <RotateCw className="h-4 w-4" />
                {` ${t("Retry")}`}
              </button>
            </div>
          ) : notesLoading ? (
            <div className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              {` ${t("Loading notes from GitHub…")}`}
            </div>
          ) : (
            <ReleaseNotesContent body={notes} />
          )}
        </div>
        <a
          href={releasePageUrl || info.pageUrl}
          target="_blank"
          rel="noreferrer"
          className="mb-4 inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          {`${t("View release on GitHub")} `}
          <ExternalLink className="h-3 w-3" />
        </a>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
          >
            {t("Later")}
          </button>
          {electronUpdater && info.platform === "windows" ? (
            <button
              type="button"
              onClick={() => void installLatest()}
              disabled={installing}
              className="h-11 flex-1 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {installing ? t("Downloading…") : t("Download and install")}
            </button>
          ) : (
            <a
              href={info.url}
              target="_blank"
              rel="noreferrer"
              className="grid h-11 flex-1 place-items-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
            >
              {actionLabel}
            </a>
          )}
        </div>
      </GlassSheet>
    </>
  );
}
