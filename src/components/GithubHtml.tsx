import { createElement, useMemo, type ReactNode } from "react";

const TAGS = new Set(
  "a b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img input ins kbd li ol p pre s span strong sub summary sup table tbody td tfoot th thead tr ul".split(
    " ",
  ),
);
const DROPPED = new Set(
  "script style svg template iframe object embed form button video".split(" "),
);
const EMPTY = new Set(["br", "hr", "img", "input"]);

function safeUrl(value: string | null, protocols: string[]): string | undefined {
  try {
    const url = new URL(value ?? "", "https://github.com");
    return value && !value.startsWith("#") && protocols.includes(url.protocol)
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

function attributes(element: Element, tag: string): Record<string, unknown> {
  if (tag === "a")
    return {
      href: safeUrl(element.getAttribute("href"), ["https:", "http:", "mailto:"]),
      target: "_blank",
      rel: "noreferrer",
    };
  if (tag === "img")
    return {
      src: safeUrl(element.getAttribute("src"), ["https:"]),
      alt: element.getAttribute("alt") ?? "",
      width: element.getAttribute("width") ?? undefined,
      loading: "lazy",
      referrerPolicy: "no-referrer",
    };
  if (tag === "input")
    return { type: "checkbox", checked: element.hasAttribute("checked"), disabled: true };
  if (tag === "details") return { open: element.hasAttribute("open") };
  return {};
}

function render(node: Node, key: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    const inTable = /^(table|thead|tbody|tfoot|tr)$/.test(node.parentElement?.localName ?? "");
    return inTable && !node.textContent?.trim() ? null : node.textContent;
  }
  if (!(node instanceof Element) || DROPPED.has(node.localName)) return null;
  const tag = TAGS.has(node.localName) ? node.localName : "span";
  if (tag === "input" && node.getAttribute("type") !== "checkbox") return null;
  const props = { key, ...attributes(node, tag) };
  return EMPTY.has(tag)
    ? createElement(tag, props)
    : createElement(tag, props, ...Array.from(node.childNodes, render));
}

/**
 * Text written by other people on GitHub. It never goes in as HTML: only the known tags are
 * rebuilt, with the few attributes above.
 */
export function GithubHtml({ html }: { html: string }) {
  const content = useMemo(
    () => Array.from(new DOMParser().parseFromString(html, "text/html").body.childNodes, render),
    [html],
  );
  return <div className="prose-meld github-body">{content}</div>;
}
