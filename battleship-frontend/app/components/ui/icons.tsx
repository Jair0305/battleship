import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Trazo grueso y extremos planos, como los rasgos del logo. Acompañan a una acción que ya tiene
 * nombre, así que siempre van ocultos para lectores de pantalla.
 */
interface IconProps {
  /** Lado en px. */
  size?: number;
  className?: string;
}

function Icon({ size = 20, className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      {children}
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return <Icon {...props}><path d="m4.5 4.5 11 11m0-11-11 11" /></Icon>;
}

export function ChevronDownIcon(props: IconProps) {
  return <Icon {...props}><path d="m4.5 7.5 5.5 5.5 5.5-5.5" /></Icon>;
}
