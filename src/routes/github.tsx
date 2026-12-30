import { GithubItemView } from "@/components/GithubItemView";
import { GlassButton, GlassSegmented } from "@/components/glass/Glass";
import { PageHeader } from "@/components/PageHeader";
import { PRIO_COLOR } from "@/components/tasks/TaskRow";
import { db, newTask, type GithubItem, type Priority } from "@/lib/db";
import {
  GITHUB_ID,
  githubIdFromUrl,
  loadGithub,
  markNotificationDone,
  markNotificationRead,
  sortGithub,
  type GithubIssue,
  type GithubNotification,
} from "@/lib/github";
import { locale, t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { createFileRoute, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  CircleDot,
  Eye,
  Flag,
  GitPullRequest,
  ListPlus,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type Tab = "all" | "inbox" | "issues" | "pulls";
type Data = { login: string; items: GithubIssue[]; inbox: GithubNotification[]; loadedAt: number };

/** Kept while the app is open, so that coming back to the tab is instant. */
let lastData: Data | null = null;
const FRESH_MS = 60_000;

const STATUSES: { id: GithubItem["status"]; label: string }[] = [
  { id: "doing", label: t("In progress") },
  { id: "todo", label: t("To do") },
  { id: "done", label: t("Done") },
];
const PRIORITY_LABELS: Record<Priority, string> = {
  1: t("Urgent"),
  2: t("High"),
  3: t("Medium"),
  4: t("No priority"),
};
const REASONS: Record<string, string> = {
  assign: t("Assigned to you"),
  author: t("You created it"),
  comment: t("You commented"),
  ci_activity: t("Automatic checks"),
  mention: t("You were mentioned"),
  review_requested: t("Your review was requested"),
  security_alert: t("Security alert"),
  state_change: t("You changed its state"),
  team_mention: t("Your team was mentioned"),
};

const shortDate = (date: number) =>
  new Date(date).toLocaleDateString(locale, { day: "numeric", month: "short" });
const selectClass =
  "w-auto gap-1.5 rounded-xl border-0 bg-muted px-2 text-xs font-medium text-foreground shadow-none focus-visible:ring-2";

/** Priority and status that the user gives it in Meld, and the button to add it to the tasks. */
function Organizer({
  issue,
  saved,
}: {
  issue: Pick<GithubIssue, "id" | "title" | "url">;
  saved: GithubItem | undefined;
}) {
  const priority = saved?.priority ?? 4;
  const status = saved?.status ?? "todo";
  const organize = (change: Partial<GithubItem>) =>
    db.githubItems.put({ id: issue.id, priority, status, ...change, updatedAt: Date.now() });
  const addTask = async () => {
    await db.tasks.add(newTask({ title: issue.title, notes: issue.url, priority }));
    toast.success(t("Added to your tasks"));
  };
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <Flag className="h-4 w-4 shrink-0" style={{ color: PRIO_COLOR[priority] }} />
      <Select
        value={String(priority)}
        onValueChange={(value) => void organize({ priority: Number(value) as Priority })}
      >
        <SelectTrigger aria-label={t("Priority of {0}", issue.title)} className={selectClass}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
          {([1, 2, 3, 4] as const).map((value) => (
            <SelectItem key={value} value={String(value)}>
              {PRIORITY_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={status}
        onValueChange={(value) => void organize({ status: value as GithubItem["status"] })}
      >
        <SelectTrigger aria-label={t("Status of {0}", issue.title)} className={selectClass}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
          {STATUSES.map((entry) => (
            <SelectItem key={entry.id} value={entry.id}>
              {entry.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <button
        type="button"
        onClick={() => void addTask()}
        aria-label={t("Add {0} to your tasks", issue.title)}
        title={t("Add to your tasks")}
        className="grid h-9 w-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ListPlus className="h-4 w-4" />
      </button>
    </div>
  );
}

function IssueRow({ issue, saved }: { issue: GithubIssue; saved: GithubItem | undefined }) {
  const Icon = issue.isPull ? GitPullRequest : CircleDot;
  return (
    <li className="flex flex-col gap-2 rounded-2xl px-3 py-3 hover:bg-muted/50 sm:flex-row sm:items-center">
      <Link to="/github" search={{ item: issue.id }} className="flex min-w-0 flex-1 gap-3">
        <Icon
          className={cn(
            "mt-0.5 h-4 w-4 shrink-0",
            issue.draft ? "text-muted-foreground" : "text-success",
          )}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block text-[15px] font-medium leading-snug",
              saved?.status === "done" && "line-through opacity-60",
            )}
          >
            {issue.title}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{issue.id}</span>
            <span>· {shortDate(issue.updatedAt)}</span>
            {issue.comments > 0 && (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3 w-3" /> {issue.comments}
              </span>
            )}
            {issue.reviewRequested && (
              <span className="inline-flex items-center gap-1 text-coral">
                <Eye className="h-3 w-3" /> {t("Your review was requested")}
              </span>
            )}
            {issue.labels.map((label) => (
              <span
                key={label.name}
                className="rounded-full border px-1.5"
                style={{ borderColor: `#${label.color}` }}
              >
                {label.name}
              </span>
            ))}
          </span>
        </span>
      </Link>
      <div className="pl-7 sm:pl-0">
        <Organizer issue={issue} saved={saved} />
      </div>
    </li>
  );
}

function GithubPage() {
  const { item: opened } = Route.useSearch();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const token = useSettings((s) => s.githubToken);
  const login = useSettings((s) => s.githubLogin);
  const [data, setData] = useState(lastData?.login === login ? lastData : null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const saved = useLiveQuery(() => db.githubItems.toArray(), []);
  const organized = useMemo(() => new Map(saved?.map((item) => [item.id, item])), [saved]);

  const store = useCallback((next: Data) => {
    lastData = next;
    setData(next);
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      store({ login, ...(await loadGithub(token, login)), loadedAt: Date.now() });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }, [login, store, token]);
  useEffect(() => {
    if (!token) return;
    if (lastData?.login !== login || Date.now() - lastData.loadedAt > FRESH_MS) void load();
  }, [load, login, token]);

  const clear = async (entry: GithubNotification, done: boolean) => {
    if (!data) return;
    store({ ...data, inbox: data.inbox.filter((item) => item.id !== entry.id) });
    try {
      await (done ? markNotificationDone : markNotificationRead)(token, entry.id);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : String(reason));
      void load();
    }
  };

  if (!token)
    return (
      <div className="min-h-dvh">
        <PageHeader title="GitHub" />
        <p className="px-5 text-sm text-muted-foreground lg:px-8">
          {t("Connect your GitHub account in Settings to see it here.")}{" "}
          <Link to="/ajustes" className="text-coral">
            {t("Open settings")}
          </Link>
        </p>
      </div>
    );

  if (opened)
    return (
      <GithubItemView
        key={opened}
        id={opened}
        onBack={() =>
          canGoBack ? router.history.back() : void router.navigate({ to: "/github", search: {} })
        }
        organizer={(item) => <Organizer issue={item} saved={organized.get(item.id)} />}
      />
    );

  const text = query.trim().toLowerCase();
  const matches = (item: { title: string; repo: string }) =>
    !text || item.title.toLowerCase().includes(text) || item.repo.toLowerCase().includes(text);
  const inbox = data?.inbox.filter(matches) ?? [];
  const all = data?.items ?? [];
  const items = sortGithub(
    all.filter((item) => (tab === "all" || item.isPull === (tab === "pulls")) && matches(item)),
    organized,
  );
  const count = (pulls: boolean) => all.filter((item) => item.isPull === pulls).length;
  const empty = data && (tab === "inbox" ? !inbox.length : !items.length);
  return (
    <div className="pb-safe min-h-dvh pb-10">
      <PageHeader
        title="GitHub"
        subtitle={login}
        actions={
          <GlassButton
            size="md"
            aria-label={t("Refresh")}
            title={t("Refresh")}
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCw className={cn("h-[18px] w-[18px]", loading && "animate-spin")} />
          </GlassButton>
        }
      />
      <div className="flex flex-col gap-4 px-4 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="no-scrollbar max-w-full overflow-x-auto rounded-full">
            <GlassSegmented
              layoutId="github-tab"
              value={tab}
              onChange={setTab}
              options={[
                { value: "all", label: `${t("All")} ${data ? all.length : ""}` },
                { value: "inbox", label: `${t("Inbox")} ${data?.inbox.length ?? ""}` },
                { value: "issues", label: `Issues ${data ? count(false) : ""}` },
                { value: "pulls", label: `Pull requests ${data ? count(true) : ""}` },
              ]}
            />
          </div>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Filter by title or repository…")}
            aria-label={t("Filter by title or repository…")}
            className="h-10 min-w-0 flex-1 rounded-2xl bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {error && (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
            {error}
          </p>
        )}
        {!data && loading && (
          <div className="h-40 animate-pulse rounded-3xl bg-muted/40" aria-label={t("Loading")} />
        )}
        {empty && (
          <p className="py-16 text-center text-sm text-muted-foreground">
            {t("Nothing pending here.")}
          </p>
        )}
        {tab === "inbox" && inbox.length > 0 && (
          <ul className="glass rounded-3xl p-1.5">
            {inbox.map((entry) => {
              const id = githubIdFromUrl(entry.url);
              const content = (
                <>
                  <span className="block text-[15px] font-medium leading-snug">{entry.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {entry.repo} · {REASONS[entry.reason] ?? t("Subscribed")} ·{" "}
                    {shortDate(entry.updatedAt)}
                  </span>
                </>
              );
              const read = () => void clear(entry, false);
              return (
                <li
                  key={entry.id}
                  className="relative z-10 flex items-center gap-2 rounded-2xl px-3 py-3 hover:bg-muted/50"
                >
                  {id ? (
                    <Link
                      to="/github"
                      search={{ item: id }}
                      onClick={read}
                      className="min-w-0 flex-1"
                    >
                      {content}
                    </Link>
                  ) : (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={read}
                      className="min-w-0 flex-1"
                    >
                      {content}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void clear(entry, true)}
                    aria-label={t("Mark {0} as done", entry.title)}
                    title={t("Mark as done")}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {tab !== "inbox" &&
          STATUSES.map(({ id, label }) => {
            const group = items.filter((item) => (organized.get(item.id)?.status ?? "todo") === id);
            return group.length ? (
              <section key={id}>
                <h2 className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {label} · {group.length}
                </h2>
                <ul className="glass rounded-3xl p-1.5 [&>li]:relative [&>li]:z-10">
                  {group.map((issue) => (
                    <IssueRow key={issue.id} issue={issue} saved={organized.get(issue.id)} />
                  ))}
                </ul>
              </section>
            ) : null;
          })}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/github")({
  validateSearch: (search: Record<string, unknown>): { item?: string } =>
    typeof search["item"] === "string" && GITHUB_ID.test(search["item"])
      ? { item: search["item"] }
      : {},
  head: () => ({ meta: [{ title: "GitHub · Meld" }] }),
  component: GithubPage,
});
