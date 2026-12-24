"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseSession, rawSession, sessionNotice, subscribeSession } from "../lib/session";

function subscribe(listener: () => void) {
  // The page knows the session by now, so it no longer needs the mark that hid the entry (see layout.tsx).
  delete document.documentElement.dataset.session;
  return subscribeSession(listener);
}

/** Who is playing in this tab, or null. The server never knows: it renders as if there was nobody. */
export function useSessionUser() {
  const raw = useSyncExternalStore(subscribe, rawSession, () => null);
  return useMemo(() => parseSession(raw), [raw]);
}

export function useSessionNotice() {
  return useSyncExternalStore(subscribe, sessionNotice, () => null);
}
