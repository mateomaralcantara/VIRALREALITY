// Trabajos periódicos. Repetirlos o ejecutarlos en paralelo no duplica efectos.
import type { Eventos, Id } from '../spec/contratos.ts';
import { evaluar } from '../motores/investigacion.ts';
import { registrar, transaccion, type Pool, type Reloj } from './base.ts';

export const PERIODO_MS = 72 * 3_600_000;

/** Evaluación cada 72 horas reales. Trabaja con el rol del juego: no puede consultar la verdad. */
export async function evaluarPendientes(pool: Pool, reloj: Reloj): Promise<number> {
  let n = 0;
  while (await transaccion(pool, async (c) => {
    const ahora = reloj.ahora();
    const { rows: [caso] } = await c.query(`select id, proxima_evaluacion as fin from juego.caso
      where estado='activo' and proxima_evaluacion <= $1 order by proxima_evaluacion limit 1 for no key update skip locked`, [ahora]);
    if (!caso) return false;
    const casoId = caso.id as Id, fin = caso.fin as Date, inicio = new Date(fin.getTime() - PERIODO_MS);
    const uno = async (sql: string, p: unknown[] = [casoId, inicio, fin]) => (await c.query(sql, p)).rows[0];
    const cuenta = await uno(`select count(*) filter (where tipo='evidencia.analizada')::int as analizadas,
        count(*) filter (where tipo='evidencia.compartida')::int as compartidas,
        count(*) filter (where tipo='contradiccion.detectada')::int as contradicciones,
        count(*) filter (where tipo='hipotesis.cerrada')::int as tratadas
      from juego.evento where caso_id=$1 and ocurrido > $2 and ocurrido <= $3`);
    const corroboradas = (await uno(`select count(*)::int as n from (select v.datos->>'hipotesisId' as h from juego.evento v
        join juego.evidencia e on e.id=(v.datos->>'evidenciaId')::uuid
        where v.caso_id=$1 and v.tipo='hipotesis.vinculada' and v.datos->>'relacion'='apoya' and v.ocurrido > $2 and v.ocurrido <= $3
        group by 1 having count(distinct e.disciplina) >= 2) x`)).n;
    const { rows: miembros } = await c.query(`select p.id, p.profesion_id, exists (select 1 from juego.evento e where e.caso_id=$1
        and e.actor_id=p.ocupante_id and e.ocurrido > $2 and e.ocurrido <= $3) as activo
      from juego.plaza p where p.caso_id=$1 and p.ocupante_id is not null`, [casoId, inicio, fin]);
    const { rows: anteriores } = await c.query('select periodo, (puntuacion->>\'total\')::int as total from juego.evaluacion_72h where caso_id=$1 order by periodo desc', [casoId]);
    const corte = anteriores.findIndex((a) => a.total >= 25);
    const periodo = (anteriores[0]?.periodo ?? 0) + 1;
    const r = evaluar({
      analizadas: cuenta.analizadas, compartidas: cuenta.compartidas, hipotesisCorroboradas: corroboradas,
      contradicciones: cuenta.contradicciones, contradiccionesTratadas: cuenta.tratadas,
      miembros: miembros.length, miembrosActivos: miembros.filter((m) => m.activo).length,
      bajosSeguidos: corte < 0 ? anteriores.length : corte,
    });
    await c.query('insert into juego.evaluacion_72h(caso_id, periodo, puntuacion, medidas, hecha) values ($1,$2,$3,$4,$5)',
      [casoId, periodo, { total: r.total, ...r.factores }, JSON.stringify(r.medidas), ahora]);

    if (r.medidas.includes('pasar_a_frio')) {
      await c.query(`update juego.caso set estado='frio', proxima_evaluacion=null where id=$1`, [casoId]);
      // Todas las plazas quedan libres: otra unidad puede tomar el caso y conserva lo compartido.
      await c.query('update juego.plaza set ocupante_id=null, ocupada=null where caso_id=$1', [casoId]);
    } else {
      // Tras una caída larga se evalúa cada periodo perdido, uno a uno.
      await c.query('update juego.caso set proxima_evaluacion=$2 where id=$1', [casoId, new Date(fin.getTime() + PERIODO_MS)]);
    }
    if (r.medidas.includes('sustituir_inactivo')) {
      await c.query('update juego.plaza set ocupante_id=null, ocupada=null where id = any($1)', [miembros.filter((m) => !m.activo).map((m) => m.id)]);
    }
    if (r.medidas.includes('abrir_plaza') || r.medidas.includes('invitar_especialista')) {
      // Una sola plaza de refuerzo libre a la vez.
      await c.query(`insert into juego.plaza(caso_id, profesion_id, obligatoria) select $1, 'detective', false
        where not exists (select 1 from juego.plaza where caso_id=$1 and not obligatoria and ocupante_id is null)`, [casoId]);
    }
    await registrar(c, ahora, [{ tipo: 'investigacion.evaluada', audiencia: 'equipo', casoId, datos: { casoId, periodo, medidas: r.medidas } }]);
    return true;
  })) n++;
  return n;
}

/** Sustituye a quien fue convocado como jurado y no ha votado a tiempo. */
export async function sustituirJurados(pool: Pool, reloj: Reloj, plazoMs = 24 * 3_600_000): Promise<number> {
  return transaccion(pool, async (c) => {
    const ahora = reloj.ahora();
    const { rows } = await c.query(`select v.acusacion_id, v.jurado_id, a.caso_id, a.acusado_id, a.evidencias from juego.voto_jurado v
      join juego.acusacion a on a.id=v.acusacion_id where a.resultado is null and v.voto is null and v.convocado <= $1
      order by v.acusacion_id for no key update of a skip locked`, [new Date(ahora.getTime() - plazoMs)]);
    const avisos = [];
    for (const v of rows) {
      const { rows: [nuevo] } = await c.query(`select id from juego.personaje p where usuario_id is not null and ficha->>'retirado' is null and id<>$2
        and not exists (select 1 from juego.plaza z where z.caso_id=$1 and z.ocupante_id=p.id)
        and not exists (select 1 from juego.voto_jurado j where j.acusacion_id=$3 and j.jurado_id=p.id) order by random() limit 1`, [v.caso_id, v.acusado_id, v.acusacion_id]);
      if (!nuevo) continue;
      const r = await c.query('update juego.voto_jurado set jurado_id=$3, convocado=$4 where acusacion_id=$1 and jurado_id=$2 and voto is null', [v.acusacion_id, v.jurado_id, nuevo.id, ahora]);
      if (!r.rowCount) continue;
      const { rows: ev } = await c.query('select lectura from juego.evidencia where id = any($1)', [v.evidencias]);
      const datos: Eventos['justicia.jurado_convocado'] = { casoId: v.caso_id, acusacionId: v.acusacion_id, acusadoId: v.acusado_id, evidencias: ev.map((e) => e.lectura) };
      avisos.push({ tipo: 'justicia.jurado_convocado' as const, audiencia: 'personajes' as const, casoId: v.caso_id as Id, testigos: [nuevo.id as Id], datos });
    }
    await registrar(c, ahora, avisos);
    return avisos.length;
  });
}
