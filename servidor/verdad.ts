// Único módulo que usa el rol vr_verdad. Nada de lo que devuelve dice quién es el autor.
import { randomBytes, randomUUID } from 'node:crypto';
import type { Afirmacion, CategoriaIncidente, Comandos, Disciplina, EntradaRastros, Id } from '../spec/contratos.ts';
import { azar } from '../motores/azar.ts';
import { compromiso, COSTO_ENCUBRIR, generarRastros, REGLAS } from '../motores/rastros.ts';
import { exigir, registrar, tick, transaccion, type Cliente, type Pool, type Reloj } from './base.ts';

export const PLAZAS_CASO_MENOR = ['comandante', 'detective', 'criminalista', 'fiscal'];
const DIFICULTAD: Record<CategoriaIncidente, number> = { sustraccion: 2, sabotaje: 3, fraude: 3, desaparicion: 4, chantaje: 4 };
const DISPONIBLES: CategoriaIncidente[] = ['sustraccion', 'sabotaje'];

/** Cada oferta aceptada vale para un solo incidente. */
const CONSUMIDA = `exists (select 1 from verdad.oferta o join verdad.incidente i on i.autor_id=o.personaje_id where o.personaje_id=$1 and i.ocurrido >= o.creada)`;
const vivo = async (c: Cliente, autor: Id) => !!(await c.query(`select 1 from verdad.incidente i left join juego.caso k on k.id=i.caso_id
  where i.autor_id=$1 and (k.id is null or k.estado not like 'cerrado%')`, [autor])).rowCount;

export function crearVerdad(pool: Pool, reloj: Reloj) {
  return {
    async otorgarAntagonista(personajeId: Id) {
      await pool.query(`insert into verdad.rol_secreto(personaje_id, rol) values ($1,'antagonista') on conflict do nothing`, [personajeId]);
    },

    /**
     * Ofrece el papel secreto si no hay ninguna historia en marcha. Prefiere personas; si ninguna acepta,
     * recurre a los `suplentes` (jugadores automáticos del modo práctica).
     */
    async ofrecer(candidatos: Id[], suplentes: Id[], plazoMs: number, pausaMs: number): Promise<Id | null> {
      return transaccion(pool, async (c) => {
        await c.query('select pg_advisory_xact_lock(7203)');
        const ahora = reloj.ahora();
        const { rows: [s] } = await c.query(`select
          exists (select 1 from verdad.incidente i left join juego.caso k on k.id=i.caso_id where k.id is null or k.estado not like 'cerrado%') as viva,
          exists (select 1 from verdad.oferta where (aceptada is null and vence > $1) or creada > $2) as reciente,
          -- quien aceptó tiene un margen para actuar antes de que se le ofrezca a otra persona
          exists (select 1 from verdad.oferta o where o.aceptada and o.creada > $3 and not exists (select 1 from verdad.incidente i where i.autor_id=o.personaje_id and i.ocurrido >= o.creada)) as preparando`,
          [ahora, new Date(ahora.getTime() - pausaMs), new Date(ahora.getTime() - 2 * plazoMs)]);
        if (s.viva || s.reciente || s.preparando) return null;
        // No se insiste a quien lo rechazó o dejó pasar. Quien ya tuvo el papel queda al final de la cola.
        const libres = async (ids: Id[]) => (await c.query(`select x as id from unnest($1::uuid[]) x left join verdad.oferta o on o.personaje_id=x
          where o.personaje_id is null or o.aceptada order by o.creada nulls first, random() limit 1`, [ids])).rows[0]?.id as Id | undefined;
        const elegido = await libres(candidatos) ?? await libres(suplentes);
        if (!elegido) return null;
        await c.query(`insert into verdad.oferta(personaje_id, creada, vence) values ($1,$2,$3)
          on conflict (personaje_id) do update set creada=excluded.creada, vence=excluded.vence, aceptada=null`, [elegido, ahora, new Date(ahora.getTime() + plazoMs)]);
        return elegido;
      });
    },

    async responderOferta(personajeId: Id, aceptar: boolean) {
      await transaccion(pool, async (c) => {
        const r = await c.query('update verdad.oferta set aceptada=$2, creada=$3 where personaje_id=$1 and aceptada is null and vence > $3', [personajeId, aceptar, reloj.ahora()]);
        exigir(r.rowCount, 'NO_DISPONIBLE');
        if (aceptar) await c.query(`insert into verdad.rol_secreto(personaje_id, rol) values ($1,'antagonista')
          on conflict (personaje_id) do update set cautela=excluded.cautela`, [personajeId]);
      });
    },

    /** Lo que solo esta persona sabe de sí misma. */
    async privadoDe(personajeId: Id): Promise<Privado> {
      const { rows: [r] } = await pool.query(`select
        exists (select 1 from verdad.oferta where personaje_id=$1 and aceptada is null and vence > $2) as oferta,
        (select cautela from verdad.rol_secreto where personaje_id=$1) as cautela,
        (exists (select 1 from verdad.rol_secreto where personaje_id=$1) and not ${CONSUMIDA}) as "puedePlanear",
        exists (select 1 from verdad.incidente i left join juego.caso k on k.id=i.caso_id where i.autor_id=$1 and (k.id is null or k.estado not like 'cerrado%')) as "enMarcha",
        array(select caso_id from verdad.incidente where autor_id=$1 and caso_id is not null and desclasificado is null) as propios`, [personajeId, reloj.ahora()]);
      return r;
    },

    async planear(actor: { id: Id; lugarId: Id }, comandoId: Id, d: Comandos['incidente.planear']) {
      return transaccion(pool, async (c) => {
        const rol = (await c.query('select cautela from verdad.rol_secreto where personaje_id=$1 for update', [actor.id])).rows[0];
        exigir(rol, 'NO_PERMITIDO');
        if ((await c.query('select 1 from verdad.incidente where autor_id=$1 and comando_id=$2', [actor.id, comandoId])).rowCount) return;
        exigir(!(await c.query(`select ${CONSUMIDA} as si`, [actor.id])).rows[0].si || await vivo(c, actor.id), 'NO_PERMITIDO');
        exigir(DISPONIBLES.includes(d.categoria), 'NO_DISPONIBLE');
        exigir(d.lugarId === actor.lugarId, 'NO_PERMITIDO');
        const cartas = [...new Set(d.encubrimiento)];
        exigir(rol.cautela >= cartas.length * COSTO_ENCUBRIR, 'LIMITE');
        // Un incidente vivo por autor.
        exigir(!await vivo(c, actor.id), 'LIMITE');

        const ahora = reloj.ahora();
        const autor = (await c.query('select rasgos from juego.personaje where id=$1', [actor.id])).rows[0];
        const { rows: otros } = await c.query(
          `select p.id, p.rasgos, max(e.tick_virtual)::int as tick from juego.evento e join juego.personaje p on p.id=e.actor_id
           where e.tipo='mundo.movido' and e.lugar_id=$1 and e.datos->>'hacia'=$1 and p.id<>$2 and e.tick_virtual > $3
           group by p.id, p.rasgos order by p.id`, [d.lugarId, actor.id, tick(ahora) - 1440]);
        const entrada: EntradaRastros = {
          decisiones: { categoria: d.categoria, enfoque: d.enfoque, encubrimiento: cartas },
          lugarId: d.lugarId, tick: tick(ahora), autor: { id: actor.id, rasgos: autor.rasgos }, otros,
        };
        const semilla = randomBytes(32).toString('hex');
        // Se descubre entre 10 y 60 minutos reales después: estar conectado al abrirse el caso no prueba nada.
        const descubrir = new Date(ahora.getTime() + azar(`retraso:${semilla}`).entre(10, 60) * 60_000);
        const id = randomUUID();
        await c.query(`insert into verdad.incidente(id, autor_id, categoria, decisiones, reglas_version, semilla, compromiso, comando_id, descubrir_en, ocurrido)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [id, actor.id, d.categoria, entrada, REGLAS, semilla, compromiso(entrada, semilla), comandoId, descubrir, ahora]);
        for (const r of generarRastros(entrada, semilla)) {
          await c.query('insert into verdad.rastro(incidente_id, tipo, disciplina, lugar_id, hecho, calidad) values ($1,$2,$3,$4,$5,$6)',
            [id, r.hecho.rasgo!.cual, r.disciplina, r.lugarId, r.hecho, r.calidad]);
        }
        await c.query('update verdad.rol_secreto set cautela=cautela-$2 where personaje_id=$1', [actor.id, cartas.length * COSTO_ENCUBRIR]);
      });
    },

    /** Trabajo periódico: abre los expedientes cuyo incidente ya debe descubrirse. */
    async descubrirPendientes(): Promise<number> {
      return transaccion(pool, async (c) => {
        const ahora = reloj.ahora();
        const { rows } = await c.query(`select id, categoria, decisiones->>'lugarId' as lugar, compromiso from verdad.incidente
          where caso_id is null and descubrir_en <= $1 order by descubrir_en for update skip locked`, [ahora]);
        const abiertos = [];
        for (const i of rows as { id: Id; categoria: CategoriaIncidente; lugar: Id; compromiso: string }[]) {
          const dificultad = DIFICULTAD[i.categoria];
          const caso = (await c.query('select * from juego.abrir_caso($1,$2,$3,$4,$5)',
            [i.categoria, i.lugar, tick(ahora), dificultad, PLAZAS_CASO_MENOR])).rows[0];
          await c.query('update verdad.incidente set caso_id=$2 where id=$1', [i.id, caso.caso_id]);
          abiertos.push({ ...i, dificultad, casoId: caso.caso_id as Id, codigo: caso.codigo as string });
        }
        await registrar(c, ahora, abiertos.flatMap((i) => [
          { tipo: 'incidente.descubierto' as const, audiencia: 'publica' as const, casoId: i.casoId, lugarId: i.lugar,
            datos: { casoId: i.casoId, categoria: i.categoria, compromiso: i.compromiso } },
          { tipo: 'caso.abierto' as const, audiencia: 'publica' as const, casoId: i.casoId, lugarId: i.lugar,
            datos: { casoId: i.casoId, codigo: i.codigo, dificultad: i.dificultad as 2, plazas: PLAZAS_CASO_MENOR as [] } },
        ]));
        return abiertos.length;
      });
    },

    /** Un rastro que esta persona aún no tiene, o null. Null no distingue «no hay» de «ya no queda». */
    async examinar(casoId: Id, lugarId: Id, disciplina: Disciplina, yaTiene: Id[]): Promise<Id | null> {
      const { rows } = await pool.query(`select r.id from verdad.rastro r join verdad.incidente i on i.id=r.incidente_id
        where i.caso_id=$1 and r.lugar_id=$2 and r.disciplina=$3 and r.id <> all($4::uuid[]) order by r.id limit 1`,
        [casoId, lugarId, disciplina, yaTiene]);
      return rows[0]?.id ?? null;
    },

    async leer(rastroId: Id): Promise<{ lectura: Afirmacion; confianza: number }> {
      const { rows } = await pool.query('select hecho, calidad from verdad.rastro where id=$1', [rastroId]);
      exigir(rows[0], 'NO_DISPONIBLE');
      return { lectura: rows[0].hecho, confianza: rows[0].calidad };
    },

    /** El autor se descubre tras el cierre: se publica todo lo necesario para repetir el cálculo. */
    async confesar(actorId: Id, casoId: Id) {
      await transaccion(pool, async (c) => {
        const { rows: [i] } = await c.query(`select i.id, i.semilla, i.decisiones, i.reglas_version, i.desclasificado, k.estado
          from verdad.incidente i join juego.caso k on k.id=i.caso_id where i.caso_id=$1 and i.autor_id=$2 for update of i`, [casoId, actorId]);
        exigir(i && String(i.estado).startsWith('cerrado'), 'NO_PERMITIDO');
        if (i.desclasificado) return;
        await c.query('update verdad.incidente set desclasificado=$2 where id=$1', [i.id, reloj.ahora()]);
        await registrar(c, reloj.ahora(), [{ tipo: 'verdad.desclasificada', audiencia: 'publica', actorId, casoId,
          datos: { casoId, autorId: actorId, semilla: i.semilla, entrada: i.decisiones, reglas: i.reglas_version } }]);
      });
    },

    /** Solo para operación y pruebas: nunca se expone por el bus. */
    async autorDe(casoId: Id): Promise<Id> {
      return (await pool.query('select autor_id from verdad.incidente where caso_id=$1', [casoId])).rows[0].autor_id;
    },
  };
}
export interface Privado { oferta: boolean; cautela: number | null; puedePlanear: boolean; enMarcha: boolean; propios: Id[] }
export type Verdad = ReturnType<typeof crearVerdad>;
