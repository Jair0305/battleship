import type { ChatMessage } from "./types";

const MAX_MESSAGES = 50;

export function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const { sender, content, type, receivedAt } = value as Record<string, unknown>;
  return [sender, content, type, receivedAt].every((field) => typeof field === "string");
}

/** The same message may come live, in the recent ones and as the answer to whoever sent it. */
export function mergeMessages(known: ChatMessage[], incoming: ChatMessage[]) {
  const fresh = incoming.filter((message) => !known.some((item) => sameMessage(item, message)));
  if (!fresh.length) return known;
  return [...known, ...fresh]
    .sort((left, right) => Date.parse(left.receivedAt) - Date.parse(right.receivedAt))
    .slice(-MAX_MESSAGES);
}

function sameMessage(left: ChatMessage, right: ChatMessage) {
  return left.receivedAt === right.receivedAt && left.sender === right.sender && left.content === right.content;
}

/** How many arrived after the last one that was read. */
export function unreadCount(messages: ChatMessage[], readAt: string | null) {
  const read = readAt === null ? -Infinity : Date.parse(readAt);
  return messages.filter((message) => Date.parse(message.receivedAt) > read).length;
}

const time = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "14:05", on the clock of whoever reads it. */
export function messageTime({ receivedAt }: ChatMessage) {
  const date = new Date(receivedAt);
  return Number.isNaN(date.getTime()) ? "" : time.format(date);
}
