// Reglas públicas. Sin dependencias de Node: el navegador también las usa para comprobar el sello.
import type { Rasgo } from '../spec/contratos.ts';

export const REGLAS = '2';
export const COSTO_ENCUBRIR = 3;
export const RASGOS: Record<Rasgo, readonly string[]> = {
  calzado: ['botas', 'deportivas', 'formal', 'tacón'],
  fibra: ['lana', 'algodón', 'cuero', 'lino', 'técnica'],
  gremio: ['puerto', 'artes', 'comercio', 'universidad'],
};

/** JSON con claves ordenadas: el mismo contenido produce el mismo hash aunque pase por jsonb. */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonico(x)}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

export const textoDelSello = (entrada: unknown, semilla: string) => `${REGLAS}|${semilla}|${canonico(entrada)}`;
