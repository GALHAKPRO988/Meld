import { GlassSheet } from "@/components/glass/Glass";
import { t } from "@/lib/i18n";
import { useUi } from "@/lib/ui";
import { useEffect, useState } from "react";

/** Questions of `ask()`, in place of the dialogs of the browser. */
export function AskSheet() {
  const question = useUi((state) => state.question);
  const answer = useUi((state) => state.answer);
  // The text stays while the sheet closes.
  const [shown, setShown] = useState(question);
  const [value, setValue] = useState("");
  useEffect(() => {
    if (!question) return;
    setShown(question);
    setValue("");
  }, [question]);
  return (
    <GlassSheet
      open={!!question}
      onClose={() => answer(null)}
      title={shown?.title ?? ""}
      className="lg:max-w-[430px]"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          answer(value.trim());
        }}
      >
        {shown?.text && <p className="mb-4 text-sm text-muted-foreground">{shown.text}</p>}
        {shown?.placeholder && (
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={shown.placeholder}
            aria-label={shown.title}
            className="mb-4 h-11 w-full rounded-2xl bg-muted px-3.5 text-[15px] outline-none placeholder:text-muted-foreground"
          />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => answer(null)}
            className="h-11 flex-1 rounded-2xl bg-muted text-sm font-medium"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            autoFocus={!shown?.placeholder}
            className={`h-11 flex-1 rounded-2xl text-sm font-semibold ${
              shown?.danger
                ? "bg-destructive text-destructive-foreground"
                : "bg-primary text-primary-foreground"
            }`}
          >
            {shown?.action}
          </button>
        </div>
      </form>
    </GlassSheet>
  );
}
