"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Logo, Tile } from "./Brand";
import { Button } from "./Button";
import { cx } from "./cx";
import { Dialog } from "./Dialog";
import { Notice } from "./Notice";
import { SoundControls } from "./SoundControls";

export interface SiteNavItem {
  href: string;
  label: string;
  /** Por defecto lo decide la dirección actual. */
  current?: boolean;
}

export interface SiteUser {
  name: string;
  /** Vacío si es invitado o aún no tiene. */
  rating?: number | null;
}

export interface SiteHeaderProps {
  /** Nombre del juego. */
  game: string;
  nav: readonly SiteNavItem[];
  /** Sin sesión, no lo pases. */
  user?: SiteUser | null;
  /** Si devuelve una promesa, el botón espera. Si falla, se avisa aquí mismo. */
  onLogout?: () => void | Promise<void>;
  /** Ocupa el lugar del usuario cuando no hay sesión, por ejemplo un enlace a la entrada. */
  action?: ReactNode;
  homeHref?: string;
  className?: string;
}

function isCurrent(item: SiteNavItem, pathname: string) {
  return item.current ?? (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)));
}

const LINK = "rounded-control transition-colors duration-fast can-hover:text-text pressed:text-text";

function Player({ user, className }: { user: SiteUser; className?: string }) {
  return (
    <span className={cx("min-w-0 wrap-anywhere", className)}>
      {user.name}
      {user.rating != null && <span className="tabular-nums text-subtle"> <span className="sr-only">Rating </span>{user.rating}</span>}
    </span>
  );
}

export function SiteHeader({ game, nav, user, onLogout, action, homeHref = "/", className }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [leaving, startLeaving] = useTransition();
  const account = Boolean(user || action);

  // La cabecera sigue aquí al cambiar de página o de jugador; el menú que se abrió antes, no.
  const now = `${pathname} ${user?.name}`;
  const [last, setLast] = useState(now);
  if (now !== last) {
    setLast(now);
    closeMenu();
  }

  /** Lo que falló se dijo ahí mismo. No vuelve a decirse en la cabecera. */
  function closeMenu() {
    setMenuOpen(false);
    setFailure(null);
  }

  function leave() {
    if (leaving || !onLogout) return;
    setFailure(null);
    startLeaving(async () => {
      try {
        await onLogout();
        setMenuOpen(false); // lo que siga, como preguntar antes de perder una partida, no se abre encima del menú
      } catch {
        setFailure("No se pudo cerrar la sesión. Inténtalo de nuevo.");
      }
    });
  }

  return (
    <header className={cx("relative z-header", className)}>
      <div className="mx-auto flex h-header w-page items-center">
        <Link href={homeHref} className="-mx-2 flex h-control shrink-0 items-center rounded-control-sm px-2">
          <Logo width={220} className="max-lg:hidden" />
          <Tile size={34} alt="NightlyGames" className="lg:hidden" />
        </Link>
        <span className="ml-4 min-w-0 font-semibold leading-tight lg:ml-6 lg:shrink-0 lg:border-l lg:border-line lg:pl-6 lg:font-medium lg:text-subtle">{game}</span>

        <nav aria-label="Secciones" className="ml-auto flex shrink-0 gap-1 pl-4 max-lg:hidden">
          {nav.map(item => {
            const current = isCurrent(item, pathname);
            return (
              <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined} className={cx(LINK, "inline-flex min-h-control-sm items-center whitespace-nowrap px-2 text-control font-medium xl:px-3", current ? "text-text" : "text-subtle")}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        {account && (
          <div className="ml-4 flex min-w-0 items-center gap-2 max-lg:hidden xl:ml-8">
            {user ? <Player user={user} className="text-right text-control" /> : action}
            {user && onLogout && <Button variant="ghost" size="sm" pending={leaving} onClick={leave}>Salir</Button>}
          </div>
        )}

        <SoundControls className="max-lg:ml-auto lg:-mr-2 lg:ml-2" />
        {/* Mientras no se sabe quién juega puede no haber nada que abrir, pero su lugar ya está apartado. */}
        <Button variant="ghost" size="sm" aria-haspopup="dialog" onClick={() => setMenuOpen(true)} className={cx("mr-hang lg:hidden", !account && nav.length === 0 && "invisible")}>Menú</Button>
      </div>
      <Notice tone="error" className="mx-auto w-page pb-3">{!menuOpen && failure}</Notice>

      <Dialog open={menuOpen} onClose={closeMenu} title="Menú" locked={leaving}>
        <nav aria-label="Secciones" className="-mx-3 grid">
          {nav.map(item => {
            const current = isCurrent(item, pathname);
            return (
              <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined} onClick={closeMenu} className={cx(LINK, "px-3 py-3 font-medium pressed:bg-raised", current ? "text-text" : "text-subtle")}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        {account && (
          <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
            {user ? <Player user={user} /> : action}
            {user && onLogout && <Button pending={leaving} onClick={leave}>Salir</Button>}
          </div>
        )}
        <Notice tone="error">{menuOpen && failure}</Notice>
      </Dialog>
    </header>
  );
}
