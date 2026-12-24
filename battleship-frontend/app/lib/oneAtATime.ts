/**
 * A burst of calls becomes at most two runs: the one in progress and one more afterwards,
 * so the last thing that was read is never older than the last call.
 */
export function oneAtATime(task: () => Promise<void>) {
  let running: Promise<void> | null = null;
  let again = false;
  return () => {
    if (running) again = true;
    running ??= (async () => {
      try {
        do {
          again = false;
          await task();
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  };
}
