"use client";

export type StoredChatRole = "assistant" | "user";

export interface StoredChatMessage {
  id: string;
  role: StoredChatRole;
  text: string;
  timestamp: string;
}

const HISTORY_PREFIX = "schoolfinance_chat_history";
const MAX_MESSAGES = 100;

export const DEFAULT_CHAT_GREETING = "Xin chào! Tôi có thể hỗ trợ bạn gì?";

function getStoredUserIdentity() {
  if (typeof window === "undefined") return "anonymous";

  try {
    const raw = localStorage.getItem("schoolfinance_user");
    if (!raw) return "anonymous";

    const user = JSON.parse(raw) as { id?: number | string; email?: string };
    return String(user.id ?? user.email ?? "anonymous");
  } catch {
    return "anonymous";
  }
}

export function getChatHistoryKey() {
  return `${HISTORY_PREFIX}:${getStoredUserIdentity()}`;
}

export function createGreetingMessage(): StoredChatMessage {
  return {
    id: "chat-greeting",
    role: "assistant",
    text: DEFAULT_CHAT_GREETING,
    timestamp: new Date().toISOString(),
  };
}

export function loadChatHistory(): StoredChatMessage[] {
  if (typeof window === "undefined") return [createGreetingMessage()];

  try {
    const raw = localStorage.getItem(getChatHistoryKey());
    if (!raw) return [createGreetingMessage()];

    const parsed = JSON.parse(raw) as StoredChatMessage[];
    const valid = parsed.filter(
      (message) =>
        message &&
        (message.role === "assistant" || message.role === "user") &&
        typeof message.text === "string" &&
        typeof message.timestamp === "string",
    );
    return valid.length > 0 ? valid : [createGreetingMessage()];
  } catch {
    return [createGreetingMessage()];
  }
}

export function saveChatHistory(messages: StoredChatMessage[]) {
  if (typeof window === "undefined") return;

  const normalized = messages
    .filter((message) => message.text.trim())
    .slice(-MAX_MESSAGES);

  localStorage.setItem(getChatHistoryKey(), JSON.stringify(normalized));
}

export function createChatMessage(role: StoredChatRole, text: string): StoredChatMessage {
  const randomPart = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return {
    id: `chat-${randomPart}`,
    role,
    text,
    timestamp: new Date().toISOString(),
  };
}
