import { connectGithub } from "@/lib/github";
import { t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, Github, LoaderCircle, Wifi } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const NEW_TOKEN_URL =
  "https://github.com/settings/tokens/new?description=Meld&scopes=repo,notifications";

export function GithubSettings() {
  const login = useSettings((s) => s.githubLogin);
  const setGithub = useSettings((s) => s.setGithub);
  const [token, setToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const connect = async () => {
    const value = token.trim();
    if (!value || connecting) return;
    setConnecting(true);
    try {
      const name = await connectGithub(value);
      setGithub(value, name);
      setToken("");
      toast.success(t("Connected to GitHub as {0}", name));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setConnecting(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted">
          <Github className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium">
            {login ? t("Connected as {0}", login) : t("Connect your GitHub account")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("See your inbox, issues and pull requests in Meld and give them a priority.")}
          </p>
        </div>
      </div>
      <p className="flex items-start gap-2 rounded-2xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <Wifi className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t(
          "Optional. This is the one section that needs internet access: Meld talks directly to GitHub. The priorities you set stay on your devices.",
        )}
      </p>
      {login ? (
        <div className="flex flex-wrap gap-2">
          <Link
            to="/github"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            {t("Open GitHub")} <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setGithub("", "")}
            className="h-10 rounded-full bg-muted px-4 text-sm font-medium"
          >
            {t("Disconnect")}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void connect();
          }}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2 text-sm font-medium">
            <label htmlFor="github-token">{t("Personal access token (classic)")}</label>
            <a
              href={NEW_TOKEN_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-xs text-coral"
            >
              {t("Create token")} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex gap-2">
            <input
              id="github-token"
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="ghp_…"
              className="h-11 min-w-0 flex-1 rounded-2xl bg-muted px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              disabled={!token.trim() || connecting}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {connecting && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {t("Connect")}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              "GitHub opens with the “repo” and “notifications” permissions already ticked. The token is stored only on this device and is only sent to GitHub.",
            )}
          </p>
        </form>
      )}
    </div>
  );
}
