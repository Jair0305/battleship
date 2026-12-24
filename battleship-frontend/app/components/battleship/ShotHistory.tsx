import { shotResult, type SeenShot } from "../../lib/battle";
import { List, ListRow } from "../ui";

/** Every shot, the newest first. */
export function ShotHistory({ shots }: { shots: SeenShot[] }) {
  if (!shots.length) return <p className="text-subtle">Todavía no hay tiros.</p>;
  return (
    // As many as fit in this height, and the rest with its own scroll: a match has up to two hundred.
    <div tabIndex={0} role="group" aria-label="Tiros, del último al primero" className="max-h-72 overflow-y-auto">
      <List ordered>
        {shots.map((shot, index) => (
          <ListRow
            key={index}
            title={<><span className="font-semibold">{shot.by ?? "Tú"}</span> <span className="tabular-nums">{shot.cell}</span></>}
            detail={shot.automatic ? "Tiro automático" : undefined}
            action={<span className={shot.result === "MISS" ? "text-subtle" : undefined}>{shotResult(shot)}</span>}
          />
        )).reverse()}
      </List>
    </div>
  );
}
