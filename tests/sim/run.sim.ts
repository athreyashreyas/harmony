// Prints the pacing table for every player. Not part of the test suite; run it
// after changing a rule:
//   npx vitest run --config tests/sim/vitest.config.ts
import { it } from 'vitest';
import { live, pacing, PERSONAS } from './players';
it('sim', () => {
  const [n, of] = (process.env.SHARD ?? '0/1').split('/').map(Number);
  const rows = PERSONAS.filter((_, i) => i % of === n).map((p) => {
    const xs = [1, 2, 3].map((s) => pacing(live(p, 180, s)));
    const out: Record<string, number | string> = { who: p.id };
    for (const k of Object.keys(xs[0]) as Array<keyof (typeof xs)[0]>) {
      const v = xs.map((x) => x[k]).filter((x) => !Number.isNaN(x));
      out[k] = +(v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)).toFixed(2);
    }
    return out;
  });
  const keys = Object.keys(rows[0]);
  console.log([keys.join('\t'), ...rows.map((r) => keys.map((k) => r[k]).join('\t'))].join('\n'));
}, 120000);
