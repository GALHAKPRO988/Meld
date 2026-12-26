import { t } from "@/lib/i18n";
import { isDesktop } from "@/lib/desktop";
export type ProviderId = "anthropic" | "openai" | "google" | "openrouter" | "ollama";
export interface ModelOption {
  id: string;
  label: string;
}
export interface ProviderInfo {
  id: ProviderId;
  label: string;
  keyHint: string;
  keyUrl: string;
  models: ModelOption[];
}
export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    keyHint: "sk-ant-…",
    keyUrl: "https://console.anthropic.com/settings/keys",
    models: [
      {
        id: "claude-sonnet-4-5",
        label: "Claude Sonnet 4.5",
      },
      {
        id: "claude-opus-4-1",
        label: "Claude Opus 4.1",
      },
      {
        id: "claude-haiku-4-5",
        label: "Claude Haiku 4.5",
      },
    ],
  },
  openai: {
    id: "openai",
    label: "OpenAI · ChatGPT",
    keyHint: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
    models: [
      {
        id: "gpt-5",
        label: "GPT-5",
      },
      {
        id: "gpt-5-mini",
        label: "GPT-5 mini",
      },
      {
        id: "gpt-4.1",
        label: "GPT-4.1",
      },
    ],
  },
  google: {
    id: "google",
    label: "Google",
    keyHint: "AIza…",
    keyUrl: "https://aistudio.google.com/app/apikey",
    models: [
      {
        id: "gemini-2.5-pro",
        label: "Gemini 2.5 Pro",
      },
      {
        id: "gemini-2.5-flash",
        label: "Gemini 2.5 Flash",
      },
    ],
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    keyHint: "sk-or-…",
    keyUrl: "https://openrouter.ai/keys",
    models: [
      {
        id: "anthropic/claude-sonnet-4.5",
        label: "Claude Sonnet 4.5",
      },
      {
        id: "openai/gpt-5",
        label: "GPT-5",
      },
      {
        id: "google/gemini-2.5-pro",
        label: "Gemini 2.5 Pro",
      },
      {
        id: "meta-llama/llama-4-maverick",
        label: "Llama 4 Maverick",
      },
    ],
  },
  ollama: {
    id: "ollama",
    label: "Ollama (Local)",
    keyHint: t("Optional (empty by default)"),
    keyUrl: "https://ollama.com",
    models: [
      {
        id: "llama3.2",
        label: "Llama 3.2",
      },
      {
        id: "deepseek-r1",
        label: "DeepSeek R1",
      },
      {
        id: "mistral",
        label: "Mistral",
      },
      {
        id: "qwen2.5",
        label: "Qwen 2.5",
      },
      {
        id: "phi3",
        label: "Phi-3",
      },
    ],
  },
};
export const PROVIDER_ORDER: ProviderId[] = [
  "anthropic",
  "openai",
  "google",
  "openrouter",
  "ollama",
];
export function modelLabel(provider: ProviderId, modelId: string) {
  return PROVIDERS[provider].models.find((m) => m.id === modelId)?.label ?? modelId;
}

/** Ollama only accepts known browser origins, so the desktop app sends the request from Rust. */
const ollamaFetch: typeof fetch = async (input, init) => {
  const { fetch } = await import("@tauri-apps/plugin-http");
  const headers = new Headers(init?.headers);
  headers.set("Origin", "");
  return fetch(input as string, { ...init, headers });
};

/** Lazily builds an AI SDK model that calls the provider straight from the browser. */
export async function createModel(
  provider,
  modelId,
  apiKey,
  ollamaUrl = "http://localhost:11434/v1",
) {
  switch (provider) {
    case "anthropic": {
      const { createAnthropic } = await import("@ai-sdk/anthropic");
      return createAnthropic({
        apiKey,
        headers: {
          "anthropic-dangerous-direct-browser-access": "true",
        },
      })(modelId);
    }
    case "openai": {
      const { createOpenAI } = await import("@ai-sdk/openai");
      return createOpenAI({
        apiKey,
      }).responses(modelId);
    }
    case "google": {
      const { createGoogleGenerativeAI } = await import("@ai-sdk/google");
      return createGoogleGenerativeAI({
        apiKey,
      })(modelId);
    }
    case "openrouter": {
      const { createOpenRouter } = await import("@openrouter/ai-sdk-provider");
      return createOpenRouter({
        apiKey,
        headers: {
          "X-Title": "Meld",
        },
      })(modelId);
    }
    case "ollama": {
      const { createOpenAI } = await import("@ai-sdk/openai");
      return createOpenAI({
        baseURL: ollamaUrl || "http://localhost:11434/v1",
        apiKey: apiKey || "ollama",
        ...(isDesktop ? { fetch: ollamaFetch } : {}),
      })(modelId);
    }
  }
}
