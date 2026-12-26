// Convierte los eventos que recibe este personaje en lo que se dibuja. Sin red ni pantalla: se prueba aparte.
import type { Afirmacion, Disciplina, Eventos, Id, Medida, Veredicto } from '../spec/contratos.ts';
import type { EventoVisto, MensajeServidor, Persona } from '../servidor/red.ts';
import type { Vista } from '../servidor/bus.ts';
import type { Privado } from '../servidor/verdad.ts';

export type CasoVista = Vista['casos'][number];
export interface Mundo {
  vista: Vista; privado: Privado; personas: Map<Id, Persona>; eventos: EventoVisto[]; minutosPorSegundo: number;
  /** Momento local en que llegó el último reloj del servidor. */
  recibido: number;
}
export function aplicar(m: Mundo | null, x: Extract<MensajeServidor, { t: 'estado' }>, ahora: number): Mundo {
  const previos = x.reinicio || !m ? [] : m.eventos, ultimo = previos.at(-1)?.seq ?? 0;
  return {
    vista: x.vista, privado: x.privado, minutosPorSegundo: x.minutosPorSegundo, recibido: ahora,
    personas: x.directorio ? new Map(x.directorio.map((p) => [p.id, p])) : m?.personas ?? new Map(),
    eventos: [...previos, ...x.eventos.filter((e) => e.seq > ultimo)],
  };
}

type Dato<K extends keyof Eventos> = Omit<EventoVisto, 'datos'> & { datos: Eventos[K] };
export const de = <K extends keyof Eventos>(eventos: EventoVisto[], tipo: K, casoId?: Id) =>
  eventos.filter((e) => e.tipo === tipo && (!casoId || e.casoId === casoId)) as Dato<K>[];

export interface Evidencia { id: Id; disciplina: Disciplina; mia: boolean; compartida: boolean; lectura?: Afirmacion; confianza?: number }
export interface Hipotesis { id: Id; enunciado: Afirmacion; estado: 'abierta' | 'sostenida' | 'descartada'; vinculos: Record<Id, 'apoya' | 'contradice'> }
export interface Resumen {
  sello: string | null; evidencias: Evidencia[]; hipotesis: Hipotesis[];
  testimonios: { id: Id; declaranteId: Id; afirmacion: Afirmacion; choca: boolean }[];
  medidas: Medida[]; acusado: Id | null; resultado: Veredicto | null;
  citadas: Eventos['justicia.jurado_convocado'] | null; verdad: Eventos['verdad.desclasificada'] | null;
}
export function resumir(eventos: EventoVisto[], casoId: Id): Resumen {
  const ev = new Map<Id, Evidencia>(), hip = new Map<Id, Hipotesis>(), chocan = new Set<Id>();
  const r: Resumen = { sello: null, evidencias: [], hipotesis: [], testimonios: [], medidas: [], acusado: null, resultado: null, citadas: null, verdad: null };
  for (const e of eventos) {
    if (e.casoId !== casoId) continue;
    const d = e.datos as never as Eventos[keyof Eventos] & Record<string, never>;
    switch (e.tipo) {
      case 'incidente.descubierto': r.sello = d.compromiso; break;
      case 'evidencia.descubierta': ev.set(d.evidenciaId, { id: d.evidenciaId, disciplina: d.disciplina, mia: true, compartida: false }); break;
      case 'evidencia.analizada': { const x = ev.get(d.evidenciaId); if (x) { x.lectura = d.lectura; x.confianza = d.confianza; } break; }
      case 'evidencia.compartida': ev.set(d.evidenciaId, { id: d.evidenciaId, disciplina: d.disciplina, mia: ev.get(d.evidenciaId)?.mia ?? false, compartida: true, lectura: d.lectura, confianza: d.confianza }); break;
      case 'testimonio.registrado': r.testimonios.push({ id: d.testimonioId, declaranteId: d.declaranteId, afirmacion: d.afirmacion, choca: false }); break;
      case 'contradiccion.detectada': (d.entre as Id[]).forEach((x) => chocan.add(x)); break;
      case 'hipotesis.formulada': hip.set(d.hipotesisId, { id: d.hipotesisId, enunciado: d.enunciado, estado: 'abierta', vinculos: {} }); break;
      case 'hipotesis.vinculada': { const h = hip.get(d.hipotesisId); if (h) h.vinculos[d.evidenciaId] = d.relacion; break; }
      case 'hipotesis.cerrada': { const h = hip.get(d.hipotesisId); if (h) h.estado = d.estado; break; }
      case 'investigacion.evaluada': r.medidas = d.medidas; break;
      case 'justicia.acusado': r.acusado = d.acusadoId; break;
      case 'justicia.jurado_convocado': r.citadas = d as never; break;
      case 'justicia.resuelto': r.resultado = d.resultado; break;
      case 'verdad.desclasificada': r.verdad = d as never; break;
    }
  }
  r.evidencias = [...ev.values()]; r.hipotesis = [...hip.values()];
  for (const t of r.testimonios) t.choca = chocan.has(t.id);
  return r;
}
export const enEquipo = (k: CasoVista, yo: Id) => k.plazas.some((p) => p.ocupanteId === yo);
export const encaja = (p: Persona, l: Afirmacion | undefined) => !!l?.rasgo && l.rasgo.valores.includes(p.rasgos[l.rasgo.cual]);

export type Zona = 'aqui' | 'caso' | 'privado';
export interface Paso { texto: string; zona: Zona; casoId?: Id; urgente?: boolean }
/** Una sola indicación: lo más útil que esta persona puede hacer ahora. */
export function siguientePaso(m: Mundo, respondidas: ReadonlySet<Id>, vistos: ReadonlySet<string> = new Set()): Paso {
  const { vista: v, privado, eventos } = m, yo = v.yo;
  if (privado.oferta) return { texto: 'Tienes un mensaje privado.', zona: 'privado', urgente: true };
  const juicio = v.casos.find((k) => k.estado === 'juicio' && v.juradoPendiente.length && de(eventos, 'justicia.jurado_convocado', k.id).some((e) => v.juradoPendiente.includes(e.datos.acusacionId)));
  if (juicio) return { texto: `Te toca votar en el jurado de ${juicio.codigo}.`, zona: 'caso', casoId: juicio.id, urgente: true };
  if (preguntasPendientes(m, respondidas).length) return { texto: 'Alguien del equipo te ha hecho una pregunta.', zona: 'aqui', urgente: true };
  // Un desenlace no debe perderse porque se abra otro caso. Cada caso avisa del veredicto y, si llega, de la confesión.
  const cerrado = v.casos.find((k) => k.estado.startsWith('cerrado') && !vistos.has(claveFinal(m, k)));
  if (cerrado) return { texto: de(eventos, 'verdad.desclasificada', cerrado.id).length ? `Ya se sabe la verdad de ${cerrado.codigo}.` : `Hay veredicto en ${cerrado.codigo}.`, zona: 'caso', casoId: cerrado.id, urgente: true };
  // Texto neutro a propósito: quien mire esta pantalla de reojo no debe deducir nada.
  if (privado.puedePlanear && !privado.enMarcha || privado.propios.some((id) => v.casos.find((k) => k.id === id)?.estado.startsWith('cerrado')))
    return { texto: 'Tienes algo pendiente en la pestaña privada.', zona: 'privado' };
  const mio = v.casos.find((k) => k.estado === 'activo' && enEquipo(k, yo.id));
  if (mio) return { zona: 'caso', casoId: mio.id, texto: pasoDeEquipo(m, mio) };
  const plaza = v.casos.find((k) => ['convocatoria', 'activo', 'frio'].includes(k.estado) && !enEquipo(k, yo.id) && k.plazas.some((p) => !p.ocupanteId && p.profesion === yo.profesion));
  if (plaza) return { texto: `${plaza.codigo} necesita tu profesión. Únete al equipo.`, zona: 'caso', casoId: plaza.id, urgente: true };
  const espera = v.casos.find((k) => k.estado === 'convocatoria' && enEquipo(k, yo.id));
  if (espera) return { texto: 'Ya estás en el equipo. La investigación empieza cuando se completen las plazas.', zona: 'caso', casoId: espera.id };
  const vivo = v.casos.find((k) => !k.estado.startsWith('cerrado'));
  if (vivo) return { texto: `${vivo.codigo} sigue abierto. Si viste algo, puedes declararlo.`, zona: 'caso', casoId: vivo.id };
  return { texto: 'La ciudad está tranquila. Pasea y fíjate en quién ves: más tarde puede importar.', zona: 'aqui' };
}
export const claveFinal = (m: Mundo, k: CasoVista) => `${k.id}:${de(m.eventos, 'verdad.desclasificada', k.id).length}`;
function pasoDeEquipo(m: Mundo, k: CasoVista): string {
  const yo = m.vista.yo, r = resumir(m.eventos, k.id), mias = r.evidencias.filter((e) => e.mia);
  if (mias.some((e) => !e.lectura)) return 'Tienes una evidencia sin leer.';
  if (mias.some((e) => !e.compartida)) return 'Comparte tu evidencia: nadie más del equipo la ve todavía.';
  const compartidas = r.evidencias.filter((e) => e.compartida), firme = r.hipotesis.find((h) => h.estado === 'sostenida'), abierta = r.hipotesis.find((h) => h.estado === 'abierta');
  if (firme) return yo.profesion === 'fiscal' ? 'Hay una hipótesis sostenida. Puedes acusar.' : 'La hipótesis está sostenida. La fiscalía decide si acusa.';
  if (yo.disciplina && !mias.length) return yo.lugarId === k.lugarId ? 'Busca rastros en este lugar.' : 'Ve al lugar del incidente para buscar rastros.';
  if (abierta) return yo.profesion === 'comandante' ? 'Decide si la hipótesis abierta se sostiene.' : 'Une evidencias a la hipótesis: ¿la apoyan o la contradicen?';
  if (compartidas.length >= 3) return 'Compara las evidencias con las personas y formula una hipótesis.';
  return yo.disciplina ? 'Sigue buscando rastros o pregunta a quien tengas cerca.' : 'Tu equipo está buscando rastros. Pregunta a quien tengas cerca.';
}
export const preguntasPendientes = (m: Mundo, respondidas: ReadonlySet<Id>) =>
  de(m.eventos, 'investigacion.preguntado').filter((e) => e.datos.personajeId === m.vista.yo.id && !respondidas.has(e.id)
    && ['activo', 'juicio'].includes(m.vista.casos.find((k) => k.id === e.datos.casoId)?.estado ?? ''));

/** Lo que este personaje vivió: dónde estuvo y a quién vio llegar. */
export interface Recuerdo { clave: Id; afirmacion: Afirmacion }
export function recuerdos(m: Mundo): Recuerdo[] {
  const yo = m.vista.yo.id, pasos = de(m.eventos, 'mundo.movido');
  return pasos.map((e): Recuerdo => {
    if (e.actorId !== yo) return { clave: e.id, afirmacion: { predicado: 'vio_a', sujetoId: e.actorId!, objetoId: e.datos.hacia, desdeTick: e.tickVirtual, hastaTick: e.tickVirtual + 5 } };
    const fin = pasos.find((x) => x.actorId === yo && x.seq > e.seq)?.tickVirtual ?? m.vista.tick;
    return { clave: e.id, afirmacion: { predicado: 'estuvo_en', sujetoId: yo, objetoId: e.datos.hacia, desdeTick: e.tickVirtual, hastaTick: Math.max(fin, e.tickVirtual + 1) } };
  }).reverse();
}
