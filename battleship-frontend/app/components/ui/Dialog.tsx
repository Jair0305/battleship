"use client";

import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { CloseIcon } from "./icons";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex='-1'])";

/** El navegador deja salir el foco a su propia barra; aquí da la vuelta dentro del diálogo. */
function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
  const dialog = event.currentTarget;
  const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0);
  const first = stops[0];
  const last = stops[stops.length - 1];
  const edge = event.shiftKey ? first : last;
  if (!first || (document.activeElement !== edge && !(event.shiftKey && document.activeElement === dialog))) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

export interface DialogProps {
  /** Déjalo montado y cambia `open`: así el foco vuelve a donde estaba. */
  open: boolean;
  onClose: () => void;
  title: string;
  /** Lo que hay que saber antes de decidir. Un lector de pantalla lo lee al abrir, después del título. */
  description?: ReactNode;
  children?: ReactNode;
  /** Botones al pie. El que confirma va al final. */
  actions?: ReactNode;
  /** Un clic fuera también cierra. Ponlo en `false` si confirma algo que no se puede deshacer o si hay un formulario. */
  closeOnOutsideClick?: boolean;
  /** Mientras se envía algo no se puede cerrar. */
  locked?: boolean;
  /** Qué recibe el foco al abrir. Si falta, el diálogo mismo, para que se lea el título primero. */
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
}

export function Dialog({ open, onClose, title, description, children, actions, closeOnOutsideClick = true, locked = false, initialFocus, className }: DialogProps) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    // En táctil, enfocar un campo abriría el teclado encima antes de poder leer nada.
    const wanted = initialFocus?.current;
    const opensKeyboard = wanted?.matches("input, textarea") && matchMedia("(pointer: coarse)").matches;
    (wanted && !opensKeyboard ? wanted : dialog).focus();
    return () => dialog.close();
  }, [open, initialFocus]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onKeyDown={event => {
        if (event.key === "Tab") keepFocusInside(event);
        // Bloqueado, Escape ni siquiera llega al navegador, que a la segunda vez cerraría sin preguntar.
        else if (event.key === "Escape" && locked) event.preventDefault();
      }}
      onCancel={event => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!locked) onClose();
      }}
      onClose={event => {
        // El gesto de volver de Android puede cerrarlo sin pasar por onCancel.
        const dialog = event.currentTarget;
        if (event.target !== dialog || !open || dialog.open) return;
        if (locked) dialog.showModal();
        else onClose();
      }}
      onPointerDown={event => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={event => {
        if (event.target === event.currentTarget && pressedOutside.current && closeOnOutsideClick && !locked) onClose();
      }}
      className={cx(
        "m-auto [--segmented-track:var(--color-page)] max-h-dialog w-dialog max-w-none overflow-y-auto overscroll-contain rounded-card bg-surface p-0 text-text backdrop:bg-backdrop focus-visible:outline-none open:animate-dialog-in open:backdrop:animate-fade-in max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <div className="grid gap-4 p-6 max-sm:px-gutter">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="min-w-0 wrap-anywhere pt-1 text-title-sm">{title}</h2>
          <IconButton aria-label="Cerrar" aria-disabled={locked || undefined} onClick={locked ? undefined : onClose} className="-mr-3 -mt-1"><CloseIcon /></IconButton>
        </div>
        {description && <p id={`${id}-description`} className="wrap-anywhere">{description}</p>}
        {children}
        {actions && <div className="mt-2 flex flex-wrap justify-end gap-3">{actions}</div>}
      </div>
    </dialog>
  );
}
