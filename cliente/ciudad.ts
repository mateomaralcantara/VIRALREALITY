// La ciudad: una calle al atardecer con seis lugares. Muestra a quien está contigo con su apariencia del elenco.
import * as Phaser from 'phaser';
import type { Id } from '../spec/contratos.ts';
import type { Persona } from '../servidor/red.ts';
import { cuerpo, LUGARES } from './textos.ts';

const ANCHO = 900, ALTO = 560, SUELO = 440, TALLA = 216, FUENTE = '"Archivo Variable", Arial, sans-serif';
export const ORDEN = ['comisaria', 'juzgado', 'plaza', 'museo', 'cafe', 'laboratorio'];
const centro = (lugar: Id) => ORDEN.indexOf(lugar) * ANCHO + ANCHO / 2;
const C = { cieloA: 0xf08a6c, cieloB: 0xf9d3b4, lejos: 0xd9917c, medio: 0xa45f5f, acera: 0xd8c7b6, calle: 0x31525a, linea: 0xf4f6f3, luz: 0xffe3a0, sombra: 0x0f2f36, hoja: 0x2f6b57, hojaLuz: 0x4c8d6d, tronco: 0x7a4a3a };
const numero = (id: Id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
type G = Phaser.GameObjects.Graphics;

export interface EstadoCiudad { lugarId: Id; presentes: Id[]; personas: ReadonlyMap<Id, Persona>; yo: Id; elegida: Id | null; tick: number }
export interface Ciudad { actualizar(e: EstadoCiudad): void; decir(id: Id, texto: string): void; destruir(): void }

function palmera(g: G, x: number, y: number, h: number) {
  g.fillStyle(C.tronco).fillPoints([V(x - 7, y), V(x + 7, y), V(x + 13, y - h), V(x + 5, y - h)], true);
  for (const [dx, dy, t] of [[-70, 18, 0], [70, 22, 1], [-54, -26, 1], [58, -22, 0], [4, -46, 1]] as const) {
    g.fillStyle(t ? C.hojaLuz : C.hoja).fillTriangle(x + 9, y - h - 7, x + 9, y - h + 9, x + 9 + dx, y - h + dy);
  }
}
const ventanas = (g: G, x: number, y: number, cols: number, filas: number, w: number, h: number, dx: number, dy: number, color: number) => {
  g.fillStyle(color);
  for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) g.fillRect(x + i * dx, y + j * dy, w, h);
};
/** Cada edificio dibuja su cuerpo en `g` y lo que se ilumina de noche en `l`. x es el centro. */
const EDIFICIOS: Record<string, (g: G, l: G, x: number) => void> = {
  comisaria(g, l, x) {
    g.fillStyle(0x3f6f7d).fillRect(x - 210, 190, 420, 250); g.fillStyle(0x2d5662).fillRect(x + 90, 190, 120, 250);
    g.fillStyle(0x24464f).fillRect(x - 225, 175, 450, 20);
    ventanas(g, x - 180, 275, 3, 1, 60, 60, 85, 0, 0x1a363e); ventanas(l, x - 180, 275, 3, 1, 60, 60, 85, 0, C.luz);
    g.fillStyle(0x16303a).fillRect(x + 110, 320, 80, 120); g.fillStyle(0xbfe0e6).fillRect(x + 118, 330, 30, 60).fillRect(x + 152, 330, 30, 60);
    g.fillStyle(0x16303a).fillRect(x + 146, 285, 8, 20); g.fillStyle(0x7cc4e8).fillCircle(x + 150, 280, 12); l.fillStyle(0xaee3ff, 0.7).fillCircle(x + 150, 280, 26);
  },
  juzgado(g, l, x) {
    g.fillStyle(0xe9dfd3).fillRect(x - 230, 230, 460, 190); g.fillStyle(0xcbbcab).fillRect(x + 110, 230, 120, 190);
    g.fillStyle(0xf4ece2).fillTriangle(x - 255, 230, x + 255, 230, x, 130); g.fillStyle(0xd0c1b0).fillTriangle(x - 190, 220, x + 190, 220, x, 148);
    g.lineStyle(5, 0x9a6b3f).lineBetween(x, 165, x, 208).lineBetween(x - 34, 176, x + 34, 176); g.fillStyle(0x9a6b3f).fillEllipse(x - 34, 194, 30, 10).fillEllipse(x + 34, 194, 30, 10);
    g.fillStyle(0x5d4438).fillRect(x - 36, 310, 72, 110);
    for (const dx of [-190, -115, 80, 155]) { g.fillStyle(0xfffaf2).fillRect(x + dx, 240, 34, 170); g.fillStyle(0xd9cbbb).fillRect(x + dx + 24, 240, 10, 170); }
    for (let i = 0; i < 3; i++) g.fillStyle([0xd6c8b8, 0xe2d5c6, 0xeee3d6][i]!).fillRect(x - 250 + i * 14, 434 - i * 9, 500 - i * 28, 9);
    ventanas(l, x - 148, 270, 1, 1, 26, 90, 0, 0, C.luz); ventanas(l, x + 122, 270, 1, 1, 26, 90, 0, 0, C.luz);
  },
  plaza(g, l, x) {
    palmera(g, x - 300, SUELO, 210); palmera(g, x + 310, SUELO, 180);
    g.fillStyle(0xf4ece2).fillRect(x - 330 + 170, 300, 12, 130).fillRect(x + 148, 300, 12, 130);
    g.fillStyle(0xe23d28).fillPoints([V(x - 190, 300), V(x + 190, 300), V(x + 110, 235), V(x - 110, 235)], true);
    g.fillStyle(0xb42d1c).fillPoints([V(x + 60, 300), V(x + 190, 300), V(x + 110, 235), V(x + 40, 235)], true);
    g.fillStyle(0xf4ece2).fillCircle(x, 228, 10);
    g.fillStyle(0xcbbcab).fillEllipse(x, 428, 230, 36); g.fillStyle(0x7fc0c4).fillEllipse(x, 422, 200, 24);
    g.fillStyle(0xe9dfd3).fillRect(x - 12, 350, 24, 72).fillEllipse(x, 350, 90, 20); g.fillStyle(0xa9dadb).fillEllipse(x, 347, 72, 12);
    for (const dx of [-215, 215]) { g.fillStyle(C.sombra).fillRect(x + dx - 3, 270, 6, 170).fillCircle(x + dx, 264, 12); l.fillStyle(C.luz, 0.35).fillCircle(x + dx, 264, 44); l.fillStyle(C.luz).fillCircle(x + dx, 264, 12); }
  },
  museo(g, l, x) {
    g.fillStyle(0xc65a45).fillRect(x - 260, 220, 520, 220); g.fillStyle(0xa04434).fillRect(x + 130, 220, 130, 220);
    g.fillStyle(0xe3785f).fillEllipse(x, 220, 230, 170); g.fillStyle(0xc65a45).fillRect(x - 130, 220, 260, 90);
    g.fillStyle(0xf6dccb).fillRect(x - 270, 214, 540, 14);
    for (const dx of [-215, -140, 115, 190]) { g.fillStyle(0x7d3226).fillRect(x + dx - 4, 290, 48, 100).fillEllipse(x + dx + 20, 290, 48, 44); l.fillStyle(C.luz).fillRect(x + dx + 2, 290, 36, 94).fillEllipse(x + dx + 20, 291, 36, 34); }
    g.fillStyle(0x5e2419).fillRect(x - 42, 330, 84, 110).fillEllipse(x, 330, 84, 70); l.fillStyle(C.luz, 0.85).fillRect(x - 32, 334, 64, 106).fillEllipse(x, 334, 64, 52);
    g.fillStyle(0xf4f6f3).fillRect(x - 100, 236, 14, 80).fillRect(x + 86, 236, 14, 80);
  },
  cafe(g, l, x) {
    g.fillStyle(0xf2c879).fillRect(x - 200, 170, 400, 270); g.fillStyle(0xd9a957).fillRect(x + 100, 170, 100, 270); g.fillStyle(0x8c4a2f).fillRect(x - 212, 158, 424, 16);
    ventanas(g, x - 160, 200, 4, 1, 44, 60, 90, 0, 0x8c4a2f); ventanas(l, x - 156, 204, 4, 1, 36, 52, 90, 0, C.luz);
    g.fillStyle(0x5a2f22).fillRect(x - 170, 325, 210, 90); l.fillStyle(C.luz).fillRect(x - 162, 332, 194, 76); g.fillStyle(0x5a2f22).fillRect(x + 80, 325, 74, 115);
    for (let i = 0; i < 10; i++) g.fillStyle(i % 2 ? 0xf4f6f3 : 0x2f6b57).fillPoints([V(x - 190 + i * 38, 290), V(x - 152 + i * 38, 290), V(x - 150 + i * 38 + (i - 4) * 2, 326), V(x - 190 + i * 38 + (i - 5) * 2, 326)], true);
    for (const dx of [-280, 270]) { g.fillStyle(C.sombra).fillRect(x + dx - 3, 395, 6, 45); g.fillStyle(0xf4f6f3).fillEllipse(x + dx, 393, 74, 14); g.fillStyle(0xe23d28).fillTriangle(x + dx - 62, 318, x + dx + 62, 318, x + dx, 278); g.fillStyle(C.sombra).fillRect(x + dx - 2, 318, 4, 76); }
  },
  laboratorio(g, l, x) {
    g.fillStyle(0xdfe9e6).fillRect(x - 230, 250, 330, 190); g.fillStyle(0xb9cfca).fillRect(x + 100, 200, 130, 240);
    g.fillStyle(0x6fb0ad).fillRect(x - 210, 275, 290, 80); l.fillStyle(0xd9fff4).fillRect(x - 210, 275, 290, 80);
    g.lineStyle(5, 0xdfe9e6); for (let i = 1; i < 5; i++) g.lineBetween(x - 210 + i * 58, 275, x - 210 + i * 58, 355);
    g.fillStyle(0x8fc4c0).fillEllipse(x - 60, 250, 170, 120); g.fillStyle(0xdfe9e6).fillRect(x - 150, 250, 180, 24); g.fillStyle(0xb8e0dc).fillEllipse(x - 92, 222, 50, 34);
    g.fillStyle(0x2d5662).fillRect(x + 128, 340, 74, 100); ventanas(g, x + 122, 225, 2, 2, 34, 34, 52, 50, 0x2d5662); ventanas(l, x + 122, 225, 2, 2, 34, 34, 52, 50, 0xd9fff4);
    g.lineStyle(4, 0x2d5662).lineBetween(x + 165, 200, x + 165, 130); g.fillStyle(0xe23d28).fillCircle(x + 165, 128, 7);
  },
};

interface Actor { caja: Phaser.GameObjects.Container; marca: G; hueco: number; foto: Phaser.GameObjects.Image | null }
export async function crearCiudad(raiz: HTMLElement, alTocar: (id: Id) => void, alIr: (lugar: Id) => void): Promise<Ciudad> {
  await document.fonts.load('700 20px "Archivo Variable"').catch(() => {});
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let escena: Phaser.Scene | null = null, pendiente: EstadoCiudad | null = null, noche: Phaser.GameObjects.Rectangle, luces: G, donde = '';
  // Las fotos necesitan los píxeles reales de la pantalla; más de dos por punto no se aprecian.
  const nitidez = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const actores = new Map<Id, Actor>(), frases = new Map<Id, Phaser.GameObjects.Container>();

  function construir(s: Phaser.Scene) {
    const total = ORDEN.length * ANCHO, margen = 1200;
    const cielo = s.add.graphics().setScrollFactor(0);
    cielo.fillGradientStyle(C.cieloA, C.cieloA, C.cieloB, C.cieloB, 1).fillRect(-2000, -800, 5000, 1240);
    s.add.circle(620, 250, 62, 0xfff0cf).setScrollFactor(0.04);
    const lejos = s.add.graphics().setScrollFactor(0.25), medio = s.add.graphics().setScrollFactor(0.55);
    for (let i = -8; i < 26; i++) { const h = 90 + ((i * 53) % 110 + 110) % 110; lejos.fillStyle(C.lejos).fillRect(i * 150, SUELO - 60 - h, 110, h + 80); if (i % 3 === 0) lejos.fillTriangle(i * 150, SUELO - 60 - h, i * 150 + 110, SUELO - 60 - h, i * 150 + 55, SUELO - 105 - h); }
    for (let i = -8; i < 30; i++) { const h = 70 + ((i * 37) % 90 + 90) % 90; medio.fillStyle(C.medio).fillRect(i * 190, SUELO - 30 - h, 150, h + 50); medio.fillStyle(0xd08a74); for (let k = 0; k < 3; k++) medio.fillRect(i * 190 + 22 + k * 42, SUELO - 12 - h, 18, 24); }
    const suelo = s.add.graphics();
    suelo.fillStyle(C.acera).fillRect(-margen, SUELO, total + margen * 2, 70); suelo.fillStyle(0xbfac9a).fillRect(-margen, SUELO + 62, total + margen * 2, 10);
    suelo.fillStyle(C.calle).fillRect(-margen, SUELO + 72, total + margen * 2, 700); suelo.fillStyle(0x4c727a); for (let x = -margen; x < total + margen; x += 130) suelo.fillRect(x, SUELO + 104, 70, 6);
    const g = s.add.graphics(); luces = s.add.graphics();
    for (const lugar of ORDEN) {
      const x = centro(lugar); EDIFICIOS[lugar]!(g, luces, x);
      if (lugar !== 'plaza') palmera(g, x + ANCHO / 2 - 20, SUELO, 150);
      // Los rótulos van en el tejado, por encima de las cabezas, y se leen también de noche.
      const y = { comisaria: 156, juzgado: 110, plaza: 200, museo: 116, cafe: 138, laboratorio: 170 }[lugar]!;
      s.add.text(lugar === 'laboratorio' ? x - 60 : x, y, LUGARES[lugar]!.nombre, { fontFamily: FUENTE, fontSize: '24px', fontStyle: '800', color: '#f4f6f3', backgroundColor: '#0f2f36', padding: { x: 12, y: 5 }, resolution: nitidez }).setOrigin(0.5).setDepth(4);
      s.add.zone(x, 300, 480, 280).setInteractive({ useHandCursor: true }).on('pointerup', () => { if (lugar !== donde) alIr(lugar); });
    }
    // La noche cubre la ciudad, pero no a las personas ni las luces.
    noche = s.add.rectangle(total / 2, 200, total + 6000, 3000, 0x0b2440).setAlpha(0).setDepth(2);
    luces.setDepth(3).setAlpha(0);
  }
  const x0 = (hueco: number) => { const orden = Math.ceil(hueco / 2) * (hueco % 2 ? -1 : 1); return orden * 92; };

  /** En pantallas bajas la calle sube para que los botones de lugares no tapen los nombres. */
  const medioY = () => ALTO / 2 + (escena && escena.scale.height / nitidez < 420 ? 62 : 0);

  /** Pone la foto cuando esté descargada. Hasta entonces se ven la sombra y el nombre. */
  function vestir(s: Phaser.Scene, a: Actor, p: Persona) {
    const poner = () => {
      if (!a.caja.active || a.foto || !s.textures.exists(p.retrato)) return;
      a.foto = s.add.image(0, 2, p.retrato).setOrigin(0.5, 1); a.foto.setScale(TALLA / a.foto.height);
      a.caja.addAt(a.foto, 2); iluminar(a);
      if (!quieto) s.tweens.add({ targets: a.foto, scaleY: a.foto.scaleY * 1.008, duration: 1500 + (numero(p.id) % 700), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    };
    if (s.textures.exists(p.retrato)) return poner();
    s.load.once(`filecomplete-image-${p.retrato}`, poner); s.load.image(p.retrato, cuerpo(p.retrato)); s.load.start();
  }
  /** La luz del día también toca a las personas: cálida por la tarde, azulada de noche. */
  let luz = 0xffffff;
  const iluminar = (a: Actor) => a.foto?.setTint(luz);

  function pintar(e: EstadoCiudad) {
    const s = escena!, cambia = donde !== e.lugarId, primera = !donde;
    const h = (e.tick % 1440) / 60, oscuridad = h < 5 || h >= 21 ? 1 : h < 8 ? (8 - h) / 3 : h < 18 ? 0 : (h - 18) / 3;
    noche.setAlpha(oscuridad * 0.68); luces.setAlpha(oscuridad);
    const mezcla = Phaser.Display.Color.Interpolate.RGBWithRGB(255, 244, 232, 176, 188, 218, 100, oscuridad * 100);
    luz = Phaser.Display.Color.GetColor(mezcla.r, mezcla.g, mezcla.b); for (const a of actores.values()) iluminar(a);
    if (cambia) {
      donde = e.lugarId;
      for (const a of actores.values()) a.caja.destroy();
      actores.clear(); frases.clear();
      s.cameras.main.stopFollow().pan(centro(donde), medioY(), primera || quieto ? 1 : 900, 'Sine.easeInOut', true);
    }
    for (const [id, a] of actores) if (!e.presentes.includes(id)) {
      actores.delete(id); frases.delete(id);
      const lado = a.hueco % 2 ? -1 : 1;
      s.tweens.add({ targets: a.caja, x: a.caja.x + lado * 420, alpha: 0, duration: quieto ? 1 : 1100, onComplete: () => a.caja.destroy() });
    }
    const orden = [e.yo, ...e.presentes.filter((p) => p !== e.yo)];
    for (const id of orden) {
      const p = e.personas.get(id);
      if (!p || !e.presentes.includes(id)) continue;
      let a = actores.get(id);
      if (!a) {
        const usados = new Set([...actores.values()].map((z) => z.hueco)); let hueco = id === e.yo ? 0 : 1; while (usados.has(hueco)) hueco++;
        const marca = s.add.graphics(), sombra = s.add.graphics();
        sombra.fillStyle(C.sombra, 0.16).fillEllipse(0, 0, 104, 18).fillStyle(C.sombra, 0.3).fillEllipse(0, 0, 72, 10);
        const nombre = s.add.text(0, 12, id === e.yo ? 'Tú' : p.nombre.split(' ')[0]!, { fontFamily: FUENTE, fontSize: '17px', fontStyle: '700', color: '#ffffff', backgroundColor: id === e.yo ? '#e23d28' : '#0f2f36', padding: { x: 7, y: 3 } }).setOrigin(0.5, 0);
        const destino = centro(donde) + x0(hueco), atras = hueco % 4 > 1;
        const caja = s.add.container(destino, SUELO + (atras ? 24 : 52), [sombra, marca, nombre]).setDepth(atras ? 10 : 12);
        caja.setSize(80, TALLA).setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, -TALLA / 2, 80, TALLA + 34), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: id !== e.yo });
        if (id !== e.yo) caja.on('pointerup', () => alTocar(id));
        if (!cambia && !quieto) { caja.x += (hueco % 2 ? -1 : 1) * 420; caja.setAlpha(0); s.tweens.add({ targets: caja, x: destino, alpha: 1, duration: 1100, ease: 'Sine.easeOut' }); }
        a = { caja, marca, hueco, foto: null }; actores.set(id, a); vestir(s, a, p);
      }
      a.marca.clear(); if (e.elegida === id) a.marca.lineStyle(4, 0xe23d28).strokeEllipse(0, 0, 104, 22);
    }
  }
  function encuadrar() {
    if (!escena) return;
    const w = escena.scale.width / nitidez, h = escena.scale.height / nitidez, cam = escena.cameras.main;
    cam.setZoom(nitidez * Math.min(h / ALTO, Math.max(w / 860, h / 760)));
    if (donde) cam.centerOn(centro(donde), medioY());
  }

  const juego = new Phaser.Game({
    type: Phaser.AUTO, parent: raiz, backgroundColor: '#f08a6c', banner: false, disableContextMenu: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: raiz.clientWidth * nitidez, height: raiz.clientHeight * nitidez, zoom: 1 / nitidez }, input: { keyboard: false }, fps: { limit: 30 }, render: { antialias: true },
    scene: { create(this: Phaser.Scene) { escena = this; construir(this); this.cameras.main.centerOn(centro('plaza'), medioY()); encuadrar(); this.scale.on('resize', encuadrar); if (pendiente) pintar(pendiente); } },
  });
  const mide = new ResizeObserver(() => { if (raiz.clientWidth && raiz.clientHeight) juego.scale.resize(raiz.clientWidth * nitidez, raiz.clientHeight * nitidez); });
  mide.observe(raiz);
  return {
    actualizar(e) { pendiente = e; if (escena) pintar(e); },
    decir(id, texto) {
      const a = actores.get(id), s = escena;
      if (!a || !s) return;
      frases.get(id)?.destroy();
      const t = s.add.text(0, 0, texto.length > 90 ? `${texto.slice(0, 88)}…` : texto, { fontFamily: FUENTE, fontSize: '16px', color: '#0c2228', wordWrap: { width: 190 }, align: 'center' }).setOrigin(0.5, 1);
      const f = s.add.graphics(); f.fillStyle(0xffffff).fillRoundedRect(-t.width / 2 - 11, -t.height - 9, t.width + 22, t.height + 18, 10).fillTriangle(-8, 8, 8, 8, 0, 19);
      const globo = s.add.container(0, -TALLA - 20, [f, t]);
      a.caja.add(globo).setDepth(20); frases.set(id, globo);
      s.time.delayedCall(5500, () => { if (frases.get(id) === globo) { frases.delete(id); a.caja.setDepth(12); } globo.destroy(); });
    },
    destruir() { mide.disconnect(); juego.destroy(true); },
  };
}
