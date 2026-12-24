import type { Metadata } from "next";
import { HomeScreen } from "../components/HomeScreen";

export const metadata: Metadata = {
  title: "Crear cuenta",
  description: "Crea una cuenta de Battleship para tener rating y aparecer en la clasificación.",
};

export default function RegisterPage() {
  return <HomeScreen tab="register" />;
}
