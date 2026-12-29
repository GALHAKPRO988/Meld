import { t } from "@/lib/i18n";
import type { GithubItem } from "@/lib/db";

const API = "https://api.github.com";

export interface GithubIssue {
  /** "owner/repo#number" */
  id: string;
  repo: string;
  number: number;
  title: string;
  url: string;
  author: string;
  isPull: boolean;
  draft: boolean;
  /** Someone is waiting for the user's review. */
  reviewRequested: boolean;
  labels: { name: string; color: string }[];
  comments: number;
  updatedAt: number;
}

export interface GithubNotification {
  id: string;
  title: string;
  repo: string;
  type: string;
  reason: string;
  url: string;
  updatedAt: number;
}

async function request(token: string, path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new Error(t("Could not reach GitHub. Check your internet connection."));
  }
  if (response.ok) return response;
  if (response.status === 401)
    throw new Error(t("GitHub does not accept the token. It may have expired."));
  if (response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0")
    throw new Error(t("GitHub is limiting the requests. Try again in a few minutes."));
  if (response.status === 403)
    throw new Error(t("The token does not have permission. It needs “repo” and “notifications”."));
  throw new Error(t("GitHub answered with an error ({0}).", response.status));
}

/** Checks a token and returns the name of its account. */
export async function connectGithub(token: string): Promise<string> {
  const response = await request(token, "/user");
  const scopes = response.headers.get("x-oauth-scopes")?.split(/,\s*/) ?? [];
  if (!scopes.includes("notifications") && !scopes.includes("repo"))
    throw new Error(
      t("Use a classic token with the “repo” and “notifications” permissions: the inbox needs it."),
    );
  return ((await response.json()) as { login: string }).login;
}

interface ApiIssue {
  number: number;
  title: string;
  html_url: string;
  repository_url: string;
  user: { login: string } | null;
  pull_request?: unknown;
  draft?: boolean;
  labels: { name: string; color: string }[];
  comments: number;
  updated_at: string;
}

interface ApiNotification {
  id: string;
  reason: string;
  updated_at: string;
  subject: { title: string; url: string | null; type: string };
  repository: { full_name: string; html_url: string };
}

export function toIssue(issue: ApiIssue, reviewRequested = false): GithubIssue {
  const repo = issue.repository_url.replace(`${API}/repos/`, "");
  return {
    id: `${repo}#${issue.number}`,
    repo,
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    author: issue.user?.login ?? "ghost",
    isPull: Boolean(issue.pull_request),
    draft: Boolean(issue.draft),
    reviewRequested,
    labels: issue.labels.map(({ name, color }) => ({ name, color })),
    comments: issue.comments,
    updatedAt: Date.parse(issue.updated_at),
  };
}

/** Notifications only bring the address of the API, not the one of the website. */
export function notificationUrl({ subject, repository }: ApiNotification): string {
  const match = /\/(issues|pulls|commits)\/([^/]+)$/.exec(subject.url ?? "");
  if (match) {
    const section = { issues: "issues", pulls: "pull", commits: "commit" }[match[1]!];
    return `${repository.html_url}/${section}/${match[2]}`;
  }
  if (subject.type === "Release") return `${repository.html_url}/releases`;
  if (subject.type === "Discussion") return `${repository.html_url}/discussions`;
  if (subject.type === "CheckSuite") return `${repository.html_url}/actions`;
  return repository.html_url;
}

/** Open issues and pull requests of the user, those waiting for their review, and their inbox. */
export async function loadGithub(token: string, login: string) {
  // shortcut: the 100 most recent of each list, add pages when someone needs more.
  const search = async (query: string) => {
    const params = new URLSearchParams({
      q: `${query} is:open archived:false`,
      sort: "updated",
      per_page: "100",
    });
    const response = await request(token, `/search/issues?${params}`);
    return ((await response.json()) as { items: ApiIssue[] }).items;
  };
  const [issues, pulls, reviews, inbox] = await Promise.all([
    search(`is:issue involves:${login}`),
    search(`is:pr involves:${login}`),
    search(`is:pr review-requested:${login}`),
    request(token, "/notifications?per_page=50").then(
      (response) => response.json() as Promise<ApiNotification[]>,
    ),
  ]);
  const items = new Map<string, GithubIssue>();
  for (const issue of [...issues, ...pulls].map((entry) => toIssue(entry)))
    items.set(issue.id, issue);
  for (const review of reviews.map((entry) => toIssue(entry, true))) items.set(review.id, review);
  return {
    items: [...items.values()],
    inbox: inbox.map((entry): GithubNotification => ({
      id: entry.id,
      title: entry.subject.title,
      repo: entry.repository.full_name,
      type: entry.subject.type,
      reason: entry.reason,
      url: notificationUrl(entry),
      updatedAt: Date.parse(entry.updated_at),
    })),
  };
}

export interface GithubEntry {
  id: string;
  author: string;
  avatar: string;
  /** HTML written by other people: show it only with GithubHtml. */
  html: string;
  date: number;
  review?: "APPROVED" | "CHANGES_REQUESTED" | "DISMISSED" | "COMMENTED";
  /** Comment on a file of a pull request. */
  file?: string;
  code?: string;
}

export interface GithubDetail {
  id: string;
  title: string;
  url: string;
  isPull: boolean;
  state: "open" | "draft" | "merged" | "closed";
  labels: { name: string; color: string }[];
  assignees: string[];
  milestone: string;
  opened: GithubEntry;
  answers: GithubEntry[];
  /** There are more answers than the ones loaded. */
  more: boolean;
  changes?: {
    from: string;
    to: string;
    commits: number;
    files: number;
    additions: number;
    deletions: number;
  };
}

interface ApiEntry {
  id: number;
  user: { login: string; avatar_url: string } | null;
  body_html?: string;
  created_at?: string;
  submitted_at?: string;
  state?: string;
  path?: string;
  diff_hunk?: string;
}

interface ApiDetail extends ApiEntry {
  title: string;
  html_url: string;
  state: string;
  draft?: boolean;
  labels: { name: string; color: string }[];
  assignees: { login: string }[];
  milestone: { title: string } | null;
  pull_request?: { merged_at: string | null };
}

interface ApiPull {
  head: { ref: string };
  base: { ref: string };
  commits: number;
  changed_files: number;
  additions: number;
  deletions: number;
}

export const GITHUB_ID = /^([\w-]+\/[\w.-]+)#(\d+)$/;

/** Id of the issue or pull request that an address of the website shows. */
export function githubIdFromUrl(url: string): string | null {
  const match = /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)$/.exec(url);
  return match && `${match[1]}#${match[2]}`;
}

export function toEntry(entry: ApiEntry): GithubEntry {
  return {
    id: `${entry.path ? "file" : entry.submitted_at ? "review" : "comment"}-${entry.id}`,
    author: entry.user?.login ?? "ghost",
    avatar: entry.user?.avatar_url ?? "",
    html: entry.body_html ?? "",
    date: Date.parse(entry.submitted_at ?? entry.created_at ?? ""),
    ...(entry.submitted_at && { review: entry.state as GithubEntry["review"] }),
    ...(entry.path && {
      file: entry.path,
      code: (entry.diff_hunk ?? "").split("\n").slice(1).slice(-6).join("\n"),
    }),
  };
}

/** Everything about an issue or pull request: its text, its answers and its reviews. */
export async function loadGithubItem(token: string, id: string): Promise<GithubDetail> {
  const [, repo, number] = GITHUB_ID.exec(id) ?? [];
  if (!repo) throw new Error(t("GitHub answered with an error ({0}).", 404));
  // "full" brings the text already converted to HTML, with images that also work in private repositories.
  const get = async <T>(path: string) =>
    (await (
      await request(token, `/repos/${repo}/${path}`, {
        headers: { Accept: "application/vnd.github.full+json" },
      })
    ).json()) as T;
  // shortcut: 300 answers of each kind, the rest are read on GitHub.
  let more = false;
  const list = async (path: string) => {
    const all: ApiEntry[] = [];
    for (let page = 1; page <= 3; page++) {
      const next = await get<ApiEntry[]>(`${path}?per_page=100&page=${page}`);
      all.push(...next);
      if (next.length < 100) return all;
    }
    more = true;
    return all;
  };
  const [issue, comments] = await Promise.all([
    get<ApiDetail>(`issues/${number}`),
    list(`issues/${number}/comments`),
  ]);
  const isPull = Boolean(issue.pull_request);
  const [pull, reviews, notes] = isPull
    ? await Promise.all([
        get<ApiPull>(`pulls/${number}`),
        list(`pulls/${number}/reviews`),
        list(`pulls/${number}/comments`),
      ])
    : [null, [], []];
  return {
    id,
    title: issue.title,
    url: issue.html_url,
    isPull,
    state: issue.pull_request?.merged_at
      ? "merged"
      : issue.state === "closed"
        ? "closed"
        : issue.draft
          ? "draft"
          : "open",
    labels: issue.labels.map(({ name, color }) => ({ name, color })),
    assignees: issue.assignees.map((user) => user.login),
    milestone: issue.milestone?.title ?? "",
    opened: toEntry(issue),
    // A review without text only matters if it approves, rejects or was dismissed.
    answers: [
      ...comments,
      ...reviews.filter(
        (review) => review.submitted_at && (review.body_html || review.state !== "COMMENTED"),
      ),
      ...notes,
    ]
      .map(toEntry)
      .sort((a, b) => a.date - b.date),
    more,
    ...(pull && {
      changes: {
        from: pull.head.ref,
        to: pull.base.ref,
        commits: pull.commits,
        files: pull.changed_files,
        additions: pull.additions,
        deletions: pull.deletions,
      },
    }),
  };
}

export const markNotificationRead = (token: string, id: string) =>
  request(token, `/notifications/threads/${id}`, { method: "PATCH" });

export const markNotificationDone = (token: string, id: string) =>
  request(token, `/notifications/threads/${id}`, { method: "DELETE" });

/** What is organized goes by priority; the rest, by the latest change. */
export function sortGithub(items: GithubIssue[], organized: Map<string, GithubItem>) {
  const priority = (item: GithubIssue) => organized.get(item.id)?.priority ?? 4;
  return [...items].sort((a, b) => priority(a) - priority(b) || b.updatedAt - a.updatedAt);
}
