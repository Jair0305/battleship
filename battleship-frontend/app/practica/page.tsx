import type { Metadata } from "next";
import { PracticeGame } from "../components/battleship/PracticeGame";

export const metadata: Metadata = {
  title: "Práctica",
  description: "Juega Battleship contra la CPU en tres niveles, sin cuenta.",
};

export default function PracticePage() {
  return <PracticeGame />;
}
