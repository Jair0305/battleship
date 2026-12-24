"use client";

import { useEffect, useId, useLayoutEffect, useRef } from "react";
import type { TableChatState } from "../../hooks/useTableChat";
import { messageTime } from "../../lib/chat";
import { GameButton } from "../nightly/primitives";

/** Closer than this to the end counts as reading the last message. */
const NEAR_END = 32;

export function TableChat({ chat }: { chat: TableChatState }) {
  const { messages, markRead } = chat;
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  useEffect(() => markRead(), [markRead]);
  useLayoutEffect(() => {
    if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  return (
    <section aria-labelledby={`${id}-title`} className="table-chat">
      <h2 id={`${id}-title`} className="font-medium">Chat</h2>
      <div
        ref={list}
        role="log"
        tabIndex={0}
        aria-labelledby={`${id}-title`}
        className="table-chat-list"
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
          atEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
        }}
      >
        {messages.length ? messages.map((message) => (
          <div key={`${message.receivedAt} ${message.sender}`}>
            <strong className="font-medium">{message.sender}</strong>{" "}
            <time dateTime={message.receivedAt} className="text-xs text-night-muted">{messageTime(message)}</time>
            <p className="whitespace-pre-wrap leading-6">{message.content}</p>
          </div>
        )) : <p className="text-night-muted">Todavía no hay mensajes.</p>}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          atEnd.current = true;
          void chat.send();
        }}
      >
        <input
          className="nightly-input"
          aria-label="Mensaje"
          aria-describedby={chat.problem ? `${id}-problem` : undefined}
          placeholder="Escribe un mensaje"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={500}
          value={chat.draft}
          onChange={(event) => chat.setDraft(event.target.value)}
        />
        <GameButton type="submit" variant="secondary" pending={chat.sending}>Enviar</GameButton>
      </form>
      {chat.problem && <p id={`${id}-problem`} role="alert" className="text-sm text-[#ffb3b8]">{chat.problem}</p>}
    </section>
  );
}
