"use client";

import { useCallback, useState } from "react";
import { api, errorText } from "../lib/api";
import { isChatMessage, mergeMessages, unreadCount } from "../lib/chat";
import type { ChatMessage } from "../lib/types";
import { useRealtime } from "./useRealtime";

export type TableChatState = ReturnType<typeof useTableChat>;

/** Lives with the table, so the messages and the draft survive when the chat is closed. */
export function useTableChat(mesaId: number) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [readAt, setReadAt] = useState<string | null>(null);

  const add = (incoming: unknown) => {
    const list: unknown[] = Array.isArray(incoming) ? incoming : [incoming];
    setMessages((known) => mergeMessages(known, list.filter(isChatMessage)));
  };
  const ignore = () => {};

  useRealtime(
    [`/topic/mesas/${mesaId}/chat`],
    (_topic, body) => {
      try {
        add(JSON.parse(body));
      } catch {
        // Not a message.
      }
    },
    // Whatever was said while the connection was down.
    () => void api.recentChat(mesaId).then(add, ignore),
  );

  const send = async () => {
    const content = draft.trim();
    if (!content || sending) return false;
    setSending(true);
    setProblem(null);
    try {
      add(await api.chat(mesaId, content));
      setDraft((current) => (current.trim() === content ? "" : current));
      return true;
    } catch (error) {
      setProblem(errorText(error));
      return false;
    } finally {
      setSending(false);
    }
  };

  const last = messages.at(-1)?.receivedAt ?? null;
  const markRead = useCallback(() => setReadAt(last), [last]);
  return { messages, draft, setDraft, send, sending, problem, unread: unreadCount(messages, readAt), markRead };
}
