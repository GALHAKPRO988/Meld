import { describe, expect, it } from "vitest";
import { htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import { detachTaskBlocks } from "@/lib/task-blocks";

const block = (id: string, title: string, done = false) =>
  `<div data-meld-task="${id}" data-checked="${done}">${title}</div>`;

describe("tasks inside pages", () => {
  it("keep their task when the page goes through Markdown", () => {
    const html = `<p>Before</p>${block("a1", "Buy [fresh] bread")}${block("b2", "Call Ana", true)}<p>After</p>`;
    const markdown = htmlToMarkdown(html);
    expect(markdown).toContain("- [x] [Call Ana](/tareas#b2)");
    const back = markdownToHtml(markdown);
    expect(back).toContain(block("a1", "Buy [fresh] bread"));
    expect(back).toContain(block("b2", "Call Ana", true));
    expect(back).not.toContain("<ul");
  });

  it("do not mix with the normal items of a checklist", () => {
    const html = markdownToHtml("- [ ] One\n- [ ] [Two](/tareas#b2)\n- [x] Three\n");
    expect(html.match(/<ul/g)).toHaveLength(2);
    expect(html.indexOf("One")).toBeLessThan(html.indexOf("b2"));
    expect(html.indexOf("b2")).toBeLessThan(html.indexOf("Three"));
  });

  it("become a plain checklist in templates", () => {
    const html = detachTaskBlocks(block("a1", "Pack", true));
    expect(html).not.toContain("data-meld-task");
    expect(html).toContain('data-type="taskItem" data-checked="false"><p>Pack</p>');
  });
});
