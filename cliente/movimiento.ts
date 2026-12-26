import type { Rostro } from './rostros.ts';
// Da movimiento a una foto de cuerpo entero: genera los fotogramas de andar de frente y de hablar deformándola con suavidad.
export const PASOS = 12, GESTOS = 8, MARGEN = 8;
export interface Hoja { lienzo: HTMLCanvasElement; ancho: number; alto: number; total: number; centro: number }
const suave = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** De qué punto de la foto sale cada punto del fotograma `f`. */
function desvio(f: number, x: number, y: number, W: number, H: number, centro: number): [number, number] {
  if (!f) return [0, 0];
  const anda = f <= PASOS, fase = 2 * Math.PI * (anda ? (f - 1) / PASOS : (f - 1 - PASOS) / GESTOS), sen = Math.sin(fase);
  const v = y / H, torso = 1 - suave(0.45, 0.75, v), hombro = (x - centro) / W;
  if (anda) {
    const pierna = suave(0.5, 1, v), sube = pierna ? pierna * Math.max(0, sen * (suave(centro - W * 0.05, centro + W * 0.05, x) * 2 - 1)) : 0;   // el pie que avanza se levanta
    return [sube * (x - centro) * 0.08 - torso * sen * H * 0.007, sube * H * 0.045 + torso * hombro * sen * H * 0.022];     // y los hombros giran al contrario
  }
  const cabeza = 1 - suave(0.1, 0.2, v);
  return [-cabeza * sen * H * 0.005 - torso * Math.sin(fase / 2) ** 2 * H * 0.003, -cabeza * (1 - Math.cos(fase * 2)) * H * 0.0022 + torso * hombro * sen * H * 0.008];
}

/** Fotograma 0: la foto. Del 1 al 12: un ciclo de dos pasos. Del 13 al 20: gestos al hablar. */
export function animar(foto: HTMLImageElement): Hoja {
  const W = foto.naturalWidth + MARGEN * 2, H = foto.naturalHeight, total = 1 + PASOS + GESTOS;
  const origen = document.createElement('canvas'); origen.width = W; origen.height = H;
  const o = origen.getContext('2d', { willReadFrequently: true })!; o.drawImage(foto, MARGEN, 0);
  const s = o.getImageData(0, 0, W, H).data;
  // Centro entre las dos piernas, medido a la altura de los tobillos.
  let suma = 0, peso = 0;
  for (let y = Math.round(H * 0.84); y < H; y++) for (let x = 0; x < W; x++) { const a = s[(y * W + x) * 4 + 3]!; suma += a * x; peso += a; }
  const centro = peso ? suma / peso : W / 2;
  const lienzo = document.createElement('canvas'); lienzo.width = W * total; lienzo.height = H;
  const c = lienzo.getContext('2d')!; c.drawImage(origen, 0, 0);
  for (let f = 1; f < total; f++) {
    const im = c.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [dx, dy] = desvio(f, x, y, W, H, centro), sx = x + dx, sy = y + dy;
        if (sx < 0 || sy < 0 || sx >= W - 1 || sy >= H - 1) continue;
        const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = (y0 * W + x0) * 4, k = (y * W + x) * 4;
        const p = [i, i + 4, i + W * 4, i + W * 4 + 4], q = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        let A = 0, r = 0, g = 0, b = 0;
        for (let n = 0; n < 4; n++) { const a = s[p[n]! + 3]! * q[n]!; A += a; r += s[p[n]!]! * a; g += s[p[n]! + 1]! * a; b += s[p[n]! + 2]! * a; }
        if (A > 0) { d[k] = r / A; d[k + 1] = g / A; d[k + 2] = b / A; d[k + 3] = A; }
      }
    }
    c.putImageData(im, W * f, 0);
  }
  return { lienzo, ancho: W, alto: H, total, centro };
}

export const DETALLE = 3;
export interface Gestos { lienzo: HTMLCanvasElement; lado: number; /** Centro del parche dentro del fotograma. */ x: number; y: number; mover(f: number): [number, number] }
/** Un parche con la cara: tres aperturas de boca, con ojos abiertos (0 a 2) y cerrados (3 a 5). Se dibuja encima del cuerpo. */
export function gesticular(foto: HTMLImageElement, r: Rostro, h: Hoja): Gestos {
  const [a, b, m] = r.boca, media = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, x = (a[0] + b[0] + r.barbilla[0]) / 3, arriba = Math.min(...r.ojos.flat().map((p) => p[1])) - 7, abajo = r.barbilla[1] + 9;
  const y = (arriba + abajo) / 2, lado = Math.ceil(abajo - arriba), n = lado * DETALLE, x0 = x - lado / 2, y0 = y - lado / 2;
  const base = document.createElement('canvas'); base.width = base.height = n;
  const g = base.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(foto, x0, y0, lado, lado, 0, 0, n, n);
  const s = g.getImageData(0, 0, n, n).data, lienzo = document.createElement('canvas'); lienzo.width = n * 6; lienzo.height = n;
  const c = lienzo.getContext('2d')!;
  for (let k = 0; k < 6; k++) {
    const abre = [0, 0.2, 0.42][k % 3]! * media, cierra = k > 2, im = c.createImageData(n, n), d = im.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const px = x0 + i / DETALLE, py = y0 + j / DETALLE; let sy = py, dentro = 0, diente = 0, pestana = 0;
      // Boca: el labio de arriba sube un poco y el de abajo baja con la mandíbula.
      const u = (px - (a[0] + b[0]) / 2) / media;
      if (abre && Math.abs(u) < 1) {
        const comisura = a[1] + (b[1] - a[1]) * (u + 1) / 2, linea = comisura + (m[1] - (a[1] + b[1]) / 2) * (1 - u * u), hueco = abre * 1.5 * (1 - u * u) ** 0.8, sube = hueco * 0.22, baja = hueco - sube, e = py - linea;
        if (e < -sube) sy = py + sube * Math.max(0, 1 - (-sube - e) / (media * 0.8));
        else if (e > baja) sy = py - baja * Math.max(0, 1 - (e - baja) / (r.barbilla[1] + 8 - linea - baja));
        else { dentro = Math.min(1, Math.min(e + sube, baja - e) * 1.6); sy = linea + (e < hueco * 0.3 ? -0.3 : 0.5); diente = k % 3 === 2 && Math.abs(u) < 0.72 ? Math.max(0, 1 - Math.abs(e + sube - hueco * 0.2) / (hueco * 0.2)) : 0; }
      }
      // Párpados: la piel de encima del ojo baja hasta el párpado inferior.
      if (cierra) for (const [p, q, t, l] of r.ojos) {
        const w = Math.abs(q[0] - p[0]) / 2 + 0.6, z = (px - (p[0] + q[0]) / 2) / w;
        if (Math.abs(z) >= 1) continue;
        const eje = p[1] + (q[1] - p[1]) * ((px - p[0]) / (q[0] - p[0])), curva = 1 - z * z, sup = eje + (t[1] - eje) * curva - 0.4, inf = eje + (l[1] - eje) * curva + 0.4, piel = 2.6;
        if (py > sup - piel && py < inf) { sy = sup - piel + (py - sup + piel) * (piel - 0.9) / (inf - sup + piel); pestana = Math.max(0, 1 - Math.abs(inf - 0.4 - py) / 0.55) * 0.6 * Math.min(1, curva * 2); }
      }
      const fx = Math.min(n - 1, i), fy = Math.min(n - 1.001, Math.max(0, (sy - y0) * DETALLE)), f0 = fy | 0, w1 = fy - f0, o0 = (f0 * n + fx) * 4, o1 = (Math.min(n - 1, f0 + 1) * n + fx) * 4, o = (j * n + i) * 4;
      const borde = Math.min(1, Math.min(i, j, n - 1 - i, n - 1 - j) / (DETALLE * 5)), oscuro = [52, 20, 20], marfil = [196, 180, 168];
      for (let q = 0; q < 3; q++) { let v = s[o0 + q]! * (1 - w1) + s[o1 + q]! * w1; v = v * (1 - dentro) + (oscuro[q]! * (1 - diente * 0.75) + marfil[q]! * diente * 0.75) * dentro; d[o + q] = v * (1 - pestana * 0.75); }
      d[o + 3] = (s[o0 + 3]! * (1 - w1) + s[o1 + 3]! * w1) * borde;
    }
    c.putImageData(im, n * k, 0);
  }
  const X = x + MARGEN;
  return { lienzo, lado, x: X, y, mover: (f) => { const [dx, dy] = desvio(f, X, y, h.ancho, h.alto, h.centro); return [-dx, -dy]; } };
}
/** Apertura de la boca para cada letra: 0 cerrada, 1 entreabierta, 2 abierta. */
export const apertura = (letra: string | undefined) => (!letra || /[\s.,;:!?¡¿«»mbpv]/i.test(letra) ? 0 : /[aáoóeé]/i.test(letra) ? 2 : 1);
