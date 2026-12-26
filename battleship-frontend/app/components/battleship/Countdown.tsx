"use client";

import { memo } from "react";
import { formatClock, useSecondsLeft } from "../../lib/clock";
import { useTicks } from "../../sound/hooks";
import { cx } from "../ui";

/** The only thing on the page that repaints every second. */
export const Countdown = memo(function Countdown({
  until,
  urgentAt = 10,
  announce = false,
  className,
}: {
  until: number;
  urgentAt?: number;
  /** It is the time of whoever looks: when it is running out it ticks, and it is said aloud once. */
  announce?: boolean;
  className?: string;
}) {
  const seconds = useSecondsLeft(until);
  const urgent = seconds <= urgentAt;
  useTicks(announce && urgent ? seconds : null);
  return (
    <>
      <span role="timer" className={cx("tabular-nums", urgent && "text-danger", className)}>{formatClock(seconds)}</span>
      {announce && <span className="sr-only" role="status">{urgent && seconds > 0 ? `Quedan ${urgentAt} segundos.` : ""}</span>}
    </>
  );
});
