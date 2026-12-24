import type { ReactNode } from "react";
import { cx } from "./cx";

/** Giro solo, sin texto. Quien lo usa dice qué se espera: un botón con `pending` o `Loading`. */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("ui-spinner block h-5 w-5 shrink-0", className)} />;
}

export interface LoadingProps {
  /** Qué se está cargando, en pocas palabras: "Cargando mesas". */
  label?: string;
  className?: string;
}

export function Loading({ label = "Cargando", className }: LoadingProps) {
  return (
    <div role="status" className={cx("flex items-center justify-center gap-3 py-12 text-subtle", className)}>
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export interface EmptyProps {
  /** Una frase útil: qué falta y qué se puede hacer. */
  children: ReactNode;
  /** Un botón, si hay algo que hacer. */
  action?: ReactNode;
  className?: string;
}

export function Empty({ children, action, className }: EmptyProps) {
  return (
    <div className={cx("grid justify-items-start gap-4 py-4", className)}>
      <p className="text-subtle">{children}</p>
      {action}
    </div>
  );
}
