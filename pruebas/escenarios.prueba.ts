import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { LUGARES } from '../servidor/mundo.ts';

test('escenarios: cada lugar tiene imagen de día y de noche', () => {
  assert.deepEqual(readdirSync(new URL('../cliente/publico/assets/escenarios', import.meta.url)).sort(),
    LUGARES.flatMap(([id]) => [`${id}-dia.webp`, `${id}-noche.webp`]).sort());
});
