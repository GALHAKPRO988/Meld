import { language, t } from "@/lib/i18n";
import { BUILTIN_TEMPLATES, db, uid } from "@/lib/db";
import { htmlToMarkdown, markdownToHtml } from "@/lib/markdown";
import { detachTaskBlocks } from "@/lib/task-blocks";
let loadingBuiltins: any = null;
export function ensureBuiltinTemplates() {
  if (loadingBuiltins) return loadingBuiltins;
  loadingBuiltins = (async () => {
    const builtins = await Promise.all(
      BUILTIN_TEMPLATES.map(async (template) => {
        const path = `/templates/${language}/${template.id}.md`;
        const response = await fetch(path);
        if (!response.ok)
          throw new Error(
            t("Could not load the built-in template: {0} ({1})", path, response.status),
          );
        const markdown = await response.text();
        return {
          ...template,
          markdown,
          html: markdownToHtml(markdown),
          createdAt:
            (await db.templates.get(template.id))?.createdAt || template.createdAt || Date.now(),
        };
      }),
    );
    await db.templates.bulkPut(builtins);
  })().catch((error) => {
    loadingBuiltins = null;
    throw error;
  });
  return loadingBuiltins;
}
export async function saveTemplate(template) {
  const html = detachTaskBlocks(template.html);
  const saved = {
    ...template,
    ...(html !== template.html && { html, markdown: htmlToMarkdown(html) }),
    id: uid(),
    createdAt: Date.now(),
  };
  await db.templates.add(saved);
  return saved;
}
