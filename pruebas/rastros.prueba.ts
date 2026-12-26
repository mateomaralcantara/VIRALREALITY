import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EntradaRastros, Rasgos } from '../spec/contratos.ts';
import { azar } from '../motores/azar.ts';
import { canonico } from '../motores/reglas.ts';
import { evaluar, seContradicen, type ActividadPeriodo } from '../motores/investigacion.ts';
import { ELENCO } from '../motores/elenco.ts';
import { compromiso, generarRastros, RASGOS } from '../motores/rastros.ts';

const caso = (n: number) => {
  const r = azar(`caso${n}`);
  // Diez apariencias distintas del elenco real, para medir el equilibrio que tendrá el juego.
  const caras = r.mezclar(ELENCO).slice(0, 10);
  const gente = caras.map((c, i) => ({ id: `p${i}`, rasgos: { calzado: c.calzado, fibra: c.fibra, gremio: r.uno(RASGOS.gremio) } }));
  const entrada: EntradaRastros = {
    decisiones: { categoria: 'sustraccion', enfoque: r.uno(['rapido', 'paciente', 'con_complice'] as const),
      encubrimiento: r.mezclar(['coartada', 'degradar_rastro', 'desviar_sospecha'] as const).slice(0, r.entre(0, 3)) },
    lugarId: 'museo', tick: 10_000, autor: gente[0]!, otros: gente.slice(1, 1 + r.entre(0, 5)).map((p) => ({ ...p, tick: 9_900 })),
  };
  return { entrada, gente, r };
};

test('10.000 casos: rastros ciertos, repetibles y por encima del suelo de resolución', () => {
  for (let n = 0; n < 10_000; n++) {
    const { entrada } = caso(n), rastros = generarRastros(entrada, `s${n}`);
    if (n < 1000) assert.deepEqual(generarRastros(JSON.parse(canonico(entrada)), `s${n}`), rastros);
    const { autor, otros } = entrada, disciplinas = new Set<string>();
    let delAutor = 0;
    for (const { hecho: h, disciplina } of rastros) {
      const cierto = (p: { rasgos: Rasgos }, t: number) => h.rasgo!.valores.includes(p.rasgos[h.rasgo!.cual]) && h.desdeTick! <= t && t <= h.hastaTick!;
      const suyo = cierto(autor, entrada.tick);
      assert.ok(suyo || otros.some((o) => cierto(o, o.tick)), 'un rastro no corresponde a nadie que pasara por allí');
      assert.ok(h.rasgo!.valores.length <= RASGOS[h.rasgo!.cual].length / 2, 'un rastro no descarta a nadie');
      if (suyo) { delAutor++; disciplinas.add(disciplina); }
    }
    assert.ok(delAutor >= 3 && disciplinas.size >= 3, `caso ${n}: ${delAutor} rastros de ${disciplinas.size} disciplinas`);
    assert.ok(!canonico(rastros).includes(autor.id), 'un rastro nombra al autor');
  }
});

test('equilibrio: investigar ayuda mucho, pero no garantiza acertar', (t) => {
  let aciertos = 0; const N = 5000;
  for (let n = 0; n < N; n++) {
    const { entrada, gente, r } = caso(n);
    const ls = generarRastros(entrada, `s${n}`);
    const nota = (p: { rasgos: Rasgos }) => ls.reduce((a, x) => a + (x.hecho.rasgo!.valores.includes(p.rasgos[x.hecho.rasgo!.cual]) ? x.calidad / x.hecho.rasgo!.valores.length : 0), 0);
    if (r.mezclar(gente).sort((a, b) => nota(b) - nota(a))[0]!.id === 'p0') aciertos++;
  }
  t.diagnostic(`acierto de un equipo que comparte todo: ${(100 * aciertos / N).toFixed(1)} % (a ciegas: 10 %)`);
  assert.ok(aciertos / N > 0.35 && aciertos / N < 1);
});

test('el sello cambia si cambia cualquier dato', () => {
  const { entrada } = caso(1), sello = compromiso(entrada, 's');
  assert.equal(compromiso(JSON.parse(canonico(entrada)), 's'), sello);
  assert.notEqual(compromiso({ ...entrada, tick: entrada.tick + 1 }, 's'), sello);
  assert.notEqual(compromiso(entrada, 't'), sello);
});

test('contradicción: misma persona, dos lugares, mismo intervalo', () => {
  const a = { predicado: 'estuvo_en', sujetoId: 'x', objetoId: 'cafe', desdeTick: 10, hastaTick: 20 } as const;
  assert.ok(seContradicen(a, { ...a, objetoId: 'museo', desdeTick: 15, hastaTick: 30 }));
  assert.ok(!seContradicen(a, { ...a, objetoId: 'museo', desdeTick: 20, hastaTick: 30 }), 'tocarse no es solaparse');
  assert.ok(!seContradicen(a, { ...a, sujetoId: 'y', objetoId: 'museo' }));
  assert.ok(!seContradicen(a, a));
});

test('evaluación: umbrales y medidas', () => {
  const nada: ActividadPeriodo = { analizadas: 0, compartidas: 0, hipotesisCorroboradas: 0, contradicciones: 0, contradiccionesTratadas: 0, miembros: 4, miembrosActivos: 0, bajosSeguidos: 0 };
  assert.deepEqual([evaluar(nada).total, evaluar(nada).medidas], [0, ['abrir_plaza', 'sustituir_inactivo']]);
  assert.deepEqual(evaluar({ ...nada, bajosSeguidos: 2 }).medidas, ['pasar_a_frio']);
  const pleno = evaluar({ ...nada, analizadas: 3, compartidas: 3, hipotesisCorroboradas: 1, miembrosActivos: 4 });
  assert.deepEqual([pleno.total, pleno.medidas], [100, []]);
});
