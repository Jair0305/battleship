import type { Metadata } from "next";
import { RankingScreen } from "../components/RankingScreen";

export const metadata: Metadata = {
  title: "Clasificación",
  description: "Las cuentas de Battleship con mejor rating.",
};

export default function RankingPage() {
  return <RankingScreen />;
}
