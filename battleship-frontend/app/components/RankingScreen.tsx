"use client";

import { useSessionUser } from "../hooks/useSessionUser";
import { Page } from "./Page";
import { FullRanking } from "./Ranking";

export function RankingScreen() {
  return <Page><FullRanking me={useSessionUser()} /></Page>;
}
