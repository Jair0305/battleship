import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "./cx";

export interface SectionProps extends Omit<ComponentPropsWithRef<"section">, "title"> {
  title: ReactNode;
  /** A la derecha del título: un `TextLink` o un `Button` chico. */
  action?: ReactNode;
  /** Nivel del encabezado. */
  level?: 1 | 2 | 3 | 4;
  /** `lg` si es la única de la página. */
  size?: "md" | "lg";
}

/**
 * Un título y lo suyo, sin caja ni línea. El aire entre una sección y otra lo pone quien las contiene, con
 * `gap-section`: así también pueden ir lado a lado.
 */
export function Section({ title, action, level = 2, size = "md", className, children, ...rest }: SectionProps) {
  const id = useId();
  const Heading = `h${level}` as const;
  return (
    <section {...rest} aria-labelledby={id} className={cx("min-w-0", className)}>
      {/* El título parte renglón junto a la acción, que solo baja si no cabe ni la palabra más larga. */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-6">
        <Heading id={id} className={cx("w-min min-w-0 grow break-words", size === "lg" ? "text-title" : "text-title-sm")}>{title}</Heading>
        {/* El margen negativo la deja fuera de la cuenta del alto: el contenido empieza igual con ella o sin ella. */}
        {action != null && <div className="-my-4 shrink-0 text-control">{action}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
