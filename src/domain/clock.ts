export function createClock(nowFn: () => number = () => Date.now(), maxSkewMs = 300_000) {
  let lastStamp = 0;
  return {
    nowStamp(): number {
      const now = nowFn();
      const s = Math.min(Math.max(now, lastStamp + 1), now + maxSkewMs);
      lastStamp = Math.max(lastStamp, s);
      return s;
    },
    observe(stamps: number[]): void {
      const ceiling = nowFn() + maxSkewMs;
      for (const st of stamps) {
        if (Number.isFinite(st) && st > 0) {
          lastStamp = Math.max(lastStamp, Math.min(st, ceiling));
        }
      }
    }
  };
}
