import type { CSSProperties } from "react";
import { fleetTypes, shipName, sunkSizes, type FleetShip } from "../../lib/fleet";
import type { CellShot } from "../../lib/types";

/** The ships of one side: full while afloat, hollow once sunk. */
export function FleetBars({
  spec,
  shots,
}: {
  spec: FleetShip[];
  shots: Record<string, CellShot | undefined>;
}) {
  const sunk = sunkSizes(shots);
  const types = fleetTypes(spec).map(({ size, ships }) => ({ size, ships, lost: sunk.filter((item) => item === size).length }));
  const lost = types.flatMap((type) => type.ships.slice(0, type.lost)).map((ship) => shipName(ship.key).replace(/ \d+$/, ""));

  return (
    <span
      role="img"
      aria-label={`${spec.length - sunk.length} de ${spec.length} barcos a flote${lost.length ? `. Hundidos: ${lost.join(", ")}` : ""}`}
      className="fleet-bars"
    >
      {types.map((type) => (
        <span key={type.size} className="fleet-type" style={{ "--size": type.size } as CSSProperties}>
          {type.ships.map((ship, index) => <span key={ship.key} data-sunk={index < type.lost || undefined} />)}
        </span>
      ))}
    </span>
  );
}
