// Bus de comandos: valida, autoriza, ejecuta en una transacción y registra lo ocurrido.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Comando, Comandos, Disciplina, Evento, Id, Profesion, Rasgos, Resultado } from '../spec/contratos.ts';
import { sha256 } from '../motores/azar.ts';
import { seContradicen } from '../motores/investigacion.ts';
import { exigir, Rechazado, registrar, tick, transaccion, type Cliente, type EventoNuevo, type Pool, type Reloj } from './base.ts';
import type { Verdad } from './verdad.ts';

export const TAMANO_JURADO = 3;
const id = z.uuid(), lugar = z.string().min(1).max(40), minuto = z.number().int().nonnegative();
const afirmacion = z.strictObject({
  sujetoId: id.optional(), predicado: z.enum(['estuvo_en', 'vio_a', 'poseyo', 'se_relaciona_con', 'es_responsable']),
  objetoId: z.string().min(1).max(40).optional(), desdeTick: minuto.optional(), hastaTick: minuto.optional(),
}).refine((a) => a.desdeTick === undefined || a.hastaTick === undefined || a.desdeTick <= a.hastaTick);
/** strictObject: un campo de más (por ejemplo, «actorId») invalida el comando. */
const FORMAS = {
  'mundo.mover': z.strictObject({ lugarId: lugar }),
  'social.hablar': z.strictObject({ texto: z.string().trim().min(1).max(500), destinatarioId: id.optional() }),
  'rol.responder': z.strictObject({ aceptar: z.boolean() }),
  'incidente.planear': z.strictObject({
    categoria: z.enum(['sustraccion', 'sabotaje', 'fraude', 'desaparicion', 'chantaje']), lugarId: lugar,
    enfoque: z.enum(['rapido', 'paciente', 'con_complice']),
    encubrimiento: z.array(z.enum(['coartada', 'degradar_rastro', 'desviar_sospecha'])).max(3),
  }),
  'equipo.solicitar': z.strictObject({ plazaId: id }),
  'investigacion.examinar': z.strictObject({ casoId: id, lugarId: lugar }),
  'evidencia.analizar': z.strictObject({ evidenciaId: id }),
  'evidencia.compartir': z.strictObject({ evidenciaId: id }),
  'investigacion.preguntar': z.strictObject({ casoId: id, personajeId: id, pregunta: z.enum(['donde_estabas', 'a_quien_viste', 'relacion_con']) }),
  'investigacion.declarar': z.strictObject({ casoId: id, afirmacion }),
  'hipotesis.formular': z.strictObject({ casoId: id, enunciado: afirmacion }),
  'hipotesis.vincular': z.strictObject({ hipotesisId: id, evidenciaId: id, relacion: z.enum(['apoya', 'contradice']) }),
  'hipotesis.cerrar': z.strictObject({ hipotesisId: id, estado: z.enum(['sostenida', 'descartada']) }),
  'justicia.acusar': z.strictObject({ casoId: id, acusadoId: id, evidenciaIds: z.array(id).min(1).max(20) }),
  'justicia.votar': z.strictObject({ acusacionId: id, voto: z.enum(['condena', 'absolucion']) }),
  'justicia.confesar': z.strictObject({ casoId: id }),
} satisfies Partial<{ [K in keyof Comandos]: z.ZodType }>;
type Tipo = keyof typeof FORMAS;
type Secreto = 'rol.responder' | 'incidente.planear' | 'justicia.confesar';
const SECRETOS: readonly Tipo[] = ['rol.responder', 'incidente.planear', 'justicia.confesar'] satisfies Secreto[];
const esSecreto = (t: Tipo): t is Secreto => SECRETOS.includes(t);

interface Actor { id: Id; profesion: Profesion; disciplina: Disciplina | null; lugarId: Id }
interface Contexto { c: Cliente; actor: Actor; ahora: Date; emitir(...e: EventoNuevo[]): void }
type Manejador<K extends keyof Comandos> = (x: Contexto, d: Comandos[K]) => Promise<Id | void>;

const uno = async (c: Cliente, sql: string, p: unknown[]) => (await c.query(sql, p)).rows[0];
/** Exige caso en curso y plaza en el equipo. Mismo rechazo si el caso no existe o no es suyo. */
async function comoMiembro(x: Contexto, casoId: Id, profesion?: Profesion) {
  const caso = await uno(x.c, `select k.id from juego.caso k join juego.plaza p on p.caso_id=k.id
    where k.id=$1 and p.ocupante_id=$2 and k.estado='activo' for no key update of k`, [casoId, x.actor.id]);
  exigir(caso && (!profesion || x.actor.profesion === profesion), 'NO_PERMITIDO');
}
/** Contacto real o enlaces no se publican: quedan para revisión humana. */
export const retener = (t: string) => /https?:|www\.|\S+@\S+\.\S+|(?:\d[\s().-]?){8,}/i.test(t);

export function crearBus(pool: Pool, verdad: Verdad, reloj: Reloj) {
  const manejadores: { [K in Exclude<Tipo, Secreto>]: Manejador<K> } = {
    async 'mundo.mover'(x, { lugarId }) {
      exigir(lugarId !== x.actor.lugarId && await uno(x.c, 'select 1 from juego.lugar where id=$1', [lugarId]), 'NO_DISPONIBLE');
      const { rows } = await x.c.query('select id from juego.personaje where lugar_id = any($1)', [[x.actor.lugarId, lugarId]]);
      await x.c.query('update juego.personaje set lugar_id=$2 where id=$1', [x.actor.id, lugarId]);
      x.emitir({ tipo: 'mundo.movido', audiencia: 'lugar', lugarId, datos: { desde: x.actor.lugarId, hacia: lugarId }, testigos: rows.map((r) => r.id) });
    },

    async 'social.hablar'(x, { texto, destinatarioId }) {
      const { rows } = await x.c.query('select id from juego.personaje where lugar_id=$1', [x.actor.lugarId]);
      const presentes = rows.map((r) => r.id as Id);
      exigir(!destinatarioId || presentes.includes(destinatarioId), 'NO_DISPONIBLE');
      const huella = sha256(texto), textoId = randomUUID();
      await x.c.query('insert into juego.texto(id, autor_id, contenido, huella, moderacion) values ($1,$2,$3,$4,$5)',
        [textoId, x.actor.id, texto, huella, retener(texto) ? 'retenido' : 'ok']);
      x.emitir({ tipo: 'social.dicho', audiencia: destinatarioId ? 'personajes' : 'lugar', lugarId: x.actor.lugarId,
        datos: { textoId, huella }, testigos: destinatarioId ? [x.actor.id, destinatarioId] : presentes });
    },

    async 'equipo.solicitar'(x, { plazaId }) {
      const plaza = await uno(x.c, `select p.caso_id, p.profesion_id from juego.plaza p join juego.caso k on k.id=p.caso_id
        where p.id=$1 and k.estado in ('convocatoria','activo','frio')`, [plazaId]);
      exigir(plaza, 'NO_DISPONIBLE');
      exigir(plaza.profesion_id === x.actor.profesion, 'NO_PERMITIDO');
      const casoId = plaza.caso_id as Id;
      const r = (await uno(x.c, 'select juego.ocupar_plaza($1,$2,$3) as r', [plazaId, x.actor.id, x.ahora])).r;
      exigir(r, 'NO_DISPONIBLE');
      x.emitir({ tipo: 'equipo.plaza_ocupada', audiencia: 'publica', casoId, datos: { casoId, plazaId } });
      if (r === 'activado') {
        const k = await uno(x.c, 'select proxima_evaluacion from juego.caso where id=$1', [casoId]);
        x.emitir({ tipo: 'caso.activado', audiencia: 'publica', casoId, datos: { casoId, proximaEvaluacion: k.proxima_evaluacion.toISOString() } });
      }
    },

    async 'investigacion.examinar'(x, { casoId, lugarId }) {
      await comoMiembro(x, casoId);
      exigir(x.actor.disciplina && x.actor.lugarId === lugarId, 'NO_PERMITIDO');
      const { rows } = await x.c.query('select rastro_ref from juego.evidencia where caso_id=$1 and descubierta_por=$2', [casoId, x.actor.id]);
      const rastro = await verdad.examinar(casoId, lugarId, x.actor.disciplina, rows.map((r) => r.rastro_ref));
      if (!rastro) return;
      const evidenciaId = randomUUID();
      await x.c.query('insert into juego.evidencia(id, caso_id, rastro_ref, disciplina, descubierta_por) values ($1,$2,$3,$4,$5)',
        [evidenciaId, casoId, rastro, x.actor.disciplina, x.actor.id]);
      x.emitir({ tipo: 'evidencia.descubierta', audiencia: 'personajes', casoId, lugarId, testigos: [x.actor.id],
        datos: { casoId, evidenciaId, disciplina: x.actor.disciplina } });
    },

    async 'evidencia.analizar'(x, { evidenciaId }) {
      const e = await uno(x.c, 'select caso_id, rastro_ref, lectura from juego.evidencia where id=$1 and descubierta_por=$2', [evidenciaId, x.actor.id]);
      exigir(e, 'NO_PERMITIDO');
      await comoMiembro(x, e.caso_id);
      exigir(!e.lectura, 'CONFLICTO');
      const r = await verdad.leer(e.rastro_ref);
      await x.c.query('update juego.evidencia set analizada_por=$2, lectura=$3 where id=$1', [evidenciaId, x.actor.id, r]);
      x.emitir({ tipo: 'evidencia.analizada', audiencia: 'personajes', casoId: e.caso_id, testigos: [x.actor.id],
        datos: { casoId: e.caso_id, evidenciaId, ...r } });
    },

    async 'evidencia.compartir'(x, { evidenciaId }) {
      const e = await uno(x.c, 'select caso_id, disciplina, lectura, compartida from juego.evidencia where id=$1 and descubierta_por=$2', [evidenciaId, x.actor.id]);
      exigir(e, 'NO_PERMITIDO');
      await comoMiembro(x, e.caso_id);
      exigir(e.lectura && !e.compartida, 'CONFLICTO');
      await x.c.query('update juego.evidencia set compartida=true where id=$1', [evidenciaId]);
      x.emitir({ tipo: 'evidencia.compartida', audiencia: 'equipo', casoId: e.caso_id,
        datos: { casoId: e.caso_id, evidenciaId, disciplina: e.disciplina, ...e.lectura } });
    },

    async 'investigacion.preguntar'(x, { casoId, personajeId, pregunta }) {
      await comoMiembro(x, casoId);
      exigir(await uno(x.c, 'select 1 from juego.personaje where id=$1 and lugar_id=$2 and id<>$3', [personajeId, x.actor.lugarId, x.actor.id]), 'NO_DISPONIBLE');
      x.emitir({ tipo: 'investigacion.preguntado', audiencia: 'personajes', casoId, lugarId: x.actor.lugarId,
        testigos: [x.actor.id, personajeId], datos: { casoId, personajeId, pregunta } });
    },

    async 'investigacion.declarar'(x, { casoId, afirmacion: a }) {
      exigir(await uno(x.c, `select 1 from juego.caso where id=$1 and estado in ('activo','juicio') for no key update`, [casoId]), 'NO_DISPONIBLE');
      const testimonioId = randomUUID();
      const { rows: previos } = await x.c.query('select id, afirmacion from juego.testimonio where caso_id=$1', [casoId]);
      exigir(previos.length < 200, 'LIMITE');
      await x.c.query('insert into juego.testimonio(id, caso_id, declarante_id, afirmacion) values ($1,$2,$3,$4)', [testimonioId, casoId, x.actor.id, a]);
      x.emitir({ tipo: 'testimonio.registrado', audiencia: 'equipo', casoId, datos: { casoId, testimonioId, declaranteId: x.actor.id, afirmacion: a } });
      for (const p of previos) if (seContradicen(p.afirmacion, a)) {
        x.emitir({ tipo: 'contradiccion.detectada', audiencia: 'equipo', casoId, datos: { casoId, entre: [p.id, testimonioId] } });
      }
    },

    async 'hipotesis.formular'(x, { casoId, enunciado }) {
      await comoMiembro(x, casoId);
      const hipotesisId = randomUUID();
      await x.c.query('insert into juego.hipotesis(id, caso_id, autor_id, enunciado) values ($1,$2,$3,$4)', [hipotesisId, casoId, x.actor.id, enunciado]);
      x.emitir({ tipo: 'hipotesis.formulada', audiencia: 'equipo', casoId, datos: { casoId, hipotesisId, enunciado } });
      return hipotesisId;
    },

    async 'hipotesis.vincular'(x, { hipotesisId, evidenciaId, relacion }) {
      const h = await uno(x.c, `select h.caso_id from juego.hipotesis h join juego.evidencia e on e.caso_id=h.caso_id
        where h.id=$1 and e.id=$2 and e.compartida and h.estado='abierta'`, [hipotesisId, evidenciaId]);
      exigir(h, 'NO_PERMITIDO');
      await comoMiembro(x, h.caso_id);
      await x.c.query(`insert into juego.hipotesis_evidencia values ($1,$2,$3)
        on conflict (hipotesis_id, evidencia_id) do update set relacion=excluded.relacion`, [hipotesisId, evidenciaId, relacion]);
      x.emitir({ tipo: 'hipotesis.vinculada', audiencia: 'equipo', casoId: h.caso_id, datos: { casoId: h.caso_id, hipotesisId, evidenciaId, relacion } });
    },

    async 'hipotesis.cerrar'(x, { hipotesisId, estado }) {
      const h = await uno(x.c, `select caso_id, estado from juego.hipotesis where id=$1`, [hipotesisId]);
      exigir(h, 'NO_PERMITIDO');
      await comoMiembro(x, h.caso_id, 'comandante');
      exigir((await x.c.query(`update juego.hipotesis set estado=$2 where id=$1 and estado='abierta'`, [hipotesisId, estado])).rowCount, 'CONFLICTO');
      x.emitir({ tipo: 'hipotesis.cerrada', audiencia: 'equipo', casoId: h.caso_id, datos: { casoId: h.caso_id, hipotesisId, estado } });
    },

    async 'justicia.acusar'(x, { casoId, acusadoId, evidenciaIds }) {
      await comoMiembro(x, casoId, 'fiscal');
      const ids = [...new Set(evidenciaIds)];
      const { rows: ev } = await x.c.query('select lectura from juego.evidencia where caso_id=$1 and compartida and id = any($2)', [casoId, ids]);
      exigir(ev.length === ids.length, 'NO_PERMITIDO');
      exigir(await uno(x.c, `select 1 from juego.hipotesis where caso_id=$1 and estado='sostenida'
        and enunciado->>'predicado'='es_responsable' and enunciado->>'sujetoId'=$2`, [casoId, acusadoId]), 'NO_PERMITIDO');
      // Personas ajenas al equipo y distintas del acusado. No se excluye a nadie más: hacerlo delataría roles.
      const { rows: jurado } = await x.c.query(`select id from juego.personaje p where usuario_id is not null and ficha->>'retirado' is null and id<>$2
        and not exists (select 1 from juego.plaza z where z.caso_id=$1 and z.ocupante_id=p.id) order by random() limit $3`,
        [casoId, acusadoId, TAMANO_JURADO]);
      exigir(jurado.length === TAMANO_JURADO, 'NO_DISPONIBLE');
      const acusacionId = randomUUID();
      await x.c.query('insert into juego.acusacion(id, caso_id, acusado_id, fiscal_id, evidencias) values ($1,$2,$3,$4,$5)', [acusacionId, casoId, acusadoId, x.actor.id, ids]);
      await x.c.query('insert into juego.voto_jurado(acusacion_id, jurado_id, convocado) select $1, unnest($2::uuid[]), $3', [acusacionId, jurado.map((j) => j.id), x.ahora]);
      await x.c.query(`update juego.caso set estado='juicio', proxima_evaluacion=null where id=$1`, [casoId]);
      x.emitir({ tipo: 'justicia.acusado', audiencia: 'publica', casoId, datos: { casoId, acusacionId, acusadoId } },
        { tipo: 'justicia.jurado_convocado', audiencia: 'personajes', casoId, testigos: jurado.map((j) => j.id),
          datos: { casoId, acusacionId, acusadoId, evidencias: ev.map((e) => e.lectura) } });
      return acusacionId;
    },

    async 'justicia.votar'(x, { acusacionId, voto }) {
      const a = await uno(x.c, 'select caso_id from juego.acusacion where id=$1 and resultado is null for no key update', [acusacionId]);
      exigir(a, 'NO_DISPONIBLE');
      exigir((await x.c.query('update juego.voto_jurado set voto=$3 where acusacion_id=$1 and jurado_id=$2 and voto is null',
        [acusacionId, x.actor.id, voto])).rowCount, 'NO_PERMITIDO');
      const v = await uno(x.c, `select count(voto)::int as n, count(*) filter (where voto='condena')::int as si from juego.voto_jurado where acusacion_id=$1`, [acusacionId]);
      if (v.n < TAMANO_JURADO) return;
      const resultado = v.si * 2 > TAMANO_JURADO ? 'condena' : 'absolucion';
      await x.c.query('update juego.acusacion set resultado=$2, resuelta=$3 where id=$1', [acusacionId, resultado, x.ahora]);
      await x.c.query('update juego.caso set estado=$2 where id=$1', [a.caso_id, `cerrado_${resultado}`]);
      x.emitir({ tipo: 'justicia.resuelto', audiencia: 'publica', casoId: a.caso_id, datos: { casoId: a.caso_id, acusacionId, resultado } });
    },
  };

  return {
    /** `actorId` viene de la sesión, nunca del mensaje. */
    async ejecutar<K extends keyof Comandos>(actorId: Id, comando: Omit<Comando<K>, 'version'>): Promise<Resultado> {
      const tipo = comando.tipo as Tipo;
      if (!Object.hasOwn(FORMAS, tipo) || !id.safeParse(comando.comandoId).success) return { ok: false, codigo: 'DATOS_INVALIDOS' };
      const forma = FORMAS[tipo].safeParse(comando.datos);
      if (!forma.success) return { ok: false, codigo: 'DATOS_INVALIDOS' };
      const ahora = reloj.ahora();
      try {
        // Las acciones secretas no dejan ningún registro en el esquema del juego.
        if (esSecreto(tipo)) {
          const a = (await pool.query('select id, lugar_id as "lugarId" from juego.personaje where id=$1', [actorId])).rows[0];
          exigir(a, 'NO_PERMITIDO');
          if (tipo === 'rol.responder') await verdad.responderOferta(a.id, (forma.data as Comandos['rol.responder']).aceptar);
          else if (tipo === 'incidente.planear') await verdad.planear(a, comando.comandoId, forma.data as Comandos['incidente.planear']);
          else await verdad.confesar(a.id, (forma.data as Comandos['justicia.confesar']).casoId);
          return { ok: true };
        }
        return await transaccion(pool, async (c) => {
          const actor = await uno(c, `select p.id, p.profesion_id as profesion, f.disciplina, p.lugar_id as "lugarId"
            from juego.personaje p join juego.profesion f on f.id=p.profesion_id where p.id=$1 for no key update of p`, [actorId]);
          exigir(actor, 'NO_PERMITIDO');
          const previo = await uno(c, 'select resultado from juego.comando where personaje_id=$1 and id=$2', [actorId, comando.comandoId]);
          if (previo) return previo.resultado as Resultado;
          const eventos: EventoNuevo[] = [];
          const x: Contexto = { c, actor, ahora, emitir: (...e) => { eventos.push(...e.map((y) => ({ actorId, ...y }))); } };
          const nuevo = await (manejadores[tipo] as Manejador<Tipo>)(x, forma.data as Comandos[Tipo]);
          const resultado: Resultado = nuevo ? { ok: true, id: nuevo } : { ok: true };
          await c.query('insert into juego.comando(personaje_id, id, resultado) values ($1,$2,$3)', [actorId, comando.comandoId, resultado]);
          await registrar(c, ahora, eventos);
          return resultado;
        });
      } catch (e) {
        if (e instanceof Rechazado) return { ok: false, codigo: e.codigo };
        if (['23505', '40P01', '40001'].includes((e as { code?: string }).code ?? '')) return { ok: false, codigo: 'CONFLICTO' };
        throw e;
      }
    },

    /** Lo que este personaje tiene derecho a ver. Es el único camino de lectura de los clientes. */
    async eventosDe(personajeId: Id, desdeSeq = 0, limite = 500): Promise<(Evento & { texto: string | null })[]> {
      const { rows } = await pool.query(`select e.seq::int as seq, e.id, e.tipo, e.version, e.ocurrido, e.tick_virtual::int as "tickVirtual",
          e.actor_id as "actorId", e.lugar_id as "lugarId", e.caso_id as "casoId", e.audiencia, e.datos, t.contenido as texto
        from juego.evento e left join juego.texto t on e.tipo='social.dicho' and t.id=(e.datos->>'textoId')::uuid and t.moderacion='ok'
        where e.seq > $2 and (e.audiencia='publica'
          or (e.audiencia in ('lugar','personajes') and exists (select 1 from juego.evento_testigo t where t.evento_id=e.id and t.personaje_id=$1))
          or (e.audiencia='equipo' and exists (select 1 from juego.plaza p where p.caso_id=e.caso_id and p.ocupante_id=$1)))
        order by e.seq limit $3`, [personajeId, desdeSeq, limite]);
      return rows;
    },
    /** Directorio público. No distingue personas de secundarios ni dice dónde está nadie: eso hay que averiguarlo. */
    async directorio(): Promise<{ id: Id; nombre: string; profesion: Profesion; rasgos: Rasgos; retrato: string }[]> {
      return (await pool.query('select id, nombre, profesion_id as profesion, rasgos, retrato from juego.personaje order by id')).rows;
    },
    /** Estado actual desde los ojos de este personaje. Lo demás sale de sus eventos. */
    async vista(personajeId: Id): Promise<Vista | null> {
      const { rows: [yo] } = await pool.query(`select p.id, p.nombre, p.profesion_id as profesion, f.disciplina, p.rasgos, p.lugar_id as "lugarId", l.nombre as lugar
        from juego.personaje p join juego.profesion f on f.id=p.profesion_id join juego.lugar l on l.id=p.lugar_id where p.id=$1`, [personajeId]);
      if (!yo) return null;
      const [presentes, casos, jurado, primero] = await Promise.all([
        pool.query(`select id from juego.personaje where lugar_id=$1 and ficha->>'retirado' is null order by id`, [yo.lugarId]),
        pool.query(`select k.id, k.codigo, k.categoria, k.lugar_id as "lugarId", k.estado, k.dificultad, k.tick_apertura::int as "tickApertura", k.proxima_evaluacion as "proximaEvaluacion",
          (select json_agg(json_build_object('id', p.id, 'profesion', p.profesion_id, 'obligatoria', p.obligatoria, 'ocupanteId', p.ocupante_id) order by p.obligatoria desc, p.profesion_id, p.id)
             from juego.plaza p where p.caso_id=k.id) as plazas
          from juego.caso k order by k.codigo desc limit 20`),
        pool.query(`select v.acusacion_id as id from juego.voto_jurado v join juego.acusacion a on a.id=v.acusacion_id where v.jurado_id=$1 and v.voto is null and a.resultado is null`, [personajeId]),
        pool.query('select tick_virtual::int as t from juego.evento where seq=1'),
      ]);
      return { yo, tick: tick(reloj.ahora()), tickInicial: primero.rows[0]?.t ?? 0, presentes: presentes.rows.map((r) => r.id), casos: casos.rows, juradoPendiente: jurado.rows.map((r) => r.id) };
    },
    async plazasLibres(casoId: Id): Promise<{ id: Id; profesion: Profesion; obligatoria: boolean }[]> {
      return (await pool.query(`select id, profesion_id as profesion, obligatoria from juego.plaza where caso_id=$1 and ocupante_id is null order by id`, [casoId])).rows;
    },
    /** Deja libres sus plazas para que el equipo no quede bloqueado. `retirar`: además deja la ciudad para siempre. */
    async liberar(personajeId: Id, retirar = false): Promise<boolean> {
      return transaccion(pool, async (c) => {
        await c.query('select 1 from juego.personaje where id=$1 for no key update', [personajeId]);
        await c.query(`select k.id from juego.caso k join juego.plaza p on p.caso_id=k.id where p.ocupante_id=$1 and k.estado in ('convocatoria','activo') order by k.id for no key update of k`, [personajeId]);
        if (retirar) await c.query(`update juego.personaje set ficha=ficha || '{"retirado":"si"}' where id=$1`, [personajeId]);
        return !!(await c.query(`update juego.plaza p set ocupante_id=null, ocupada=null from juego.caso k
          where k.id=p.caso_id and p.ocupante_id=$1 and k.estado in ('convocatoria','activo')`, [personajeId])).rowCount;
      });
    },
    tickActual: () => tick(reloj.ahora()),
  };
}
export interface Vista {
  yo: { id: Id; nombre: string; profesion: Profesion; disciplina: Disciplina | null; rasgos: Rasgos; lugarId: Id; lugar: string };
  tick: number; tickInicial: number; presentes: Id[]; juradoPendiente: Id[];
  casos: { id: Id; codigo: string; categoria: string; lugarId: Id; estado: string; dificultad: number; tickApertura: number; proximaEvaluacion: string | null;
    plazas: { id: Id; profesion: Profesion; obligatoria: boolean; ocupanteId: Id | null }[] }[];
}
export type Bus = ReturnType<typeof crearBus>;
