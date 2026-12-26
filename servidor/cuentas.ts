// Sesiones. Solo este módulo usa el rol vr_cuenta.
import { randomBytes } from 'node:crypto';
import type { Id } from '../spec/contratos.ts';
import { sha256 } from '../motores/azar.ts';
import { exigir, type Pool } from './base.ts';

export const DURACION_SESION_MS = 30 * 24 * 3_600_000;
/** Sin invitación configurada entra cualquiera: el arranque solo lo permite en este mismo equipo. */
export function crearCuentas(pool: Pool, invitacion: string) {
  return {
    /** El tiempo de las sesiones es siempre el real, aunque el juego vaya acelerado. */
    async entrar(codigo: unknown, mayorDeEdad: unknown): Promise<string> {
      exigir(!invitacion || typeof codigo === 'string' && sha256(codigo.trim().toUpperCase()) === sha256(invitacion.toUpperCase()), 'NO_PERMITIDO');
      exigir(mayorDeEdad === true, 'DATOS_INVALIDOS');
      const usuario = (await pool.query('insert into cuenta.usuario(declaro_mayoria) values (now()) returning id')).rows[0].id;
      const secreto = randomBytes(32).toString('base64url');
      await pool.query('insert into cuenta.sesion values ($1,$2,$3)', [sha256(secreto), usuario, new Date(Date.now() + DURACION_SESION_MS)]);
      return secreto;
    },
    async usuarioDe(secreto: string | undefined): Promise<Id | null> {
      if (!secreto) return null;
      return (await pool.query(`select s.usuario_id from cuenta.sesion s join cuenta.usuario u on u.id=s.usuario_id
        where s.huella=$1 and s.expira > now() and u.estado='activo'`, [sha256(secreto)])).rows[0]?.usuario_id ?? null;
    },
    async salir(secreto: string) { await pool.query('update cuenta.sesion set expira=now() where huella=$1', [sha256(secreto)]); },
    /** Cuentas de los jugadores automáticos del modo práctica. */
    async crearInterna(): Promise<Id> { return (await pool.query('insert into cuenta.usuario default values returning id')).rows[0].id; },
  };
}
export type Cuentas = ReturnType<typeof crearCuentas>;
