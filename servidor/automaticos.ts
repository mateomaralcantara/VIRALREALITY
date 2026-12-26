// Modo práctica: jugadores automáticos que ocupan los papeles que falten.
// Actúan por el mismo bus que las personas y solo leen lo que `eventosDe`, `vista` y el directorio les muestran.
import { randomUUID } from 'node:crypto';
import type { Afirmacion, Comandos, Eventos, Id, Profesion } from '../spec/contratos.ts';
import { hablar, nombrado } from '../motores/dialogo.ts';
import { apariencia } from '../motores/elenco.ts';
import { COSTO_ENCUBRIR } from '../motores/reglas.ts';
import { tick, type Pool, type Reloj } from './base.ts';
import type { Bus } from './bus.ts';
import { crearLector, type Lector } from './lector.ts';
import type { Cuentas } from './cuentas.ts';
import { crearPersonaje, LUGARES } from './mundo.ts';
import type { Verdad } from './verdad.ts';

// Apariencias variadas: ningún calzado ni tejido pertenece a una sola persona.
const REPARTO: [string, Profesion][] = [
  ['P001', 'comandante'], ['P005', 'detective'], ['P014', 'criminalista'], ['P039', 'fiscal'],
  ['P021', 'ciudadano'], ['P025', 'ciudadano'], ['P038', 'periodista'], ['P026', 'ciudadano'],
  ['P028', 'ciudadano'], ['P030', 'ciudadano'], ['P036', 'ciudadano'], ['P020', 'periodista'],
];
const uno = <T>(xs: readonly T[]): T | undefined => xs[Math.floor(Math.random() * xs.length)];
const azarosa = (p: number) => Math.random() < p;
type Lectura = { lectura: Afirmacion; confianza: number };
const peso = (x: Lectura) => x.confianza / (x.lectura.rasgo?.valores.length ?? 1);

export async function crearAutomaticos(o: { juego: Pool; bus: Bus; verdad: Verdad; cuentas: Cuentas; reloj: Reloj; esperaMs?: number; conectados?: () => ReadonlySet<Id> }) {
  const { juego, bus, verdad, cuentas, reloj, esperaMs = 12_000, conectados = () => new Set<Id>() } = o;
  const ids: Id[] = [];
  // Al reiniciar se reutilizan los mismos personajes.
  const { rows: previos } = await juego.query(`select id, nombre from juego.personaje where ficha->>'automatico'='si'`);
  for (const [retrato, profesion] of REPARTO) {
    const { nombre, edad } = apariencia(retrato)!;
    ids.push(previos.find((p) => p.nombre === nombre)?.id
      ?? await crearPersonaje(juego, reloj, await cuentas.crearInterna(), { nombre, edadFicticia: edad, profesion, retrato, ficha: { automatico: 'si' } }));
  }
  const vistoDesde = new Map<string, number>();
  /** Verdadero cuando `clave` lleva sin cambiar el tiempo dado, en segundos reales: da margen a las personas. */
  const reposa = (clave: string, ms: number) => { const t = vistoDesde.get(clave); if (t === undefined) { vistoDesde.set(clave, Date.now()); return false; } return Date.now() - t >= ms; };

  // Conversación: solo cuando hay una persona delante que pueda oírla.
  const turnoDe = new Map<Id, { seq: number; habla: Id }>(), ultimaCharla = new Map<Id, number>();
  type Leidos = Awaited<ReturnType<Lector['leer']>>['eventos'];
  async function conversar(yo: Id, v: NonNullable<Awaited<ReturnType<Bus['vista']>>>, eventos: Leidos): Promise<boolean> {
    const vivos = conectados(), lugar = v.yo.lugarId;
    if (!v.presentes.some((p) => vivos.has(p) && !ids.includes(p))) return false;
    const dichos = eventos.filter((e) => e.tipo === 'social.dicho' && e.lugarId === lugar && e.texto), ult = dichos.at(-1);
    const fichas = new Map((await bus.directorio()).map((f) => [f.id, f])), nombre = (id: Id | undefined) => fichas.get(id ?? '')?.nombre ?? 'alguien';
    const pendiente = ult && ult.actorId !== yo && ult.actorId && v.presentes.includes(ult.actorId) && !vistoDesde.has(`oido:${yo}:${ult.id}`) ? ult : null;
    let oido: { de: string; texto: string } | null = null, privado = false;
    if (pendiente) {
      const persona = !ids.includes(pendiente.actorId!); privado = pendiente.audiencia === 'personajes';
      const otro = v.presentes.find((p) => p !== yo && ids.includes(p) && nombrado(pendiente.texto!, nombre(p)));
      const mio = privado || nombrado(pendiente.texto!, v.yo.nombre);
      // Una sola voz contesta a cada frase, y dos automáticos no se contestan sin fin.
      const seguidas = dichos.slice(-4).filter((e) => ids.includes(e.actorId!)).length;
      const t = turnoDe.get(lugar), libre = !t || t.seq !== pendiente.seq || t.habla === yo;
      if (!reposa(`pausa:${pendiente.id}`, persona ? 900 : 3500) || !libre) return false;
      if (!mio && (otro || (!persona && (seguidas >= 4 || azarosa(0.35))))) { vistoDesde.set(`oido:${yo}:${pendiente.id}`, Date.now()); return false; }
      turnoDe.set(lugar, { seq: pendiente.seq, habla: yo }); vistoDesde.set(`oido:${yo}:${pendiente.id}`, Date.now());
      oido = { de: nombre(pendiente.actorId), texto: pendiente.texto! };
    } else if (Date.now() - (ultimaCharla.get(lugar) ?? 0) < Math.max(esperaMs, 9000) || !azarosa(0.5)) return false;
    ultimaCharla.set(lugar, Date.now());
    const pasos = eventos.filter((e) => e.tipo === 'mundo.movido').map((e) => ({ ...e, datos: e.datos as Eventos['mundo.movido'] }));
    const frase = hablar({
      yo: { nombre: v.yo.nombre, papel: apariencia(fichas.get(yo)?.retrato)?.papel ?? '', lugarId: lugar },
      vengoDe: pasos.findLast((e) => e.actorId === yo)?.datos.desde ?? null,
      vistos: pasos.filter((e) => e.actorId && e.actorId !== yo && e.datos.hacia !== e.datos.desde).slice(-60).map((e) => ({ nombre: nombre(e.actorId), lugarId: e.datos.hacia, tick: e.tickVirtual })),
      charlas: pendiente ? dichos.filter((e) => e.actorId === pendiente.actorId).length : 0, tick: tick(reloj.ahora()),
      oficio: v.yo.profesion, presentes: v.presentes.filter((p) => p !== yo && ids.includes(p)).map(nombre), ausentes: [...fichas.keys()].filter((p) => p !== yo && !v.presentes.includes(p)).map(nombre),
      casos: v.casos.map((k) => ({ codigo: k.codigo, lugarId: k.lugarId, abierto: !k.estado.startsWith('cerrado'),
        acusado: nombreSi(eventos.findLast((e) => e.tipo === 'justicia.acusado' && e.casoId === k.id)?.datos, nombre) })),
    }, oido, Math.random);
    if (dichos.slice(-3).some((e) => e.texto === frase)) return false;      // no repetir lo que se acaba de oír
    await bus.ejecutar(yo, { comandoId: randomUUID(), tipo: 'social.hablar', datos: { texto: frase, ...(privado && pendiente ? { destinatarioId: pendiente.actorId! } : {}) } });
    return true;
  }
  const nombreSi = (d: unknown, nombre: (id: Id) => string) => (d ? nombre((d as { acusadoId: Id }).acusadoId) : null);

  async function actuar(yo: Id, lector: Lector): Promise<void> {
    const pedir = <K extends keyof Comandos>(tipo: K, datos: Comandos[K]) => bus.ejecutar(yo, { comandoId: randomUUID(), tipo, datos });
    const v = await bus.vista(yo);
    if (!v) return;
    const { eventos } = await lector.leer(v);
    const de = <K extends keyof Eventos>(tipo: K, casoId?: Id) => eventos.filter((e) => e.tipo === tipo && (!casoId || e.casoId === casoId))
      .map((e) => ({ ...e, datos: e.datos as Eventos[K] }));
    const irA = (lugarId: Id) => pedir('mundo.mover', { lugarId });

    if (await conversar(yo, v, eventos)) return;

    // ── Papel secreto
    const s = await verdad.privadoDe(yo);
    if (s.oferta) { await pedir('rol.responder', { aceptar: true }); return; }
    if (s.puedePlanear && !s.enMarcha) {
      const objetivo = uno(['museo', 'cafe', 'laboratorio'] as const)!;
      if (!['museo', 'cafe', 'laboratorio'].includes(v.yo.lugarId)) { await irA(objetivo); return; }
      const cartas = (['coartada', 'degradar_rastro', 'desviar_sospecha'] as const).filter(() => azarosa(0.4)).slice(0, Math.floor((s.cautela ?? 0) / COSTO_ENCUBRIR));
      await pedir('incidente.planear', { categoria: uno(['sustraccion', 'sabotaje'] as const)!, lugarId: v.yo.lugarId, enfoque: uno(['rapido', 'paciente', 'con_complice'] as const)!, encubrimiento: cartas });
      return;
    }
    for (const casoId of s.propios) {
      const k = v.casos.find((x) => x.id === casoId);
      if (k?.estado.startsWith('cerrado') && reposa(`confesar:${casoId}`, esperaMs)) { await pedir('justicia.confesar', { casoId }); return; }
    }

    // ── Jurado: pesa lo citado con su propia exigencia
    const fichas = await bus.directorio();
    const encaja = (id: Id, l: Afirmacion) => { const p = fichas.find((f) => f.id === id); return !!p && !!l.rasgo && l.rasgo.valores.includes(p.rasgos[l.rasgo.cual]); };
    for (const acusacionId of v.juradoPendiente) {
      const cita = de('justicia.jurado_convocado').find((e) => e.datos.acusacionId === acusacionId)?.datos;
      if (!cita || !reposa(`votar:${yo}:${acusacionId}`, esperaMs * Math.random())) continue;
      const total = cita.evidencias.reduce((n, x) => n + peso(x), 0), suyo = cita.evidencias.reduce((n, x) => n + (encaja(cita.acusadoId, x.lectura) ? peso(x) : 0), 0);
      await pedir('justicia.votar', { acusacionId, voto: total > 0 && suyo / total >= 0.55 + Math.random() * 0.35 ? 'condena' : 'absolucion' });
      return;
    }

    // ── Preguntas: se responde con lo vivido. Quien tiene algo que ocultar puede mentir.
    for (const p of de('investigacion.preguntado').filter((e) => e.datos.personajeId === yo)) {
      const clave = `resp:${p.id}`;
      const k = v.casos.find((x) => x.id === p.datos.casoId);
      if (vistoDesde.has(`${clave}:hecha`) || k?.estado !== 'activo' || !reposa(clave, 1500 + Math.random() * 3000)) continue;
      vistoDesde.set(`${clave}:hecha`, Date.now());
      const pasos = de('mundo.movido'), hasta = tick(reloj.ahora());
      const antes = pasos.filter((e) => e.tickVirtual <= k.tickApertura);
      if (p.datos.pregunta === 'donde_estabas') {
        const mios = antes.filter((e) => e.actorId === yo), ult = mios.at(-1);
        // El tramo en el que probablemente ocurrió: el último pasado en el lugar del caso, o el último de todos.
        const i = Math.max(mios.findLastIndex((e) => e.datos.hacia === k.lugarId), -1), t = i >= 0 ? mios[i]! : ult;
        const fin = t ? pasos.find((e) => e.actorId === yo && e.tickVirtual > t.tickVirtual)?.tickVirtual ?? hasta : hasta;
        const culpable = s.propios.includes(k.id), real = t?.datos.hacia ?? 'plaza';
        await pedir('investigacion.declarar', { casoId: k.id, afirmacion: { predicado: 'estuvo_en', sujetoId: yo,
          objetoId: culpable ? LUGARES.map((l) => l[0]).find((l) => l !== k.lugarId && l !== 'plaza')! : real, desdeTick: t?.tickVirtual ?? k.tickApertura - 60, hastaTick: Math.max(fin, (t?.tickVirtual ?? 0) + 1) } });
      } else {
        const otro = antes.filter((e) => e.actorId !== yo && e.datos.hacia === k.lugarId).at(-1) ?? antes.filter((e) => e.actorId !== yo).at(-1);
        if (otro?.actorId) await pedir('investigacion.declarar', { casoId: k.id, afirmacion: { predicado: 'vio_a', sujetoId: otro.actorId, objetoId: otro.datos.hacia, desdeTick: otro.tickVirtual, hastaTick: otro.tickVirtual + 5 } });
      }
      return;
    }

    // ── Equipo
    // Las personas conectadas van primero: con una en el equipo, los automáticos esperan bastante más.
    const vivos = conectados(), conPersona = (k: { plazas: { ocupanteId: Id | null }[] }) => k.plazas.some((p) => p.ocupanteId && vivos.has(p.ocupanteId));
    const libre = v.casos.find((k) => ['convocatoria', 'activo', 'frio'].includes(k.estado) && !k.plazas.some((p) => p.ocupanteId === yo) && k.plazas.some((p) => !p.ocupanteId && p.obligatoria && p.profesion === v.yo.profesion));
    if (libre && reposa(`plaza:${libre.id}:${v.yo.profesion}`, fichas.some((f) => vivos.has(f.id) && f.profesion === v.yo.profesion) ? esperaMs * 8 : esperaMs)) {   // primero las personas
      await pedir('equipo.solicitar', { plazaId: libre.plazas.find((p) => !p.ocupanteId && p.obligatoria && p.profesion === v.yo.profesion)!.id });
      return;
    }
    const caso = v.casos.findLast((k) => k.estado === 'activo' && k.plazas.some((p) => p.ocupanteId === yo));   // el más antiguo
    if (caso) {
      const casoId = caso.id;
      const halladas = de('evidencia.descubierta', casoId).map((e) => e.datos.evidenciaId);
      const leidas = new Set(de('evidencia.analizada', casoId).map((e) => e.datos.evidenciaId));
      const compartidas = de('evidencia.compartida', casoId).map((e) => e.datos);
      if (v.yo.disciplina) {
        const sinLeer = halladas.find((id) => !leidas.has(id)); if (sinLeer) { await pedir('evidencia.analizar', { evidenciaId: sinLeer }); return; }
        const sinDar = halladas.find((id) => !compartidas.some((c) => c.evidenciaId === id)); if (sinDar) { await pedir('evidencia.compartir', { evidenciaId: sinDar }); return; }
        if (!vistoDesde.has(`agotado:${yo}:${casoId}`)) {
          if (v.yo.lugarId !== caso.lugarId) { await irA(caso.lugarId); return; }
          if (!(await pedir('investigacion.examinar', { casoId, lugarId: caso.lugarId })).ok) return;
          const ahora = (await lector.leer(v)).nuevos.some((e) => e.tipo === 'evidencia.descubierta');
          if (!ahora) vistoDesde.set(`agotado:${yo}:${casoId}`, Date.now());
          return;
        }
      }
      const hipotesis = de('hipotesis.formulada', casoId).map((e) => e.datos), cerradas = new Map(de('hipotesis.cerrada', casoId).map((e) => [e.datos.hipotesisId, e.datos.estado]));
      const vinculos = de('hipotesis.vinculada', casoId).map((e) => e.datos);
      // Lo normal es esperar a tener material variado; si no llega más, se trabaja con lo que haya.
      const cuaja = (compartidas.length >= 3 && new Set(compartidas.map((c) => c.disciplina)).size >= 2)
        || (reposa(`escaso:${yo}:${casoId}:${compartidas.length}`, esperaMs * 15) && compartidas.length > 0);
      const calma = reposa(`calma:${yo}:${casoId}:${compartidas.length}:${hipotesis.length}:${cerradas.size}`, esperaMs * (conPersona(caso) ? 4 : 1) * (v.yo.profesion === 'detective' ? 1 : 2));
      const enlazada = hipotesis.find((h) => !cerradas.has(h.hipotesisId) && compartidas.length > 0 && compartidas.every((c) => vinculos.some((x) => x.hipotesisId === h.hipotesisId && x.evidenciaId === c.evidenciaId)));
      // Si el equipo ya enlazó todo, el comandante decide pronto.
      const listo = !!enlazada && v.yo.profesion === 'comandante' && reposa(`decidir:${enlazada.hipotesisId}:${vinculos.length}`, esperaMs);
      if (['detective', 'comandante'].includes(v.yo.profesion) && cuaja && (calma || listo) && ![...cerradas.values()].includes('sostenida')) {
        const abierta = hipotesis.find((h) => !cerradas.has(h.hipotesisId) && h.enunciado.predicado === 'es_responsable' && h.enunciado.sujetoId);
        if (!abierta) {
          // También se sospecha de los compañeros: el culpable puede estar en el equipo. La fiscalía no se acusa a sí misma.
          const nota = (id: Id) => compartidas.reduce((n, x) => n + (encaja(id, x.lectura) ? peso(x) : 0), Math.random());
          const descartados = new Set(hipotesis.filter((h) => cerradas.get(h.hipotesisId) === 'descartada').map((h) => h.enunciado.sujetoId));
          const mejor = fichas.filter((f) => f.id !== yo && !descartados.has(f.id) && !caso.plazas.some((p) => p.profesion === 'fiscal' && p.ocupanteId === f.id)).map((f) => ({ f, n: nota(f.id) })).sort((a, b) => b.n - a.n)[0];
          if (mejor) await pedir('hipotesis.formular', { casoId, enunciado: { predicado: 'es_responsable', sujetoId: mejor.f.id } });
          return;
        }
        const suelta = compartidas.find((c) => !vinculos.some((x) => x.hipotesisId === abierta.hipotesisId && x.evidenciaId === c.evidenciaId));
        if (suelta) { await pedir('hipotesis.vincular', { hipotesisId: abierta.hipotesisId, evidenciaId: suelta.evidenciaId, relacion: encaja(abierta.enunciado.sujetoId!, suelta.lectura) ? 'apoya' : 'contradice' }); return; }
        if (v.yo.profesion === 'comandante') {
          // Tras tres descartes se conforma con menos: un caso dudoso debe poder llegar al jurado.
          const descartadas = [...cerradas.values()].filter((x) => x === 'descartada').length;
          const apoyos = vinculos.filter((x) => x.hipotesisId === abierta.hipotesisId && x.relacion === 'apoya').length;
          await pedir('hipotesis.cerrar', { hipotesisId: abierta.hipotesisId, estado: apoyos >= (descartadas >= 3 ? 1 : 2) ? 'sostenida' : 'descartada' }); return;
        }
      }
      const firme = hipotesis.find((h) => cerradas.get(h.hipotesisId) === 'sostenida' && h.enunciado.predicado === 'es_responsable');
      if (v.yo.profesion === 'fiscal' && firme?.enunciado.sujetoId && reposa(`acusar:${firme.hipotesisId}`, esperaMs * (conPersona(caso) ? 5 : 0.5))) {
        await pedir('justicia.acusar', { casoId, acusadoId: firme.enunciado.sujetoId, evidenciaIds: compartidas.slice(0, 20).map((c) => c.evidenciaId) }); return;
      }
      // El detective pregunta a quien tiene delante.
      if (v.yo.profesion === 'detective' && azarosa(0.3)) {
        const otro = uno(v.presentes.filter((p) => p !== yo && !caso.plazas.some((z) => z.ocupanteId === p)));
        if (otro) { await pedir('investigacion.preguntar', { casoId, personajeId: otro, pregunta: uno(['donde_estabas', 'a_quien_viste'] as const)! }); return; }
      }
      if (v.yo.disciplina && !vistoDesde.has(`agotado:${yo}:${casoId}`)) return;
    }
    // ── Vida corriente
    if (azarosa(0.25)) await irA(uno(LUGARES.filter((l) => l[0] !== v.yo.lugarId))![0]);
  }

  const lectores = new Map(ids.map((id) => [id, crearLector(bus, id)]));
  let parado = false, turno = 0;
  return {
    ids,
    /** Un paso de un jugador al azar rotativo. Lo llama el bucle principal. */
    async paso() {
      if (parado) return;
      const yo = ids[turno++ % ids.length]!;
      await actuar(yo, lectores.get(yo)!);
    },
    parar() { parado = true; },
  };
}
export type Automaticos = Awaited<ReturnType<typeof crearAutomaticos>>;
