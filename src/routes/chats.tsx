import { locale, t } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { useChat } from "@/lib/ai/chat-store";
import { db, type StoredChat } from "@/lib/db";
import { cn } from "@/lib/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import { Clock3, MessageCircle, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
function relativeDate(timestamp) {
  const age = Math.max(0, Date.now() - timestamp);
  if (age < 6e4) return t("Now");
  if (age < 36e5) return t("{0} min ago", Math.floor(age / 6e4));
  if (age < 864e5) return t("{0} h ago", Math.floor(age / 36e5));
  return new Date(timestamp).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });
}
function ChatsPage() {
  const chats = useLiveQuery(() => db.chats.orderBy("updatedAt").reverse().toArray(), []);
  const [query, setQuery] = useState("");
  const activeChatId = useChat((state) => state.activeChatId);
  const loadChat = useChat((state) => state.loadChat);
  const navigate = useNavigate();
  const filteredChats = useMemo(() => {
    const text = query.trim().toLocaleLowerCase(locale);
    if (!text) return chats ?? [];
    return (chats ?? []).filter((chat) => {
      const firstMessage = chat.messages.find((message) => message.role === "user")?.text ?? "";
      return (
        chat.title.toLocaleLowerCase(locale).includes(text) ||
        firstMessage.toLocaleLowerCase(locale).includes(text)
      );
    });
  }, [chats, query]);
  const deleteChat = useChat((state) => state.deleteChat);
  const openChat = (chat) => {
    loadChat(chat);
    navigate({
      to: "/chat",
    });
  };
  return (
    <div className="min-h-dvh pb-safe pb-10">
      <PageHeader
        title={t("Previous Chats")}
        subtitle={chats ? `${chats.length} ${chats.length === 1 ? "chat" : "chats"}` : " "}
      />
      <div className="flex flex-col gap-3 px-4">
        <label className="glass flex items-center gap-2 rounded-2xl px-3">
          <Search className="relative z-10 h-4 w-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search chats…")}
            aria-label={t("Search chats")}
            className="relative z-10 h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
          />
        </label>
        {chats === undefined ? (
          <div className="flex flex-col gap-2" aria-label={t("Loading chats")}>
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-[76px] animate-pulse rounded-3xl bg-muted/40" />
            ))}
          </div>
        ) : filteredChats.length ? (
          <motion.ul layout className="flex flex-col gap-2">
            <AnimatePresence>
              {filteredChats.map((chat, index) => {
                const firstMessage =
                  chat.messages.find((message) => message.role === "user")?.text ?? "";
                return (
                  <motion.li
                    key={chat.id}
                    layout
                    className="relative"
                    initial={{
                      opacity: 0,
                      y: 10,
                    }}
                    animate={{
                      opacity: 1,
                      y: 0,
                    }}
                    exit={{
                      opacity: 0,
                      scale: 0.96,
                    }}
                    transition={{
                      delay: Math.min(index, 10) * 0.025,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => openChat(chat)}
                      className={cn(
                        "glass flex w-full items-center gap-3 rounded-3xl p-4 pr-14 text-left transition-colors hover:bg-muted/70",
                        activeChatId === chat.id && "ring-1 ring-primary/40",
                      )}
                    >
                      <span className="relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                        <MessageCircle className="h-5 w-5" />
                      </span>
                      <span className="relative z-10 min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {chat.title || t("Untitled chat")}
                        </span>
                        <span className="mt-1 block truncate text-xs text-muted-foreground">
                          {firstMessage || t("Conversation")}
                        </span>
                      </span>
                      <span className="relative z-10 flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock3 className="h-3 w-3" />
                        {relativeDate(chat.updatedAt)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteChat(chat.id)}
                      aria-label={t("Delete {0}", chat.title || t("Untitled chat"))}
                      title={t("Delete")}
                      className="absolute right-3 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>
        ) : (
          <motion.div
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            className="py-16 text-center"
          >
            <MessageCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm text-muted-foreground">
              {query ? t("No chat matches your search.") : t("You have no saved chats yet.")}
            </p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
export const Route = createFileRoute("/chats")({
  head: () => ({ meta: [{ title: t("Previous Chats · Meld") }] }),
  component: ChatsPage,
});
