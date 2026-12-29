import { Editor } from "@tiptap/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { editorExtensions } from "@/components/editor/extensions";
import { GithubHtml } from "@/components/GithubHtml";
import { replaceTexts } from "@/lib/ai/item-tools";
import { boardBounds, resizeItem, strokeItem, strokePath } from "@/lib/boards";
import { githubIdFromUrl, loadGithubItem, notificationUrl } from "@/lib/github";
import { htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import { mentionQuery } from "@/lib/mentions";
import { assignShortcut, canUseKey, DEFAULT_SHORTCUTS, shortcutFor } from "@/lib/shortcuts";

const press = (key: string, extra = {}) => ({
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  code: "",
  key,
  ...extra,
});

describe("shortcuts", () => {
  it("needs Ctrl and nothing else", () => {
    expect(shortcutFor(press("F"), DEFAULT_SHORTCUTS)).toBe("search");
    expect(shortcutFor(press("f", { ctrlKey: false }), DEFAULT_SHORTCUTS)).toBeUndefined();
    expect(shortcutFor(press("f", { shiftKey: true }), DEFAULT_SHORTCUTS)).toBeUndefined();
  });
  it("accepts the backslash typed with AltGr", () => {
    expect(shortcutFor(press("\\", { altKey: true }), DEFAULT_SHORTCUTS)).toBe("sidebar");
  });
  it("swaps the keys instead of repeating one", () => {
    const next = assignShortcut(DEFAULT_SHORTCUTS, "search", "j");
    expect([next.search, next.chat]).toEqual(["j", "f"]);
  });
  it("keeps copy, paste and undo free", () => {
    expect(["c", "V", "z", "Enter", " "].some(canUseKey)).toBe(false);
    expect(canUseKey("m")).toBe(true);
  });
});

describe("boards", () => {
  const stroke = strokeItem([10, 20, 30, 60], "red", 4);
  it("stores strokes relative to their corner", () => {
    expect(stroke).toMatchObject({ x: 10, y: 20, w: 20, h: 40, points: [0, 0, 20, 40] });
    expect(strokePath([5, 5])).toBe("M5 5l0 0");
  });
  it("stretches strokes and keeps the proportions of photos", () => {
    expect(resizeItem(stroke, 40, 40).points).toEqual([0, 0, 40, 40]);
    const photo = { ...stroke, type: "image" as const, w: 100, h: 50 };
    expect(resizeItem(photo, 200, 50)).toMatchObject({ w: 200, h: 100 });
  });
  it("measures arrows that point backwards", () => {
    const arrow = { ...stroke, type: "arrow" as const, x: 50, y: 50, w: -40, h: -10 };
    expect(boardBounds([arrow])).toEqual({ x: 10, y: 40, w: 40, h: 10 });
    expect(boardBounds([])).toBeNull();
  });
});

describe("github", () => {
  const repository = { full_name: "a/b", html_url: "https://github.com/a/b" };
  const notification = (type: string, url: string | null) =>
    notificationUrl({
      id: "1",
      reason: "mention",
      updated_at: "",
      subject: { title: "", type, url },
      repository,
    });
  it("turns API addresses into website ones", () => {
    const api = "https://api.github.com/repos/a/b";
    expect(notification("PullRequest", `${api}/pulls/7`)).toBe("https://github.com/a/b/pull/7");
    expect(notification("Issue", `${api}/issues/8`)).toBe("https://github.com/a/b/issues/8");
    expect(notification("CheckSuite", null)).toBe("https://github.com/a/b/actions");
  });
});

describe("chat", () => {
  it("finds the mention next to the cursor", () => {
    expect(mentionQuery("change @sho")).toBe("sho");
    expect(mentionQuery("@")).toBe("");
    expect(mentionQuery("me@mail")).toBeNull();
    expect(mentionQuery("@shop list")).toBeNull();
  });
  it("replaces every text or none", () => {
    expect(replaceTexts("<p>a</p>", [{ buscar: "a", reemplazar: "$&b" }])).toBe("<p>$&b</p>");
    expect(replaceTexts("<p>a</p>", [{ buscar: "z", reemplazar: "b" }])).toBeNull();
  });
});

describe("github items", () => {
  it("opens issues and pull requests in Meld and leaves the rest to the browser", () => {
    expect(githubIdFromUrl("https://github.com/a/b.c/pull/7")).toBe("a/b.c#7");
    expect(githubIdFromUrl("https://github.com/a/b/issues/8")).toBe("a/b#8");
    expect(githubIdFromUrl("https://github.com/a/b/releases")).toBeNull();
    expect(githubIdFromUrl("https://github.com.evil.com/a/b/issues/8")).toBeNull();
  });

  it("joins comments, reviews and notes by date, without the empty reviews", async () => {
    const user = { login: "ana", avatar_url: "" };
    const answers: Record<string, unknown> = {
      "issues/7": {
        id: 1,
        user,
        title: "Fix",
        html_url: "https://github.com/a/b/pull/7",
        state: "closed",
        body_html: "<p>x</p>",
        created_at: "2026-01-01T00:00:00Z",
        labels: [],
        assignees: [],
        milestone: null,
        pull_request: { merged_at: "2026-01-05T00:00:00Z" },
      },
      "issues/7/comments": [{ id: 2, user, body_html: "c", created_at: "2026-01-04T00:00:00Z" }],
      "pulls/7": {
        head: { ref: "fix" },
        base: { ref: "main" },
        commits: 1,
        changed_files: 2,
        additions: 3,
        deletions: 4,
      },
      "pulls/7/reviews": [
        { id: 3, user, body_html: "", state: "COMMENTED", submitted_at: "2026-01-02T00:00:00Z" },
        {
          id: 4,
          user: null,
          body_html: "",
          state: "APPROVED",
          submitted_at: "2026-01-03T00:00:00Z",
        },
      ],
      "pulls/7/comments": [
        {
          id: 5,
          user,
          body_html: "n",
          path: "a.ts",
          diff_hunk: "@@ -1 +1 @@\n-a\n+b",
          created_at: "2026-01-02T00:00:00Z",
        },
      ],
    };
    vi.stubGlobal("fetch", async (url: string) => {
      const path = new URL(url).pathname.replace("/repos/a/b/", "");
      return new Response(JSON.stringify(answers[path]));
    });
    const item = await loadGithubItem("token", "a/b#7");
    vi.unstubAllGlobals();
    expect(item.state).toBe("merged");
    expect(item.changes).toMatchObject({ from: "fix", to: "main", files: 2 });
    expect(item.answers.map((entry) => entry.id)).toEqual(["file-5", "review-4", "comment-2"]);
    expect(item.answers[0]).toMatchObject({ file: "a.ts", code: "-a\n+b" });
    expect(item.answers[1]!.author).toBe("ghost");
  });

  it("never lets the HTML of other people run", () => {
    const html = renderToStaticMarkup(
      createElement(GithubHtml, {
        html: `<p onclick="x()">Hi <a href="javascript:x()">a</a><a href="/a/b">b</a></p>
          <script>x()</script><img src="http://x/y.png" onerror="x()"><iframe src="https://x"></iframe>
          <details><summary>More</summary><svg onload="x()"></svg>text</details>`,
      }),
    );
    expect(html).not.toMatch(/javascript:|onclick|onerror|onload|<script|<iframe|<svg|http:\/\/x/);
    expect(html).toContain('href="https://github.com/a/b"');
    expect(html).toContain("<summary>More</summary>");
  });
});

describe("text gradient", () => {
  it("survives saving, exporting to Markdown and importing", async () => {
    const page = `<p>A <span data-gradient="phoenix">fire</span></p>`;
    const editor = new Editor({ extensions: editorExtensions(""), content: page });
    expect(editor.getHTML()).toBe(page);
    const markdown = htmlToMarkdown(page);
    editor.commands.setContent(markdownToHtml(markdown));
    expect(editor.getHTML()).toBe(page);
    editor.commands.setContent(`<p><span data-gradient="nope">x</span></p>`);
    expect(editor.getHTML()).toBe("<p>x</p>");
    editor.destroy();
  });
});
