import { createSound } from "../components/ui/sound/engine";
import type { Cue } from "./cues";
import { KIT } from "./kit";

/** The sound of the site. Its music is the one of the lobby while no match is on screen. */
export const sound = createSound(KIT, { theme: "lobby", layers: { base: 1 }, level: 0.56 });

export function playAll(cues: readonly Cue[]) {
  for (const { name, ...options } of cues) sound.play(name, options);
}
