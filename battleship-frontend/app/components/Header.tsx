"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSessionUser } from "../hooks/useSessionUser";
import { api, logout } from "../lib/api";
import { runningMatch } from "../lib/table";
import type { SessionUser } from "../lib/types";
import { ConfirmDialog } from "./battleship/ConfirmDialog";
import { GameButton, NightlyBrandLink, cn, gameButtonClassName } from "./nightly/primitives";

const PAGES = [
  { href: "/", name: "Duelos" },
  { href: "/practica", name: "Práctica" },
  { href: "/clasificacion", name: "Clasificación" },
];

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      header.current?.querySelector<HTMLElement>("[aria-controls='site-menu']")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <header ref={header} className="site-header">
      <div className="site-header-bar">
        <NightlyBrandLink />
        <GameButton variant="secondary" className="md:hidden" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
          Menú
        </GameButton>
        <div id="site-menu" className="site-menu" data-open={open || undefined}>
          <nav aria-label="Principal">
            {PAGES.map(({ href, name }) => (
              <Link key={href} href={href} aria-current={isCurrent(href, pathname) ? "page" : undefined} onClick={() => setOpen(false)}>
                {name}
              </Link>
            ))}
          </nav>
          <Account onLeave={() => setOpen(false)} />
        </div>
      </div>
    </header>
  );
}

/** A table is part of the duels, and so are the pages to sign in. */
function isCurrent(href: string, pathname: string) {
  return href === "/" ? !PAGES.some((page) => page.href === pathname && page.href !== "/") : href === pathname;
}

function Account({ onLeave }: { onLeave: () => void }) {
  const session = useSessionUser();
  if (!session) {
    return <Link href="/login" onClick={onLeave} className={gameButtonClassName("secondary")}>Entrar</Link>;
  }
  return <SignedIn key={session.id} session={session} onLeave={onLeave} />;
}

function SignedIn({ session, onLeave }: { session: SessionUser; onLeave: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [checking, setChecking] = useState(false);
  /** Rival of the match that would be lost, while asking about it. */
  const [losing, setLosing] = useState<string | null>(null);

  const leave = () => {
    onLeave();
    logout();
    if (pathname.startsWith("/juego/")) router.push("/");
  };

  // A match may be waiting at a table that is not on this page.
  const askFirst = async () => {
    setChecking(true);
    const match = await api.lobby().then(runningMatch, () => null);
    setChecking(false);
    if (!match) leave();
    else setLosing((match.mySeat === "A" ? match.seatB : match.seatA).displayName ?? "tu rival");
  };

  return (
    <div className="site-account">
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {session.displayName}
        {session.rating !== null && <span className="ml-2 tabular-nums text-night-muted"><span className="sr-only">rating </span>{session.rating}</span>}
      </span>
      <GameButton variant="ghost" pending={checking} onClick={askFirst}>Salir</GameButton>
      {losing !== null && (
        <ConfirmDialog
          title="Salir"
          confirm="Salir y perder"
          cancel="Seguir jugando"
          onConfirm={leave}
          onClose={() => setLosing(null)}
        >
          Tienes una partida en curso contra {losing}. Si sales, la pierdes.
        </ConfirmDialog>
      )}
    </div>
  );
}
