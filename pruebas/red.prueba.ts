import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { WebSocket } from 'ws';
import type { Comandos, Id, Resultado } from '../spec/contratos.ts';
import { aplicar, resumir, siguientePaso, type Mundo } from '../cliente/estado.ts';
import { arrancar, type Opciones } from '../servidor/aplicacion.ts';
import type { MensajeServidor } from '../servidor/red.ts';
import { crearBase } from './apoyo.ts';

const hasta = async (f: () => unknown, que: string, ms = 15_000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`no llegó: ${que}`); await new Promise((r) => setTimeout(r, 15)); } };
async function abrir(o: Partial<Opciones> = {}) {
  const b = await crearBase();
  const app = await arrancar({ base: b.base, practica: false, invitacion: 'CLAVE-DE-PRUEBA', seguro: false, estaticos: new URL('../cliente', import.meta.url).pathname, aceleracion: 1, ...o });
  const url = `http://127.0.0.1:${await app.escuchar(0, '127.0.0.1')}`;
  const post = (ruta: string, datos: unknown, cabeceras: Record<string, string> = {}) => fetch(url + ruta, { method: 'POST', headers: { origin: url, 'content-type': 'application/json', ...cabeceras }, body: JSON.stringify(datos) });
  const entrar = async () => (await post('/api/entrar', { codigo: 'clave-de-prueba', mayorDeEdad: true })).headers.get('set-cookie')!.split(';')[0]!;
  const enchufar = (cookie: string, origin = url) => new WebSocket(`${url.replace('http', 'ws')}/juego`, { headers: { cookie, origin } });
  const rechazo = (ws: WebSocket) => new Promise<number>((ok) => { ws.on('unexpected-response', (_, r) => ok(r.statusCode!)); ws.on('error', () => {}); ws.on('open', () => ok(101)); });
  async function jugador(nombre: string, profesion: string) {
    const cookie = await entrar(), r = await post('/api/personaje', { nombre, edadFicticia: 30, profesion }, { cookie });
    assert.equal(r.status, 200); const { id } = (await r.json()) as { id: Id };
    let mundo: Mundo | null = null, ws!: WebSocket; const esperan = new Map<Id, (r: Resultado) => void>();
    const conectar = () => new Promise<void>((ok) => {
      ws = enchufar(cookie);
      ws.on('message', (x) => { const m = JSON.parse(String(x)) as MensajeServidor; if (m.t === 'estado') { mundo = aplicar(mundo, m, 0); ok(); } else esperan.get(m.comandoId)?.(m.resultado); });
    });
    await conectar();
    return { id, cookie, conectar, get m() { return mundo!; }, cortar: () => ws.terminate(), crudo: (t: string) => ws.send(t),
      pedir: <K extends keyof Comandos>(tipo: K, datos: Comandos[K], comandoId: Id = randomUUID()) => new Promise<Resultado>((ok) => { esperan.set(comandoId, ok); ws.send(JSON.stringify({ comandoId, tipo, version: 1, datos })); }) };
  }
  return { app, url, post, entrar, enchufar, rechazo, jugador, admin: b.admin, async cerrar() { await app.cerrar(); await b.borrar(); } };
}
/** Si una historia se atasca, el estado de la base dice dónde. */
async function volcar(s: { admin(sql: string): Promise<{ rows: unknown[] }> }) {
  for (const q of ["select tipo, ocurrido, datos from juego.evento where tipo<>'mundo.movido' order by seq desc limit 8", 'select codigo, estado, (select count(ocupante_id) from juego.plaza p where p.caso_id=k.id) as equipo from juego.caso k',
    'select p.nombre, aceptada, creada, vence from verdad.oferta o join juego.personaje p on p.id=o.personaje_id', 'select ocurrido, descubrir_en, caso_id from verdad.incidente',
    'select disciplina, lectura is not null as leida, compartida from juego.evidencia', 'select estado, enunciado from juego.hipotesis', 'select p.nombre, v.voto, v.convocado from juego.voto_jurado v join juego.personaje p on p.id=v.jurado_id', 'select now(), max(ocurrido) from juego.evento'])
    console.log(JSON.stringify((await s.admin(q)).rows));
}
type Servidor = Awaited<ReturnType<typeof abrir>>;
const con = (o: Partial<Opciones>, f: (s: Servidor) => Promise<void>) => async () => { const s = await abrir(o); try { await f(s); } catch (e) { await volcar(s); throw e; } finally { await s.cerrar(); } };

test('la puerta: invitación, mayoría de edad, origen y sesión', con({}, async (s) => {
  assert.equal((await s.post('/api/entrar', { codigo: 'otra', mayorDeEdad: true })).status, 400);
  assert.equal((await s.post('/api/entrar', { codigo: 'CLAVE-DE-PRUEBA', mayorDeEdad: false })).status, 400);
  assert.equal((await s.post('/api/entrar', { codigo: 'CLAVE-DE-PRUEBA', mayorDeEdad: true }, { origin: 'http://malo.example' })).status, 403);
  assert.equal((await s.post('/api/personaje', { nombre: 'Nadie', edadFicticia: 30, profesion: 'fiscal' })).status, 401);
  const r = await s.post('/api/entrar', { codigo: 'CLAVE-DE-PRUEBA', mayorDeEdad: true }), galleta = r.headers.get('set-cookie')!;
  assert.match(galleta, /HttpOnly; SameSite=Strict/);
  const cookie = galleta.split(';')[0]!, crear = (d: object) => s.post('/api/personaje', { nombre: 'Ada', edadFicticia: 30, profesion: 'fiscal', ...d }, { cookie });
  for (const d of [{ edadFicticia: 17 }, { nombre: 'yo@ejemplo.com' }, { nombre: '<b>x</b>' }, { profesion: 'rey' }, { profesion: { x: 1 } }]) assert.equal((await crear(d)).status, 400, JSON.stringify(d));
  assert.equal(await s.rechazo(s.enchufar(cookie)), 401, 'aún sin personaje');
  assert.equal((await crear({})).status, 200);
  assert.equal((await crear({ nombre: 'Segundo' })).status, 409, 'un personaje por cuenta');
  assert.equal((await s.post('/api/personaje', { nombre: 'ADA', edadFicticia: 30, profesion: 'fiscal' }, { cookie: await s.entrar() })).status, 409, 'nadie suplanta un nombre');
  assert.equal(await s.rechazo(s.enchufar(cookie, 'http://malo.example')), 403);
  assert.equal(await s.rechazo(s.enchufar('vr=inventada-inventada-inventada')), 401);
  await s.post('/api/salir', {}, { cookie });
  assert.equal(await s.rechazo(s.enchufar(cookie)), 401, 'la sesión cerrada no sirve');
  for (const ruta of ['/../package.json', '/%2e%2e/package.json', '/..%2f..%2fetc/passwd', '/%00', '/%']) assert.ok((await fetch(s.url + ruta)).status >= 400, ruta);
}));

test('probar códigos sin parar acaba bloqueado', con({}, async (s) => {
  const r: number[] = []; for (let i = 0; i < 25; i++) r.push((await s.post('/api/entrar', { codigo: `x${i}`, mayorDeEdad: true })).status);
  assert.deepEqual([r[0], r.at(-1)], [400, 429]);
}));

test('cada conexión ve solo lo suyo, y lo recupera al reconectar', con({}, async (s) => {
  const [a, b, c] = [await s.jugador('Ana', 'detective'), await s.jugador('Beto', 'ciudadano'), await s.jugador('Caro', 'ciudadano')];
  await c.pedir('mundo.mover', { lugarId: 'cafe' });
  await hasta(() => !a.m.vista.presentes.includes(c.id), 'Caro se va');
  assert.deepEqual(await a.pedir('social.hablar', { texto: 'solo aquí' }), { ok: true });
  await hasta(() => b.m.eventos.some((e) => e.texto === 'solo aquí'), 'Beto lo oye');
  assert.ok(!JSON.stringify(c.m).includes('solo aquí'));
  assert.ok(!JSON.stringify(b.m).includes('usuario'), 'no se filtran cuentas');
  // Corte justo tras pedir: repetir el mismo comando no lo duplica.
  const idc = randomUUID(); void a.pedir('mundo.mover', { lugarId: 'museo' }, idc); await new Promise((r) => setTimeout(r, 60)); a.cortar(); await a.conectar();
  assert.deepEqual(await a.pedir('mundo.mover', { lugarId: 'museo' }, idc), { ok: true });
  assert.equal(a.m.vista.yo.lugarId, 'museo');
  assert.equal(a.m.eventos.filter((e) => e.tipo === 'mundo.movido' && e.actorId === a.id).length, 1);
  assert.equal(new Set(a.m.eventos.map((e) => e.seq)).size, a.m.eventos.length);
  // Inundar tiene un tope y no tira la conexión.
  const r = await Promise.all(Array.from({ length: 40 }, () => a.pedir('social.hablar', { texto: 'x' })));
  assert.ok(r.some((x) => !x.ok && x.codigo === 'LIMITE') && r.some((x) => x.ok));
  assert.equal((await a.pedir('social.hablar', { texto: 'x', actorId: b.id } as never)).ok, false);
  a.crudo('basura'); await new Promise((x) => setTimeout(x, 100)); await a.conectar();
}));

test('modo práctica: con una sola persona la historia avanza hasta la confesión', con({ practica: true, invitacion: '', aceleracion: 1200, pasoMs: 5, esperaMs: 60, juradoMs: 800 }, async (s) => {
  const p = await s.jugador('Vera', 'periodista');
  await hasta(() => p.m.eventos.some((e) => e.tipo === 'verdad.desclasificada'), 'confesión', 25_000);
  const casoId = p.m.eventos.find((e) => e.tipo === 'verdad.desclasificada')!.casoId!, r = resumir(p.m.eventos, casoId);
  assert.ok(r.resultado && r.acusado && r.sello && r.verdad);
  assert.equal(p.m.vista.casos.filter((k) => !k.estado.startsWith('cerrado')).length <= 1, true, 'una historia cada vez');
  assert.equal(r.evidencias.length, 0, 'quien no está en el equipo no ve las evidencias');
  assert.ok(siguientePaso(p.m, new Set()).texto);
}));

test('modo práctica: el trabajo de una persona cuenta y ve todo lo del equipo', con({ practica: true, invitacion: '', aceleracion: 600, pasoMs: 10, esperaMs: 250, juradoMs: 800 }, async (s) => {
  const p = await s.jugador('Vera', 'detective');
  const mio = () => p.m.vista.casos.find((k) => k.plazas.some((x) => x.ocupanteId === p.id));
  await hasta(() => p.m.vista.casos[0], 'caso');
  const k = p.m.vista.casos[0]!;
  assert.match(siguientePaso(p.m, new Set()).texto, /necesita tu profesión/);
  assert.deepEqual(await p.pedir('equipo.solicitar', { plazaId: k.plazas.find((x) => x.profesion === 'detective')!.id }), { ok: true });
  await hasta(() => mio()?.estado === 'activo', 'equipo completo');
  if (p.m.vista.yo.lugarId !== k.lugarId) assert.ok((await p.pedir('mundo.mover', { lugarId: k.lugarId })).ok);
  assert.ok((await p.pedir('investigacion.examinar', { casoId: k.id, lugarId: k.lugarId })).ok);
  const ev = resumir(p.m.eventos, k.id).evidencias.find((e) => e.mia)!;   // llega antes que la confirmación
  await p.pedir('evidencia.analizar', { evidenciaId: ev.id }); await p.pedir('evidencia.compartir', { evidenciaId: ev.id });
  assert.equal(resumir(p.m.eventos, k.id).evidencias.find((e) => e.id === ev.id)!.compartida, true);
  await hasta(() => p.m.vista.casos.find((x) => x.id === k.id)?.estado.startsWith('cerrado'), 'veredicto', 40_000);
  assert.ok(resumir(p.m.eventos, k.id).evidencias.filter((e) => !e.mia).length > 0, 'también las de los demás');
}));

test('quien se marcha libera su plaza y otra persona la ocupa', con({ practica: true, invitacion: '', aceleracion: 600, pasoMs: 10, esperaMs: 150, ausenciaMs: 600, juradoMs: 800 }, async (s) => {
  const mira = await s.jugador('Vera', 'periodista'), ida = await s.jugador('Ida', 'detective'), cae = await s.jugador('Caín', 'fiscal');
  await hasta(() => mira.m.vista.casos[0], 'caso');
  const k = mira.m.vista.casos[0]!, plaza = (o: string) => k.plazas.find((x) => x.profesion === o)!.id;
  const ocupa = (o: string) => mira.m.vista.casos.find((x) => x.id === k.id)!.plazas.find((x) => x.profesion === o)!.ocupanteId;
  assert.ok((await ida.pedir('equipo.solicitar', { plazaId: plaza('detective') })).ok); assert.ok((await cae.pedir('equipo.solicitar', { plazaId: plaza('fiscal') })).ok);
  assert.equal((await s.post('/api/salir', {}, { cookie: ida.cookie })).status, 200); cae.cortar();
  await hasta(() => ![null, ida.id].includes(ocupa('detective')) && ![null, cae.id].includes(ocupa('fiscal')), 'relevo');
  assert.ok(!mira.m.vista.presentes.includes(ida.id));
  await hasta(() => mira.m.vista.casos.find((x) => x.id === k.id)!.estado.startsWith('cerrado'), 'veredicto', 40_000);
}));

test('modo práctica: un culpable infiltrado en el equipo no paraliza el caso', con({ practica: true, invitacion: '', aceleracion: 1200, pasoMs: 5, esperaMs: 60, juradoMs: 800 }, async (s) => {
  // Nadie comparte ningún rasgo con el detective: descartar a todos los de fuera no lleva a nada.
  await s.admin(`update juego.personaje set rasgos = case when nombre='Adrián Cruz' then '{"calzado":"botas","fibra":"cuero","gremio":"puerto"}'::jsonb else '{"calzado":"formal","fibra":"lino","gremio":"artes"}'::jsonb end`);
  const adrian = (await s.admin(`select id from juego.personaje where nombre='Adrián Cruz'`)).rows[0].id as Id;
  await s.app.verdad.otorgarAntagonista(adrian);
  await s.admin(`insert into verdad.oferta values ('${adrian}', now(), now(), true)`);
  const p = await s.jugador('Vera', 'periodista');
  await s.admin(`update juego.personaje set rasgos='{"calzado":"formal","fibra":"lino","gremio":"artes"}' where nombre='Vera'`);
  await hasta(() => p.m.vista.casos[0]?.estado.startsWith('cerrado'), 'veredicto', 25_000);
}));

test('cada persona elige una apariencia libre y lleva puesto lo que se ve en ella', con({ practica: false, invitacion: 'ELENCO' }, async (s) => {
  const entrar = async () => (await s.post('/api/entrar', { codigo: 'ELENCO', mayorDeEdad: true })).headers.get('set-cookie')!.split(';')[0]!;
  const crear = async (nombre: string, retrato: unknown) => s.post('/api/personaje', { nombre, edadFicticia: 30, profesion: 'detective', retrato }, { cookie: await entrar() });
  assert.equal((await crear('Ada', 'P038')).status, 200);
  const { rows: [ada] } = await s.admin(`select retrato, rasgos from juego.personaje where nombre='Ada'`);
  assert.equal(ada.retrato, 'P038'); assert.equal(ada.rasgos.fibra, 'cuero'); assert.equal(ada.rasgos.calzado, 'botas');
  assert.equal((await (await crear('Bea', 'P038')).json()).codigo, 'NO_DISPONIBLE');
  for (const malo of ['P999', '../P001', 7]) assert.equal((await crear('Ciro', malo)).status, 400);
  assert.equal((await crear('Ciro', undefined)).status, 200);
}));
