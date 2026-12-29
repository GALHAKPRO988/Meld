import { Composer } from "@/components/home/Composer";
import { MessageList } from "@/components/home/MessageList";
import { useChat } from "@/lib/ai/chat-store";
import { t } from "@/lib/i18n";
import { useUi } from "@/lib/ui";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { History, Sparkles, SquarePen, X } from "lucide-react";

const button =
  "grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

/** The AI chat on the right of any screen. It is the same conversation as the full screen chat. */
export default function ChatSidebar() {
  const messages = useChat((state) => state.messages);
  const reset = useChat((state) => state.reset);
  const close = () => useUi.getState().setChatOpen(false);
  return (
    <motion.aside
      aria-label={t("AI chat")}
      initial={{ x: 60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 60, opacity: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      onKeyDown={(event) => event.key === "Escape" && close()}
      className="chat-sidebar glass glass-solid fixed bottom-3 right-3 z-[60] flex w-[min(376px,calc(100vw-24px))] flex-col rounded-[30px]"
    >
      <header className="relative z-10 flex items-center gap-1 p-3 pb-0">
        <h2 className="min-w-0 flex-1 truncate pl-2 text-[15px] font-semibold">{t("AI chat")}</h2>
        <button
          type="button"
          className={button}
          onClick={reset}
          aria-label={t("New chat")}
          title={t("New chat")}
        >
          <SquarePen className="h-4 w-4" />
        </button>
        <Link
          to="/chats"
          className={button}
          aria-label={t("Previous Chats")}
          title={t("Previous Chats")}
        >
          <History className="h-4 w-4" />
        </Link>
        <button
          type="button"
          className={button}
          onClick={close}
          aria-label={t("Close")}
          title={t("Close")}
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {messages.length ? (
          <MessageList />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <Sparkles className="mb-3 h-7 w-7 text-primary" />
            <p className="text-sm text-muted-foreground">
              {t("Ask about what you have on screen, or type @ to choose a page, a schedule…")}
            </p>
          </div>
        )}
        <div className="px-3 pb-3">
          <Composer autoFocus />
        </div>
      </div>
    </motion.aside>
  );
}
