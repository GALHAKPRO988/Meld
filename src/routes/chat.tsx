import { t } from "@/lib/i18n";
import { GlassButton } from "@/components/glass/Glass";
import { Composer } from "@/components/home/Composer";
import { MessageList } from "@/components/home/MessageList";
import { useChat } from "@/lib/ai/chat-store";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Sparkles, Settings } from "lucide-react";
function Chat() {
  const messages = useChat((state) => state.messages);
  const reset = useChat((state) => state.reset);
  return (
    <div className="relative flex h-[var(--app-content-height,100dvh)] min-h-0 flex-col overflow-hidden">
      <header className="pt-safe sticky top-0 z-30 px-4 lg:px-8">
        <div className="flex items-center justify-between gap-3 pt-3 lg:pt-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" aria-label={t("Back to home")}>
              <GlassButton size="md">
                <ArrowLeft className="h-5 w-5" />
              </GlassButton>
            </Link>
            <div className="min-w-0">
              <p className="truncate text-sm text-muted-foreground">{t("Personal assistant")}</p>
              <h1 className="truncate text-lg font-semibold">{t("Ask your AI")}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-full bg-muted px-3 py-2 text-xs font-medium"
            >
              {t("New chat")}
            </button>
            <Link to="/ajustes" aria-label={t("Settings")}>
              <GlassButton size="md">
                <Settings className="h-5 w-5" />
              </GlassButton>
            </Link>
          </div>
        </div>
      </header>
      {messages.length ? (
        <MessageList />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <Sparkles className="mb-3 h-8 w-8 text-primary" />
          <h2 className="text-lg font-semibold">{t("How can I help you?")}</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {t("Write a message to start a conversation.")}
          </p>
        </div>
      )}
      <div className="mt-auto shrink-0 px-4 pb-safe pb-5 lg:mx-auto lg:w-full lg:max-w-4xl">
        <Composer />
      </div>
    </div>
  );
}
export const Route = createFileRoute("/chat")({
  head: () => ({ meta: [{ title: "Chat · Meld" }] }),
  component: Chat,
});
