import { cx } from "./cx";

const GAMES = [
  { href: "https://minesweeper.nightly.mx", label: "Buscaminas" },
  { href: "https://battleship.nightly.mx", label: "Battleship" },
];

/** Al pie de la entrada, el lobby y las páginas de consulta. No va en una partida. */
export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer className={cx("mx-auto flex w-page flex-wrap items-center gap-x-6 py-6 text-small text-subtle", className)}>
      <span>NightlyGames</span>
      <nav aria-label="Juegos de NightlyGames" className="flex flex-wrap gap-x-6">
        {GAMES.map(game => (
          <a key={game.href} href={game.href} className="inline-flex items-center rounded-control-sm transition-colors duration-fast can-hover:text-text pressed:text-text touch:min-h-control">{game.label}</a>
        ))}
      </nav>
    </footer>
  );
}
