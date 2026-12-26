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

interface SwitchIconProps extends IconProps {
  /** Apagado lleva una cruz: no se dice solo con el color. */
  off?: boolean;
}

const OFF = <path d="m12.6 7.4 5.2 5.2m0-5.2-5.2 5.2" />;

export function MusicIcon({ off, ...props }: SwitchIconProps) {
  return <Icon {...props}>
    <circle cx="5" cy="14.9" r="2.9" fill="currentColor" stroke="none" />
    {off ? <><path d="M6.6 14.6V3.2l3.9 2.6" />{OFF}</> : <>
      <path d="M6.6 14.6V4.5l9.6-2v10.2" />
      <circle cx="14.6" cy="12.9" r="2.9" fill="currentColor" stroke="none" />
    </>}
  </Icon>;
}

export function SpeakerIcon({ off, ...props }: SwitchIconProps) {
  return <Icon {...props}>
    <path d="M1.8 7h3.4L10 3v14l-4.8-4H1.8z" fill="currentColor" stroke="none" />
    {off ? OFF : <path d="M12.8 5.9a5.7 5.7 0 0 1 0 8.2" />}
  </Icon>;
}
