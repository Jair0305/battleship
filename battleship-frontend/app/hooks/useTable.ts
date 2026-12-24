"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorText, refreshSession } from "../lib/api";
import { oneAtATime } from "../lib/oneAtATime";
import { isOver, startTable, tableReducer, untilOf, type Arrival } from "../lib/table";
import type { TableSnapshot } from "../lib/types";
import { useRealtime } from "./useRealtime";

/** The server settles what ran out of time within a second. After this long, its message got lost. */
const LATE_MS = 2_500;

export type TableAction = "sit" | "ready" | "ships" | "resign" | "rematch" | "rival" | "leave";
export type TableGame = ReturnType<typeof useTable>;

/** The table as the server tells it, and what can be done at it. The server decides everything. */
export function useTable(arrival: Arrival) {
  const router = useRouter();
  const mesaId = arrival.table.id;
  const [state, dispatch] = useReducer(tableReducer, arrival, startTable);
  const [busy, setBusy] = useState<TableAction | null>(null);
  /** Cell of the shot that has no answer yet. */
  const [pending, setPending] = useState<string | null>(null);
  const acting = useRef(false);
  const shooting = useRef(false);
  /** On the way out: what happens at the table is no longer shown. */
  const leaving = useRef(false);

  const show = useCallback((table: TableSnapshot) => {
    if (!leaving.current) dispatch({ type: "snapshot", table, at: Date.now() });
  }, []);
  const complain = useCallback((error: unknown) => dispatch({ type: "problem", problem: error ? errorText(error) : null }), []);
  const [refresh] = useState(() => oneAtATime(async () => {
    // A failure needs no message of its own: the connection notice or the end of the session already tell it.
    await api.table(mesaId).then(show, () => {});
  }));
  const offline = useRealtime([`/topic/mesas/${mesaId}`], refresh, refresh);

  const until = untilOf(state);
  useEffect(() => {
    if (until === null) return;
    let timer = setTimeout(function late() {
      void refresh();
      timer = setTimeout(late, LATE_MS);
    }, Math.max(0, until - Date.now()) + LATE_MS);
    return () => clearTimeout(timer);
  }, [until, refresh]);


  /** One action at a time. Resolves to whether it was done. */
  const run = async (action: TableAction, ask: () => Promise<TableSnapshot | null>) => {
    if (acting.current) return false;
    acting.current = true;
    setBusy(action);
    complain(null);
    let done = true;
    try {
      const next = await ask();
      // Without a table, the person is on the way to another page: nothing else can be done at this one.
      if (!next) return done;
      show(next);
    } catch (error) {
      done = false;
      leaving.current = false;
      complain(error);
      void refresh();
    }
    acting.current = false;
    setBusy(null);
    return done;
  };

  const shoot = useCallback(async (cell: string) => {
    if (shooting.current) return;
    shooting.current = true;
    setPending(cell);
    complain(null);
    await api.shot(mesaId, cell).catch(complain);
    await refresh();
    shooting.current = false;
    setPending(null);
  }, [mesaId, refresh, complain]);

  return {
    ...state,
    until,
    busy,
    pending,
    offline,
    shoot,
    run,
    leave: () => run("leave", async () => {
      leaving.current = true;
      await api.leaveTable(mesaId);
      router.push("/");
      return null;
    }),
    /** Another rival, once the last one is gone. It may be at this same table. */
    findRival: () => run("rival", async () => {
      leaving.current = true;
      await api.leaveTable(mesaId);
      const next = await api.quickMatch();
      if (next.id === mesaId) {
        leaving.current = false;
        return next;
      }
      router.push(`/juego/${next.id}`);
      return null;
    }),
  };
}


/** What the finished match did to this person's rating: null while it is unknown or if it did not count. */
export function useRatingChange(table: TableSnapshot, hasAccount: boolean) {
  const [change, setChange] = useState<{ match: number; points: number | null } | null>(null);
  const match = isOver(table) ? table.partidaId : null;
  const me = table.privateView?.myJugadorId;
  useEffect(() => {
    if (!hasAccount || match === null || me === undefined) return;
    let here = true;
    const ignore = () => {};
    api.ratingChange(match, me).then(({ puntosBase }) => {
      if (here) setChange({ match, points: puntosBase ?? null });
    }, ignore);
    refreshSession().catch(ignore);
    return () => { here = false; };
  }, [hasAccount, match, me]);
  return change?.match === match ? change.points : null;
}
