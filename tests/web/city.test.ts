import { describe, expect, it } from 'vitest';
import { buildingsFor, floorsLeft, floorsOf, HOUSE_FLOORS, MAX_FLOORS, toppedOutBetween } from '../../apps/web/src/lib/play/city';
import { lightAt, moonAt, sceneHour, sunAt } from '../../apps/web/src/lib/play/scene/sky';

const built = (points: number) =>
  buildingsFor('a', points)
    .filter((b) => b.style !== 'house')
    .reduce((n, b) => n + b.built, 0);

describe('the city', () => {
  it('opens every district with a finished house and something on the way up', () => {
    const [house, first, ...rest] = buildingsFor('a', 0);
    expect(house).toMatchObject({ style: 'house', done: true, built: HOUSE_FLOORS });
    expect(first).toMatchObject({ built: 0, done: false });
    expect(rest).toHaveLength(0);
  });

  it('puts up exactly one floor per point, however many there are', () => {
    for (const p of [0, 1, 4, 5, 63, 400, 2500]) expect(built(p)).toBe(p);
  });

  it('never takes a floor or a building away as points grow', () => {
    let before = buildingsFor('a', 0);
    for (let p = 1; p < 600; p++) {
      const now = buildingsFor('a', p);
      expect(now.length).toBeGreaterThanOrEqual(before.length);
      before.forEach((b, i) => {
        expect(now[i].id).toBe(b.id);
        expect(now[i].name).toBe(b.name);
        expect(now[i].built).toBeGreaterThanOrEqual(b.built);
      });
      before = now;
    }
  });

  it('always has one building still rising, with a roof in reach', () => {
    for (let p = 0; p < 300; p++) {
      const open = buildingsFor('a', p).filter((b) => !b.done);
      expect(open).toHaveLength(1);
      expect(floorsLeft(open[0])).toBeGreaterThan(0);
      expect(floorsLeft(open[0])).toBeLessThanOrEqual(MAX_FLOORS);
    }
    for (let n = 0; n < 60; n++) expect(floorsOf(n)).toBeGreaterThanOrEqual(4);
  });

  it('says when a job puts the roof on, and only then', () => {
    expect(toppedOutBetween('a', 0, 3)).toBeNull();
    expect(toppedOutBetween('a', 3, 4)?.floors).toBe(4);
    expect(toppedOutBetween('a', 3, 5)?.floors).toBe(4);
    expect(toppedOutBetween('a', 4, 4)).toBeNull();
    expect(toppedOutBetween('a', 5, 4)).toBeNull();
  });

  it('dates a finished building from the running total', () => {
    const list = buildingsFor('a', 11, (total) => `day-${total}`);
    expect(list[1].toppedOn).toBe('day-4');
    expect(list[2].toppedOn).toBe('day-10');
    expect(list[3].toppedOn).toBeNull();
  });
});

describe('the sky', () => {
  it('has a light for every hour, with the sun or moon in it but never both', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const l = lightAt(h);
      for (const c of [...l.sky, l.near, l.window]) for (const v of c) expect(v).toBeGreaterThanOrEqual(0);
      expect(sunAt(h) != null && moonAt(h) != null).toBe(false);
    }
  });

  it('keeps each half of the couple to its own part of the day', () => {
    const at = (h: number) => new Date(2026, 5, 1, h, 0);
    expect(sceneHour(at(12), false)).toBe(12);
    expect(sceneHour(at(23), false)).toBeCloseTo(17.9);
    expect(sceneHour(at(23), true)).toBe(23);
    expect(sceneHour(at(12), true)).toBeCloseTo(19.2);
  });
});
