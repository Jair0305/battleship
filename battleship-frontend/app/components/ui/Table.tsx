import type { Key, ReactNode } from "react";
import { cx } from "./cx";
import { OwnMark } from "./List";

export interface TableColumn<Row> {
  /** Encabezado. No parte renglón, así que en móvil es lo que ocupa la columna. */
  label: string;
  value: (row: Row) => ReactNode;
  /**
   * `number`, el normal, va a la derecha. `name` crece, parte renglón y nombra su fila: una por tabla.
   * `place` es el lugar en la clasificación.
   */
  kind?: "number" | "name" | "place";
  /** La cifra por la que se ordena. */
  strong?: boolean;
  /** Sobra en móvil: ahí no se muestra. */
  wideOnly?: boolean;
}

export interface TableProps<Row> {
  /** Nombre para lectores de pantalla cuando el título de la sección no basta. */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  /** Cuál es la fila de quien mira. */
  isOwn?: (row: Row) => boolean;
  className?: string;
}

const KINDS = {
  number: "whitespace-nowrap text-right tabular-nums",
  name: "w-full text-left wrap-anywhere",
  place: "whitespace-nowrap text-left tabular-nums text-subtle",
};

/** Cifras que se comparan por columna, como una clasificación. Si cada fila lleva botones o un detalle, es `List`. */
export function Table<Row>({ columns, rows, rowKey, isOwn, className, ...rest }: TableProps<Row>) {
  const cell = ({ kind = "number", wideOnly }: TableColumn<Row>, ...more: (string | false | undefined)[]) =>
    cx("pl-2 align-baseline first:pl-0 sm:pl-8 sm:first:pl-0", KINDS[kind], wideOnly && "max-sm:hidden", ...more);

  return (
    <table {...rest} className={cx("w-full border-collapse", className)}>
      <thead>
        <tr className="border-b border-line text-small text-subtle">
          {columns.map(column => <th key={column.label} scope="col" className={cell(column, "pb-2 font-medium")}>{column.label}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map(row => {
          const own = isOwn?.(row);
          return (
            <tr key={rowKey(row)} aria-current={own || undefined}>
              {columns.map(column =>
                column.kind === "name"
                  ? <th key={column.label} scope="row" className={cell(column, "py-3", own ? "font-semibold" : "font-normal")}>{column.value(row)}{own && <OwnMark />}</th>
                  : <td key={column.label} className={cell(column, "py-3", column.strong && "font-semibold")}>{column.value(row)}</td>,
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
