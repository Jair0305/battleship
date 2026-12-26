/** Los efectos que usan las piezas compartidas. Cada juego trae los suyos con estos nombres. */
export type SharedCue = "tap" | "on" | "off" | "open" | "close" | "error" | "refuse" | "message" | "arrival" | "tick";

let player: ((name: SharedCue) => void) | null = null;

/** Suena lo que acaba de pasar en una pieza compartida. Sin un juego que lo toque, no pasa nada. */
export function cue(name: SharedCue) {
  player?.(name);
}

export function answerCues(play: ((name: SharedCue) => void) | null) {
  player = play;
}
