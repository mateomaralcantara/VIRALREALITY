// La ciudad: una calle al atardecer con seis lugares. Dibuja a quien está contigo, con sus rasgos a la vista.
import * as Phaser from 'phaser';
import type { Id } from '../spec/contratos.ts';
import type { Persona } from '../servidor/red.ts';
import { LUGARES } from './textos.ts';

const ANCHO = 900, ALTO = 560, SUELO = 440, FUENTE = '"Archivo Variable", Arial, sans-serif';
export const ORDEN = ['comisaria', 'juzgado', 'plaza', 'museo', 'cafe', 'laboratorio'];
const centro = (lugar: Id) => ORDEN.indexOf(lugar) * ANCHO + ANCHO / 2;
const C = { cieloA: 0xf08a6c, cieloB: 0xf9d3b4, lejos: 0xd9917c, medio: 0xa45f5f, acera: 0xd8c7b6, calle: 0x31525a, linea: 0xf4f6f3, luz: 0xffe3a0, sombra: 0x0f2f36, hoja: 0x2f6b57, hojaLuz: 0x4c8d6d, tronco: 0x7a4a3a };
const ROPA: Record<string, number> = { lana: 0x3f6f8f, 'algodón': 0xf0eee6, cuero: 0x6d3b2a, lino: 0xd8b77a };
const PIEL = [0xf1c9a5, 0xd9a27a, 0xb57a52, 0x8a5636, 0x5f3a26], PELO = [0x1d1614, 0x3b2418, 0x6b3d1f, 0x8f8a86, 0xa8562a], PANTALON = [0x27424a, 0x4a3b45, 0x54593f, 0x3a3f5c];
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

function figura(g: G, p: Persona) {
  const n = numero(p.id), piel = PIEL[n % 5]!, pelo = PELO[(n >>> 3) % 5]!, ropa = ROPA[p.rasgos.fibra] ?? 0x888888, oscuro = Phaser.Display.Color.IntegerToColor(ropa).darken(18).color;
  g.fillStyle(C.sombra, 0.25).fillEllipse(0, 0, 62, 12);
  // Piernas y calzado
  g.fillStyle(PANTALON[(n >>> 5) % 4]!).fillRect(-15, -50, 13, 44).fillRect(3, -50, 13, 44);
  for (const x of [-17, 2]) {
    if (p.rasgos.calzado === 'botas') g.fillStyle(0x4a2a1c).fillRect(x, -24, 16, 22).fillRect(x, -7, 22, 7);
    else if (p.rasgos.calzado === 'deportivas') { g.fillStyle(0xe23d28).fillRoundedRect(x, -11, 22, 9, 4); g.fillStyle(0xffffff).fillRect(x, -4, 22, 4); }
    else if (p.rasgos.calzado === 'formal') g.fillStyle(0x14181a).fillPoints([V(x, -9), V(x + 12, -9), V(x + 25, -2), V(x + 25, 0), V(x, 0)], true);
    else { g.fillStyle(piel).fillRect(x + 1, -9, 18, 6); g.fillStyle(0x9a6b3f).fillRect(x, -3, 22, 3).fillRect(x + 6, -10, 4, 8); }
  }
  // Torso: el tejido se reconoce por color y textura
  g.fillStyle(oscuro).fillRoundedRect(-31, -104, 13, 50, 6).fillRoundedRect(19, -104, 13, 50, 6);
  g.fillStyle(piel).fillCircle(-24, -53, 6).fillCircle(26, -53, 6);
  g.fillStyle(ropa).fillRoundedRect(-22, -110, 45, 66, 9);
  g.lineStyle(2, oscuro);
  if (p.rasgos.fibra === 'lana') for (let y = -100; y < -48; y += 9) g.lineBetween(-20, y, 21, y);
  else if (p.rasgos.fibra === 'cuero') { g.lineStyle(3, 0xc9a27e).lineBetween(1, -108, 1, -46); g.fillStyle(oscuro).fillTriangle(-14, -110, 0, -110, -1, -88).fillTriangle(16, -110, 2, -110, 3, -88); }
  else if (p.rasgos.fibra === 'lino') for (let x = -14; x < 20; x += 9) g.lineBetween(x, -104, x, -48);
  else { g.fillStyle(oscuro).fillCircle(1, -96, 2).fillCircle(1, -82, 2).fillCircle(1, -68, 2); }
  // Cabeza
  g.fillStyle(piel).fillRect(-6, -120, 13, 14).fillEllipse(1, -134, 34, 38);
  g.fillStyle(pelo);
  if (n % 3 === 0) g.fillEllipse(1, -150, 36, 18).fillRect(-18, -149, 6, 30).fillRect(14, -149, 6, 30);
  else if (n % 3 === 1) g.fillEllipse(1, -149, 36, 18); else g.fillEllipse(1, -148, 36, 16).fillCircle(1, -160, 10);
  g.fillStyle(0x1d1614).fillCircle(-5, -133, 2.2).fillCircle(8, -133, 2.2); g.lineStyle(2, 0x1d1614, 0.6).lineBetween(-2, -123, 6, -123);
  // Gremio
  if (p.rasgos.gremio === 'puerto') { g.fillStyle(0x1f4e79).fillEllipse(1, -152, 38, 16).fillRect(4, -151, 26, 5); }
  else if (p.rasgos.gremio === 'artes') { g.fillStyle(0xe23d28).fillEllipse(-4, -153, 44, 15).fillCircle(-4, -161, 3); }
  else if (p.rasgos.gremio === 'comercio') { g.fillStyle(0x6d4a2a).fillRoundedRect(20, -50, 28, 21, 3); g.lineStyle(3, 0x3b2418).strokeRect(29, -55, 10, 6); }
  else { g.lineStyle(2, 0x14181a).strokeCircle(-6, -133, 6).strokeCircle(9, -133, 6).lineBetween(0, -133, 3, -133); g.fillStyle(0x2f6b57).fillRect(-38, -66, 17, 23); g.fillStyle(0xf4f6f3).fillRect(-36, -64, 3, 19); }
}

interface Actor { caja: Phaser.GameObjects.Container; marca: G; hueco: number }
export async function crearCiudad(raiz: HTMLElement, alTocar: (id: Id) => void, alIr: (lugar: Id) => void): Promise<Ciudad> {
  await document.fonts.load('700 20px "Archivo Variable"').catch(() => {});
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let escena: Phaser.Scene | null = null, pendiente: EstadoCiudad | null = null, noche: Phaser.GameObjects.Rectangle, luces: G, donde = '';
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
      const y = { comisaria: 232, juzgado: 258, plaza: 268, museo: 262, cafe: 310, laboratorio: 262 }[lugar]!;
      s.add.text(lugar === 'laboratorio' ? x - 65 : lugar === 'comisaria' ? x - 60 : x, y, LUGARES[lugar]!.nombre.toUpperCase(), { fontFamily: FUENTE, fontSize: '24px', fontStyle: '800', color: lugar === 'juzgado' ? '#5d4438' : lugar === 'laboratorio' ? '#24464f' : '#ffffff' }).setOrigin(0.5).setDepth(1);
      s.add.zone(x, 300, 480, 280).setInteractive({ useHandCursor: true }).on('pointerup', () => { if (lugar !== donde) alIr(lugar); });
    }
    // La noche cubre la ciudad, pero no a las personas ni las luces.
    noche = s.add.rectangle(total / 2, 200, total + 6000, 3000, 0x0b2440).setAlpha(0).setDepth(2);
    luces.setDepth(3).setAlpha(0);
  }
  const x0 = (hueco: number) => { const orden = Math.ceil(hueco / 2) * (hueco % 2 ? -1 : 1); return orden * 86; };

  /** En pantallas bajas la calle sube para que los botones de lugares no tapen los nombres. */
  const medioY = () => ALTO / 2 + (escena && escena.scale.height < 420 ? 62 : 0);

  function pintar(e: EstadoCiudad) {
    const s = escena!, cambia = donde !== e.lugarId, primera = !donde;
    const h = (e.tick % 1440) / 60, oscuridad = h < 5 || h >= 21 ? 1 : h < 8 ? (8 - h) / 3 : h < 18 ? 0 : (h - 18) / 3;
    noche.setAlpha(oscuridad * 0.68); luces.setAlpha(oscuridad);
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
        const marca = s.add.graphics(), g = s.add.graphics(); figura(g, p);
        const nombre = s.add.text(0, 12, id === e.yo ? 'Tú' : p.nombre.split(' ')[0]!, { fontFamily: FUENTE, fontSize: '17px', fontStyle: '700', color: '#ffffff', backgroundColor: id === e.yo ? '#e23d28' : '#0f2f36', padding: { x: 7, y: 3 } }).setOrigin(0.5, 0);
        const destino = centro(donde) + x0(hueco), atras = hueco % 4 > 1;
        const caja = s.add.container(destino, SUELO + (atras ? 24 : 52), [marca, g, nombre]).setDepth(atras ? 10 : 12);
        caja.setSize(76, 170).setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, -85, 76, 190), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: id !== e.yo });
        if (id !== e.yo) caja.on('pointerup', () => alTocar(id));
        if (!cambia && !quieto) { caja.x += (hueco % 2 ? -1 : 1) * 420; caja.setAlpha(0); s.tweens.add({ targets: caja, x: destino, alpha: 1, duration: 1100, ease: 'Sine.easeOut' }); }
        if (!quieto) s.tweens.add({ targets: g, scaleY: 1.015, duration: 1300 + (numero(id) % 600), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        a = { caja, marca, hueco }; actores.set(id, a);
      }
      a.marca.clear(); if (e.elegida === id) a.marca.lineStyle(4, 0xe23d28).strokeEllipse(0, 0, 80, 20);
    }
  }
  function encuadrar() {
    if (!escena) return;
    const { width: w, height: h } = escena.scale, cam = escena.cameras.main;
    cam.setZoom(Math.min(h / ALTO, Math.max(w / 860, h / 760)));
    if (donde) cam.centerOn(centro(donde), medioY());
  }

  const juego = new Phaser.Game({
    type: Phaser.AUTO, parent: raiz, backgroundColor: '#f08a6c', banner: false, disableContextMenu: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' }, input: { keyboard: false }, fps: { limit: 30 }, render: { antialias: true },
    scene: { create(this: Phaser.Scene) { escena = this; construir(this); this.cameras.main.centerOn(centro('plaza'), medioY()); encuadrar(); this.scale.on('resize', encuadrar); if (pendiente) pintar(pendiente); } },
  });
  return {
    actualizar(e) { pendiente = e; if (escena) pintar(e); },
    decir(id, texto) {
      const a = actores.get(id), s = escena;
      if (!a || !s) return;
      frases.get(id)?.destroy();
      const t = s.add.text(0, 0, texto.length > 90 ? `${texto.slice(0, 88)}…` : texto, { fontFamily: FUENTE, fontSize: '16px', color: '#0c2228', wordWrap: { width: 190 }, align: 'center' }).setOrigin(0.5, 1);
      const f = s.add.graphics(); f.fillStyle(0xffffff).fillRoundedRect(-t.width / 2 - 11, -t.height - 9, t.width + 22, t.height + 18, 10).fillTriangle(-8, 8, 8, 8, 0, 19);
      const globo = s.add.container(0, -188, [f, t]);
      a.caja.add(globo).setDepth(20); frases.set(id, globo);
      s.time.delayedCall(5500, () => { if (frases.get(id) === globo) { frases.delete(id); a.caja.setDepth(12); } globo.destroy(); });
    },
    destruir() { juego.destroy(true); },
  };
}
