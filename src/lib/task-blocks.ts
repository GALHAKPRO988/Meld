/**
 * Tasks inside pages. A page stores `<div data-meld-task="ID" data-checked="false">Title</div>`: the id is
 * what counts, and the title and the state are a copy for the places that only read the text of the page.
 * In Markdown they are `- [ ] [Title](/tareas#ID)`.
 */
const LINK = "/tareas#";

export function taskBlockToMarkdown(el: Element): string {
  const title = (el.textContent ?? "").replace(/[[\]\\]/g, "\\$&");
  const done = el.getAttribute("data-checked") === "true";
  return `\n\n- [${done ? "x" : " "}] [${title}](${LINK}${el.getAttribute("data-meld-task")})\n\n`;
}

/** Turns the task links of a parsed checklist back into blocks. The other items stay in lists around them. */
export function restoreTaskBlocks(list: Element) {
  const linkOf = (li: Element) => {
    const link = li.querySelector(`:scope > p > a[href^="${LINK}"]`);
    return link && li.textContent?.trim() === link.textContent?.trim() ? link : null;
  };
  const items = Array.from(list.children);
  if (!items.some(linkOf)) return;
  let rest: Element | null = null;
  for (const li of items) {
    const link = linkOf(li);
    if (!link) {
      if (!rest) {
        rest = list.cloneNode(false) as Element;
        list.before(rest);
      }
      rest.append(li);
      continue;
    }
    rest = null;
    const block = list.ownerDocument.createElement("div");
    block.setAttribute("data-meld-task", link.getAttribute("href")!.slice(LINK.length));
    block.setAttribute("data-checked", li.getAttribute("data-checked") ?? "false");
    block.textContent = link.textContent;
    list.before(block);
  }
  list.remove();
}

/** For templates: every page made from one would show the same task, so they become plain checklists. */
export function detachTaskBlocks(html: string): string {
  if (!html.includes("data-meld-task")) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.querySelectorAll("div[data-meld-task]").forEach((block) => {
    const list = doc.createElement("ul");
    list.setAttribute("data-type", "taskList");
    list.innerHTML = '<li data-type="taskItem" data-checked="false"><p></p></li>';
    list.querySelector("p")!.textContent = block.textContent;
    block.replaceWith(list);
  });
  return doc.body.innerHTML;
}
