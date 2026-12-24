"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { GameButton } from "../nightly/primitives";

/** A question with two answers. The browser keeps the focus inside and closes it with Escape. */
export function ConfirmDialog({
  title,
  children,
  confirm,
  cancel,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  // Closing it while it is still on the page returns the focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className="nightly-dialog nightly-frame-strong !m-auto rounded-night text-night-text"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="p-6">
        <h2 id={titleId} className="font-display text-2xl leading-tight">{title}</h2>
        <div id={bodyId} className="mt-3 text-sm leading-6 text-night-muted">{children}</div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <GameButton variant="secondary" onClick={onClose}>{cancel}</GameButton>
          <GameButton variant="danger" onClick={() => { onClose(); onConfirm(); }}>{confirm}</GameButton>
        </div>
      </div>
    </dialog>
  );
}
