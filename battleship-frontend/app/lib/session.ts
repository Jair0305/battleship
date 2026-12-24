"use client";

import type { SessionUser } from "./types";

const KEY = "bship:session";
const CHANGED = "bship:session";

/** An account stays on the device. A guest lasts as long as the tab, reloads included. */
type Place = "localStorage" | "sessionStorage";

/** The browser refused to store it, so it lives until the page is closed. */
let unsaved: string | null = null;
let notice: string | null = null;

function read(place: Place) {
  try {
    return window[place].getItem(KEY);
  } catch {
    return null;
  }
}

function write(place: Place, raw: string | null) {
  try {
    if (raw === null) window[place].removeItem(KEY);
    else window[place].setItem(KEY, raw);
    return true;
  } catch {
    return false;
  }
}

/** As stored: the text is the same for as long as the session is. */
export function rawSession() {
  if (typeof window === "undefined") return null;
  return read("sessionStorage") ?? read("localStorage") ?? unsaved;
}

export function parseSession(raw: string | null): SessionUser | null {
  try {
    const session = JSON.parse(raw ?? "null") as SessionUser | null;
    return session?.token ? session : null;
  } catch {
    return null;
  }
}

export function storedSession() {
  return parseSession(rawSession());
}

/** Why the last session ended, when it was not the person who ended it. */
export function sessionNotice() {
  return notice;
}

export function saveSession(session: SessionUser) {
  const raw = JSON.stringify(session);
  if (!session.guest) write("sessionStorage", null);
  unsaved = write(session.guest ? "sessionStorage" : "localStorage", raw) ? null : raw;
  changed(null);
}

/** Newer data for the session in use, such as its rating. */
export function updateSession(session: SessionUser) {
  if (storedSession()?.token === session.token) saveSession(session);
}

/** Does nothing if another session already took the place of the one with this token. */
export function endSession(token: string, why: string | null = null) {
  if (storedSession()?.token !== token) return;
  write(read("sessionStorage") === null ? "localStorage" : "sessionStorage", null);
  unsaved = null;
  changed(why);
}

function changed(why: string | null) {
  notice = why;
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeSession(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}
