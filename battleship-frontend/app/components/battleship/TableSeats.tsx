"use client";

import { useRef, useState } from "react";
import type { TableGame } from "../../hooks/useTable";
import { api } from "../../lib/api";
import { freeSeat, rivalSeat, seatedNames } from "../../lib/table";
import type { SeatSnapshot } from "../../lib/types";
import { GameButton } from "../nightly/primitives";
import { Countdown } from "./Countdown";

/** The table before the match: waiting for a rival, and both confirming. */
export function TableSeats({ game }: { game: TableGame }) {
  const { table, busy, news, problem, offline } = game;
  const rival = rivalSeat(table);
  const seat = freeSeat(table);
  const notice = problem ?? (offline ? "Sin conexión. Reconectando." : news);

  return (
    <section className="nightly-frame table-seats" aria-labelledby="seats-title">
      <p role="status" className={problem ? "text-[#ffb3b8]" : undefined}>{notice}</p>
      {rival ? <Confirming game={game} rival={rival} />
        : table.mySeat ? (
          <>
            <h2 id="seats-title">Esperando rival</h2>
            <p>Quien busque rival puede llegar a esta mesa. Si quieres jugar con alguien, mándale el enlace.</p>
            <ShareTable />
          </>
        ) : (
          <>
            <h2 id="seats-title">{seatedNames(table).join(" contra ") || "Mesa libre"}</h2>
            <p>{seat ? (seatedNames(table).length ? "Espera rival." : "Nadie juega aquí todavía.") : "Están por empezar. Aquí verás la partida."}</p>
            {seat && (
              <GameButton size="lg" pending={busy === "sit"} onClick={() => game.run("sit", () => api.sit(table.id, seat))}>
                Sentarse
              </GameButton>
            )}
          </>
        )}
      <GameButton variant="ghost" pending={busy === "leave"} onClick={game.leave}>Salir de la mesa</GameButton>
    </section>
  );
}

function Confirming({ game, rival }: { game: TableGame; rival: SeatSnapshot }) {
  const { table, until, busy } = game;
  const me = table.mySeat === "A" ? table.seatA : table.seatB;
  const name = rival.displayName;
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <h2 id="seats-title">{name} es tu rival</h2>
        {until !== null && <Countdown until={until} urgentAt={5} announce={!me.ready} className="text-3xl leading-tight" />}
      </div>
      <p role="status">
        {me.ready ? `Falta que ${name} confirme.`
          : rival.ready ? `${name} ya está listo. Si no confirmas a tiempo, pierdes tu lugar.`
          : "Cuando confirmen los dos, tienen un minuto para colocar su flota."}
      </p>
      <GameButton size="lg" pending={busy === "ready" || me.ready} onClick={() => game.run("ready", () => api.ready(table.id))}>
        Estoy listo
      </GameButton>
    </>
  );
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
    <div className="grid gap-2">
      <input
        ref={field}
        readOnly
        value={url}
        aria-label="Enlace de la mesa"
        className="nightly-input"
        onFocus={(event) => event.target.select()}
      />
      <div className="flex flex-wrap items-center gap-2">
        <GameButton size="lg" onClick={copy}>Copiar enlace</GameButton>
        {onPhone && (
          <GameButton
            size="lg"
            variant="secondary"
            onClick={() => void navigator.share({ title: "Battleship", text: "Juega Battleship conmigo.", url }).catch(() => {})}
          >
            Compartir
          </GameButton>
        )}
        <p role="status">
          {copied ? "Enlace copiado." : copied === false && "No se pudo copiar. Ya está seleccionado: cópialo tú."}
        </p>
      </div>
    </div>
  );
}
