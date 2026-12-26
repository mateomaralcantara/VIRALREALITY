// Las voces usan el lector del propio equipo. Solo se eligen voces instaladas en él, así que ninguna frase sale a internet.
import type { Id } from '../spec/contratos.ts';

export interface Frase { id: Id; retrato: string; edad: number; texto: string }
interface Avisos { vigente(id: Id): boolean; empieza(f: Frase, ms: number): void; termina(f: Frase): void; avanza(f: Frase, letra: number): void }
export interface Habla { decir(f: Frase): void; sonido(si: boolean): void; callar(): void }
const motor = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const locales = () => motor?.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('es')) ?? [];
motor?.getVoices();                                         // algunos navegadores no las cargan hasta que se piden
export const hayVoces = () => locales().length > 0;
const AGUDAS = /female|mujer|helena|laura|sabina|paulina|m[oó]nica|marisol|dalia|elvira|luc[ií]a|paloma|ang[eé]lica|isabela|soledad|francisca/i;
/** En el elenco, las apariencias pares tienen voz aguda. La edad la hace más grave y pausada. */
export function timbre(retrato: string, edad: number) {
  const n = Number(retrato.slice(1)) || 1, aguda = n % 2 === 0, matiz = ((n * 7) % 10) / 10 - 0.45;
  return { aguda, tono: (aguda ? 1.18 : 0.78) + matiz * 0.28 - Math.max(0, edad - 40) * 0.004, ritmo: 1.06 + matiz * 0.12 - Math.max(0, edad - 45) * 0.006, n };
}
/** Una frase detrás de otra: nadie habla por encima de otro. Sin sonido, cada frase dura lo que se tarda en leerla. */
export function crearHabla(avisos: Avisos): Habla {
  let cola: Frase[] = [], actual: Frase | null = null, activo = true, reloj = 0, turno = 0;
  const seguir = () => {
    if (actual) return;
    const f = cola.shift(); if (!f) return;
    if (!avisos.vigente(f.id)) return seguir();            // se marchó antes de poder decirlo
    actual = f; const mio = ++turno, ms = Math.min(9000, Math.max(2200, 800 + f.texto.length * 52)), t = timbre(f.retrato, f.edad);
    const fin = () => { if (mio !== turno || actual !== f) return; clearTimeout(reloj); actual = null; avisos.termina(f); setTimeout(seguir, 250); };
    avisos.empieza(f, ms);
    const voces = activo ? locales() : [];
    if (!motor || !voces.length) { reloj = window.setTimeout(fin, ms); return; }
    const afines = voces.filter((v) => AGUDAS.test(v.name) === t.aguda), u = new SpeechSynthesisUtterance(f.texto), de = afines.length ? afines : voces;
    u.voice = de[t.n % de.length]!; u.lang = u.voice.lang; u.pitch = t.tono; u.rate = t.ritmo; u.onend = fin; u.onstart = () => avisos.avanza(f, 0); u.onboundary = (e) => { if (mio === turno) avisos.avanza(f, e.charIndex); }; u.onerror = () => { if (mio === turno) reloj = window.setTimeout(fin, ms); };
    reloj = window.setTimeout(fin, ms * 2 + 3000);            // si el navegador no avisa del final, se sigue igual
    motor.speak(u);
  };
  return {
    decir(f) { cola.push(f); if (cola.length > 2) cola = cola.slice(-2); seguir(); },
    sonido(si) { activo = si; if (!si) motor?.cancel(); },
    callar() { cola = []; turno++; clearTimeout(reloj); motor?.cancel(); if (actual) { const f = actual; actual = null; avisos.termina(f); } },
  };
}
