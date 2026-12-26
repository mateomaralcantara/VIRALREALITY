import type { Afirmacion, CategoriaIncidente, Disciplina, Encubrimiento, Enfoque, Id, Pregunta, Profesion, Rasgo, Rechazo } from '../spec/contratos.ts';

/** Imágenes del elenco: de cuerpo entero y solo la cara. */
export const cuerpo = (retrato: string) => `/assets/elenco/${retrato}.webp`;
export const rostro = (retrato: string) => `/assets/elenco/${retrato}-cara.webp`;
export const escenario = (lugar: string, luz: 'dia' | 'noche') => `/assets/escenarios/${lugar}-${luz}.webp`;
export const LUGARES: Record<string, { nombre: string; en: string }> = {
  plaza: { nombre: 'Plaza Central', en: 'la Plaza Central' }, museo: { nombre: 'Museo', en: 'el Museo' }, cafe: { nombre: 'Café', en: 'el Café' },
  comisaria: { nombre: 'Comisaría', en: 'la Comisaría' }, laboratorio: { nombre: 'Laboratorio', en: 'el Laboratorio' }, juzgado: { nombre: 'Juzgado', en: 'el Juzgado' },
};
export const en = (id: Id | undefined) => LUGARES[id ?? '']?.en ?? 'algún lugar';
export const PROFESION: Partial<Record<Profesion, { nombre: string; hace: string }>> = {
  detective: { nombre: 'Detective', hace: 'Lee huellas de calzado e interroga.' },
  criminalista: { nombre: 'Criminalista', hace: 'Lee fibras y restos de tela.' },
  fiscal: { nombre: 'Fiscal', hace: 'Lee registros y decide a quién acusar.' },
  comandante: { nombre: 'Comandante', hace: 'Dirige y decide qué hipótesis se sostiene.' },
  periodista: { nombre: 'Periodista', hace: 'Observa, pregunta y declara.' },
  ciudadano: { nombre: 'Ciudadano', hace: 'Puede ser testigo, jurado o algo más.' },
};
export const profesion = (p: Profesion) => PROFESION[p]?.nombre ?? p;
export const INCIDENTE: Record<CategoriaIncidente, string> = { sustraccion: 'Sustracción', sabotaje: 'Sabotaje', fraude: 'Fraude', desaparicion: 'Desaparición', chantaje: 'Chantaje' };
export const ESTADO: Record<string, string> = {
  convocatoria: 'Buscando equipo', activo: 'En investigación', juicio: 'En juicio', frio: 'Caso frío',
  cerrado_condena: 'Cerrado: condena', cerrado_absolucion: 'Cerrado: absolución',
};
export const DISCIPLINA: Record<Disciplina, string> = { presencia: 'Huella', materia: 'Fibra', registro: 'Registro', digital: 'Rastro digital', conducta: 'Conducta' };
export const RASGO: Record<Rasgo, string> = { calzado: 'Calzado', fibra: 'Ropa', gremio: 'Gremio' };
export const PREGUNTA: Record<Pregunta, string> = { donde_estabas: '¿Dónde estabas?', a_quien_viste: '¿A quién viste?', relacion_con: '¿Qué relación tienes?' };
export const ENFOQUE: Record<Enfoque, [string, string]> = {
  rapido: ['Rápido', 'Más fibras a la vista.'], paciente: ['Paciente', 'Más huellas de paso.'], con_complice: ['Con ayuda', 'Menos rastros propios.'],
};
export const ENCUBRIR: Record<Encubrimiento, [string, string]> = {
  coartada: ['Coartada', 'El registro se vuelve impreciso.'], degradar_rastro: ['Degradar rastros', 'Las lecturas pierden confianza.'], desviar_sospecha: ['Desviar sospechas', 'Aparecen rastros de otras personas que pasaron por allí.'],
};
export const RECHAZO: Record<Rechazo | 'SIN_RED', string> = {
  NO_PERMITIDO: 'Ahora mismo no puedes hacer eso.', NO_DISPONIBLE: 'Ya no está disponible.', DATOS_INVALIDOS: 'Revisa los datos.',
  LIMITE: 'Has llegado al límite por ahora. Espera un poco.', CONFLICTO: 'Alguien se adelantó. Inténtalo otra vez.', SIN_RED: 'Sin conexión. Se enviará al volver.',
};
const lista = (xs: string[]) => xs.join(' o ');
export const lectura = (l: Afirmacion) => (l.rasgo ? `${RASGO[l.rasgo.cual]}: ${lista(l.rasgo.valores)}` : 'Sin lectura');
export const confianza = (n: number) => (n >= 75 ? 'fiable' : n >= 50 ? 'razonable' : 'dudosa');
export function hora(tick: number, inicial: number) {
  const m = ((tick % 1440) + 1440) % 1440;
  return `Día ${Math.floor(tick / 1440) - Math.floor(inicial / 1440) + 1}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function frase(a: Afirmacion, nombre: (id: Id | undefined) => string, inicial: number) {
  const cuando = a.desdeTick === undefined ? '' : ` (${hora(a.desdeTick, inicial)}${a.hastaTick !== undefined && a.hastaTick !== a.desdeTick ? ` a ${hora(a.hastaTick, inicial)}` : ''})`;
  if (a.predicado === 'estuvo_en') return `${nombre(a.sujetoId)} estuvo en ${en(a.objetoId)}${cuando}`;
  if (a.predicado === 'vio_a') return `Vio a ${nombre(a.sujetoId)} en ${en(a.objetoId)}${cuando}`;
  return `${nombre(a.sujetoId)} es responsable`;
}
