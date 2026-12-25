import Link from "next/link";
import type { ComponentPropsWithRef } from "react";
import { cx } from "./cx";

/**
 * Enlace subrayado, del tamaño del texto que lo rodea. Suelto ("Ver completa", "Volver a la mesa") crece a 44 px de
 * alto en táctil; dentro de un párrafo se queda como texto.
 */
export function TextLink({ className, ...rest }: ComponentPropsWithRef<typeof Link>) {
  return (
    <Link
      {...rest}
      className={cx(
        "inline-block rounded-control-sm text-text underline decoration-line-strong underline-offset-4 transition-colors duration-fast can-hover:decoration-text pressed:text-subtle touch:py-3 [p_&]:inline [p_&]:py-0",
        className,
      )}
    />
  );
}
