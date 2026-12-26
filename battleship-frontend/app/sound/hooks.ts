"use client";

import { useEffect } from "react";
import { useScene } from "../components/ui/sound/useScene";
import { sound } from ".";
import type { GameScene } from "./scenes";

/** The music of the match on screen. With `null` it is the one of the lobby. */
export function useGameMusic(scene: GameScene | null) {
  useScene(sound, scene);
}

/** A clock that is running out ticks. With `null` it is not yet, or it is the one of somebody else. */
export function useTicks(seconds: number | null) {
  useEffect(() => {
    if (seconds) sound.play("tick", { rate: seconds <= 3 ? 1.12 : 1 });
  }, [seconds]);
}

/** A problem that is told outside a `Notice`, which sounds by itself. */
export function useProblemSound(problem: string | null) {
  useEffect(() => {
    if (problem) sound.play("error");
  }, [problem]);
}
