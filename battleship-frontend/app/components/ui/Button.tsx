"use client";

import Link from "next/link";
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import { cx } from "./cx";
import { Spinner } from "./Feedback";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonLook {
  /** Un solo `primary` por zona. `danger` es para lo que no se puede deshacer. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Ocupa todo el ancho disponible. */
  wide?: boolean;
}

const BASE =
  "relative inline-flex max-w-full shrink-0 select-none items-center justify-center border-control text-center font-semibold no-underline transition-colors duration-fast disabled:cursor-not-allowed disabled:border-transparent disabled:bg-raised disabled:text-subtle";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-action text-on-action can-hover:bg-action-hover pressed:bg-action-pressed",
  secondary: "border-control-line bg-surface text-text can-hover:bg-raised pressed:bg-line",
  ghost: "border-transparent bg-transparent text-text can-hover:bg-raised pressed:bg-line",
  danger: "border-danger-line bg-transparent text-danger can-hover:bg-danger-wash pressed:border-danger pressed:bg-danger-wash",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-control-sm rounded-control-sm px-3 text-small leading-tight",
  md: "min-h-control rounded-control px-4 text-control leading-tight",
  lg: "min-h-control-lg rounded-control-lg px-6 text-body leading-tight",
};

function look({ variant = "secondary", size = "md", wide }: ButtonLook, className?: string) {
  return cx(BASE, VARIANTS[variant], SIZES[size], wide && "w-full", className);
}

/** La etiqueta sigue en su sitio mientras se espera, aunque no se vea: así la caja no cambia y el nombre tampoco. */
function Label({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  return <span className={cx("inline-flex items-center justify-center gap-2 py-1", hidden && "animate-wait-out")}>{children}</span>;
}

const ignore = (event: MouseEvent) => event.preventDefault();

export interface ButtonProps extends ButtonLook, ComponentPropsWithRef<"button"> {
  /** Ya se envió: gira, conserva el foco y no acepta otro clic. */
  pending?: boolean;
}

export function Button({ variant, size, wide, pending = false, type = "button", className, children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-busy={pending || undefined}
      aria-disabled={pending || rest["aria-disabled"]}
      onClick={pending ? ignore : onClick}
      className={cx(look({ variant, size, wide }, className), pending && "cursor-progress")}
    >
      <Label hidden={pending}>{children}</Label>
      {pending && <span className="absolute inset-0 grid animate-wait-in place-items-center"><Spinner /></span>}
    </button>
  );
}

export interface ButtonLinkProps extends ButtonLook, ComponentPropsWithRef<typeof Link> {}

/** Para ir a otra página. Si no cambia la dirección, es un `Button`. */
export function ButtonLink({ variant, size, wide, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link {...rest} className={look({ variant, size, wide }, className)}>
      <Label>{children}</Label>
    </Link>
  );
}

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "aria-label"> {
  /** Qué hace. Es el único nombre que tiene el botón. */
  "aria-label": string;
}

export function IconButton({ type = "button", className, ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx(
        "grid h-control-sm w-control-sm shrink-0 place-items-center rounded-control-sm text-subtle transition-colors duration-fast can-hover:bg-raised can-hover:text-text pressed:bg-line pressed:text-text disabled:cursor-not-allowed disabled:text-line-strong aria-disabled:cursor-not-allowed aria-disabled:text-line-strong",
        className,
      )}
    />
  );
}
