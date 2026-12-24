"use client";

import { memo } from "react";
import { formatClock, useSecondsLeft } from "../../lib/clock";
import { cn } from "../nightly/primitives";

/** The only thing on the page that repaints every second. */
export const Countdown = memo(function Countdown({
  until,
  urgentAt = 10,
  announce = false,
  className,
}: {
  until: number;
  urgentAt?: number;
  /** Say it aloud once when time is running out. */
  announce?: boolean;
  className?: string;
}) {
  const seconds = useSecondsLeft(until);
  const urgent = seconds <= urgentAt;
  return (
    <>
      <span role="timer" className={cn("font-mono tabular-nums", urgent && "font-bold text-night-danger", className)}>
        {formatClock(seconds)}
      </span>
      {announce && <span className="sr-only" role="status">{urgent && seconds > 0 ? `Quedan ${urgentAt} segundos.` : ""}</span>}
    </>
  );
});
