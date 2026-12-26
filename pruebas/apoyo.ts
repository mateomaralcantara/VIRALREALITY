import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import type { Comandos, Id, Profesion } from '../spec/contratos.ts';
import { abrirPool } from '../servidor/base.ts';
import { crearBus } from '../servidor/bus.ts';
import { crearPersonaje, sembrarCiudad } from '../servidor/mundo.ts';
import { evaluarPendientes } from '../servidor/trabajos.ts';
import { crearVerdad } from '../servidor/verdad.ts';

export const MINUTO = 60_000, HORA = 60 * MINUTO;
/** Base desechable por prueba. Usa PGHOST, PGPORT, PGUSER… del entorno. */
export async function crearBase() {
  const nombreBase = `vr_${randomUUID().replaceAll('-', '')}`;
  const admin = async (sql: string, database = 'postgres') => {
    const c = new pg.Client({ database }); await c.connect();
    try { return await c.query(sql); } finally { await c.end(); }
  };
  await admin(`create database ${nombreBase}`);
  // Los roles son globales: varias pruebas a la vez no deben crearlos en paralelo.
  const c = new pg.Client({ database: 'postgres' }); await c.connect();
  await c.query('select pg_advisory_lock(7202)');
  try { await admin(readFileSync(new URL('../spec/schema.sql', import.meta.url), 'utf8'), nombreBase); } finally { await c.end(); }

  return { base: nombreBase, admin: (sql: string) => admin(sql, nombreBase), borrar: () => admin(`drop database ${nombreBase} with (force)`) };
}

export async function montar() {
  const { base: nombreBase, admin, borrar } = await crearBase();
  let ms = Date.parse('2027-01-10T12:00:00Z');
  const reloj = { ahora: () => new Date(ms) };
  const pools = { juego: abrirPool('vr_juego', undefined), verdad: abrirPool('vr_verdad', undefined, 5) };
  for (const p of Object.values(pools)) p.options.database = nombreBase;
  const verdad = crearVerdad(pools.verdad, reloj), bus = crearBus(pools.juego, verdad, reloj);
  await sembrarCiudad(pools.juego);
  return {
    bus, verdad, reloj, juego: pools.juego, pverdad: pools.verdad,
    avanzar: (n: number) => { ms += n; },
    evaluar: () => evaluarPendientes(pools.juego, reloj),
    admin,
    async persona(nombre: string, profesion: Profesion = 'ciudadano') {
      const u = (await admin('insert into cuenta.usuario default values returning id')).rows[0].id as Id;
      return crearPersonaje(pools.juego, reloj, u, { nombre: nombre.padEnd(2, '.'), edadFicticia: 30, profesion });
    },
    secundario: (nombre: string) => crearPersonaje(pools.juego, reloj, null, { nombre, edadFicticia: 40, profesion: 'ciudadano' }),
    pedir: <K extends keyof Comandos>(quien: Id, tipo: K, datos: Comandos[K], comandoId: Id = randomUUID()) => bus.ejecutar(quien, { comandoId, tipo, datos }),
    async cerrar() { await pools.juego.end(); await pools.verdad.end(); await borrar(); },
  };
}
export type Mundo = Awaited<ReturnType<typeof montar>>;
