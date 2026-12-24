import { shotResult, type SeenShot } from "../../lib/battle";
import { cn } from "../nightly/primitives";

/** Every shot, the newest first. */
export function ShotHistory({ shots }: { shots: SeenShot[] }) {
  if (!shots.length) return <p className="text-sm text-night-muted">Todavía no hay tiros.</p>;
  return (
    <ol
      tabIndex={0}
      aria-label="Tiros, del último al primero"
      className="max-h-64 divide-y divide-white/[0.07] overflow-y-auto rounded-night-sm border border-white/10 bg-[#0d0d0c]"
    >
      {shots.map((shot, index) => (
        <li key={index} className="grid grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1.3fr)] gap-3 px-3 py-2 text-sm">
          <span className="text-night-muted [overflow-wrap:anywhere]">{shot.by ?? "Tú"}</span>
          <span className="font-mono text-night-text">{shot.cell}</span>
          <span className={cn(shot.result === "MISS" ? "text-night-muted" : "font-medium text-night-text")}>
            {shotResult(shot)}
            {shot.automatic && <span className="block text-xs text-night-faint">tiro automático</span>}
          </span>
        </li>
      )).reverse()}
    </ol>
  );
}
