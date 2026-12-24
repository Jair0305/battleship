import type { ButtonHTMLAttributes } from "react";

export type NightlyVariant = "primary" | "secondary" | "ghost" | "danger";
export type NightlySize = "sm" | "md" | "lg";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function GameButton({
  variant = "primary",
  size = "md",
  pending = false,
  className,
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: NightlyVariant;
  size?: NightlySize;
  /** Waiting for the answer: same size, label and focus, but it does nothing. */
  pending?: boolean;
}) {
  return (
    <button
      type={props.type ?? "button"}
      className={cn(gameButtonClassName(variant, size), className)}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
        else onClick?.(event);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function gameButtonClassName(variant: NightlyVariant = "primary", size: NightlySize = "md") {
  return cn(
    "nightly-button inline-flex min-h-11 items-center justify-center gap-2 rounded-night-sm border font-mono text-xs font-semibold uppercase tracking-[0.13em] disabled:cursor-not-allowed disabled:opacity-40",
    buttonSizeClass(size),
    variant === "primary" && "nightly-button-key border-night-accent/60 bg-night-accent text-night-accent-ink hover:bg-night-accent-strong",
    variant === "secondary" && "border-white/10 bg-[#171713] text-night-text shadow-night-inner hover:border-night-accent/45 hover:text-night-accent",
    variant === "ghost" && "border-transparent bg-transparent text-night-muted hover:border-white/10 hover:bg-white/[0.04] hover:text-night-text",
    variant === "danger" && "border-night-danger/45 bg-night-danger/10 text-[#ffdadd] hover:border-night-danger/70 hover:bg-night-danger/20",
  );
}

function buttonSizeClass(size: NightlySize) {
  if (size === "sm") return "px-2.5 py-1.5";
  if (size === "lg") return "px-5 py-3";
  return "px-3.5 py-2.5";
}
