// Graba lo que se ve en el modo cine en un vídeo de 1280 × 720. Todo ocurre en el navegador: nada se sube.
const ANCHO = 1280, ALTO = 720, ARRIBA = 64, ABAJO = 108, MAXIMO = 5 * 60_000;
export const sePuedeGrabar = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
export interface Grabacion { copiar(origen: HTMLCanvasElement): void; subtitulo(quien: string, texto: string): void; parar(): void }

export function grabar(alTerminar: (video: Blob, extension: string) => void): Grabacion {
  const lienzo = document.createElement('canvas'); lienzo.width = ANCHO; lienzo.height = ALTO;
  const c = lienzo.getContext('2d')!, alto = ALTO - ARRIBA - ABAJO; let quien = '', texto = '';
  c.fillStyle = '#000'; c.fillRect(0, 0, ANCHO, ALTO);
  const tipo = ['video/mp4;codecs=avc1.4D401F', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  const corriente = lienzo.captureStream(30), r = new MediaRecorder(corriente, { ...(tipo ? { mimeType: tipo } : {}), videoBitsPerSecond: 6_000_000 }), trozos: Blob[] = [];
  r.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
  r.onstop = () => { clearTimeout(limite); corriente.getTracks().forEach((t) => t.stop()); const v = new Blob(trozos, { type: r.mimeType }); alTerminar(v, r.mimeType.includes('mp4') ? 'mp4' : 'webm'); };
  const limite = window.setTimeout(() => parar(), MAXIMO), parar = () => { if (r.state !== 'inactive') r.stop(); };
  r.start(1000);
  return {
    copiar(o) {
      const k = Math.max(ANCHO / o.width, alto / o.height), w = ANCHO / k, h = alto / k;
      c.drawImage(o, (o.width - w) / 2, (o.height - h) / 2, w, h, 0, ARRIBA, ANCHO, alto);
      c.fillStyle = '#000'; c.fillRect(0, ALTO - ABAJO, ANCHO, ABAJO);
      if (!texto) return;
      c.textAlign = 'center'; c.fillStyle = '#ffb9a8'; c.font = '700 18px "Archivo Variable", sans-serif'; c.fillText(quien, ANCHO / 2, ALTO - ABAJO + 28);
      c.fillStyle = '#fff'; c.font = '26px "Archivo Variable", sans-serif';
      const lineas = ['']; for (const p of texto.split(' ')) { const l = `${lineas.at(-1)} ${p}`.trim(); if (c.measureText(l).width > ANCHO - 160 && lineas.length < 2) lineas.push(p); else lineas[lineas.length - 1] = l; }
      lineas.forEach((l, i) => c.fillText(l, ANCHO / 2, ALTO - ABAJO + 60 + i * 32, ANCHO - 80));
    },
    subtitulo(q, t) { quien = q; texto = t; },
    parar,
  };
}
