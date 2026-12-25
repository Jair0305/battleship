"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { PracticeLevel } from "./practice";

const KEY = "bship:practica";
const CHANGED = "bship:practica";

export type PracticeRecord = Record<PracticeLevel, { won: number; lost: number }>;

const count = (value: unknown) => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 0);

/** Whatever is stored, the page gets whole numbers for the three levels. */
export function parsePracticeRecord(raw: string | null): PracticeRecord {
  let stored: Partial<Record<PracticeLevel, { won?: unknown; lost?: unknown }>> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object") stored = parsed;
  } catch {
    // Damaged data starts again from zero.
  }
  const level = (key: PracticeLevel) => ({ won: count(stored[key]?.won), lost: count(stored[key]?.lost) });
  return { cadete: level("cadete"), capitan: level("capitan"), almirante: level("almirante") };
}

function read() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function addPracticeResult(level: PracticeLevel, won: boolean) {
  const record = parsePracticeRecord(read());
  record[level][won ? "won" : "lost"] += 1;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // Without storage the match still ends normally.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Matches won and lost against each level on this device. */
export function usePracticeRecord() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => parsePracticeRecord(raw), [raw]);
}
