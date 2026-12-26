import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Comandos, Id } from '../spec/contratos.ts';
import { HORA, MINUTO, montar, type Mundo } from './apoyo.ts';
import { jugar } from './partida.ts';

const con = (f: (m: Mundo) => Promise<void>) => async () => { const m = await montar(); try { await f(m); } finally { await m.cerrar(); } };
const OK = { ok: true }, NO = (codigo: string) => ({ ok: false, codigo });
const plan = (x: Partial<Comandos['incidente.planear']> = {}): Comandos['incidente.planear'] =>
  ({ categoria: 'sustraccion', lugarId: 'museo', enfoque: 'rapido', encubrimiento: [], ...x });

/** Caso abierto con equipo; el autor es un vecino. */
async function conCaso(m: Mundo, completar = true) {
  const autor = await m.persona('Autor'), vecino = await m.persona('Vecina');
  await m.verdad.otorgarAntagonista(autor);
  for (const p of [vecino, autor]) await m.pedir(p, 'mundo.mover', { lugarId: 'museo' });
  assert.deepEqual(await m.pedir(autor, 'incidente.planear', plan()), OK);
  m.avanzar(61 * MINUTO); await m.verdad.descubrirPendientes();
  const casoId = (await m.bus.eventosDe(vecino)).find((e) => e.tipo === 'caso.abierto')!.casoId!;
  const equipo = {} as Record<'comandante' | 'detective' | 'criminalista' | 'fiscal', Id>;
  for (const p of await m.bus.plazasLibres(casoId)) {
    const k = p.profesion as keyof typeof equipo;
    equipo[k] = await m.persona(`E ${k}`, k);
    if (completar || k !== 'fiscal') assert.deepEqual(await m.pedir(equipo[k], 'equipo.solicitar', { plazaId: p.id }), OK);
  }
  return { autor, vecino, casoId, equipo };
}
const estado = async (m: Mundo) => (await m.admin('select estado from juego.caso')).rows[0].estado;

test('ocho partidas completas: sello válido y finales distintos', async (t) => {
  const r = await Promise.all(Array.from({ length: 8 }, async (_, i) => { const m = await montar(); try { return await jugar(m, `p${i}`); } finally { await m.cerrar(); } }));
  assert.ok(r.every((x) => x.selloValido && x.pruebas >= 3));
  t.diagnostic(`condenas ${r.filter((x) => x.resultado === 'condena').length}/8 · acusación acertada ${r.filter((x) => x.acerto).length}/8`);
});

test('planear un incidente no deja huella en el esquema del juego', con(async (m) => {
  const autor = await m.persona('Autor'), otro = await m.persona('Otra');
  await m.verdad.otorgarAntagonista(autor);
  await m.pedir(autor, 'mundo.mover', { lugarId: 'museo' });
  const { rows: tablas } = await m.admin(`select relname from pg_class where relnamespace='juego'::regnamespace and relkind='r'`);
  const foto = async () => JSON.stringify(await Promise.all(tablas.map(async (t) => (await m.admin(`select '${t.relname}' t, md5(coalesce(string_agg(x::text, ',' order by x::text),'')) h from juego.${t.relname} x`)).rows)));
  const antes = await foto();
  assert.deepEqual(await m.pedir(autor, 'incidente.planear', plan()), OK);
  assert.equal(await foto(), antes);
  assert.deepEqual(await m.pedir(otro, 'incidente.planear', plan()), NO('NO_PERMITIDO'));
}));

test('nadie recibe un dato que señale al autor antes de que confiese', con(async (m) => {
  const { autor, vecino, casoId, equipo } = await conCaso(m);
  const examen = async (q: Id) => { await m.pedir(q, 'mundo.mover', { lugarId: 'museo' }); return m.pedir(q, 'investigacion.examinar', { casoId, lugarId: 'museo' }); };
  for (const q of [equipo.detective, equipo.criminalista, equipo.fiscal]) assert.deepEqual(await examen(q), OK);
  for (const q of [vecino, ...Object.values(equipo)]) {
    const vistos = await m.bus.eventosDe(q);
    const texto = JSON.stringify(vistos);
    for (const secreto of ['antagonista', 'semilla', 'cautela', 'autorId', 'rastro']) assert.ok(!texto.includes(secreto), secreto);
    // Del autor solo se sabe lo mismo que de cualquiera: que existe y que se movió.
    for (const e of vistos) if (JSON.stringify(e).includes(autor)) assert.ok(['personaje.creado', 'mundo.movido'].includes(e.tipo), e.tipo);
  }
  assert.ok((await m.bus.eventosDe(vecino)).every((e) => e.audiencia !== 'equipo' && !e.tipo.startsWith('evidencia')));
  assert.deepEqual(await m.pedir(autor, 'justicia.confesar', { casoId }), NO('NO_PERMITIDO'));
  assert.deepEqual(await m.pedir(vecino, 'justicia.confesar', { casoId }), NO('NO_PERMITIDO'));
}));

test('el autor puede entrar en el equipo sin ser rechazado', con(async (m) => {
  const infiltrada = await m.persona('Infiltrada', 'detective'), testigo = await m.persona('T');
  await m.verdad.otorgarAntagonista(infiltrada);
  await m.pedir(infiltrada, 'mundo.mover', { lugarId: 'museo' });
  await m.pedir(infiltrada, 'incidente.planear', plan());
  m.avanzar(61 * MINUTO); await m.verdad.descubrirPendientes();
  const casoId = (await m.bus.eventosDe(testigo)).find((e) => e.tipo === 'caso.abierto')!.casoId!;
  const plaza = (await m.bus.plazasLibres(casoId)).find((p) => p.profesion === 'detective')!;
  assert.deepEqual(await m.pedir(infiltrada, 'equipo.solicitar', { plazaId: plaza.id }), OK);
}));

test('examinar un lugar vacío y uno agotado responden igual', con(async (m) => {
  const { casoId, equipo: { detective } } = await conCaso(m);
  const vacio = await m.pedir(detective, 'investigacion.examinar', { casoId, lugarId: 'plaza' });
  await m.pedir(detective, 'mundo.mover', { lugarId: 'museo' });
  let r; for (let i = 0; i < 12; i++) r = await m.pedir(detective, 'investigacion.examinar', { casoId, lugarId: 'museo' });
  assert.deepEqual([vacio, r], [OK, OK]);
  const n = (await m.admin('select count(*)::int n from juego.evidencia')).rows[0].n;
  assert.ok(n >= 1 && n < 12);
}));

test('comandos falsificados se rechazan', con(async (m) => {
  const { vecino, casoId, equipo: { comandante, detective, criminalista, fiscal } } = await conCaso(m);
  const crudo = (q: Id, tipo: string, datos: unknown, comandoId = randomUUID() as string) => m.bus.ejecutar(q, { comandoId, tipo, datos } as never);
  assert.deepEqual(await crudo(vecino, 'mundo.mover', { lugarId: 'cafe', actorId: detective }), NO('DATOS_INVALIDOS'));
  assert.deepEqual(await crudo(vecino, 'mundo.mover', { lugarId: 'cafe' }, 'x'), NO('DATOS_INVALIDOS'));
  assert.deepEqual(await crudo(vecino, 'toString', {}), NO('DATOS_INVALIDOS'));
  assert.deepEqual(await crudo(randomUUID(), 'mundo.mover', { lugarId: 'cafe' }), NO('NO_PERMITIDO'));
  assert.deepEqual(await m.pedir(vecino, 'mundo.mover', { lugarId: 'luna' }), NO('NO_DISPONIBLE'));
  assert.deepEqual(await m.pedir(detective, 'investigacion.examinar', { casoId, lugarId: 'museo' }), NO('NO_PERMITIDO'), 'a distancia');
  await m.pedir(vecino, 'mundo.mover', { lugarId: 'plaza' });
  assert.deepEqual(await m.pedir(vecino, 'investigacion.examinar', { casoId, lugarId: 'plaza' }), NO('NO_PERMITIDO'), 'ajeno al equipo');
  assert.deepEqual(await m.pedir(comandante, 'investigacion.examinar', { casoId, lugarId: 'plaza' }), NO('NO_PERMITIDO'), 'sin disciplina');

  await m.pedir(detective, 'mundo.mover', { lugarId: 'museo' });
  await m.pedir(detective, 'investigacion.examinar', { casoId, lugarId: 'museo' });
  const evidenciaId = (await m.bus.eventosDe(detective)).flatMap((e) => e.tipo === 'evidencia.descubierta' ? [(e.datos as { evidenciaId: Id }).evidenciaId] : [])[0]!;
  assert.deepEqual(await m.pedir(criminalista, 'evidencia.analizar', { evidenciaId }), NO('NO_PERMITIDO'), 'evidencia de otra persona');
  assert.deepEqual(await m.pedir(detective, 'evidencia.compartir', { evidenciaId }), NO('CONFLICTO'), 'sin analizar');
  await m.pedir(detective, 'evidencia.analizar', { evidenciaId });
  const h = await m.pedir(fiscal, 'hipotesis.formular', { casoId, enunciado: { predicado: 'es_responsable', sujetoId: vecino } });
  assert.ok(h.ok);
  assert.deepEqual(await m.pedir(fiscal, 'hipotesis.cerrar', { hipotesisId: h.id!, estado: 'sostenida' }), NO('NO_PERMITIDO'), 'solo comandante');
  assert.deepEqual(await m.pedir(fiscal, 'justicia.acusar', { casoId, acusadoId: vecino, evidenciaIds: [evidenciaId] }), NO('NO_PERMITIDO'), 'sin compartir');
  await m.pedir(detective, 'evidencia.compartir', { evidenciaId });
  assert.deepEqual(await m.pedir(fiscal, 'justicia.acusar', { casoId, acusadoId: vecino, evidenciaIds: [evidenciaId] }), NO('NO_PERMITIDO'), 'sin hipótesis sostenida');
  await m.pedir(comandante, 'hipotesis.cerrar', { hipotesisId: h.id!, estado: 'sostenida' });
  assert.deepEqual(await m.pedir(detective, 'justicia.acusar', { casoId, acusadoId: vecino, evidenciaIds: [evidenciaId] }), NO('NO_PERMITIDO'), 'solo fiscal');
  assert.deepEqual(await m.pedir(fiscal, 'justicia.acusar', { casoId, acusadoId: vecino, evidenciaIds: [evidenciaId] }), NO('NO_DISPONIBLE'), 'sin jurado suficiente');
  for (const n of ['J1', 'J2']) await m.persona(n);
  const a = await m.pedir(fiscal, 'justicia.acusar', { casoId, acusadoId: vecino, evidenciaIds: [evidenciaId] });
  assert.ok(a.ok);
  for (const q of [vecino, fiscal]) assert.deepEqual(await m.pedir(q, 'justicia.votar', { acusacionId: a.id!, voto: 'absolucion' }), NO('NO_PERMITIDO'), 'no es jurado');
}));

test('repetir un comando tras un corte no duplica, tampoco a la vez', con(async (m) => {
  const p = await m.persona('P'), idc = randomUUID();
  const r = await Promise.all(Array.from({ length: 10 }, () => m.pedir(p, 'mundo.mover', { lugarId: 'cafe' }, idc)));
  assert.ok(r.every((x) => x.ok));
  assert.equal((await m.admin(`select count(*)::int n from juego.evento where tipo='mundo.movido'`)).rows[0].n, 1);
  const otra = await m.persona('Q');
  assert.deepEqual(await m.pedir(otra, 'mundo.mover', { lugarId: 'museo' }, idc), OK, 'el id de otra persona no colisiona');
  assert.equal((await m.bus.vista(otra))!.yo.lugarId, 'museo');
}));

test('actividad simultánea en un caso: sin interbloqueos y con la cadena íntegra', con(async (m) => {
  const { casoId, vecino, equipo } = await conCaso(m);
  const gente = [vecino, ...Object.values(equipo)];
  const r = await Promise.all(Array.from({ length: 150 }, (_, i) => {
    const q = gente[i % gente.length]!;
    return i % 3 ? m.pedir(q, 'investigacion.declarar', { casoId, afirmacion: { predicado: 'estuvo_en', sujetoId: q, objetoId: 'cafe', desdeTick: i, hastaTick: i + 1 } })
      : m.pedir(q, 'social.hablar', { texto: `hola ${i}` });
  }));
  assert.deepEqual(r.filter((x) => !x.ok), []);
  const { rows } = await m.admin(`select count(*)::int n from (select hash_previo, lag(hash) over (order by seq) a, seq from juego.evento) x where seq>1 and hash_previo<>a`);
  assert.equal(rows[0].n, 0);
}));

test('chat: solo lo oyen los presentes y los datos de contacto se retienen', con(async (m) => {
  const [a, b, lejos] = [await m.persona('A'), await m.persona('B'), await m.persona('Lejos')];
  await m.pedir(lejos, 'mundo.mover', { lugarId: 'cafe' });
  await m.pedir(a, 'social.hablar', { texto: 'buenos días' });
  await m.pedir(a, 'social.hablar', { texto: 'escríbeme a yo@ejemplo.com' });
  await m.pedir(a, 'social.hablar', { texto: 'secreto', destinatarioId: b });
  const oye = async (q: Id) => (await m.bus.eventosDe(q)).filter((e) => e.tipo === 'social.dicho').map((e) => e.texto);
  assert.deepEqual(await oye(b), ['buenos días', null, 'secreto']);
  assert.deepEqual(await oye(lejos), []);
}));

test('contradicciones entre declaraciones llegan solo al equipo', con(async (m) => {
  const { casoId, vecino, autor, equipo } = await conCaso(m);
  const dice = (q: Id, objetoId: string) => m.pedir(q, 'investigacion.declarar', { casoId, afirmacion: { predicado: 'estuvo_en', sujetoId: autor, objetoId, desdeTick: 10, hastaTick: 50 } });
  await dice(autor, 'cafe'); await dice(vecino, 'museo');
  const hay = async (q: Id) => (await m.bus.eventosDe(q)).filter((e) => e.tipo === 'contradiccion.detectada').length;
  assert.deepEqual([await hay(equipo.detective), await hay(autor)], [1, 0]);
}));

test('72 h: una evaluación por periodo, aunque haya varios trabajadores', con(async (m) => {
  await conCaso(m);
  m.avanzar(72 * HORA - MINUTO); assert.equal(await m.evaluar(), 0);
  m.avanzar(MINUTO);
  const n = await Promise.all(Array.from({ length: 5 }, () => m.evaluar()));
  assert.equal(n.reduce((a, b) => a + b), 1);
  assert.equal(await m.evaluar(), 0);
}));

test('72 h: un equipo inactivo se sustituye y el caso acaba en frío, nunca borrado', con(async (m) => {
  const { casoId, equipo } = await conCaso(m);
  m.avanzar(72 * HORA + MINUTO);
  // Alguien trabaja en el primer periodo solo si actúa dentro de él; aquí nadie lo hizo tras unirse.
  assert.equal(await m.evaluar(), 1);
  m.avanzar(144 * HORA); assert.equal(await m.evaluar(), 2, 'recupera los periodos perdidos');
  assert.equal(await estado(m), 'frio');
  assert.equal(await m.evaluar(), 0);
  assert.ok((await m.bus.plazasLibres(casoId)).length >= 4);
  assert.deepEqual(await m.pedir(equipo.detective, 'hipotesis.formular', { casoId, enunciado: { predicado: 'vio_a' } }), NO('NO_PERMITIDO'));
}));

test('la investigación no empieza con el equipo incompleto', con(async (m) => {
  const { casoId, equipo } = await conCaso(m, false);
  assert.equal(await estado(m), 'convocatoria');
  assert.deepEqual(await m.pedir(equipo.detective, 'hipotesis.formular', { casoId, enunciado: { predicado: 'vio_a' } }), NO('NO_PERMITIDO'));
  const otra = await m.persona('Vecino'), libre = (await m.bus.plazasLibres(casoId))[0]!;
  assert.deepEqual(await m.pedir(otra, 'equipo.solicitar', { plazaId: libre.id }), NO('NO_PERMITIDO'));
}));

test('un incidente vivo por autor, en su sitio y con cautela limitada', con(async (m) => {
  const a = await m.persona('A'); await m.verdad.otorgarAntagonista(a);
  assert.deepEqual(await m.pedir(a, 'incidente.planear', plan()), NO('NO_PERMITIDO'), 'no está en el museo');
  await m.pedir(a, 'mundo.mover', { lugarId: 'museo' });
  assert.deepEqual(await m.pedir(a, 'incidente.planear', plan({ categoria: 'fraude' })), NO('NO_DISPONIBLE'));
  const idc = randomUUID();
  for (let i = 0; i < 2; i++) assert.deepEqual(await m.pedir(a, 'incidente.planear', plan(), idc), OK);
  assert.deepEqual(await m.pedir(a, 'incidente.planear', plan()), NO('LIMITE'));
  assert.equal((await m.admin('select count(*)::int n from verdad.incidente')).rows[0].n, 1);
  assert.equal(await m.verdad.descubrirPendientes(), 0, 'aún no se ha descubierto');
  m.avanzar(61 * MINUTO);
  const n = await Promise.all([m.verdad.descubrirPendientes(), m.verdad.descubrirPendientes()]);
  assert.equal(n[0]! + n[1]!, 1);
}));

test('no se admiten personajes menores de edad', con(async (m) => {
  const { crearPersonaje } = await import('../servidor/mundo.ts');
  await assert.rejects(crearPersonaje(m.juego, m.reloj, null, { nombre: 'Menor', edadFicticia: 17, profesion: 'ciudadano' }), /DATOS_INVALIDOS/);
}));

test('oferta privada: rechazar no deja huella, aceptar vale para un solo incidente', con(async (m) => {
  const a = await m.persona('Ana'), b = await m.persona('Beto');
  assert.deepEqual(await m.pedir(a, 'rol.responder', { aceptar: true }), NO('NO_DISPONIBLE'), 'sin oferta');
  assert.equal(await m.verdad.ofrecer([a], [b], HORA, HORA), a);
  assert.equal(await m.verdad.ofrecer([a], [b], HORA, HORA), null, 'una oferta a la vez');
  assert.deepEqual([(await m.verdad.privadoDe(a)).oferta, (await m.verdad.privadoDe(b)).oferta], [true, false]);
  assert.deepEqual(await m.pedir(a, 'rol.responder', { aceptar: false }), OK);
  assert.equal((await m.verdad.privadoDe(a)).oferta, false);
  assert.equal((await m.admin(`select count(*)::int n from juego.comando`)).rows[0].n, 0);
  m.avanzar(2 * HORA);
  assert.equal(await m.verdad.ofrecer([a], [b], HORA, HORA), b, 'no se insiste a quien rechazó');
  assert.deepEqual(await m.pedir(b, 'rol.responder', { aceptar: true }), OK);
  await m.pedir(b, 'mundo.mover', { lugarId: 'museo' });
  assert.equal((await m.verdad.privadoDe(b)).puedePlanear, true);
  assert.deepEqual(await m.pedir(b, 'incidente.planear', plan()), OK);
  assert.deepEqual(await m.pedir(b, 'incidente.planear', plan()), NO('LIMITE'));
  await m.admin(`insert into juego.caso(id, codigo, categoria, lugar_id, estado, tick_apertura, dificultad) values ('00000000-0000-4000-8000-000000000001','VR-X','sustraccion','museo','cerrado_condena',1,2)`);
  await m.admin(`update verdad.incidente set caso_id='00000000-0000-4000-8000-000000000001'`);
  assert.equal((await m.verdad.privadoDe(b)).puedePlanear, false);
  assert.deepEqual(await m.pedir(b, 'incidente.planear', plan()), NO('NO_PERMITIDO'));
}));

test('jurado ausente: se le sustituye una vez y su voto tardío no cuenta', con(async (m) => {
  const { sustituirJurados } = await import('../servidor/trabajos.ts');
  const r = await jugar(m, 'suplentes', undefined, true);
  const antes = (await m.admin('select jurado_id from juego.voto_jurado')).rows.map((x) => x.jurado_id as Id);
  assert.equal(await sustituirJurados(m.juego, m.reloj), 0, 'aún tienen tiempo');
  m.avanzar(24 * HORA);
  const n = (await Promise.all([sustituirJurados(m.juego, m.reloj), sustituirJurados(m.juego, m.reloj)])).reduce((a, b) => a + b);
  assert.ok(n >= 1);
  const ahora = (await m.admin('select jurado_id from juego.voto_jurado')).rows.map((x) => x.jurado_id as Id);
  assert.deepEqual([ahora.length, new Set(ahora).size], [3, 3]);
  const fuera = antes.find((x) => !ahora.includes(x))!;
  assert.deepEqual(await m.pedir(fuera, 'justicia.votar', { acusacionId: r.acusacionId, voto: 'condena' }), NO('NO_PERMITIDO'));
  for (const j of ahora) assert.deepEqual(await m.pedir(j, 'justicia.votar', { acusacionId: r.acusacionId, voto: 'condena' }), OK);
  assert.equal(await estado(m), 'cerrado_condena');
}));

test('un caso frío lo retoma otra unidad y conserva lo compartido', con(async (m) => {
  const { casoId, equipo } = await conCaso(m);
  await m.pedir(equipo.detective, 'mundo.mover', { lugarId: 'museo' }); await m.pedir(equipo.detective, 'investigacion.examinar', { casoId, lugarId: 'museo' });
  const evidenciaId = (await m.bus.eventosDe(equipo.detective)).filter((e) => e.tipo === 'evidencia.descubierta').map((e) => (e.datos as { evidenciaId: Id }).evidenciaId)[0]!;
  await m.pedir(equipo.detective, 'evidencia.analizar', { evidenciaId }); await m.pedir(equipo.detective, 'evidencia.compartir', { evidenciaId });
  m.avanzar(400 * HORA); await m.evaluar();
  assert.equal(await estado(m), 'frio');
  const libres = (await m.bus.plazasLibres(casoId)).filter((p) => p.obligatoria);
  assert.equal(libres.length, 4);
  let nueva!: Id;
  for (const p of libres) { const q = await m.persona(`N ${p.profesion}`, p.profesion); if (p.profesion === 'detective') nueva = q; assert.deepEqual(await m.pedir(q, 'equipo.solicitar', { plazaId: p.id }), OK); }
  assert.equal(await estado(m), 'activo');
  assert.ok((await m.bus.eventosDe(nueva)).some((e) => e.tipo === 'evidencia.compartida'));
  assert.ok(!(await m.bus.eventosDe(equipo.detective)).some((e) => e.tipo === 'evidencia.compartida'), 'quien ya no está en el equipo deja de verla');
}));
