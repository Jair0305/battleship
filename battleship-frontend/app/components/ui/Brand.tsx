/* eslint-disable @next/next/no-img-element -- Son SVG de marca con medidas fijas; next/image no los optimiza. */
import { cx } from "./cx";

/** Mínimos que puso Diego. Por debajo de ellos la marca no se lee. */
const MIN_LOGO = 210;
const MIN_TILE = 32;

export interface LogoProps {
  /** Ancho en px. Nunca menos de 210. */
  width?: number;
  className?: string;
}

/** Cuadro y nombre. Deja libre alrededor la mitad del alto del cuadro. */
export function Logo({ width = 220, className }: LogoProps) {
  const size = Math.max(MIN_LOGO, width);
  return <img src="/brand/logo.svg" alt="NightlyGames" width={size} height={Math.round((size * 260) / 1663)} className={cx("shrink-0", className)} />;
}

export interface TileProps {
  /** Lado en px. Nunca menos de 32. */
  size: number;
  /** "NightlyGames" cuando está solo; vacío junto a un texto que ya lo dice, como "Ganaste". */
  alt?: string;
  className?: string;
}

/** El cuadro solo. Por debajo de 48 px usa el dibujo pensado para tamaños chicos. */
export function Tile({ size, alt = "", className }: TileProps) {
  const side = Math.max(MIN_TILE, size);
  return <img src={side < 48 ? "/brand/tile-small.svg" : "/brand/tile.svg"} alt={alt} width={side} height={side} className={cx("shrink-0", className)} />;
}
