import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { ELENCO } from '../motores/elenco.ts';
import { RASGOS } from '../motores/reglas.ts';

test('elenco: cada apariencia tiene sus dos imágenes y rasgos que existen', () => {
  const imagenes = readdirSync(new URL('../cliente/publico/assets/elenco', import.meta.url)).sort();
  assert.deepEqual(imagenes, ELENCO.flatMap((x) => [`${x.id}-cara.webp`, `${x.id}.webp`]).sort());
  for (const x of ELENCO) assert.ok(RASGOS.calzado.includes(x.calzado) && RASGOS.fibra.includes(x.fibra) && x.edad >= 18, x.id);
  assert.equal(new Set(ELENCO.map((x) => x.nombre)).size, ELENCO.length);
  // Un rasgo que solo tuviera una persona la delataría sin investigar.
  for (const k of ['calzado', 'fibra'] as const) for (const valor of RASGOS[k]) assert.ok(ELENCO.filter((x) => x[k] === valor).length >= 2, valor);
});
