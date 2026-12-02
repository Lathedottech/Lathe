'use client';

import { useEffect, useState } from 'react';
import { countUpValue } from '../../lib/dashboard-view';

/**
 * A number that counts up from 0 to `value` on load. It shows the final number from the first
 * render, so a visitor without JavaScript still reads the right value. Under reduced motion it
 * never animates.
 */
export function CountUp({
  value,
  durationMs = 900,
}: {
  readonly value: number;
  readonly durationMs?: number;
}) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const next = countUpValue(value, now - start, durationMs);
      setShown(next);
      if (now - start < durationMs) frame = requestAnimationFrame(tick);
    };
    setShown(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return <span>{shown}</span>;
}
