import { t } from "@/lib/i18n";
import { GlassSheet } from "@/components/glass/Glass";
import { db, type Template } from "@/lib/db";
import { useLiveQuery } from "dexie-react-hooks";
import { Eye, FilePlusCorner, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
export function TemplatePicker({ onSelect }: { onSelect: (template: Template) => void }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const templates = useLiveQuery(() => db.templates.orderBy("createdAt").toArray(), []);
  const choose = (template) => {
    onSelect(template);
    setOpen(false);
    setPreview(null);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium"
      >
        <span className="relative z-10 inline-flex items-center gap-2">
          <Sparkles className="h-4 w-4" />
          {t("Use template")}
        </span>
      </button>
      <GlassSheet
        open={open}
        onClose={() => {
          setOpen(false);
          setPreview(null);
          setDeleting(null);
        }}
        title={
          deleting ? t("Delete this template?") : preview ? preview.title : t("Template library")
        }
        className="max-h-[88dvh]"
      >
        {deleting ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("This will delete “")}
              {deleting.title}
              {t("”. This action cannot be undone.")}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
              >
                {t("Cancel")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await db.templates.delete(deleting.id);
                    setDeleting(null);
                    setPreview(null);
                    toast.success(t("Template deleted"));
                  } catch (error) {
                    console.error("Could not delete the template:", error);
                    toast.error(t("Could not delete the template"));
                  }
                }}
                className="h-11 flex-1 rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground"
              >
                {t("Delete")}
              </button>
            </div>
          </div>
        ) : preview ? (
          <div className="space-y-4">
            <div className="rounded-3xl bg-muted/60 p-4">
              <div className="mb-2 text-4xl">{preview.icon}</div>
              <p className="mb-3 text-sm text-muted-foreground">{preview.description}</p>
              <div className="meld-editor max-h-[55dvh] overflow-auto rounded-2xl bg-background/50 p-3">
                <div
                  className="ProseMirror"
                  dangerouslySetInnerHTML={{
                    __html: preview.html,
                  }}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
              >
                {t("Back")}
              </button>
              <button
                type="button"
                onClick={() => choose(preview)}
                className="h-11 flex-1 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
              >
                {t("Apply template")}
              </button>
            </div>
          </div>
        ) : (
          <div className="max-h-[72dvh] overflow-y-auto">
            {templates === undefined ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="h-32 animate-pulse rounded-3xl bg-muted" />
                <div className="h-32 animate-pulse rounded-3xl bg-muted" />
              </div>
            ) : templates.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {t("There are no templates yet.")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {templates.map((template) => (
                  <article key={template.id} className="glass rounded-3xl p-4">
                    <div className="relative z-10">
                      <div className="mb-2 text-3xl">{template.icon}</div>
                      <h3 className="font-semibold">{template.title}</h3>
                      <p className="mt-1 min-h-10 text-xs text-muted-foreground">
                        {template.description}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPreview(template)}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-muted text-xs font-medium"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t("Preview")}
                        </button>
                        <button
                          type="button"
                          onClick={() => choose(template)}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-semibold text-primary-foreground"
                        >
                          <FilePlusCorner className="h-3.5 w-3.5" />
                          {t("Apply")}
                        </button>
                        {!template.isBuiltin && (
                          <button
                            type="button"
                            onClick={() => setDeleting(template)}
                            aria-label={t("Delete template {0}", template.title)}
                            title={t("Delete template")}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </GlassSheet>
    </>
  );
}
