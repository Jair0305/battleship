"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, errorText, refreshSession } from "../lib/api";
import { oneAtATime } from "../lib/oneAtATime";
import { isOver, startTable, tableReducer, untilOf, type Arrival } from "../lib/table";
import type { TableSnapshot } from "../lib/types";
import { playAll } from "../sound";
import { FIRE, tableCues } from "../sound/cues";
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
  /** What was asked for and is not done yet. */
  const [busy, setBusy] = useState<readonly TableAction[]>([]);
  /** Cell of the shot that is still on its way. */
  const [pending, setPending] = useState<string | null>(null);
  // Both again, up to date also between two renders.
  const asked = useRef<readonly TableAction[]>([]);
  const shooting = useRef<string | null>(null);
  /** The turn of the last action. */
  const last = useRef<Promise<unknown>>(Promise.resolve());
  /** On the way out: what happens at the table is no longer shown. */
  const leaving = useRef(false);

  const aim = useCallback((cell: string | null) => {
    shooting.current = cell;
    setPending(cell);
  }, []);
  const show = useCallback((table: TableSnapshot) => {
    if (leaving.current) return;
    dispatch({ type: "snapshot", table, at: Date.now() });
    // Once the table shows the shot, the next one does not have to wait for its answer.
    if (shooting.current && table.privateView?.targetShots[shooting.current]) aim(null);
  }, [aim]);
  const complain = useCallback((error: unknown) => dispatch({
    type: "problem",
    problem: error ? errorText(error) : null,
    lostAt: error instanceof ApiError && error.status === 0 ? Date.now() : undefined,
  }), []);
  const [refresh] = useState(() => oneAtATime(async () => {
    // A failure needs no message of its own: the connection notice or the end of the session already tell it.
    await api.table(mesaId).then(show, () => {});
  }));
  const offline = useRealtime([`/topic/mesas/${mesaId}`], refresh, refresh);

  const { table } = state;
  const heard = useRef(table);
  useEffect(() => {
    playAll(tableCues(heard.current, table));
    heard.current = table;
  }, [table]);

  const until = untilOf(state);
  useEffect(() => {
    if (until === null) return;
    let timer = setTimeout(function late() {
      void refresh();
      timer = setTimeout(late, LATE_MS);
    }, Math.max(0, until - Date.now()) + LATE_MS);
    return () => clearTimeout(timer);
  }, [until, refresh]);

  // The live connection may not have noticed the cut, so the table asks until somebody answers.
  const lost = state.lostAt !== null;
  useEffect(() => {
    if (!lost) return;
    const timer = setInterval(refresh, LATE_MS);
    return () => clearInterval(timer);
  }, [lost, refresh]);

  /**
   * One action at a time. The live message may offer the next one before the last answer arrives, so whatever is
   * asked for meanwhile waits for its turn. Resolves to whether it was done.
   */
  const run = (action: TableAction, ask: () => Promise<TableSnapshot | null>) => {
    if (asked.current.includes(action)) return Promise.resolve(false);
    const note = (actions: readonly TableAction[]) => {
      asked.current = actions;
      setBusy(actions);
    };
    note([...asked.current, action]);
    const turn = last.current.then(async () => {
      // On the way to another page, nothing else can be done at this one.
      if (leaving.current) return false;
      complain(null);
      let done = true;
      try {
        const next = await ask();
        if (!next) return done;
        show(next);
      } catch (error) {
        done = false;
        leaving.current = false;
        complain(error);
        void refresh();
      }
      note(asked.current.filter((other) => other !== action));
      return done;
    });
    last.current = turn;
    return turn;
  };

  const shoot = useCallback(async (cell: string) => {
    if (shooting.current) return;
    playAll([FIRE]);
    aim(cell);
    complain(null);
    const onItsWay = () => shooting.current === cell;
    await api.shot(mesaId, cell).catch((error) => { if (onItsWay()) complain(error); });
    if (onItsWay()) await refresh();
    if (onItsWay()) aim(null);
  }, [mesaId, refresh, complain, aim]);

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
