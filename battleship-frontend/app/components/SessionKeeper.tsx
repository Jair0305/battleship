"use client";

import { useEffect } from "react";
import { useSessionUser } from "../hooks/useSessionUser";
import { api, refreshSession } from "../lib/api";

const HEARTBEAT_MS = 45_000;

/**
 * Tells the server that this tab is still open: after two minutes of silence it frees the seat. It goes on
 * while the tab is hidden, because people wait for a rival from another one.
 */
export function SessionKeeper() {
  const token = useSessionUser()?.token;
  useEffect(() => {
    if (!token) return;
    // A session that is no longer valid ends inside the request; any other failure can wait for the next one.
    const ignore = () => {};
    const beat = () => void api.heartbeat().catch(ignore);
    const returned = () => {
      if (document.visibilityState === "visible") beat();
    };
    refreshSession().catch(ignore);
    const timer = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", returned);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", returned);
    };
  }, [token]);
  return null;
}
