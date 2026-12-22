import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@harmony/shared': resolve(__dirname, '../../packages/shared/src/index.ts') } },
  test: { globals: true, environment: 'node', root: resolve(__dirname, '../..'), include: ['tests/sim/*.sim.ts'] },
});
