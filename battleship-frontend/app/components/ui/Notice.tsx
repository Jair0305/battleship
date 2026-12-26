"use client";

import { useEffect, type ReactNode } from "react";
import { cx } from "./cx";
import { cue } from "./sound/cue";

export interface NoticeProps {
  /** `error` interrumpe al lector de pantalla; `info` espera su turno. */
  tone?: "info" | "error";
  /** Vacío mientras no haya nada que decir. */
  children?: ReactNode;
  /** Qué hacer al respecto, por ejemplo "Reintentar". */
  action?: ReactNode;
  className?: string;
}

/**
 * Aviso en su sitio, junto a lo que lo causó. Déjalo siempre montado y cambia su texto:
 * así el lector de pantalla se entera de cada cambio. Vacío no ocupa espacio.
 */
export function Notice({ tone = "info", children, action, className }: NoticeProps) {
  const empty = children == null || children === false || children === "";
  const wrong = tone === "error" && !empty;

  useEffect(() => {
    if (wrong) cue("error");
  }, [wrong]);

  return (
    <div className={empty ? "sr-only" : cx("flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
      <div role={tone === "error" ? "alert" : "status"} className={cx("min-w-0 wrap-anywhere", tone === "error" && "text-danger")}>
        {children}
      </div>
      {!empty && action}
    </div>
  );
}
