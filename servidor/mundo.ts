// Ciudad inicial y alta de personajes.
import { randomInt, randomUUID } from 'node:crypto';
import type { Id, Profesion, Rasgos } from '../spec/contratos.ts';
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

/** usuarioId null crea un personaje secundario. Los rasgos los asigna el servidor. */
export async function crearPersonaje(pool: Pool, reloj: Reloj, usuarioId: Id | null, d: { nombre: string; edadFicticia: number; profesion: Profesion; ficha?: Record<string, string> }): Promise<Id> {
  const nombre = d.nombre.trim();
  exigir(nombre.length >= 2 && nombre.length <= 40 && Number.isInteger(d.edadFicticia) && d.edadFicticia >= 18 && d.edadFicticia <= 99, 'DATOS_INVALIDOS');
  exigir(/^[\p{L}\p{M}\d .,'’-]+$/u.test(nombre), 'DATOS_INVALIDOS');
  const rasgos = Object.fromEntries(Object.entries(RASGOS).map(([k, v]) => [k, v[randomInt(v.length)]])) as Rasgos;
  const id = randomUUID();
  await transaccion(pool, async (c) => {
    exigir((await c.query('select 1 from juego.profesion where id=$1', [d.profesion])).rowCount, 'DATOS_INVALIDOS');
    await c.query(`insert into juego.personaje(id, usuario_id, nombre, edad_ficticia, profesion_id, rasgos, ficha, lugar_id) values ($1,$2,$3,$4,$5,$6,$7,'plaza')`,
      [id, usuarioId, nombre, d.edadFicticia, d.profesion, rasgos, d.ficha ?? {}]);
    await registrar(c, reloj.ahora(), [{ tipo: 'personaje.creado', audiencia: 'publica', actorId: id, lugarId: 'plaza', datos: { personajeId: id, profesion: d.profesion } }]);
  });
  return id;
}

export async function personajeDe(pool: Pool, usuarioId: Id): Promise<Id | null> {
  return (await pool.query('select id from juego.personaje where usuario_id=$1', [usuarioId])).rows[0]?.id ?? null;
}
