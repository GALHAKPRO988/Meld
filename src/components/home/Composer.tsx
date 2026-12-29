import { t } from "@/lib/i18n";
import { spring } from "@/components/glass/Glass";
import { AccessSelector } from "@/components/home/AccessSelector";
import { AiSelector } from "@/components/home/AiSelector";
import { useChat } from "@/lib/ai/chat-store";
import { PROVIDERS } from "@/lib/ai/providers";
import { SECTION_ICONS } from "@/components/AccessList";
import type { ItemRef } from "@/lib/db";
import { KIND_SECTION } from "@/lib/kinds";
import { findItems, mentionQuery } from "@/lib/mentions";
import { SECTION_LABELS, useSettings } from "@/lib/settings";
import { useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowUp, KeyRound, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export function Composer({
  onSend,
  autoFocus = false,
}: {
  onSend?: () => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const [needsKey, setNeedsKey] = useState(false);
  const ref = useRef<any>(null);
  const send = useChat((s) => s.send);
  const stop = useChat((s) => s.stop);
  const status = useChat((s) => s.status);
  const provider = useSettings((s) => s.provider);
  const apiKey = useSettings((s) => s.apiKeys[s.provider]);
  const [openAIConnected, setOpenAIConnected] = useState(false);
  const hasKey = provider === "ollama" || (provider === "openai" ? openAIConnected : !!apiKey);
  const busy = status !== "idle";
  const [mentions, setMentions] = useState<ItemRef[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState(0);
  const found = useLiveQuery(
    () => (query === null ? Promise.resolve([]) : findItems(query)),
    [query],
    [],
  );
  const [ignoredItem, setIgnoredItem] = useState<string | null>(null);
  const screenItem = useUi((s) => s.openItem);
  const canSeeItem = useSettings((s) =>
    screenItem ? s.access[KIND_SECTION[screenItem.kind]].enabled : false,
  );
  const openItem = canSeeItem && screenItem?.id !== ignoredItem ? screenItem : null;
  /** Shows the "@" list while a mention is being written. */
  const readMention = (el: HTMLTextAreaElement) => {
    setQuery(mentionQuery(el.value.slice(0, el.selectionStart)));
    setHighlighted(0);
  };
  const mention = (item: ItemRef) => {
    const el = ref.current;
    if (!el || query === null) return;
    const start = el.selectionStart - query.length;
    const text = `${value.slice(0, start)}${item.title} ${value.slice(el.selectionStart)}`;
    setValue(text);
    setMentions((current) => [...current.filter((entry) => entry.id !== item.id), item]);
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + item.title.length + 1, start + item.title.length + 1);
    });
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);
  useEffect(() => {
    if (hasKey) setNeedsKey(false);
  }, [hasKey]);
  useEffect(() => {
    let active = true;
    if (provider !== "openai" || !window.meldOpenAIAuth) {
      setOpenAIConnected(false);
      return;
    }
    window.meldOpenAIAuth
      .getStatus()
      .then((auth) => {
        if (active) setOpenAIConnected(auth.connected);
      })
      .catch(() => {
        if (active) setOpenAIConnected(false);
      });
    return () => {
      active = false;
    };
  }, [provider]);
  useEffect(() => {
    // Never takes the cursor away from someone who is writing somewhere else.
    if (status === "idle" && document.activeElement === document.body)
      ref.current?.focus({
        preventScroll: true,
      });
  }, [status]);
  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const submit = () => {
    const text = value.trim();
    if (!text || busy) return;
    if (!hasKey) {
      setNeedsKey(true);
      return;
    }
    setValue("");
    setQuery(null);
    void send(
      text,
      mentions.filter((item) => text.includes(`@${item.title}`)),
      openItem,
    );
    setMentions([]);
    onSend?.();
  };
  return (
    <div className="relative">
      <AnimatePresence>
        {needsKey && (
          <motion.div
            initial={{
              opacity: 0,
              y: 12,
              scale: 0.9,
              filter: "blur(6px)",
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              filter: "blur(0px)",
            }}
            exit={{
              opacity: 0,
              y: 8,
              scale: 0.95,
            }}
            transition={spring}
            className="glass glass-strong glass-refract absolute bottom-full left-0 right-0 mb-3 flex items-center gap-3 rounded-3xl p-3"
          >
            <span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coral/20 text-coral">
              <KeyRound className="h-4 w-4" />
            </span>
            <div className="relative z-10 min-w-0 flex-1">
              <div className="text-sm font-semibold">{t("Connect your AI")}</div>
              <div className="text-xs text-muted-foreground">
                {provider === "openai"
                  ? t("Sign in with ChatGPT in Settings to use your plan.")
                  : t(
                      "Add your {0} key. It is stored only on this device.",
                      PROVIDERS[provider].label,
                    )}
              </div>
            </div>
            <Link
              to="/ajustes"
              className="relative z-10 shrink-0 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
            >
              {t("Set up")}
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
      {query !== null && found.length > 0 && (
        <ul
          role="listbox"
          aria-label={t("Mention something of yours")}
          className="glass glass-solid no-scrollbar absolute bottom-full left-0 right-0 z-20 mb-2 max-h-72 overflow-y-auto rounded-3xl p-1.5"
        >
          {found.map((item, index) => {
            const Icon = SECTION_ICONS[KIND_SECTION[item.kind]];
            return (
              <li key={item.id} role="option" aria-selected={index === highlighted}>
                <button
                  type="button"
                  // The text box must keep the focus, or the list would close before the click.
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => mention(item)}
                  className={cn(
                    "relative z-10 flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm hover:bg-muted",
                    index === highlighted && "bg-muted",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {SECTION_LABELS[KIND_SECTION[item.kind]]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {openItem && (
        <div className="mb-2 flex px-2">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted py-1 pl-3 pr-1 text-xs text-muted-foreground">
            <span className="truncate">
              {t("The AI can edit: {0}", openItem.title || t("Untitled"))}
            </span>
            <button
              type="button"
              onClick={() => setIgnoredItem(openItem.id)}
              aria-label={t("Do not share what is on screen")}
              title={t("Do not share what is on screen")}
              className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-accent"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        </div>
      )}
      <div className="glass glass-tint glass-refract flex min-h-16 items-end rounded-[32px]">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            readMention(e.target);
          }}
          onBlur={() => setQuery(null)}
          onKeyDown={(e) => {
            if (query !== null && found.length) {
              const step = { ArrowDown: 1, ArrowUp: found.length - 1 }[e.key];
              if (step) {
                e.preventDefault();
                setHighlighted((highlighted + step) % found.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                mention(found[highlighted] ?? found[0]!);
                return;
              }
            }
            if (e.key === "Escape" && query !== null) {
              e.stopPropagation();
              setQuery(null);
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={t("Ask the AI...")}
          aria-label={t("Ask the AI")}
          enterKeyHint="send"
          className="no-scrollbar relative z-10 max-h-40 flex-1 resize-none self-center bg-transparent py-[21px] pl-[14px] pr-2 text-[15px] leading-[22px] text-foreground outline-none placeholder:text-foreground/85"
        />
        <AnimatePresence>
          {(value.trim() || busy) && (
            <motion.button
              initial={{
                scale: 0,
                opacity: 0,
              }}
              animate={{
                scale: 1,
                opacity: 1,
              }}
              exit={{
                scale: 0,
                opacity: 0,
              }}
              whileTap={{
                scale: 0.9,
              }}
              transition={spring}
              onClick={busy ? stop : submit}
              aria-label={busy ? t("Stop") : t("Send")}
              className="relative z-10 m-[10px] grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
            >
              {busy ? (
                <Square className="h-4 w-4" fill="currentColor" />
              ) : (
                <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center justify-center gap-2 px-2 pt-2">
        <AiSelector placement="top" />
        <AccessSelector placement="top" />
      </div>
    </div>
  );
}
