import { locale, t } from "@/lib/i18n";
import { db, uid, type ItemRef, type StoredChat, type StoredChatMessage } from "@/lib/db";
import { effectiveAccess, SECTION_LABELS, SECTION_ORDER, useSettings } from "@/lib/settings";
import { discardWithUndo } from "@/lib/trash";
import type { ModelMessage } from "ai";
import { toast } from "sonner";
import { create } from "zustand";
import { createModel, PROVIDERS } from "./providers";
import type { AiAction } from "./tools";
export type ChatPart =
  | {
      type: "text";
      text: string;
    }
  | {
      type: "tool";
      id: string;
      name: string;
      label: string;
      status: "running" | "done" | "error";
    }
  | {
      type: "action";
      actionId: string;
    };
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  parts: ChatPart[];
  /** Items that the user mentioned with "@". */
  mentions?: ItemRef[];
  error?: string;
}
interface ChatState {
  activeChatId: string | null;
  messages: ChatMessage[];
  status: "idle" | "submitted" | "streaming";
  actions: Record<
    string,
    AiAction & {
      undone: boolean;
    }
  >;
  abort: AbortController | null;
  /** `openItem` is what the user has on screen while asking. */
  send: (text: string, mentions?: ItemRef[], openItem?: ItemRef | null) => Promise<void>;
  reload: () => Promise<void>;
  stop: () => void;
  reset: () => void;
  loadChat: (chat: StoredChat) => void;
  deleteChat: (id: string) => Promise<void>;
  undo: (actionId: string) => Promise<void>;
}
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
function storedMessages(
  messages: ChatMessage[],
  actions: Record<
    string,
    AiAction & {
      undone: boolean;
    }
  >,
): StoredChatMessage[] {
  return messages
    .map((message) => ({
      id: message.id,
      role: message.role,
      ...(message.mentions?.length ? { mentions: message.mentions } : {}),
      text: message.parts
        .map((part) => {
          if (part.type === "text") return part.text;
          if (part.type !== "action") return "";
          const action = actions[part.actionId];
          return action
            ? `${action.undone ? `${t("Undone:")} ` : ""}${action.title}${action.detail ? ` · ${action.detail}` : ""}`
            : "";
        })
        .filter(Boolean)
        .join("\n"),
    }))
    .filter((message) => message.text.length > 0);
}
async function saveChatSnapshot(
  id: string,
  messages: ChatMessage[],
  actions: Record<
    string,
    AiAction & {
      undone: boolean;
    }
  >,
): Promise<void> {
  const saved = storedMessages(messages, actions);
  const firstUserMessage = saved.find((message) => message.role === "user");
  if (!firstUserMessage) return;
  const title =
    (await db.chats.get(id))?.title ?? firstUserMessage.text.replace(/\s+/g, " ").slice(0, 80);
  await db.chats.put({
    id,
    title,
    messages: saved,
    updatedAt: Date.now(),
  });
}
function scheduleChatSave(
  id: string,
  messages: ChatMessage[],
  actions: Record<
    string,
    AiAction & {
      undone: boolean;
    }
  >,
): void {
  const oldTimer = saveTimers.get(id);
  if (oldTimer) clearTimeout(oldTimer);
  const timer = setTimeout(() => {
    saveTimers.delete(id);
    saveChatSnapshot(id, messages, actions).catch((error) => {
      console.error("Could not save the chat locally.", error);
      toast.error(t("Could not save the chat on this device."));
    });
  }, 400);
  saveTimers.set(id, timer);
}
function systemPrompt(refs: ItemRef[], openItem: ItemRef | null) {
  const { access, journalEnabled } = useSettings.getState();
  const acc = effectiveAccess(access, journalEnabled);
  const lines = SECTION_ORDER.filter((s) => s !== "diario" || journalEnabled).map((s) =>
    acc[s].enabled
      ? `- ${SECTION_LABELS[s]}: ${acc[s].mode === "write" ? "read and write" : "read only"}`
      : `- ${SECTION_LABELS[s]}: no access`,
  );
  const now = new Date();
  return [
    "You are the assistant of Meld, a personal organization app. Reply in the language the user writes in. Always reply briefly and clearly, using Markdown when it helps.",
    `Current date and time: ${now.toLocaleString(locale, {
      dateStyle: "full",
      timeStyle: "short",
    })} (time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}, ISO ${now.toISOString()}).`,
    "Access to the user's sections:",
    ...lines,
    `The user is on the screen ${window.location.pathname}.`,
    ...(refs.length
      ? [
          "Items the user chose for you. You can read and edit them directly with the tools, even if their section is read only:",
          ...refs.map(
            (ref) =>
              `- ${ref.kind} ${JSON.stringify(ref.title)}, id ${ref.id}${ref.id === openItem?.id ? " (open on screen right now: this is what “this” or “here” means)" : ""}`,
          ),
          "Read an item before you edit it, and change only what the user asks for.",
        ]
      : []),
    "Use only the available tools. If you are asked about a section with no access or read-only access, explain that the user can change it with the wrench button.",
  ].join("\n");
}
function toModelMessages(messages: ChatMessage[]): ModelMessage[] {
  return messages
    .map((m) => ({
      role: m.role,
      content: m.parts
        .filter(
          (
            p,
          ): p is Extract<
            ChatPart,
            {
              type: "text";
            }
          > => p.type === "text",
        )
        .map((p) => p.text)
        .join(""),
    }))
    .filter((m) => m.content.trim().length > 0) as ModelMessage[];
}
function errorMessage(err, provider) {
  const e = err;
  const status = e?.statusCode;
  if (status === 401 || status === 403)
    return provider === "openai"
      ? t(
          "Your ChatGPT session does not have access to this model. Check your account in Settings.",
        )
      : t("The API key is not valid or has no permission for this model. Check it in Settings.");
  if (status === 404)
    return t(
      "The chosen model does not exist for this provider. Pick another one in the AI selector.",
    );
  if (status === 429)
    return t("The provider is rate limiting requests. Wait a moment and try again.");
  if (status === 402) return t("Your provider account does not have enough credit.");
  if (e?.message?.includes("Failed to fetch"))
    return t("Could not connect to the provider. Check your connection.");
  return e?.message || t("Something went wrong while talking to the AI.");
}
export const useChat = create<ChatState>()((set, get) => ({
  activeChatId: null,
  messages: [],
  status: "idle",
  actions: {},
  abort: null,
  reset: () => {
    const { activeChatId, messages, actions } = get();
    if (activeChatId) scheduleChatSave(activeChatId, messages, actions);
    get().abort?.abort();
    set({
      activeChatId: null,
      messages: [],
      status: "idle",
      actions: {},
      abort: null,
    });
  },
  stop: () => {
    get().abort?.abort();
    set({
      status: "idle",
      abort: null,
    });
  },
  reload: async () => {
    const { messages, status } = get();
    if (status !== "idle" || messages.length === 0) return;
    const settings = useSettings.getState();
    if (
      settings.provider !== "ollama" &&
      !(settings.provider === "openai"
        ? window.meldOpenAIAuth
        : settings.apiKeys[settings.provider])
    )
      return;
    let lastUserIndex = -1;
    for (let index = messages.length - 1; index >= 0; index--)
      if (messages[index]?.role === "user") {
        lastUserIndex = index;
        break;
      }
    if (lastUserIndex < 0) return;
    const text = messages[lastUserIndex]?.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("")
      .trim();
    if (!text) return;
    const preservedMessages = messages.slice(0, lastUserIndex);
    const preservedActionIds = new Set(
      preservedMessages.flatMap((message) =>
        message.parts.flatMap((part) => (part.type === "action" ? [part.actionId] : [])),
      ),
    );
    set({
      messages: preservedMessages,
      actions: Object.fromEntries(
        Object.entries(get().actions).filter(([id]) => preservedActionIds.has(id)),
      ),
    });
    await get().send(text, messages[lastUserIndex]?.mentions);
  },
  loadChat: (chat) => {
    const { activeChatId, messages, actions, abort } = get();
    if (activeChatId === chat.id) return;
    if (activeChatId) scheduleChatSave(activeChatId, messages, actions);
    abort?.abort();
    set({
      activeChatId: chat.id,
      messages: chat.messages.map((message) => ({
        id: message.id,
        role: message.role,
        ...(message.mentions ? { mentions: message.mentions } : {}),
        parts: message.text
          ? [
              {
                type: "text",
                text: message.text,
              },
            ]
          : [],
      })),
      status: "idle",
      actions: {},
      abort: null,
    });
  },
  deleteChat: async (id) => {
    if (get().activeChatId === id) {
      get().abort?.abort();
      set({
        activeChatId: null,
        messages: [],
        status: "idle",
        actions: {},
        abort: null,
      });
    }
    // A save that was still waiting would bring the chat back.
    clearTimeout(saveTimers.get(id));
    saveTimers.delete(id);
    await discardWithUndo("chat", id);
  },
  undo: async (actionId) => {
    const a = get().actions[actionId];
    if (!a || a.undone) return;
    await a.undo();
    set((s) => ({
      actions: {
        ...s.actions,
        [actionId]: {
          ...a,
          undone: true,
        },
      },
    }));
    const { activeChatId, messages, actions } = get();
    if (activeChatId) scheduleChatSave(activeChatId, messages, actions);
  },
  send: async (text, mentions = [], openItem = null) => {
    const settings = useSettings.getState();
    const provider = settings.provider;
    const apiKey = settings.apiKeys[provider] ?? "";
    if (provider === "openai" && !window.meldOpenAIAuth) return;
    if (provider !== "ollama" && provider !== "openai" && !apiKey) return;
    const userMsg: ChatMessage = {
      id: uid(),
      role: "user",
      parts: [
        {
          type: "text",
          text,
        },
      ],
      ...(mentions.length ? { mentions } : {}),
    };
    const assistantId = uid();
    const chatId = get().activeChatId ?? uid();
    const history = [...get().messages, userMsg];
    const controller = new AbortController();
    set({
      activeChatId: chatId,
      messages: [
        ...history,
        {
          id: assistantId,
          role: "assistant",
          parts: [],
        },
      ],
      status: "submitted",
      abort: controller,
    });
    scheduleChatSave(chatId, get().messages, get().actions);
    const patch = (fn) => {
      let updated = false;
      set((s) => {
        if (s.activeChatId !== chatId) return s;
        updated = true;
        return {
          messages: s.messages.map((m) => (m.id === assistantId ? fn(m) : m)),
        };
      });
      if (updated) scheduleChatSave(chatId, get().messages, get().actions);
    };
    const report = (a) => {
      if (get().activeChatId !== chatId) return;
      const id = uid();
      set((s) => ({
        actions: {
          ...s.actions,
          [id]: {
            ...a,
            id,
            undone: false,
          },
        },
      }));
      patch((m) => ({
        ...m,
        parts: [
          ...m.parts,
          {
            type: "action",
            actionId: id,
          },
        ],
      }));
    };
    try {
      const authToken =
        provider === "openai" ? ((await window.meldOpenAIAuth?.getAccessToken()) ?? "") : apiKey;
      if (provider !== "ollama" && !authToken)
        throw new Error(t("Sign in with ChatGPT in Settings to continue."));
      const [{ streamText, isStepCount }, { buildTools, TOOL_LABELS }, { buildItemTools }, model] =
        await Promise.all([
          import("ai"),
          import("./tools"),
          import("./item-tools"),
          createModel(
            provider,
            settings.models[provider] ?? PROVIDERS[provider].models[0]?.id ?? "",
            authToken,
            settings.ollamaUrl,
          ),
        ]);
      const access = effectiveAccess(settings.access, settings.journalEnabled);
      const refs = [
        ...new Map(
          [...(openItem ? [openItem] : []), ...history.flatMap((message) => message.mentions ?? [])]
            .reverse()
            .map((ref) => [ref.id, ref]),
        ).values(),
      ];
      const tools = { ...buildTools(access, report), ...buildItemTools(access, refs, report) };
      const result = streamText({
        // @ts-expect-error types lost in the 1.5.0 recovery
        model,
        instructions: systemPrompt(refs, openItem),
        messages: toModelMessages(history),
        tools,
        stopWhen: isStepCount(20),
        maxRetries: provider === "openai" ? 0 : 1,
        abortSignal: controller.signal,
        ...(provider === "openai"
          ? {
              providerOptions: {
                openai: {
                  store: false,
                },
              },
            }
          : {}),
      });
      for await (const part of result.fullStream)
        if (part.type === "text-delta") {
          if (get().activeChatId === chatId)
            set({
              status: "streaming",
            });
          patch((m) => {
            const parts = [...m.parts];
            const last = parts[parts.length - 1];
            if (last?.type === "text")
              parts[parts.length - 1] = {
                ...last,
                text: last.text + part.text,
              };
            else
              parts.push({
                type: "text",
                text: part.text,
              });
            return {
              ...m,
              parts,
            };
          });
        } else if (part.type === "tool-call") {
          if (get().activeChatId === chatId)
            set({
              status: "streaming",
            });
          patch((m) => ({
            ...m,
            parts: [
              ...m.parts,
              {
                type: "tool",
                id: part.toolCallId,
                name: part.toolName,
                label: TOOL_LABELS[part.toolName] ?? part.toolName,
                status: "running",
              },
            ],
          }));
        } else if (part.type === "tool-result" || part.type === "tool-error") {
          const status = part.type === "tool-result" ? "done" : "error";
          patch((m) => ({
            ...m,
            parts: m.parts.map((p) =>
              p.type === "tool" && p.id === part.toolCallId
                ? {
                    ...p,
                    status,
                  }
                : p,
            ),
          }));
        } else if (part.type === "error") throw part.error;
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error(err);
        patch((m) => ({
          ...m,
          error: errorMessage(err, provider),
        }));
      }
    } finally {
      if (get().activeChatId === chatId)
        await saveChatSnapshot(chatId, get().messages, get().actions).catch((error) => {
          console.error("Could not save the chat locally.", error);
          toast.error(t("Could not save the chat on this device."));
        });
      if (get().abort === controller)
        set({
          status: "idle",
          abort: null,
        });
    }
  },
}));
