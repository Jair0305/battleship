"use client";

import { isValidElement, useContext, useEffect, useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "./cx";
import { FieldContext } from "./fieldLink";
import { ChevronDownIcon } from "./icons";
import { Segmented } from "./Segmented";
import { cue } from "./sound/cue";

export interface FieldProps {
  /** Siempre a la vista. */
  label: ReactNode;
  /** Lo que hace falta saber antes de escribir o elegir. Si cambia con lo elegido, se anuncia. */
  help?: ReactNode;
  /** Qué pasó y qué hacer. Marca el campo y queda unido a él. */
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Une etiqueta, ayuda y error con el `TextInput`, `Select` o `Segmented` que lleva dentro. */
export function Field({ label, help, error, children, className }: FieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  // `htmlFor` solo puede señalar un control. A un grupo de opciones lo nombra este texto, por su id.
  const group = isValidElement(children) && children.type === Segmented;
  const Label = group ? "span" : "label";
  const wrong = Boolean(error);

  useEffect(() => {
    if (wrong) cue("error");
  }, [wrong]);

  return (
    <div className={cx("grid content-start gap-2", className)}>
      <Label id={labelId} htmlFor={group ? undefined : id} className="justify-self-start text-small font-medium">{label}</Label>
      <FieldContext value={{ id, labelId, describedBy: cx(errorId, helpId) || undefined, invalid: wrong }}>{children}</FieldContext>
      {error && <p id={errorId} className="text-small text-danger">{error}</p>}
      {help && <p id={helpId} aria-live="polite" className="text-small text-subtle">{help}</p>}
    </div>
  );
}

/** Lo que el campo le pone al control. Lo que se pase a mano manda. */
function useFieldLink(props: { id?: string; "aria-describedby"?: string; "aria-invalid"?: ComponentPropsWithRef<"input">["aria-invalid"] }) {
  const field = useContext(FieldContext);
  return {
    id: props.id ?? field?.id,
    "aria-describedby": cx(field?.describedBy, props["aria-describedby"]) || undefined,
    "aria-invalid": props["aria-invalid"] ?? (field?.invalid || undefined),
  };
}

const BOX = "transition-colors duration-fast disabled:cursor-not-allowed disabled:border-transparent disabled:bg-raised disabled:text-subtle disabled:opacity-100 aria-[invalid=true]:border-danger";

export type TextInputProps = ComponentPropsWithRef<"input">;

/** Va dentro de un `Field`. Suelto, necesita `aria-label`. */
export function TextInput({ type = "text", className, ...rest }: TextInputProps) {
  return (
    <input
      {...rest}
      {...useFieldLink(rest)}
      type={type}
      className={cx(BOX, "h-field w-full min-w-0 rounded-control border-field border-line-strong bg-transparent px-3 text-body text-text placeholder:text-subtle", className)}
    />
  );
}

export type SelectSize = "sm" | "md" | "lg" | "field";

export interface SelectProps extends Omit<ComponentPropsWithRef<"select">, "size"> {
  /** Dentro de un `Field` mide lo que un campo; suelto, lo que un botón mediano. */
  size?: SelectSize;
}

const SELECT_SIZES: Record<SelectSize, string> = {
  sm: "h-control-sm rounded-control-sm pl-3 pr-8 text-small font-semibold touch:text-body",
  md: "h-control rounded-control pl-4 pr-10 text-control font-semibold touch:text-body",
  lg: "h-control-lg rounded-control-lg pl-4 pr-10 text-body font-semibold",
  field: "h-field rounded-control pl-3 pr-10 text-body",
};

/** El nativo, con el aspecto de un botón secundario. Suelto, necesita `aria-label`. */
export function Select({ size, className, children, ...rest }: SelectProps) {
  const inField = useContext(FieldContext) !== null;
  const box = size ?? (inField ? "field" : "md");
  return (
    <span className={cx("relative inline-flex max-w-full", box === "field" && "w-full", className)}>
      <select
        {...rest}
        {...useFieldLink(rest)}
        className={cx(BOX, "w-full min-w-0 cursor-pointer appearance-none truncate border-control border-control-line bg-surface text-text can-hover:bg-raised pressed:bg-line", SELECT_SIZES[box])}
      >
        {children}
      </select>
      <ChevronDownIcon size={16} className={cx("pointer-events-none absolute inset-y-0 my-auto text-subtle", box === "sm" ? "right-2" : "right-3")} />
    </span>
  );
}
