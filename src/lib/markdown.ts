import { marked as x } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { restoreTaskBlocks, taskBlockToMarkdown } from "./task-blocks";
let service: TurndownService | null = null;
function getService() {
  if (service) return service;
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
    hr: "---",
    blankReplacement: (_content, node) => {
      const el = node;
      const type = el.getAttribute?.("data-type");
      if (type === "inline-math") return `$${el.getAttribute("data-latex") ?? ""}$`;
      if (type === "block-math") return `\n\n$$\n${el.getAttribute("data-latex") ?? ""}\n$$\n\n`;
      return el.nodeType === 1 && /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|PRE)$/.test(el.nodeName)
        ? "\n\n"
        : "";
    },
  });
  td.use(gfm);
  td.keep(["u", "mark", "sub", "sup"]);
  td.addRule("styledSpan", {
    filter: (node) => node.nodeName === "SPAN" && !!node.getAttribute("style"),
    replacement: (content, node) => {
      return `<span style="${node.getAttribute("style") ?? ""}">${content}</span>`;
    },
  });
  td.addRule("textGradient", {
    filter: (node) => node.nodeName === "SPAN" && node.hasAttribute("data-gradient"),
    replacement: (content, node) =>
      `<span data-gradient="${(node as Element).getAttribute("data-gradient")}">${content}</span>`,
  });
  td.addRule("alignedBlock", {
    filter: (node) =>
      /^(P|H[1-6])$/.test(node.nodeName) &&
      /text-align:\s*(center|right|justify)/.test(node.getAttribute("style") ?? ""),
    replacement: (_content, node) => `\n\n${node.outerHTML}\n\n`,
  });
  td.addRule("listItemTight", {
    filter: "li",
    replacement: (content, node, options) => {
      const text = content
        .replace(/^\n+/, "")
        .replace(/\n+$/, "")
        .replace(/\n{2,}/g, "\n")
        .replace(/\n/gm, "\n   ");
      const parent = node.parentNode;
      let prefix = `${options.bulletListMarker} `;
      if (parent?.nodeName === "OL")
        // @ts-expect-error types lost in the 1.5.0 recovery
        prefix = `${Number(parent.getAttribute("start") ?? 1) + Array.prototype.indexOf.call(parent.children, node)}. `;
      return `${prefix}${text}\n`;
    },
  });
  td.addRule("taskItem", {
    filter: (node) => node.nodeName === "LI" && node.getAttribute("data-type") === "taskItem",
    replacement: (content, node) => {
      const checked = node.getAttribute("data-checked") === "true";
      const text = content.replace(/^\n+/, "").replace(/\n+$/, "").replace(/\n/gm, "\n  ");
      return `- [${checked ? "x" : " "}] ${text}\n`;
    },
  });
  td.addRule("taskList", {
    filter: (node) => node.nodeName === "UL" && node.getAttribute("data-type") === "taskList",
    replacement: (content) => `\n\n${content}\n\n`,
  });
  td.addRule("taskBlock", {
    filter: (node) => node.nodeName === "DIV" && node.hasAttribute("data-meld-task"),
    replacement: (_content, node) => taskBlockToMarkdown(node as Element),
  });
  td.addRule("callout", {
    filter: (node) => node.nodeName === "DIV" && node.hasAttribute("data-callout"),
    replacement: (content, node) => {
      return `\n\n> [!${(node.getAttribute("data-callout") ?? "info").toUpperCase()}]\n${content
        .trim()
        .split("\n")
        .map((l) => (l ? `> ${l}` : ">"))
        .join("\n")}\n\n`;
    },
  });
  td.addRule("details", {
    filter: "details",
    replacement: (_content, node) => {
      const el = node;
      const summary = el.querySelector(":scope > summary")?.textContent?.trim() ?? "";
      const inner = el.querySelector(':scope > div[data-type="detailsContent"]');
      const body = inner ? td.turndown(inner.innerHTML) : "";
      return `\n\n<details${el.hasAttribute("open") ? " open" : ""}><summary>${summary}</summary>\n\n${body}\n\n</details>\n\n`;
    },
  });
  td.addRule("inlineMath", {
    filter: (node) => node.nodeName === "SPAN" && node.getAttribute("data-type") === "inline-math",
    replacement: (_c, node) => `$${node.getAttribute("data-latex") ?? ""}$`,
  });
  td.addRule("blockMath", {
    filter: (node) => node.nodeName === "DIV" && node.getAttribute("data-type") === "block-math",
    replacement: (_c, node) => `\n\n$$\n${node.getAttribute("data-latex") ?? ""}\n$$\n\n`,
  });
  service = td;
  return td;
}
/** Tiptap HTML → Markdown (with inline HTML for colour, underline, alignment…). */
export function htmlToMarkdown(html: string): string {
  if (!html.trim()) return "";
  return (
    getService()
      .turndown(html)
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}

/** Markdown → HTML that Tiptap understands (task lists converted to its format). */
export function markdownToHtml(md: string): string {
  const raw = x.parse(md, {
    gfm: true,
    breaks: false,
    async: false,
  });
  if (typeof DOMParser === "undefined") return raw;
  const doc = new DOMParser().parseFromString(`<div>${raw}</div>`, "text/html");
  doc.querySelectorAll("ul").forEach((ul) => {
    const items = Array.from(ul.children).filter((c) => c.tagName === "LI");
    if (!(
      items.length > 0 &&
      items.every((li) =>
        li.querySelector(":scope > input[type=checkbox], :scope > p > input[type=checkbox]"),
      )
    ))
      return;
    ul.setAttribute("data-type", "taskList");
    items.forEach((li) => {
      const input = li.querySelector("input[type=checkbox]");
      li.setAttribute("data-type", "taskItem");
      // @ts-expect-error types lost in the 1.5.0 recovery
      li.setAttribute("data-checked", input.hasAttribute("checked") ? "true" : "false");
      // @ts-expect-error types lost in the 1.5.0 recovery
      input.remove();
      if (!li.querySelector(":scope > p")) li.innerHTML = `<p>${li.innerHTML.trim()}</p>`;
    });
    restoreTaskBlocks(ul);
  });
  const root = doc.body.firstElementChild;
  // @ts-expect-error types lost in the 1.5.0 recovery
  root.querySelectorAll("blockquote").forEach((bq) => {
    const first = bq.querySelector(":scope > p");
    const m = first?.innerHTML.match(
      /^\[!(INFO|WARNING|SUCCESS|ERROR|NOTE|TIP|CAUTION|IMPORTANT)\]\s*(<br>)?\s*/i,
    );
    if (!first || !m) return;
    const map = {
      note: "info",
      tip: "success",
      important: "info",
      caution: "error",
    };
    const t = (m[1] ?? "info").toLowerCase();
    first.innerHTML = first.innerHTML.slice(m[0].length);
    if (!first.innerHTML.trim()) first.remove();
    const div = doc.createElement("div");
    div.setAttribute("data-callout", map[t] ?? t);
    div.innerHTML = bq.innerHTML.trim() || "<p></p>";
    bq.replaceWith(div);
  });
  // @ts-expect-error types lost in the 1.5.0 recovery
  root.querySelectorAll("details").forEach((d) => {
    if (d.querySelector(':scope > div[data-type="detailsContent"]')) return;
    const content = doc.createElement("div");
    content.setAttribute("data-type", "detailsContent");
    Array.from(d.childNodes).forEach((n) => {
      // @ts-expect-error types lost in the 1.5.0 recovery
      if (n.tagName !== "SUMMARY") content.appendChild(n);
    });
    if (!content.innerHTML.trim()) content.innerHTML = "<p></p>";
    d.appendChild(content);
  });
  // @ts-expect-error types lost in the 1.5.0 recovery
  root.querySelectorAll("p").forEach((p) => {
    const m = p.textContent?.trim().match(/^\$\$([\s\S]+)\$\$$/);
    if (!m) return;
    const div = doc.createElement("div");
    div.setAttribute("data-type", "block-math");
    div.setAttribute("data-latex", (m[1] ?? "").trim());
    p.replaceWith(div);
  });
  // @ts-expect-error types lost in the 1.5.0 recovery
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: any[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  texts.forEach((t) => {
    if (!t.data.includes("$") || t.parentElement?.closest("code, pre")) return;
    const parts = t.data.split(/(\$[^$\n]+?\$)/g);
    if (parts.length === 1) return;
    const frag = doc.createDocumentFragment();
    parts.forEach((part) => {
      if (/^\$[^$\n]+\$$/.test(part)) {
        const span = doc.createElement("span");
        span.setAttribute("data-type", "inline-math");
        span.setAttribute("data-latex", part.slice(1, -1));
        frag.appendChild(span);
      } else if (part) frag.appendChild(doc.createTextNode(part));
    });
    t.replaceWith(frag);
  });
  // @ts-expect-error types lost in the 1.5.0 recovery
  return root.innerHTML;
}
export function countWords(text: string) {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}
