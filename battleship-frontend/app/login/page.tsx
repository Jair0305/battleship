import type { Metadata } from "next";
import { HomeScreen } from "../components/HomeScreen";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra con tu cuenta de Battleship para jugar duelos que cuentan para tu rating.",
};

export default function LoginPage() {
  return <HomeScreen tab="login" />;
}
