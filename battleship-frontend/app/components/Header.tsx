"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSessionUser } from "../hooks/useSessionUser";
import { api, logout } from "../lib/api";
import { rivalSeat, runningMatch } from "../lib/table";
import { ConfirmDialog } from "./battleship/ConfirmDialog";
import { ButtonLink, SiteHeader } from "./ui";

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSessionUser();
  const atTable = pathname.startsWith("/juego/");
  /** What leaving may lose, while asking about it, and the session that asked. */
  const [question, setQuestion] = useState<{ token: string; text: string; confirm: string } | null>(null);

  const leave = () => {
    logout();
    if (atTable) router.push("/");
  };

  // A match may be waiting at a table that is not on this page.
  const askFirst = async () => {
    const answer = await api.lobby().then(
      (lobby) => {
        const match = runningMatch(lobby);
        return match && {
          text: `Tienes una partida en curso contra ${rivalSeat(match)?.displayName ?? "tu rival"}. Si sales, la pierdes.`,
          confirm: "Salir y perder",
        };
      },
      () => ({ text: "No se pudo saber si tienes una partida en curso. Si la tienes, la pierdes al salir.", confirm: "Salir" }),
    );
    if (answer && session) setQuestion({ token: session.token, ...answer });
    else leave();
  };

  return (
    <>
      <SiteHeader
        className="site-header"
        game="Battleship"
        nav={[
          { href: "/", label: "Duelos", current: pathname === "/" || atTable },
          { href: "/practica", label: "Práctica" },
          { href: "/clasificacion", label: "Clasificación" },
        ]}
        user={session && { name: session.displayName, rating: session.rating }}
        onLogout={askFirst}
        action={<ButtonLink href="/login" size="sm" className="signed-out">Entrar</ButtonLink>}
      />
      <ConfirmDialog
        open={question !== null && question.token === session?.token}
        title="Salir"
        confirm={question?.confirm}
        onConfirm={leave}
        onClose={() => setQuestion(null)}
      >
        {question?.text}
      </ConfirmDialog>
    </>
  );
}
