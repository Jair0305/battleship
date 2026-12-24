import type { ReactNode } from "react";
import { cx } from "./cx";
import { Intro } from "./Intro";
import { SiteFooter } from "./SiteFooter";

export interface EntryLayoutProps {
  /** Nombre del juego. */
  game: ReactNode;
  /** Una sola frase. Si llega tarde, como la de una mesa, su lugar ya está apartado. */
  description: ReactNode;
  /** El `AccessPanel`. */
  children: ReactNode;
  className?: string;
}

/**
 * Entrada: animación, nombre del juego y una frase a la izquierda; el acceso a la derecha. En móvil, una columna.
 * Empieza a una altura fija en vez de centrarse: así no salta mientras carga ni al cambiar de pestaña.
 */
export function EntryLayout({ game, description, children, className }: EntryLayoutProps) {
  return (
    <div className={cx("flex min-h-dvh flex-col", className)}>
      <main className="mx-auto grid w-page flex-1 grid-cols-entry-narrow content-start justify-center gap-8 pb-8 pt-entry lg:grid-cols-entry lg:gap-24">
        <div className="min-w-0">
          <Intro />
          <h1 className="relative -mt-2 ml-optical-display text-display lg:-mt-4">{game}</h1>
          <p className="mt-2 min-h-12 max-w-lg text-body text-subtle lg:mt-3 lg:text-lead">{description}</p>
        </div>
        <div className="min-w-0 lg:pt-6">{children}</div>
      </main>
      <SiteFooter className="max-lg:max-w-panel" />
    </div>
  );
}
