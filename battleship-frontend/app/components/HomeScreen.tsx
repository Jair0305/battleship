"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSessionUser } from "../hooks/useSessionUser";
import { api, createGuest, errorText } from "../lib/api";
import { storedSession } from "../lib/session";
import { EntryScreen, type EntryTab } from "./EntryScreen";
import { Lobby } from "./Lobby";
import { Page } from "./Page";
import { Loading } from "./ui";

/** The entry until there is a session, and then the lobby. /login and /register are this page with another tab. */
export function HomeScreen({ tab = "guest" }: { tab?: EntryTab }) {
  const router = useRouter();
  const session = useSessionUser();
  /** A guest looking for a rival goes from here straight to the table, without seeing the lobby. */
  const [searching, setSearching] = useState(false);
  /** Why a guest who did get in found no table. Only that session's lobby tells it. */
  const [problem, setProblem] = useState<{ token: string; text: string } | null>(null);
  const inside = session !== null && !searching;
  const isHome = tab === "guest";

  useEffect(() => {
    if (inside && !isHome) router.replace("/");
  }, [inside, isHome, router]);

  if (inside) {
    return (
      <Page>
        {isHome
          ? <Lobby session={session} problem={problem?.token === session.token ? problem.text : null} />
          : <Loading label="Entrando" />}
      </Page>
    );
  }

  const findRival = async (name: string) => {
    setSearching(true);
    try {
      await createGuest(name);
      const table = await api.quickMatch();
      router.push(`/juego/${table.id}`);
    } catch (error) {
      const token = storedSession()?.token;
      if (token) setProblem({ token, text: errorText(error) });
      setSearching(false);
      throw error;
    }
  };

  return <EntryScreen tab={tab} play="Buscar rival" practice onPlay={findRival} />;
}
