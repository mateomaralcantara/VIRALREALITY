import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hablar, nombrado, type Memoria } from '../motores/dialogo.ts';

const m: Memoria = { yo: { nombre: 'Alma Serrano', papel: 'Antropóloga forense', lugarId: 'cafe' }, vengoDe: 'museo', charlas: 0, tick: 600,
  vistos: [{ nombre: 'Rafael Montes', lugarId: 'museo', tick: 500 }, { nombre: 'Eva Jiménez', lugarId: 'cafe', tick: 590 }], casos: [] };
const di = (texto: string, x: Partial<Memoria> = {}) => hablar({ ...m, ...x }, { de: 'Leo Prueba', texto }, () => 0.5);

test('diálogo: contesta con lo que vivió', () => {
  assert.equal(di('¿Has visto a Rafael?'), 'Vi llegar a Rafael Montes a el museo hace un par de horas.'.replace('a el', 'al'));
  assert.equal(di('¿A quién viste?'), 'Vi llegar a Eva Jiménez al café hace un rato.');
  assert.equal(di('¿A quién viste?', { vistos: [] }), 'No he visto llegar a nadie, y me fijo mucho.');
  assert.equal(di('¿De dónde vienes?'), 'Vengo del museo.');
  assert.match(di('Hola'), /Buenos días, Leo/); assert.doesNotMatch(di('Hola', { charlas: 3 }), /Soy Alma/);
  assert.match(di('¿Quién eres?'), /Antropóloga forense/);
});
test('diálogo: con un caso abierto no adelanta coartadas y nunca nombra a quien no vio', () => {
  const casos = [{ codigo: 'VR-1', lugarId: 'museo', abierto: true, acusado: null }];
  assert.match(di('¿Dónde estabas?', { casos }), /expediente/);
  assert.match(di('¿Quién fue el culpable?', { casos }), /del museo sigue sin resolverse\. Vi llegar a Rafael Montes/);
  for (let i = 0; i < 300; i++) {
    const t = hablar({ ...m, casos, vistos: [] }, i % 2 ? { de: 'Leo Prueba', texto: ['hola', 'ya veo', '¿y tú?'][i % 3]! } : null, Math.random);
    assert.ok(t.length < 160); assert.doesNotMatch(t, /Vi llegar|undefined| a el | de el /);
  }
});
test('diálogo: reconoce su nombre aunque falte la tilde', () => { assert.ok(nombrado('oscar, ven', 'Óscar León')); assert.ok(!nombrado('el alma', 'Eva Jiménez')); });
