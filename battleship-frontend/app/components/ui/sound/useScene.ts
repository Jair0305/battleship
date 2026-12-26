"use client";

import { useEffect, useRef } from "react";
import type { Scene, Sound, SoundKit } from "./engine";

/** La música de lo que está en pantalla mientras esté. Con `null` suena la de siempre. */
export function useScene<K extends SoundKit>(sound: Sound<K>, scene: Scene<K> | null) {
  const wanted = JSON.stringify(scene);
  const entry = useRef<ReturnType<Sound<K>["enter"]> | null>(null);

  useEffect(() => {
    const next = JSON.parse(wanted) as Scene<K> | null;
    if (next && entry.current) entry.current.change(next);
    else if (next) entry.current = sound.enter(next);
    else {
      entry.current?.leave();
      entry.current = null;
    }
  }, [sound, wanted]);

  useEffect(() => () => {
    entry.current?.leave();
    entry.current = null;
  }, []);
}
