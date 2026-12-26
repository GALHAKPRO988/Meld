import { locale, t } from "@/lib/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchLatestRelease } from "@/lib/updater";
import { CalendarDays, ExternalLink, Github, LoaderCircle, RotateCw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { default as Markdown } from "react-markdown";
import { default as remarkGfm } from "remark-gfm";
export function ReleaseNotesContent({ body }: any) {
  return (
    <div className="release-notes text-sm leading-7 text-foreground/90">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h2 className="mb-4 mt-2 text-2xl font-bold tracking-tight text-foreground">
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h2 className="mb-3 mt-7 border-b border-white/10 pb-2 text-lg font-semibold text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-2 mt-5 text-base font-semibold text-foreground">{children}</h3>
          ),
          p: ({ children }) => <p className="mb-3">{children}</p>,
          ul: ({ children }) => (
            <ul className="mb-4 ml-5 list-disc space-y-1 marker:text-primary">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-4 ml-5 list-decimal space-y-1 marker:text-primary">{children}</ol>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-2 border-primary/60 pl-4 text-muted-foreground">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">{children}</code>
          ),
          hr: () => <hr className="my-5 border-white/10" />,
        }}
      >
        {body || t("This release does not include release notes yet.")}
      </Markdown>
    </div>
  );
}
export function ReleaseNotesDialog({ open, onOpenChange }: any) {
  const [release, setRelease] = useState<any>(null);
  const [error, setError] = useState<any>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setRelease(null);
    setError(null);
    fetchLatestRelease(controller.signal)
      .then(setRelease)
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : t("Could not load the notes."));
      });
    return () => controller.abort();
  }, [open, attempt]);
  const publishedAt =
    release?.publishedAt &&
    new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
    }).format(new Date(release.publishedAt));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass max-h-[88dvh] w-[calc(100%-1.25rem)] max-w-3xl overflow-hidden rounded-3xl border-white/10 bg-background/90 p-0 shadow-2xl backdrop-blur-2xl sm:w-full">
        <DialogHeader className="border-b border-white/10 bg-white/[0.03] px-5 pb-4 pt-6 text-left sm:px-7">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-4 w-4" />
            {t("What's new in Meld")}
          </div>
          <DialogTitle className="pr-8 text-2xl font-semibold tracking-tight">
            {release ? release.name : "Changelog"}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {release?.tagName && <span>{release.tagName}</span>}
            {publishedAt && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" />
                {publishedAt}
              </span>
            )}
            {release && (
              <a
                href={release.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                {`${t("View on GitHub")} `}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[calc(88dvh-9.5rem)] overflow-y-auto px-5 py-5 sm:px-7">
          {error ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium"
              >
                <RotateCw className="h-4 w-4" />
                {` ${t("Retry")}`}
              </button>
            </div>
          ) : release ? (
            <ReleaseNotesContent body={release.body} />
          ) : (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              {t("Loading notes from GitHub…")}
            </div>
          )}
        </div>
        <div className="flex justify-end border-t border-white/10 px-5 py-3 sm:px-7">
          <a
            href={release?.htmlUrl ?? "https://github.com/GALHAKPRO988/Meld/releases"}
            target="_blank"
            rel="noreferrer"
            className="glass inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium"
          >
            <Github className="h-4 w-4" />
            {" Releases"}
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
