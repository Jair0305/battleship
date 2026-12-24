import type { ReactNode } from "react";
import { cx } from "./cx";

export interface ListProps {
  /** Con orden que importa, como una clasificación. */
  ordered?: boolean;
  /** Nombre para lectores de pantalla cuando el título de la sección no basta. */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children?: ReactNode;
  className?: string;
}

export function List({ ordered, className, children, ...rest }: ListProps) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag {...rest} role="list" className={cx("divide-y divide-line", className)}>
      {children}
    </Tag>
  );
}

export interface ListRowProps {
  title?: ReactNode;
  detail?: ReactNode;
  /** Antes del título: el lugar en la clasificación, por ejemplo. */
  lead?: ReactNode;
  /** A la derecha: un botón o una cifra. Si no cabe, baja de renglón. */
  action?: ReactNode;
  className?: string;
}

export function ListRow({ title, detail, lead, action, className }: ListRowProps) {
  return (
    <li className={cx("flex flex-wrap items-center gap-x-4 gap-y-2 py-3", className)}>
      {lead != null && <span className="min-w-5 shrink-0 tabular-nums text-subtle">{lead}</span>}
      <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
        <div className={cx(detail != null && "font-semibold")}>{title}</div>
        {detail != null && <div className="text-small text-subtle">{detail}</div>}
      </div>
      {action != null && <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>}
    </li>
  );
}
