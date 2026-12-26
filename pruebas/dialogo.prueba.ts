import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apertura } from '../cliente/movimiento.ts';
import { ROSTROS } from '../cliente/rostros.ts';
import { ELENCO } from '../motores/elenco.ts';
import { hablar, nombrado, type Memoria } from '../motores/dialogo.ts';

const m: Memoria = { yo: { nombre: 'Alma Serrano', papel: 'Antropóloga forense', lugarId: 'cafe' }, vengoDe: 'museo', charlas: 0, tick: 600, oficio: 'criminalista', presentes: ['Óscar León'], ausentes: ['Bruno Castillo'],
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
test('diálogo: pregunta por ausentes y contesta con sinceridad si no los vio', () => {
  assert.equal(hablar(m, null, () => 0), 'Óscar, ¿has visto a Bruno?');
  assert.match(di('Alma, ¿has visto a Bruno?'), /Bruno.*(no le he visto|no nos hemos cruzado)/);
});
test('labios: las vocales abren la boca y las pausas la cierran', () => { assert.deepEqual([...'mai, '].map(apertura), [0, 2, 1, 0, 0]); });
test('rostros: las cuarenta caras están medidas y en su sitio', () => {
  for (const { id } of ELENCO) {
    const r = ROSTROS[id]!; assert.ok(r, id);
    assert.ok(r.boca[0][0] < r.boca[1][0] && r.boca[2][1] < r.barbilla[1], id);
    for (const [, , sup, inf] of r.ojos) assert.ok(sup[1] <= inf[1] && inf[1] < r.boca[2][1], id);
  }
});
test('diálogo: reconoce su nombre aunque falte la tilde', () => { assert.ok(nombrado('oscar, ven', 'Óscar León')); assert.ok(!nombrado('el alma', 'Eva Jiménez')); });
