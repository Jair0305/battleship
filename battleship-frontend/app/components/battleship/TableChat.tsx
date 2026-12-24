"use client";

import { useEffect, useId, useLayoutEffect, useRef } from "react";
import type { TableChatState } from "../../hooks/useTableChat";
import { messageTime } from "../../lib/chat";
import { Button, Notice, TextInput } from "../ui";

/** Closer than this to the end counts as reading the last message. */
const NEAR_END = 32;

/** What is said at a table. The title belongs to whoever shows it. */
export function TableChat({ chat }: { chat: TableChatState }) {
  const { messages, markRead } = chat;
  const problemId = useId();
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  useEffect(() => markRead(), [markRead]);
  useLayoutEffect(() => {
    if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  return (
    <div className="grid gap-4">
      <div
        ref={list}
        role="log"
        tabIndex={0}
        aria-label="Chat"
        className="max-h-72 divide-y divide-line overflow-y-auto"
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
          atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
        }}
      >
        {messages.length ? messages.map((message) => (
          <div key={`${message.receivedAt} ${message.sender}`} className="py-3 wrap-anywhere first:pt-0 last:pb-0">
            <p className="text-small text-subtle">
              <span className="font-medium">{message.sender}</span>{" "}
              <time dateTime={message.receivedAt} className="tabular-nums">{messageTime(message)}</time>
            </p>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        )) : <p className="text-subtle">Todavía no hay mensajes.</p>}
      </div>
      <form
        className="flex items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          atEnd.current = true;
          void chat.send();
        }}
      >
        <TextInput
          aria-label="Mensaje"
          aria-describedby={chat.problem ? problemId : undefined}
          placeholder="Escribe un mensaje"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={500}
          value={chat.draft}
          onChange={(event) => chat.setDraft(event.target.value)}
        />
        <Button type="submit" pending={chat.sending}>Enviar</Button>
      </form>
      <div id={problemId}><Notice tone="error" className="text-small">{chat.problem}</Notice></div>
    </div>
  );
}
