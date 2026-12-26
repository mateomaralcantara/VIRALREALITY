import pg from 'pg';
import type { Evento, Eventos, Id, Rechazo } from '../spec/contratos.ts';

export type Cliente = pg.PoolClient;
export class Rechazado extends Error {
  readonly codigo: Rechazo;
  constructor(codigo: Rechazo) { super(codigo); this.codigo = codigo; }
}
export const exigir: (ok: unknown, codigo: Rechazo) => asserts ok = (ok, codigo) => { if (!ok) throw new Rechazado(codigo); };

/** Cada pool trabaja con un rol. En producción son dos usuarios de base de datos con credenciales distintas. */
export function abrirPool(rol: 'vr_juego' | 'vr_verdad' | 'vr_cuenta', conexion: string | undefined, max = 10) {
  const pool = new pg.Pool({ ...(conexion ? { connectionString: conexion } : {}), options: `-c role=${rol}`, max });
  pool.on('error', (e) => console.error(`[base:${rol}]`, e.message));
  return pool;
}
export type Pool = ReturnType<typeof abrirPool>;

export async function transaccion<T>(pool: Pool, f: (c: Cliente) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await f(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}

/** El tiempo entra por aquí para que las pruebas puedan adelantarlo. Un tick es un minuto virtual. */
export interface Reloj { ahora(): Date }
export const VELOCIDAD = 6;
export const tick = (d: Date) => Math.floor((d.getTime() / 60_000) * VELOCIDAD);

export type EventoNuevo = { [K in keyof Eventos]: {
  tipo: K; datos: Eventos[K]; audiencia: Evento['audiencia'];
  actorId?: Id; lugarId?: Id; casoId?: Id; testigos?: Id[];
} }[keyof Eventos];

/**
 * Registra eventos. Se llama lo último en cada transacción: toma el bloqueo de la cadena,
 * y tomarlo siempre después de los demás evita interbloqueos.
 */
export async function registrar(c: Cliente, ahora: Date, eventos: EventoNuevo[]) {
  for (const e of eventos) {
    const { rows } = await c.query(
      `insert into juego.evento (tipo, ocurrido, tick_virtual, actor_id, lugar_id, caso_id, audiencia, datos, hash_previo, hash)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'','') returning id`,
      [e.tipo, ahora, tick(ahora), e.actorId ?? null, e.lugarId ?? null, e.casoId ?? null, e.audiencia, e.datos]);
    if (e.testigos?.length) {
      await c.query('insert into juego.evento_testigo select $1, unnest($2::uuid[]) on conflict do nothing', [rows[0].id, e.testigos]);
    }
  }
}
