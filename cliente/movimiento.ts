// Da movimiento a una foto de cuerpo entero: genera los fotogramas de andar de frente y de hablar deformándola con suavidad.
export const PASOS = 12, GESTOS = 8, MARGEN = 8;
export interface Hoja { lienzo: HTMLCanvasElement; ancho: number; alto: number; total: number }
const suave = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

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
    const anda = f <= PASOS, fase = 2 * Math.PI * (anda ? (f - 1) / PASOS : (f - 1 - PASOS) / GESTOS), sen = Math.sin(fase), im = c.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) {
      const v = y / H, pierna = suave(0.5, 1, v), torso = 1 - suave(0.45, 0.75, v), cabeza = 1 - suave(0.1, 0.2, v);
      for (let x = 0; x < W; x++) {
        let sx = x, sy = y;
        if (anda) {
          const lado = suave(centro - W * 0.05, centro + W * 0.05, x) * 2 - 1;          // -1 pierna izquierda, 1 derecha
          const sube = Math.max(0, sen * lado);                                            // el pie que avanza se levanta
          sy += pierna * sube * H * 0.045; sx += pierna * sube * (x - centro) * 0.08;
          const hombro = (x - centro) / W;                                                 // los hombros giran al contrario
          sx -= torso * sen * H * 0.007; sy += torso * hombro * sen * H * 0.022;
        } else {
          sx -= cabeza * sen * H * 0.005 + torso * Math.sin(fase / 2) ** 2 * H * 0.003;
          sy -= cabeza * (1 - Math.cos(fase * 2)) * H * 0.0022; sy += torso * ((x - centro) / W) * sen * H * 0.008;
        }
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
  return { lienzo, ancho: W, alto: H, total };
}
