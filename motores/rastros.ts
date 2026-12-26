// Crime Simulation: convierte decisiones abstractas en rastros. Función pura, sin base de datos ni reloj.
import type { Disciplina, EntradaRastros, Rasgo, Rasgos, Rastro } from '../spec/contratos.ts';
import { azar, canonico, sha256 } from './azar.ts';

export const REGLAS = '1';
export const COSTO_ENCUBRIR = 3;
export const RASGOS: Record<Rasgo, readonly string[]> = {
  calzado: ['botas', 'deportivas', 'formal', 'sandalias'],
  fibra: ['lana', 'algodón', 'cuero', 'lino'],
  gremio: ['puerto', 'artes', 'comercio', 'universidad'],
};
type DisciplinaPrototipo = 'presencia' | 'materia' | 'registro';
const LEE: Record<DisciplinaPrototipo, Rasgo> = { presencia: 'calzado', materia: 'fibra', registro: 'gremio' };
const BASE: Record<EntradaRastros['decisiones']['enfoque'], DisciplinaPrototipo[]> = {
  rapido: ['materia', 'materia', 'presencia', 'registro'],
  paciente: ['presencia', 'presencia', 'materia', 'registro'],
  con_complice: ['presencia', 'materia', 'registro'],
};
export type RastroNuevo = Omit<Rastro, 'id'>;

export const compromiso = (entrada: EntradaRastros, semilla: string) =>
  sha256(`${REGLAS}|${semilla}|${canonico(entrada)}`);

/**
 * Suelo de resolución: el autor deja siempre al menos tres rastros de tres disciplinas, y cada uno
 * descarta como mínimo la mitad de los valores posibles. Encubrir los vuelve imprecisos y añade otros; no los borra.
 */
export function generarRastros(e: EntradaRastros, semilla: string): RastroNuevo[] {
  const r = azar(`rastros:${semilla}`);
  const deja = (d: DisciplinaPrototipo, quien: { rasgos: Rasgos; tick: number }, calidad = r.entre(55, 95)): RastroNuevo => {
    const cual = LEE[d], margen = Math.round((110 - calidad) * 1.5);
    return {
      disciplina: d as Disciplina, lugarId: e.lugarId, calidad,
      hecho: {
        predicado: 'estuvo_en', objetoId: e.lugarId, rasgo: { cual, valores: [quien.rasgos[cual]] },
        desdeTick: quien.tick - r.entre(0, margen), hastaTick: quien.tick + r.entre(1, margen + 1),
      },
    };
  };
  const autor = { rasgos: e.autor.rasgos, tick: e.tick };
  const rastros = BASE[e.decisiones.enfoque].map((d) => deja(d, autor));

  for (const carta of new Set(e.decisiones.encubrimiento)) {
    if (carta === 'coartada') {
      for (const x of rastros) if (x.disciplina === 'presencia') { x.hecho.desdeTick! -= 240; x.hecho.hastaTick! += 240; }
      rastros.push(deja('registro', autor, r.entre(55, 75)));
    } else if (carta === 'degradar_rastro') {
      const x = r.uno(rastros), g = x.hecho.rasgo!;
      const otro = r.uno(RASGOS[g.cual].filter((v) => !g.valores.includes(v)));
      g.valores = r.mezclar([...g.valores, otro]);
      x.calidad = r.entre(25, 45);
      rastros.push(deja('materia', autor, r.entre(55, 75)));
    } else {
      if (e.otros.length) rastros.push(deja(r.uno(['presencia', 'materia'] as const), r.uno(e.otros)));
      rastros.push(deja('presencia', autor, r.entre(55, 75)));
    }
  }
  // Otras personas también pasaron por allí: sus rastros son ciertos, pero no señalan al autor.
  if (e.otros.length) {
    for (let i = r.entre(1, 2); i > 0; i--) rastros.push(deja(r.uno(['presencia', 'materia', 'registro'] as const), r.uno(e.otros)));
  }
  return r.mezclar(rastros);
}
