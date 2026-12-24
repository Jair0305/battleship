"use client";

import type { ReactNode } from "react";
import { Button, Dialog } from "../ui";

/** Asks before losing a match. Keep it on the page and change `open`: that is how the focus finds its way back. */
export function ConfirmDialog({
  open,
  title,
  confirm = title,
  children,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  /** What the button that loses the match says. */
  confirm?: string;
  /** What happens if they go on. */
  children: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={children}
      closeOnOutsideClick={false}
      actions={(
        <>
          <Button onClick={onClose}>Seguir jugando</Button>
          <Button variant="danger" onClick={() => { onClose(); onConfirm(); }}>{confirm}</Button>
        </>
      )}
    />
  );
}
