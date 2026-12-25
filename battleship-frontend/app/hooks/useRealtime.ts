"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { errorText } from "../lib/api";
import { oneAtATime } from "../lib/oneAtATime";
import { isOffline, listen, subscribeOffline } from "../lib/realtime";

/**
 * Hears `topics` while the component is on the page. `onSync` reads everything again: at the start
 * and whenever a message may have been lost. Returns whether the live connection has been down for a while.
 */
export function useRealtime(
  topics: string[],
  onMessage: (topic: string, body: string) => void,
  onSync: () => void,
) {
  const deliver = useEffectEvent(onMessage);
  const sync = useEffectEvent(onSync);
  const key = topics.join(" ");
  useEffect(() => listen({
    topics: key.split(" "),
    onMessage: (topic, body) => deliver(topic, body),
    onSync: () => sync(),
  }), [key]);
  return useSyncExternalStore(subscribeOffline, isOffline, () => false);
}

/**
 * Something the server announces in `topic` when it changes. `load` must always be the same function.
 * With `everyMs` it is also read from time to time, for the changes that are not announced.
 */
export function useLiveData<T>(topic: string, load: () => Promise<T>, everyMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reload] = useState(() => oneAtATime(async () => {
    try {
      setData(await load());
      setProblem(null);
    } catch (error) {
      setProblem(errorText(error));
    }
  }));
  const offline = useRealtime([topic], reload, reload);
  useEffect(() => {
    if (!everyMs) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, everyMs);
    return () => clearInterval(timer);
  }, [everyMs, reload]);
  /** Asks for it again as if it were the first time. */
  const retry = () => {
    setProblem(null);
    void reload();
  };
  return { data, problem, offline, retry };
}
