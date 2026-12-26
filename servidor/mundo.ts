// Ciudad inicial y alta de personajes.
import { randomInt, randomUUID } from 'node:crypto';
import type { Id, Profesion, Rasgos } from '../spec/contratos.ts';
import { ELENCO, apariencia } from '../motores/elenco.ts';
import { RASGOS } from '../motores/rastros.ts';
import { exigir, registrar, transaccion, type Pool, type Reloj } from './base.ts';

export const LUGARES = [['plaza', 'Plaza Central'], ['museo', 'Museo'], ['cafe', 'Café'], ['comisaria', 'Comisaría'], ['laboratorio', 'Laboratorio'], ['juzgado', 'Juzgado']] as const;
const PROFESIONES: [Profesion, string, string | null][] = [
  ['ciudadano', 'Ciudadano', null], ['periodista', 'Periodista', null], ['comandante', 'Comandante', null],
  ['detective', 'Detective', 'presencia'], ['criminalista', 'Criminalista', 'materia'], ['fiscal', 'Fiscal', 'registro'],
];

export async function sembrarCiudad(pool: Pool) {
  await pool.query('insert into juego.lugar(id, nombre) select * from unnest($1::text[], $2::text[]) on conflict do nothing',
    [LUGARES.map((l) => l[0]), LUGARES.map((l) => l[1])]);
  await pool.query('insert into juego.profesion(id, nombre, disciplina) select * from unnest($1::text[], $2::text[], $3::text[]) on conflict do nothing',
    [PROFESIONES.map((p) => p[0]), PROFESIONES.map((p) => p[1]), PROFESIONES.map((p) => p[2])]);
}

/** usuarioId null crea un personaje secundario. Calzado y ropa son los que se ven en su apariencia; el gremio lo sortea el servidor. */
export async function crearPersonaje(pool: Pool, reloj: Reloj, usuarioId: Id | null, d: { nombre: string; edadFicticia: number; profesion: Profesion; retrato?: string; ficha?: Record<string, string> }): Promise<Id> {
  const nombre = d.nombre.trim();
  exigir(nombre.length >= 2 && nombre.length <= 40 && Number.isInteger(d.edadFicticia) && d.edadFicticia >= 18 && d.edadFicticia <= 99, 'DATOS_INVALIDOS');
  exigir(/^[\p{L}\p{M}\d .,'’-]+$/u.test(nombre), 'DATOS_INVALIDOS');
  exigir(d.retrato === undefined || apariencia(d.retrato), 'DATOS_INVALIDOS');
  const id = randomUUID();
  await transaccion(pool, async (c) => {
    exigir((await c.query('select 1 from juego.profesion where id=$1', [d.profesion])).rowCount, 'DATOS_INVALIDOS');
    // Nadie comparte cara mientras queden apariencias libres.
    await c.query('select pg_advisory_xact_lock(7203)');
    const usadas = new Set(await retratosEnUso(c)), libres = ELENCO.filter((x) => !usadas.has(x.id)), hay = libres.length ? libres : ELENCO;
    const cara = d.retrato ? hay.find((x) => x.id === d.retrato) : hay[randomInt(hay.length)];
    exigir(cara, 'NO_DISPONIBLE');
    const rasgos: Rasgos = { calzado: cara.calzado, fibra: cara.fibra, gremio: RASGOS.gremio[randomInt(RASGOS.gremio.length)]! };
    await c.query(`insert into juego.personaje(id, usuario_id, nombre, edad_ficticia, profesion_id, rasgos, ficha, retrato, lugar_id) values ($1,$2,$3,$4,$5,$6,$7,$8,'plaza')`,
      [id, usuarioId, nombre, d.edadFicticia, d.profesion, rasgos, d.ficha ?? {}, cara.id]);
    await registrar(c, reloj.ahora(), [{ tipo: 'personaje.creado', audiencia: 'publica', actorId: id, lugarId: 'plaza', datos: { personajeId: id, profesion: d.profesion } }]);
  });
  return id;
}

export const retratosEnUso = async (c: { query: Pool['query'] }): Promise<string[]> =>
  (await c.query(`select distinct retrato from juego.personaje where ficha->>'retirado' is null order by 1`)).rows.map((r) => r.retrato);

export async function personajeDe(pool: Pool, usuarioId: Id): Promise<Id | null> {
  return (await pool.query('select id from juego.personaje where usuario_id=$1', [usuarioId])).rows[0]?.id ?? null;
}
