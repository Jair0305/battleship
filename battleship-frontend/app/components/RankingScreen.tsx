"use client";

import { useSessionUser } from "../hooks/useSessionUser";
import { Ranking } from "./Ranking";

export function RankingScreen() {
  const session = useSessionUser();
  return <div className="mx-auto max-w-3xl py-4"><Ranking me={session} /></div>;
}
