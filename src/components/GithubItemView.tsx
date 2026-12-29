import { GithubHtml } from "@/components/GithubHtml";
import { GlassButton } from "@/components/glass/Glass";
import { loadGithubItem, type GithubDetail, type GithubEntry } from "@/lib/github";
import { locale, t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  CircleCheck,
  CircleDot,
  ExternalLink,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

const STATES = {
  open: { label: t("Still open"), className: "bg-success/15 text-success", icon: GitPullRequest },
  draft: { label: t("Draft"), className: "bg-muted", icon: GitPullRequestDraft },
  merged: { label: t("Merged"), className: "bg-coral/15 text-coral", icon: GitMerge },
  closed: { label: t("Closed"), className: "bg-muted", icon: GitPullRequestClosed },
};
const REVIEWS = {
  APPROVED: { label: t("Approved the changes"), className: "text-success" },
  CHANGES_REQUESTED: { label: t("Asked for changes"), className: "text-warning" },
  DISMISSED: { label: t("Review dismissed"), className: "text-muted-foreground" },
  COMMENTED: { label: t("Reviewed"), className: "text-muted-foreground" },
};

const fullDate = (date: number) =>
  new Date(date).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

function Entry({ entry, empty }: { entry: GithubEntry; empty?: string }) {
  const review = entry.review && REVIEWS[entry.review];
  return (
    <article className="glass rounded-3xl p-4 lg:p-5">
      <div className="relative z-10">
        <header className="flex items-center gap-2.5">
          {entry.avatar && (
            <img
              src={entry.avatar}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-8 w-8 shrink-0 rounded-full"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {entry.author}
              {review && (
                <span className={cn("ml-2 text-xs font-medium", review.className)}>
                  {review.label}
                </span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">{fullDate(entry.date)}</p>
          </div>
        </header>
        {entry.file && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-border text-xs">
            <p className="break-all bg-muted px-3 py-1.5 font-mono">{entry.file}</p>
            {entry.code && (
              <pre className="overflow-x-auto py-1.5 font-mono leading-relaxed">
                {entry.code.split("\n").map((line, index) => (
                  <span
                    key={index}
                    className={cn(
                      "block w-max min-w-full px-3",
                      line.startsWith("+") && "bg-success/12",
                      line.startsWith("-") && "bg-destructive/12",
                    )}
                  >
                    {line || " "}
                  </span>
                ))}
              </pre>
            )}
          </div>
        )}
        {entry.html ? (
          <div className="mt-3">
            <GithubHtml html={entry.html} />
          </div>
        ) : (
          empty && <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
        )}
      </div>
    </article>
  );
}

const Chip = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full bg-muted px-2.5 py-1">{children}</span>
);

/** An issue or pull request with its answers. `organizer` sets its priority and status in Meld. */
export function GithubItemView({
  id,
  onBack,
  organizer,
}: {
  id: string;
  onBack: () => void;
  organizer: (item: GithubDetail) => ReactNode;
}) {
  const token = useSettings((s) => s.githubToken);
  const [item, setItem] = useState<GithubDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      setLoading(true);
      setError("");
      try {
        const next = await loadGithubItem(token, id);
        if (isCurrent()) setItem(next);
      } catch (reason) {
        if (isCurrent()) setError(reason instanceof Error ? reason.message : String(reason));
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [id, token],
  );
  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const state = item && STATES[item.state];
  const StateIcon =
    item && !item.isPull ? (item.state === "closed" ? CircleCheck : CircleDot) : state?.icon;
  const [repo, number] = id.split("#");
  const openOnGithub = (
    <a
      href={item?.url ?? `https://github.com/${repo}/issues/${number}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-11 items-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
    >
      <ExternalLink className="h-4 w-4" /> {t("View or answer on GitHub")}
    </a>
  );
  return (
    <div className="pb-safe min-h-dvh pb-10">
      <header className="pt-safe sticky top-0 z-30 px-[17px] lg:px-8">
        <div className="flex items-center justify-between gap-3 pt-[10px] lg:pt-6">
          <GlassButton size="md" aria-label={t("Back")} title={t("Back")} onClick={onBack}>
            <ArrowLeft className="h-[18px] w-[18px]" />
          </GlassButton>
          <GlassButton
            size="md"
            aria-label={t("Refresh")}
            title={t("Refresh")}
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCw className={cn("h-[18px] w-[18px]", loading && "animate-spin")} />
          </GlassButton>
        </div>
      </header>
      <div className="mx-auto flex max-w-[860px] flex-col gap-4 px-4 pt-4 lg:px-8">
        <p className="break-all px-1 text-sm text-muted-foreground">{id}</p>
        {error && (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
            {error}
          </p>
        )}
        {!item && loading && (
          <div className="h-60 animate-pulse rounded-3xl bg-muted/40" aria-label={t("Loading")} />
        )}
        {!item && !loading && <div>{openOnGithub}</div>}
        {item && state && StateIcon && (
          <>
            <h1 className="-mt-3 break-words px-1 text-[26px] font-bold leading-tight tracking-tight">
              {item.title}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 px-1 text-xs font-medium">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold",
                  state.className,
                )}
              >
                <StateIcon className="h-3.5 w-3.5" /> {state.label}
              </span>
              {item.labels.map((label) => (
                <span
                  key={label.name}
                  className="rounded-full border px-2.5 py-1"
                  style={{ borderColor: `#${label.color}` }}
                >
                  {label.name}
                </span>
              ))}
              {item.assignees.length > 0 && (
                <Chip>{t("Assigned to {0}", item.assignees.join(", "))}</Chip>
              )}
              {item.milestone && <Chip>{t("Milestone: {0}", item.milestone)}</Chip>}
            </div>
            {item.changes && (
              <div className="flex flex-wrap items-center gap-1.5 px-1 text-xs text-muted-foreground">
                <span className="break-all font-mono">
                  {item.changes.from} → {item.changes.to}
                </span>
                <span>· {t("Commits: {0}", item.changes.commits.toLocaleString(locale))}</span>
                <span>· {t("Files: {0}", item.changes.files.toLocaleString(locale))}</span>
                <span className="text-success">
                  +{item.changes.additions.toLocaleString(locale)}
                </span>
                <span className="text-destructive">
                  −{item.changes.deletions.toLocaleString(locale)}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 px-1">
              {openOnGithub}
              {organizer(item)}
            </div>
            <Entry entry={item.opened} empty={t("No description.")} />
            <h2 className="mt-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("Answers")} · {item.answers.length}
            </h2>
            {item.answers.length === 0 && (
              <p className="px-2 text-sm text-muted-foreground">{t("No answers yet.")}</p>
            )}
            {item.answers.map((entry) => (
              <Entry key={entry.id} entry={entry} />
            ))}
            {item.more && (
              <p className="px-2 text-sm text-muted-foreground">
                {t("There are more answers on GitHub.")}
              </p>
            )}
            {item.answers.length > 2 && <div className="px-1">{openOnGithub}</div>}
          </>
        )}
      </div>
    </div>
  );
}
