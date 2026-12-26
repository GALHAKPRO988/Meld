import { t } from "@/lib/i18n";
import { spring } from "@/components/glass/Glass";
import { AccessSelector } from "@/components/home/AccessSelector";
import { AiSelector } from "@/components/home/AiSelector";
import { useChat } from "@/lib/ai/chat-store";
import { PROVIDERS } from "@/lib/ai/providers";
import { useSettings } from "@/lib/settings";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, KeyRound, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export function Composer({ onSend }: any) {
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
    if (status === "idle" && ref.current && document.activeElement?.tagName !== "INPUT")
      ref.current.focus({
        preventScroll: true,
      });
  }, [status]);
  const submit = () => {
    const text = value.trim();
    if (!text || busy) return;
    if (!hasKey) {
      setNeedsKey(true);
      return;
    }
    setValue("");
    send(text);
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
      <div className="glass glass-tint glass-refract flex min-h-16 items-end rounded-[32px]">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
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
