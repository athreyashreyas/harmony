import { describe, expect, it } from 'vitest';
import { along, arrived, dashClock, LENGTHS, stale, type Trip } from '../../apps/web/src/lib/play/drive';
import { STATIONS, writeTune } from '../../apps/web/src/lib/play/radio';

const MIN = 60_000;
const trip = (minutes: number | null): Trip => ({ habitId: 'h', startedAt: 1_000_000, minutes });
const after = (min: number) => 1_000_000 + min * MIN;

describe('the Drive', () => {
  it('always offers two minutes first', () => {
    expect(LENGTHS[0]).toBe(2);
  });

  it('runs on the wall clock, so a locked phone loses nothing', () => {
    const t = trip(10);
    expect(along(t, after(5))).toBeCloseTo(0.5);
    expect(arrived(t, after(9.99))).toBe(false);
    expect(arrived(t, after(10))).toBe(true);
    expect(along(t, after(40))).toBe(1);
  });

  it('counts down on the way and up once there', () => {
    const t = trip(2);
    expect(dashClock(t, after(0))).toBe('2:00');
    expect(dashClock(t, after(0) + 500)).toBe('2:00');
    expect(dashClock(t, after(1.5))).toBe('0:30');
    expect(dashClock(t, after(2))).toBe('2:00');
    expect(dashClock(t, after(3))).toBe('3:00');
  });

  it('counts up on the open road and never arrives', () => {
    const t = trip(null);
    expect(dashClock(t, after(75))).toBe('1:15:00');
    expect(arrived(t, after(600))).toBe(false);
    expect(along(t, after(10))).toBeCloseTo(0.5);
    expect(along(t, after(170))).toBeLessThan(1);
  });

  it('survives a clock that has gone backwards', () => {
    expect(along(trip(2), after(-5))).toBe(0);
    expect(dashClock(trip(2), after(-5))).toBe('2:00');
  });

  it('lets a forgotten trip go', () => {
    expect(stale(trip(25), after(100))).toBe(false);
    expect(stale(trip(25), after(206))).toBe(true);
  });
});

describe('the radio', () => {
  const rnd = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  it('has four stations with a dial position each', () => {
    expect(new Set(STATIONS.map((s) => s.freq)).size).toBe(4);
  });

  it('writes tunes that stay in the station key and leave room to breathe', () => {
    for (const st of STATIONS) {
      const allowed = new Set(st.scale.map((m) => (440 * 2 ** ((m - 69) / 12)).toFixed(2)));
      for (let seed = 1; seed < 40; seed++) {
        const tune = writeTune(st.scale, rnd(seed * 7919));
        expect(tune).toHaveLength(64);
        const notes = tune.filter((n) => n != null);
        expect(notes.length).toBeLessThan(40);
        for (const n of notes) expect(allowed.has(n.f.toFixed(2))).toBe(true);
      }
    }
  });

  it('keeps every note a station plays audible, short of silly, and in range', () => {
    for (const st of STATIONS) {
      const r = rnd(4242);
      const tune = writeTune(st.scale, r);
      for (let n = 0; n < 16 * 16; n++) {
        const bar = Math.floor(n / 16);
        st.step({
          i: n % 16,
          bar,
          chord: st.chart[Math.floor(bar / st.hold) % st.chart.length],
          len: 60 / st.bpm / 4,
          rnd: r,
          tune,
          play: (x) => {
            expect(x.f).toBeGreaterThan(20);
            expect(x.f).toBeLessThan(12_000);
            expect(x.d).toBeGreaterThan(0);
            expect(x.gain ?? 0.5).toBeLessThanOrEqual(1);
          },
        });
      }
    }
  });
});
