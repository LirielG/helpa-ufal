import { useCallback, useEffect, useState } from "react";

/**
 * Seconds left until something may be done again, ticking down to 0.
 * One interval runs while the count is positive, rather than a timeout per
 * tick, so a test can advance fake timers by the whole span at once.
 */
export function useCountdown(initialSeconds = 0) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil(initialSeconds)),
  );
  const isRunning = secondsLeft > 0;

  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(
      () => setSecondsLeft((current) => Math.max(0, current - 1)),
      1000,
    );

    return () => clearInterval(interval);
  }, [isRunning]);

  const start = useCallback((seconds: number) => {
    setSecondsLeft(Math.max(0, Math.ceil(seconds)));
  }, []);

  return { secondsLeft, start };
}
