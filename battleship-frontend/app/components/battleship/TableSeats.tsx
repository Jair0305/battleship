"use client";

import { useRef, useState, type ReactNode } from "react";
import type { TableGame } from "../../hooks/useTable";
import { api } from "../../lib/api";
import { freeSeat, rivalSeat, seatedNames } from "../../lib/table";
import type { SeatSnapshot, TableSnapshot } from "../../lib/types";
import { Button, Card, Notice, TextInput } from "../ui";
import { Countdown } from "./Countdown";

/** The table before the match: waiting for a rival, and both confirming. */
export function TableSeats({ game }: { game: TableGame }) {
  const { table, until, news, problem, offline } = game;
  const rival = rivalSeat(table);
  const confirmed = mySeat(table).ready;
  const { title, text, action } = rival ? confirming(game, rival) : table.mySeat ? waiting() : looking(game);

  return (
    <Card aria-labelledby="seats-title">
      <div className="flex items-start justify-between gap-4">
        <h2 id="seats-title" className="min-w-0 text-title wrap-anywhere lg:text-title-lg">{title}</h2>
        {rival && until !== null && <Countdown until={until} urgentAt={5} announce={!confirmed} className="text-title lg:text-title-lg" />}
      </div>
      <Notice tone={problem ? "error" : "info"} className="mt-3">
        {problem ?? (offline ? "Sin conexión. Reconectando." : news)}
      </Notice>
      <p role="status" className="mt-3 max-w-lg text-subtle wrap-anywhere">{text}</p>
      {/* On a phone the button is as wide as the thumb needs. */}
      {action && <div className="mt-6 grid sm:justify-items-start">{action}</div>}
    </Card>
  );
}

type Stage = { title: string; text: string; action?: ReactNode };

const mySeat = (table: TableSnapshot) => (table.mySeat === "A" ? table.seatA : table.seatB);

function confirming({ table, busy, run }: TableGame, { displayName: name, ready }: SeatSnapshot): Stage {
  const confirmed = mySeat(table).ready;
  return {
    title: `${name} es tu rival`,
    text: confirmed ? `Falta que ${name} confirme.`
      : ready ? "Tu rival ya está listo. Si no confirmas a tiempo, pierdes tu lugar."
      : "Cuando confirmen los dos, tienen un minuto para colocar su flota.",
    action: (
      <Button variant="primary" size="lg" pending={busy.includes("ready") || confirmed} onClick={() => run("ready", () => api.ready(table.id))}>
        Estoy listo
      </Button>
    ),
  };
}

function waiting(): Stage {
  return {
    title: "Esperando rival",
    text: "Quien busque rival puede llegar a esta mesa. Si quieres jugar con alguien, mándale el enlace.",
    action: <ShareTable />,
  };
}

/** For whoever arrived when both seats were taken. */
function looking({ table, busy, run }: TableGame): Stage {
  const names = seatedNames(table);
  const seat = freeSeat(table);
  return {
    title: !seat ? names.join(" contra ") : names.length ? "Hay un lugar libre" : "Mesa libre",
    text: !seat ? "Están por empezar. Aquí verás la partida." : names.length ? `${names[0]} espera rival.` : "Nadie juega aquí todavía.",
    action: seat && (
      <Button variant="primary" size="lg" pending={busy.includes("sit")} onClick={() => run("sit", () => api.sit(table.id, seat))}>Sentarse</Button>
    ),
  };
}

function ShareTable() {
  const url = window.location.origin + window.location.pathname;
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [onPhone] = useState(() => "share" in navigator && window.matchMedia("(pointer: coarse)").matches);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      field.current?.select();
      setCopied(false);
    }
  };

  return (
    <div className="grid w-full gap-3">
      <div className="flex flex-wrap gap-3">
        <div className="min-w-0 max-w-lg grow basis-64">
          <TextInput ref={field} readOnly value={url} aria-label="Enlace de la mesa" onFocus={(event) => event.target.select()} />
        </div>
        <Button variant="primary" onClick={copy}>Copiar enlace</Button>
        {onPhone && (
          <Button onClick={() => void navigator.share({ title: "Battleship", text: "Juega Battleship conmigo.", url }).catch(() => {})}>Compartir</Button>
        )}
      </div>
      {/* It has its line from the start, so nothing below moves when it is copied. */}
      <p role="status" className="min-h-6 text-small text-subtle">
        {copied ? "Enlace copiado." : copied === false && "No se pudo copiar. Cópialo tú, ya está seleccionado."}
      </p>
    </div>
  );
}
