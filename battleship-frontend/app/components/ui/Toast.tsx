"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FocusEvent } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { CloseIcon } from "./icons";

const LIFETIME = 5000;

interface Message {
  id: number;
  text: string;
}

let current: Message | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function publish(message: Message | null) {
  current = message;
  listeners.forEach(listener => listener());
}

/**
 * Confirma algo que ya pasó y no pide nada: "Enlace copiado". Un error que hay que atender va en `Notice`,
 * que no se va solo. Dentro de un diálogo también va `Notice`: lo de afuera queda inactivo.
 */
export function toast(text: string) {
  publish({ id: ++lastId, text });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

/** Un tablero con su propio scroll lleva `data-board` en la caja que hace scroll, y solo cuenta esa caja. */
const BOARDS = ".ui-board:not([data-board] *), [data-board]";
const SIDES = ["bottom", "top", "right", "left"];

/** Prueba abajo, arriba y a los lados, y se queda en el primer lugar que no tape un tablero. Si no hay, en el que menos tape. */
function chooseSide(region: HTMLElement) {
  const boards = Array.from(document.querySelectorAll(BOARDS), board => board.getBoundingClientRect());
  let best = { side: SIDES[0], covered: Infinity };
  for (const side of SIDES) {
    region.dataset.side = side;
    const box = region.getBoundingClientRect();
    const covered = boards.reduce((total, board) => {
      const height = Math.min(board.bottom, box.bottom) - Math.max(board.top, box.top);
      const width = Math.min(board.right, box.right) - Math.max(board.left, box.left);
      return total + Math.max(0, height) * Math.max(0, width);
    }, 0);
    if (covered < best.covered) best = { side, covered };
  }
  region.dataset.side = best.side;
}

/** Uno por app, en el layout. Muestra lo que se mande con `toast()`, de a un aviso por vez. */
export function Toaster({ className }: { className?: string }) {
  const message = useSyncExternalStore(subscribe, () => current, () => null);
  const tabHidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<EventTarget | null>(null);
  const paused = hovered || focused || tabHidden;

  useEffect(() => {
    if (!message || paused) return;
    const timer = setTimeout(() => publish(null), LIFETIME);
    return () => clearTimeout(timer);
  }, [message, paused]);

  useLayoutEffect(() => {
    const element = region.current;
    if (!message || !element) return;
    const place = () => chooseSide(element);
    place();
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [message]);

  function close() {
    setHovered(false);
    setFocused(false);
    publish(null);
    if (cameFrom.current instanceof HTMLElement && cameFrom.current.isConnected) cameFrom.current.focus();
  }

  function enter(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) cameFrom.current = event.relatedTarget;
    setFocused(true);
  }

  return (
    <div
      ref={region}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={enter}
      onBlur={() => setFocused(false)}
      className={cx(
        "fixed inset-x-0 bottom-4 z-toast mx-auto mb-[env(safe-area-inset-bottom)] w-toast",
        "data-[side=top]:bottom-auto data-[side=top]:top-4 data-[side=left]:right-auto data-[side=right]:left-auto data-[side=left]:left-4 data-[side=right]:right-4 data-[side=left]:w-toast-side data-[side=right]:w-toast-side",
        message ? "flex items-center justify-between gap-3 rounded-control-lg border border-control-line bg-raised py-2 pl-4 pr-2" : "pointer-events-none",
        className,
      )}
    >
      <p role="status" className="min-w-0 wrap-anywhere text-control">{message && <span key={message.id}>{message.text}</span>}</p>
      {message && <IconButton aria-label="Cerrar aviso" onClick={close}><CloseIcon /></IconButton>}
    </div>
  );
}
