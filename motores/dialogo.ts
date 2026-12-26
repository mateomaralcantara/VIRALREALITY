// Lo que dice un personaje automático. Función pura y sin IA: cada dato que menciona sale de un recuerdo suyo.
import type { Id } from '../spec/contratos.ts';

export interface Memoria {
  yo: { nombre: string; papel: string; lugarId: Id };
  /** Último lugar en el que estuvo antes de este. */
  vengoDe: Id | null;
  /** Llegadas que presenció, de la más antigua a la más reciente, con el nombre de quien llegó. */
  vistos: { nombre: string; lugarId: Id; tick: number }[];
  /** Veces que ha hablado antes con quien tiene delante. */
  charlas: number;
  casos: { codigo: string; lugarId: Id; abierto: boolean; acusado: string | null }[];
  tick: number;
  oficio: string;
  /** Quién está delante y quién más existe en la ciudad. */
  presentes: string[]; ausentes: string[];
}
export interface Oido { de: string; texto: string }
const EN: Record<Id, string> = { plaza: 'la plaza', museo: 'el museo', cafe: 'el café', comisaria: 'la comisaría', laboratorio: 'el laboratorio', juzgado: 'el juzgado' };
const AMBIENTE: Record<Id, string[]> = {
  plaza: ['Me gusta oír la fuente cuando la plaza se vacía.', 'Desde aquí se ve pasar a toda la ciudad.', 'Siempre acabo volviendo a esta plaza.'],
  museo: ['Ese cuadro grande parece distinto cada noche.', 'En el museo hasta los pasos suenan a secreto.', 'No me canso de mirar esa vasija.'],
  cafe: ['El café de aquí despierta a cualquiera.', 'En esta barra se entera uno de todo.', 'Yo invito, pero solo esta vez.'],
  comisaria: ['Ese tablero tiene más hilos que respuestas.', 'Aquí el teléfono siempre suena tarde.', 'Hay noches largas en esta comisaría.'],
  laboratorio: ['No toques nada: todo aquí es una prueba.', 'La ciencia no tiene prisa, y nosotros sí.', 'Un resto de tela cuenta más que mucha gente.'],
  juzgado: ['En esta sala se pesa cada palabra.', 'Un jurado también puede equivocarse.', 'Aquí el silencio impone.'],
};
const contraer = (t: string) => t.replace(/ a el /g, ' al ').replace(/ de el /g, ' del ');
const OFICIO: Record<string, string[]> = {
  comandante: ['Quiero hechos, no corazonadas.', 'Un buen equipo escucha antes de señalar.', 'Si alguien vio algo, que lo diga ya.'],
  detective: ['Todo el mundo deja huella. Hasta tú.', 'La mitad de mi trabajo es escuchar silencios.', 'Fíjate en los zapatos: cuentan por dónde ha pasado cada cual.'],
  criminalista: ['Una fibra no miente; quien la pierde, a veces.', 'Dame una muestra y te doy una respuesta.', 'La prisa contamina las pruebas.'],
  fiscal: ['Sin pruebas no hay acusación que aguante.', 'No acuso a nadie por parecer culpable.', 'El jurado querrá algo más que sospechas.'],
  periodista: ['Aquí hay una historia, lo noto.', 'Mi libreta está llena de preguntas.', 'Todo el mundo habla si le das tiempo.'],
  ciudadano: ['Yo solo pasaba por aquí. Como todos, supongo.', 'Esta ciudad cambia cuando se hace de noche.', 'Uno acaba conociendo a la gente por sus rutinas.'],
};
const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const nombrado = (texto: string, nombre: string) => llano(texto).split(/[^a-z]+/).includes(llano(nombre.split(' ')[0]!));
const saludo = (tick: number) => { const h = (((tick % 1440) + 1440) % 1440) / 60; return h < 6 || h >= 20 ? 'Buenas noches' : h < 13 ? 'Buenos días' : 'Buenas tardes'; };
const hace = (min: number) => (min < 60 ? 'hace un rato' : min < 180 ? 'hace un par de horas' : min < 1440 ? 'hace unas horas' : 'hace más de un día');
const pila = (n: string) => n.split(' ')[0]!;

/**
 * Responde a lo oído o, si no hay nada, saca un tema. `azar` va de 0 a 1.
 * Nunca da una pista sobre un papel secreto: quien es responsable y quien no lo es contestan exactamente igual.
 */
export const hablar = (m: Memoria, oido: Oido | null, azar: () => number): string => contraer(componer(m, oido, azar));
function componer(m: Memoria, oido: Oido | null, azar: () => number): string {
  const uno = <T>(xs: readonly T[]) => xs[Math.min(xs.length - 1, Math.floor(azar() * xs.length))]!;
  const t = oido ? llano(oido.texto) : '', a = oido ? pila(oido.de) : '', abierto = m.casos.findLast((k) => k.abierto);
  const visto = (xs: Memoria['vistos']) => { const v = xs.at(-1); return v && `Vi llegar a ${v.nombre} a ${EN[v.lugarId]} ${hace(m.tick - v.tick)}.`; };
  const otros = m.vistos.filter((v) => v.nombre !== oido?.de);
  if (oido) {
    const persona = otros.filter((v) => nombrado(oido.texto, v.nombre));
    if (persona.length) return visto(persona)!;
    const fuera = m.ausentes.find((n) => nombrado(oido.texto, n));
    if (fuera) return uno([`A ${pila(fuera)} no le he visto llegar a ningún sitio.`, `¿${pila(fuera)}? Hoy no nos hemos cruzado.`]);
    if (/quien eres|como te llamas|tu nombre|a que te dedicas/.test(t)) return `Soy ${m.yo.nombre}. ${m.yo.papel}.`;
    if (/donde estabas|de donde vienes|donde has estado/.test(t))
      return abierto ? 'Con un caso abierto, eso lo declaro en el expediente.' : m.vengoDe ? `Vengo de ${EN[m.vengoDe]}.` : 'No me he movido de aquí.';
    if (/a quien|has visto|viste|quien ha|visto a/.test(t)) return visto(otros) ?? 'No he visto llegar a nadie, y me fijo mucho.';
    if (/culpable|quien fue|sospech|caso|crimen|que ha pasado|que paso|robo|sabotaje/.test(t)) {
      if (!abierto) return 'Ahora mismo no hay ningún caso abierto, que yo sepa.';
      return abierto.acusado ? `Han acusado a ${abierto.acusado}. Que decida el jurado.` : `Lo de ${EN[abierto.lugarId]} sigue sin resolverse. ${visto(otros.filter((v) => v.lugarId === abierto.lugarId)) ?? 'Yo no vi a nadie por allí.'}`;
    }
    if (/adios|hasta luego|me voy|nos vemos/.test(t)) return `Cuídate, ${a}.`;
    if (/gracias/.test(t)) return uno(['No hay de qué.', `Para eso estamos, ${a}.`]);
    if (/^(hola|buen[oa]s|hey|que tal|como estas)/.test(t)) return m.charlas > 1 ? uno([`Otra vez tú, ${a}. Me alegro de verte.`, `${a}, ya nos vamos conociendo.`]) : `${saludo(m.tick)}, ${a}. Soy ${pila(m.yo.nombre)}.`;
    if (/\?/.test(oido.texto)) return uno(['Ojalá lo supiera.', 'Eso me pregunto yo también.', 'Pregúntame por alguien concreto y te digo si pasó por aquí.']);
    const v = visto(otros), tema = [v && `Puede ser. Yo solo sé lo que veo. ${v}`, 'Te escucho.', `Quizá tengas razón, ${a}.`, uno(AMBIENTE[m.yo.lugarId] ?? ['Curioso sitio.'])];
    return uno(tema.filter((x): x is string => !!x));
  }
  // Preguntar a alguien por otra persona: quien contesta lo hace con su propia memoria.
  if (m.presentes.length && m.ausentes.length && azar() < 0.4) return `${pila(uno(m.presentes))}, ¿has visto a ${pila(uno(m.ausentes))}?`;
  const juicio = m.casos.findLast((k) => k.abierto && k.acusado);
  if (juicio && azar() < 0.4) return uno([`Así que acusan a ${juicio.acusado}. No sé qué pensar.`, `¿De verdad creen que fue ${pila(juicio.acusado!)}?`, 'Ojalá el jurado mire bien las pruebas.']);
  return uno([uno(OFICIO[m.oficio] ?? OFICIO.ciudadano!), uno(AMBIENTE[m.yo.lugarId] ?? ['Curioso sitio.']), m.vengoDe ? `Vengo de ${EN[m.vengoDe]}. ¿Alguna novedad por aquí?` : `${saludo(m.tick)} a todos.`,
    visto(otros) ?? '¿Han visto llegar a alguien?', abierto ? `¿Saben algo de lo de ${EN[abierto.lugarId]}?` : 'Demasiada calma. No me fío.']);
}
