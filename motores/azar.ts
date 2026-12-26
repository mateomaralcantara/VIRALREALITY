import { createHash } from 'node:crypto';

export const sha256 = (texto: string) => createHash('sha256').update(texto).digest('hex');

/** Azar repetible: la misma semilla da siempre la misma secuencia, en cualquier máquina. */
export function azar(semilla: string) {
  let n = 0;
  const siguiente = () => parseInt(sha256(`${semilla}:${n++}`).slice(0, 12), 16) / 2 ** 48;
  const entre = (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1));
  const uno = <T>(xs: readonly T[]): T => {
    if (!xs.length) throw new Error('azar.uno: lista vacía');
    return xs[entre(0, xs.length - 1)]!;
  };
  const mezclar = <T>(xs: readonly T[]): T[] => {
    const r = [...xs];
    for (let i = r.length - 1; i > 0; i--) { const j = entre(0, i); [r[i], r[j]] = [r[j]!, r[i]!]; }
    return r;
  };
  return { siguiente, entre, uno, mezclar };
}

/** JSON con claves ordenadas: el mismo contenido produce el mismo hash aunque pase por jsonb. */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonico(x)}`).join(',')}}`;
  }
  return JSON.stringify(v);
}
