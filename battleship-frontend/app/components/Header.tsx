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
  /** Rival of the match that would be lost, while asking about it, and the session that asked. */
  const [losing, setLosing] = useState<{ token: string; rival: string } | null>(null);

  const leave = () => {
    logout();
    if (atTable) router.push("/");
  };

  // A match may be waiting at a table that is not on this page.
  const askFirst = async () => {
    const match = await api.lobby().then(runningMatch, () => null);
    if (match && session) setLosing({ token: session.token, rival: rivalSeat(match)?.displayName ?? "tu rival" });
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
        open={losing !== null && losing.token === session?.token}
        title="Salir"
        confirm="Salir y perder"
        onConfirm={leave}
        onClose={() => setLosing(null)}
      >
        Tienes una partida en curso contra {losing?.rival}. Si sales, la pierdes.
      </ConfirmDialog>
    </>
  );
}
