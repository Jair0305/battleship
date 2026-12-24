"use client";

import { useSyncExternalStore } from "react";

let now = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((notify) => notify()), 200);
  return () => {
    listeners.delete(listener);
    if (listeners.size || !timer) return;
    clearInterval(timer);
    timer = null;
  };
}

function readClock() {
  // The same reading for a whole render.
  const current = Date.now();
  if (Math.abs(current - now) > 50) now = current;
  return now;
}

/** Whole seconds left until `until`. Only the component that asks repaints, once a second. */
export function useSecondsLeft(until: number | null) {
  return useSyncExternalStore(
    subscribe,
    () => (until === null ? 0 : Math.max(0, Math.ceil((until - readClock()) / 1000))),
    () => 0,
  );
}

export function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
