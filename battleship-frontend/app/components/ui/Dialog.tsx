"use client";

import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { CloseIcon } from "./icons";
import { cue } from "./sound/cue";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex='-1'])";

const isShown = (element: Element) => element.getClientRects().length > 0;

/** El navegador deja salir el foco a su propia barra; aquí da la vuelta dentro del diálogo. */
function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
  const dialog = event.currentTarget;
  const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element => element.tabIndex >= 0 && isShown(element));
  const first = stops[0];
  const last = stops[stops.length - 1];
  const edge = event.shiftKey ? first : last;
  if (!first || (document.activeElement !== edge && !(event.shiftKey && document.activeElement === dialog))) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

/** Las secciones, diálogos o páginas que rodean a un elemento, de dentro hacia fuera. */
function placesAround(element: Element | null) {
  const places: HTMLElement[] = [];
  for (let next = element; next; next = next.parentElement) {
    if (next instanceof HTMLElement && next.matches("section[aria-labelledby], dialog, main")) places.push(next);
  }
  return places;
}

/** Si quien abrió el diálogo desapareció con lo que se confirmó, el foco va a lo más cercano que siga ahí. */
function recoverFocus(places: HTMLElement[]) {
  // Sin a quién devolverlo, el navegador lo deja un momento en el diálogo ya cerrado y luego lo suelta.
  const focused = document.activeElement;
  if (focused && focused !== document.body && isShown(focused)) return;
  const place = places.find(isShown);
  if (!place) return;
  if (!place.hasAttribute("tabindex")) {
    place.tabIndex = -1;
    place.addEventListener("blur", () => place.removeAttribute("tabindex"), { once: true });
  }
  place.focus({ preventScroll: true });
}

export interface DialogProps {
  /** Déjalo montado y cambia `open`: así el foco vuelve a quien lo abrió o, si ya no está, a su sección. */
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
    const around = placesAround(document.activeElement);
    dialog.showModal();
    cue("open");
    // En táctil, enfocar un campo abriría el teclado encima antes de poder leer nada.
    const wanted = initialFocus?.current;
    const opensKeyboard = wanted?.matches("input, textarea") && matchMedia("(pointer: coarse)").matches;
    (wanted && !opensKeyboard ? wanted : dialog).focus();
    return () => {
      // El navegador devuelve el foco a quien lo abrió. Se revisa después, cuando la página ya terminó de cambiar.
      dialog.close();
      cue("close");
      queueMicrotask(() => recoverFocus(around));
    };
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
