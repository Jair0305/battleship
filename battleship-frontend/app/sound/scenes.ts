import type { Scene } from "../components/ui/sound/engine";
import { sunkSizes } from "../lib/fleet";
import type { PracticeMatch } from "../lib/practice";
import { isMyTurn, isOver, isPlaying, readMatch } from "../lib/table";
import { FLEET, type CellShot, type TableSnapshot } from "../lib/types";
import type { KIT } from "./kit";

export type GameScene = Scene<typeof KIT>;

const LEVEL = 0.42;
/** With no more than these afloat on one side, the end is near. */
const FEW = 3;

function game({ turn = false, danger = false } = {}): GameScene {
  return { theme: "game", layers: { base: 1, turn: turn ? 1 : 0, danger: danger ? 1 : 0 }, level: LEVEL };
}

const OVER: GameScene = { theme: "game", layers: { base: 1 }, level: 0.3 };
export const PLACING = game();

const isNearEnd = (ships: number, ...sides: Record<string, CellShot>[]) => sides.some((shots) => ships - sunkSizes(shots).length <= FEW);

/** The computer answers in half a second, so the music does not follow the turn. */
export function practiceScene({ winner, sent, received }: PracticeMatch): GameScene {
  return winner ? OVER : game({ turn: true, danger: isNearEnd(FLEET.length, sent, received) });
}

/** The music of the lobby waits with whoever waits, and it grows while it is their turn. */
export function tableScene(table: TableSnapshot): GameScene | null {
  if (isOver(table)) return OVER;
  if (!isPlaying(table)) return null;
  if (table.estado !== "IN_PROGRESS") return PLACING;
  const { rival, own } = readMatch(table);
  return game({ turn: isMyTurn(table), danger: isNearEnd(table.fleetSpec.length, rival.shots, own.shots) });
}
