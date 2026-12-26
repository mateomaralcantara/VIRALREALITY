// Investigation: cálculos puros. Ninguno recibe la verdad del caso.
import type { Afirmacion, Id, Medida } from '../spec/contratos.ts';

export interface Declaracion { id: Id; afirmacion: Afirmacion }

/** «Vi a X en el café» y «estuve en el café» sitúan a alguien. Dos declaraciones chocan si sitúan a la misma persona en dos lugares durante el mismo intervalo. */
export function seContradicen(a: Afirmacion, b: Afirmacion): boolean {
  const situa = (x: Afirmacion) => ((x.predicado === 'estuvo_en' || x.predicado === 'vio_a') && x.sujetoId && x.objetoId
    && x.desdeTick !== undefined && x.hastaTick !== undefined ? { q: x.sujetoId, l: x.objetoId, d: x.desdeTick, h: x.hastaTick } : null);
  const p = situa(a), q = situa(b);
  return !!p && !!q && p.q === q.q && p.l !== q.l && p.d < q.h && q.d < p.h;
}

export interface ActividadPeriodo {
  analizadas: number; compartidas: number; hipotesisCorroboradas: number;
  contradicciones: number; contradiccionesTratadas: number;
  miembros: number; miembrosActivos: number; bajosSeguidos: number;
}
export function evaluar(a: ActividadPeriodo): { factores: Record<string, number>; total: number; medidas: Medida[] } {
  const parte = (n: number, de: number) => (de > 0 ? Math.min(1, n / de) : 0);
  const factores = {
    evidencia: Math.min(3, a.analizadas) * 10,
    corroboracion: a.hipotesisCorroboradas > 0 ? 25 : 0,
    // Sin contradicciones pendientes no hay nada que penalizar, pero solo puntúa si hubo trabajo.
    contradicciones: a.contradicciones ? Math.round(15 * parte(a.contradiccionesTratadas, a.contradicciones)) : a.analizadas ? 15 : 0,
    coordinacion: Math.round(15 * parte(a.compartidas, a.analizadas)),
    participacion: Math.round(15 * parte(a.miembrosActivos, a.miembros)),
  };
  const total = Object.values(factores).reduce((x, y) => x + y, 0);
  const medidas: Medida[] = total >= 50 ? [] : total >= 25 ? ['revisar_evidencia', 'invitar_especialista']
    : a.bajosSeguidos >= 2 ? ['pasar_a_frio'] : ['abrir_plaza', 'sustituir_inactivo'];
  return { factores, total, medidas };
}
