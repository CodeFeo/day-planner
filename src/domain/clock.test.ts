import { describe, it, expect } from 'vitest';
import { createClock } from './clock';

describe('createClock', () => {
  it('строго монотонен, даже когда системное время стоит или идёт назад', () => {
    let t = 1000;
    const clock = createClock(() => t, 300_000);
    expect(clock.nowStamp()).toBe(1000);
    expect(clock.nowStamp()).toBe(1001);
    t = 500;
    expect(clock.nowStamp()).toBe(1002);
  });

  it('не убегает в будущее дальше maxSkewMs и observe учитывает чужие метки с тем же ограничением', () => {
    let t = 10_000_000;
    const clock = createClock(() => t, 1000);
    clock.observe([t + 50_000, t + 200, 999]);
    expect(clock.nowStamp()).toBeLessThanOrEqual(t + 1001);
    const s1 = clock.nowStamp();
    expect(s1).toBeGreaterThan(t);
    t += 5000;
    expect(clock.nowStamp()).toBe(t);
  });
});
