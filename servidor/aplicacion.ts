// Une las piezas: base, bus, trabajos periódicos, jugadores automáticos y red.
import type { PoolConfig } from 'pg';
import { abrirPool, type Reloj } from './base.ts';
import { crearAutomaticos } from './automaticos.ts';
import { crearBus } from './bus.ts';
import { crearCuentas } from './cuentas.ts';
import { sembrarCiudad } from './mundo.ts';
import { crearRed } from './red.ts';
import { evaluarPendientes, sustituirJurados } from './trabajos.ts';
import { crearVerdad } from './verdad.ts';

export interface Opciones {
  conexion?: { juego?: string; verdad?: string; cuenta?: string }; base?: string;
  practica: boolean; invitacion: string; seguro: boolean; estaticos: string;
  /** Segundos de juego por segundo real. 1 en modo real. */
  aceleracion: number;
  /** Ritmo de los automáticos. Las pruebas lo bajan. */
  pasoMs?: number; esperaMs?: number; ausenciaMs?: number; juradoMs?: number;
}
const MIN = 60_000;

export async function arrancar(o: Opciones) {
  const pools = [abrirPool('vr_juego', o.conexion?.juego), abrirPool('vr_verdad', o.conexion?.verdad, 5), abrirPool('vr_cuenta', o.conexion?.cuenta, 3)] as const;
  if (o.base) for (const p of pools) (p.options as PoolConfig).database = o.base;
  const [juego, pverdad, pcuenta] = pools;
  await sembrarCiudad(juego);
  // El reloj del juego nunca retrocede, tampoco al reiniciar con el tiempo acelerado.
  const ultimo = (await juego.query('select max(ocurrido) as t from juego.evento')).rows[0].t as Date | null;
  const inicio = Date.now(), base = o.aceleracion === 1 ? inicio : Math.max(inicio, ultimo?.getTime() ?? 0);
  const reloj: Reloj = { ahora: () => new Date(base + (Date.now() - inicio) * o.aceleracion) };

  const verdad = crearVerdad(pverdad, reloj), bus = crearBus(juego, verdad, reloj), cuentas = crearCuentas(pcuenta, o.invitacion);
  const red = crearRed({ bus, verdad, cuentas, juego, reloj, estaticos: o.estaticos, practica: o.practica, pideCodigo: !!o.invitacion, seguro: o.seguro, ritmo: o.aceleracion / 10 });
  const autos = o.practica ? await crearAutomaticos({ juego, bus, verdad, cuentas, reloj, conectados: red.conectados, ...(o.esperaMs === undefined ? {} : { esperaMs: o.esperaMs }) }) : null;

  const vistas = new Map<string, number>();
  let parado = false;
  const bucles: Promise<void>[] = [];
  const repetir = (nombre: string, ms: number, f: () => Promise<unknown>) => bucles.push((async () => {
    while (!parado) {
      try { await f(); } catch (e) { if (!parado) console.error(`[${nombre}]`, e); }
      await new Promise((r) => setTimeout(r, ms));
    }
  })());
  const real = (ms: number) => ms * o.aceleracion;      // plazo pensado en tiempo de quien juega
  repetir('trabajos', Math.min(1000, (o.esperaMs ?? 1000)), async () => {
    let n = await verdad.descubrirPendientes() + await evaluarPendientes(juego, reloj) + await sustituirJurados(juego, reloj, o.practica ? real(o.juradoMs ?? 3 * MIN) : 24 * 60 * MIN);
    const auto = new Set(autos?.ids);
    const personas = [...red.conectados()].filter((id) => !auto.has(id));
    // En práctica no se espera 72 horas a quien cerró la ventana: a los tres minutos otra persona puede ocupar su plaza.
    if (autos && personas.length) {
      for (const id of personas) vistas.set(id, Date.now());
      const { rows } = await juego.query(`select distinct p.ocupante_id as id from juego.plaza p join juego.caso k on k.id=p.caso_id where p.ocupante_id is not null and k.estado in ('convocatoria','activo')`);
      for (const { id } of rows) {
        if (auto.has(id) || personas.includes(id)) continue;
        if (!vistas.has(id)) vistas.set(id, Date.now());
        if (Date.now() - vistas.get(id)! > (o.ausenciaMs ?? 3 * MIN) && await bus.liberar(id)) n++;
      }
    }
    // En práctica, una persona suele venir a investigar: la primera historia nunca le ofrece el papel secreto; después, una de cada cuatro.
    if (personas.length) {
      const estreno = autos && !(await juego.query('select 1 from juego.caso limit 1')).rowCount;
      const candidatas = autos && (estreno || Math.random() > 0.25) ? [] : personas;
      if (await verdad.ofrecer(candidatas, autos?.ids ?? [], o.practica ? real(1.5 * MIN) : 24 * 60 * MIN, o.practica ? real(Math.min(20_000, (o.esperaMs ?? 20_000) * 2)) : 60 * MIN)) n++;
    }
    if (n) red.avisar();
  });
  // Sin nadie mirando, los automáticos descansan: el mundo no avanza solo ni llena la base.
  if (autos) repetir('automáticos', o.pasoMs ?? 350, async () => { if (red.conectados().size) { await autos.paso(); red.avisar(); } });

  return {
    red, bus, verdad, juego,
    escuchar: (puerto: number, maquina: string) => new Promise<number>((ok, mal) => {
      red.servidor.once('error', mal).listen(puerto, maquina, () => ok((red.servidor.address() as { port: number }).port));
    }),
    async cerrar() { parado = true; autos?.parar(); await red.cerrar(); await Promise.all(bucles); await Promise.all(pools.map((p) => p.end())); },
  };
}
