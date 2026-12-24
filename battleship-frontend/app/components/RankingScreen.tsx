"use client";

import { useSessionUser } from "../hooks/useSessionUser";
import { Page } from "./Page";
import { Ranking } from "./Ranking";

export function RankingScreen() {
  const session = useSessionUser();
  return <Page><Ranking me={session} /></Page>;
}
