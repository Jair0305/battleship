import type { ComponentPropsWithRef } from "react";
import { cx } from "./cx";

/**
 * Superficie para elegir modo y para formularios. Una sección normal no lleva tarjeta: es un título y su lista.
 */
export function Card({ className, ...rest }: ComponentPropsWithRef<"section">) {
  return <section {...rest} className={cx("rounded-card [--segmented-track:var(--color-page)] bg-surface p-card", className)} />;
}
