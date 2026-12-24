import { shipName, sunkSizes, type FleetShip } from "../../lib/fleet";
import type { CellShot } from "../../lib/types";
import { cn } from "../nightly/primitives";

/** The ships of one side: full while afloat, hollow once sunk. */
export function FleetBars({
  spec,
  shots,
  className,
}: {
  spec: FleetShip[];
  shots: Record<string, CellShot | undefined>;
  className?: string;
}) {
  const sunk = sunkSizes(shots);
  const afloat = spec.length - sunk.length;
  const ships = [...spec].sort((left, right) => right.size - left.size).map((ship) => {
    const index = sunk.indexOf(ship.size);
    if (index >= 0) sunk.splice(index, 1);
    return { ...ship, sunk: index >= 0 };
  });
  const lost = ships.filter((ship) => ship.sunk).map((ship) => shipName(ship.key).replace(/ \d+$/, ""));

  return (
    <span
      role="img"
      aria-label={`${afloat} de ${spec.length} barcos a flote${lost.length ? `. Hundidos: ${lost.join(", ")}` : ""}`}
      className={cn("fleet-bars", className)}
    >
      {ships.map((ship) => (
        <span key={ship.key} data-sunk={ship.sunk || undefined} style={{ "--size": ship.size } as React.CSSProperties} />
      ))}
    </span>
  );
}
