import { t } from "@/lib/i18n";
import { GlassDropdown, GlassPill } from "@/components/glass/Glass";
import { ProviderLogo } from "@/components/icons";
import { PROVIDERS, PROVIDER_ORDER } from "@/lib/ai/providers";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export function AiSelector({ placement }: { placement: "top" | "bottom" }) {
  const anchorRef = useRef<any>(null);
  const [open, setOpen] = useState(false);
  const provider = useSettings((s) => s.provider);
  const models = useSettings((s) => s.models);
  const openAIModels = useSettings((s) => s.openAIModels);
  const apiKeys = useSettings((s) => s.apiKeys);
  const [openAIConnected, setOpenAIConnected] = useState(false);
  const setProvider = useSettings((s) => s.setProvider);
  const setModel = useSettings((s) => s.setModel);
  const [viewing, setViewing] = useState(provider);
  useEffect(() => {
    let active = true;
    const auth = window.meldOpenAIAuth;
    if (!auth) {
      setOpenAIConnected(false);
      return;
    }
    auth
      .getStatus()
      .then((status) => {
        if (active) setOpenAIConnected(status.connected);
      })
      .catch(() => {
        if (active) setOpenAIConnected(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const info = PROVIDERS[viewing];
  const modelChoices = viewing === "openai" && openAIModels.length ? openAIModels : info.models;
  const selectedModel = models[viewing];
  const customModel = !modelChoices.some((m) => m.id === selectedModel) ? selectedModel : null;
  return (
    <div ref={anchorRef} className="relative">
      <GlassPill
        aria-label={t("Choose AI")}
        aria-expanded={open}
        active={open}
        onClick={() => {
          setViewing(provider);
          setOpen((o) => !o);
        }}
        className="overflow-hidden pl-1.5"
      >
        <span className="relative grid h-7 w-8 place-items-center">
          {provider === "anthropic" && (
            <span className="absolute inset-[-6px] rounded-full bg-coral/25 blur-md" aria-hidden />
          )}
          <motion.span
            key={provider}
            initial={{
              scale: 0.4,
              rotate: -40,
              opacity: 0,
            }}
            animate={{
              scale: 1,
              rotate: 0,
              opacity: 1,
            }}
            className="relative"
          >
            <ProviderLogo provider={provider} size={26} />
          </motion.span>
        </span>
        <motion.span
          animate={{
            rotate: open ? 180 : 0,
          }}
        >
          <ChevronDown className="h-5 w-5" strokeWidth={1.8} />
        </motion.span>
      </GlassPill>
      <GlassDropdown
        open={open}
        onClose={() => setOpen(false)}
        placement={placement}
        align="center"
        anchorRef={anchorRef}
      >
        <div className="grid grid-cols-2 gap-1 px-1 pb-2 pt-1">
          {PROVIDER_ORDER.map((providerId) => (
            <button
              key={providerId}
              type="button"
              onClick={() => setViewing(providerId)}
              className={cn(
                "flex min-w-0 items-center gap-2 rounded-xl px-2 py-2 text-left text-xs font-medium",
                viewing === providerId
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <ProviderLogo provider={providerId} size={16} />
              <span className="truncate">
                {providerId === "openai"
                  ? "OpenAI"
                  : providerId === "ollama"
                    ? "Ollama"
                    : PROVIDERS[providerId].label}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-col">
          {[
            ...modelChoices,
            ...(customModel
              ? [
                  {
                    id: customModel,
                    label: customModel,
                  },
                ]
              : []),
          ].map((m, i) => {
            const selected = provider === viewing && models[viewing] === m.id;
            return (
              <motion.button
                key={m.id}
                initial={{
                  opacity: 0,
                  y: 6,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                transition={{
                  delay: i * 0.03,
                }}
                whileTap={{
                  scale: 0.97,
                }}
                onClick={() => {
                  setProvider(viewing);
                  setModel(viewing, m.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors",
                  selected ? "bg-accent" : "hover:bg-muted",
                )}
              >
                <ProviderLogo provider={viewing} size={20} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.label}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{m.id}</span>
                </span>
                {selected && <Check className="h-4 w-4 shrink-0 text-coral" />}
              </motion.button>
            );
          })}
        </div>
        {!(viewing === "openai" ? openAIConnected : apiKeys[viewing]) && (
          <p className="px-3 pb-2 pt-1 text-xs text-muted-foreground">
            {viewing === "openai"
              ? t("Connect your ChatGPT account in Settings.")
              : t("No {0} key. Add it in Settings.", info.label)}
          </p>
        )}
      </GlassDropdown>
    </div>
  );
}
