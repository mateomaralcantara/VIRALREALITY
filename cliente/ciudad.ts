// La ciudad: seis escenarios renderizados (herramientas/escenarios.py), de día y de noche, con quien está contigo dentro.
import * as Phaser from 'phaser';
import type { Id } from '../spec/contratos.ts';
import type { Persona } from '../servidor/red.ts';
import { cuerpo, escenario, LUGARES } from './textos.ts';

const FUENTE = '"Archivo Variable", Arial, sans-serif', ROJO = 0xe23d28;
/** La cámara de los escenarios: mira al frente desde 1,55 m y a cada metro de distancia abarca 0,643 m de alto. */
const PROPORCION = 1.6, OJOS = 1.55, ESTATURA = 1.75, ABARCA = 0.643, HORIZONTE = 0.508, CERCA = 6.5, LEJOS = 7.9;
const pies = (d: number) => HORIZONTE + OJOS / (ABARCA * d), talla = (d: number) => ESTATURA / (ABARCA * d);
/** Luz que reciben las personas, de día y de noche, y cuánto se reflejan en el suelo. */
const LUZ: Record<string, [dia: number, noche: number, reflejo: number]> = {
  comisaria: [0xfff4e4, 0xc4beb0, 0.1], juzgado: [0xffefdc, 0xe4c49e, 0.1], plaza: [0xffe9d8, 0xe6b98c, 0],
  museo: [0xfff3e8, 0xc2b2b2, 0.16], cafe: [0xffe9cf, 0xe2b283, 0.06], laboratorio: [0xeff8fc, 0xacc0cc, 0.14],
};
const numero = (id: Id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const mezclar = (a: number, b: number, t: number) => {
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.IntegerToColor(a), Phaser.Display.Color.IntegerToColor(b), 100, t * 100);
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
};

export interface EstadoCiudad { lugarId: Id; presentes: Id[]; personas: ReadonlyMap<Id, Persona>; yo: Id; elegida: Id | null; tick: number }
export interface Ciudad { actualizar(e: EstadoCiudad): void; decir(id: Id, texto: string): void; destruir(): void }
interface Actor {
  id: Id; caja: Phaser.GameObjects.Container; suelo: Phaser.GameObjects.Graphics; nombre: Phaser.GameObjects.Text;
  foto: Phaser.GameObjects.Image | null; reflejo: Phaser.GameObjects.Image | null; orden: number; alto: number; globo: Phaser.GameObjects.Container | null;
}

export async function crearCiudad(raiz: HTMLElement, alTocar: (id: Id) => void): Promise<Ciudad> {
  await document.fonts.load('700 20px "Archivo Variable"').catch(() => {});
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Las fotos necesitan los píxeles reales de la pantalla; más de dos por punto no se aprecian.
  const nitidez = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  let escena: Phaser.Scene | null = null, estado: EstadoCiudad | null = null, donde = '', oscuridad = 0;
  let fondo: { dia: Phaser.GameObjects.Image; noche: Phaser.GameObjects.Image } | null = null;
  const actores = new Map<Id, Actor>();

  /** Descarga una imagen una sola vez y avisa cuando está lista. */
  function traer(s: Phaser.Scene, clave: string, url: string, lista: () => void) {
    if (s.textures.exists(clave)) return lista();
    s.load.once(`filecomplete-image-${clave}`, lista); s.load.image(clave, url); s.load.start();
  }

  /** Dónde cae el escenario en pantalla: la llena sin deformarse y deja a la vista los pies y los nombres. */
  function encuadre() {
    const w = escena!.scale.width, h = escena!.scale.height, H = Math.max(h, w / PROPORCION);
    return { w, h, H, x: w / 2, y: Phaser.Math.Clamp(h - 104 * nitidez - pies(CERCA) * H, h - H, 0) };
  }
  const encajar = (im: Phaser.GameObjects.Image) => { const c = encuadre(); im.setOrigin(0.5, 0).setPosition(c.x, c.y).setDisplaySize(c.H * PROPORCION, c.H); };

  function llegar(s: Phaser.Scene, lugar: string) {
    const primera = !donde; donde = lugar;
    for (const a of actores.values()) a.caja.destroy();
    actores.clear();
    const claves = [`${lugar}-dia`, `${lugar}-noche`] as const;
    const montar = () => {
      if (donde !== lugar || !claves.every((k) => s.textures.exists(k)) || fondo?.dia.texture.key === claves[0]) return;
      const viejo = fondo, dia = s.add.image(0, 0, claves[0]).setDepth(0), noche = s.add.image(0, 0, claves[1]).setDepth(1).setAlpha(oscuridad);
      fondo = { dia, noche }; encajar(dia); encajar(noche);
      if (!viejo) return;
      viejo.dia.setDepth(2); viejo.noche.setDepth(3);
      s.tweens.add({ targets: [viejo.dia, viejo.noche], alpha: 0, duration: quieto || primera ? 1 : 450, onComplete: () => { viejo.dia.destroy(); viejo.noche.destroy(); } });
    };
    for (const luz of ['dia', 'noche'] as const) traer(s, `${lugar}-${luz}`, escenario(lugar, luz), montar);
  }

  /** Pone la foto cuando esté descargada. Hasta entonces se ven la sombra y el nombre. */
  function vestir(s: Phaser.Scene, a: Actor, p: Persona) {
    traer(s, p.retrato, cuerpo(p.retrato), () => {
      if (!a.caja.active || a.foto) return;
      a.reflejo = s.add.image(0, 0, p.retrato).setOrigin(0.5, 1).setFlipY(true).setAlpha(LUZ[donde]![2]);
      a.foto = s.add.image(0, 0, p.retrato).setOrigin(0.5, 1);
      a.caja.addAt(a.reflejo, 1); a.caja.addAt(a.foto, 2); medir(a); iluminar(a);
    });
  }
  const iluminar = (a: Actor) => { const [dia, noche] = LUZ[donde]!, t = mezclar(dia, noche, oscuridad); a.foto?.setTint(t); a.reflejo?.setTint(t); };

  /** Tamaño según la distancia, y movimiento leve de respiración. */
  function medir(a: Actor) {
    const h = a.alto, elegida = estado?.elegida === a.id;
    a.suelo.clear().fillStyle(0x0a0a0c, 0.16).fillEllipse(0, 0, h * 0.5, h * 0.075).fillStyle(0x0a0a0c, 0.34).fillEllipse(0, 0, h * 0.34, h * 0.042);
    if (elegida) a.suelo.lineStyle(3 * nitidez, ROJO).strokeEllipse(0, 0, h * 0.52, h * 0.09);
    a.nombre.setY(h * 0.032); a.globo?.setY(-h - 20 * nitidez);
    a.caja.setSize(h * 0.36, h); a.caja.input?.hitArea.setTo(0, -h / 2, h * 0.36, h * 1.14);
    if (!a.foto || !a.reflejo) return;
    escena!.tweens.killTweensOf(a.foto);
    const k = h / a.foto.height; a.foto.setScale(k).setY(h * 0.008); a.reflejo.setScale(k).setOrigin(0.5, 0).setY(0);
    if (!quieto) escena!.tweens.add({ targets: a.foto, scaleY: k * 1.007, duration: 1500 + (numero(a.id) % 700), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Reparte a la gente del centro hacia los lados en dos filas alternas; si son muchas, se acercan entre sí. */
  function colocar(deGolpe: boolean) {
    const c = encuadre(), n = actores.size, cabe = (c.w / c.H) * ABARCA - 0.09, paso = Math.min(0.092, cabe / Math.max(1, n - 1));
    for (const a of [...actores.values()].sort((x, y) => x.orden - y.orden)) {
      const lado = Math.ceil(a.orden / 2) * (a.orden % 2 ? -1 : 1), corr = n % 2 ? 0 : 0.5, d = Math.abs(lado) % 2 ? LEJOS : CERCA;
      const x = c.x + ((lado + corr) * paso * c.H) / ABARCA, y = c.y + pies(d) * c.H, alto = talla(d) * c.H, nueva = !a.alto;
      a.caja.setDepth(d === CERCA ? 12 : 10); a.caja.y = y;
      if (a.alto !== alto) { a.alto = alto; medir(a); }
      // En pantallas estrechas y con mucha gente, los nombres de atrás no caben: siguen en la lista del panel.
      a.nombre.setVisible(d === CERCA || (2 * paso * c.H) / ABARCA > 104 * nitidez);
      escena!.tweens.killTweensOf(a.caja);
      if (deGolpe || quieto) { a.caja.setX(x).setAlpha(1); continue; }
      if (nueva) { a.caja.x = x + (a.orden % 2 ? -1 : 1) * c.w * 0.3; a.caja.setAlpha(0); }
      escena!.tweens.add({ targets: a.caja, x, alpha: 1, duration: nueva ? 1100 : 600, ease: 'Sine.easeOut' });
    }
  }

  function pintar(e: EstadoCiudad) {
    const s = escena!, cambia = donde !== e.lugarId, h = (e.tick % 1440) / 60;
    oscuridad = h < 5 || h >= 21 ? 1 : h < 8 ? (8 - h) / 3 : h < 18 ? 0 : (h - 18) / 3;
    if (cambia) llegar(s, e.lugarId);
    fondo?.noche.setAlpha(oscuridad);
    let mueve = cambia;
    for (const [id, a] of actores) if (!e.presentes.includes(id)) {
      actores.delete(id); mueve = true; s.tweens.killTweensOf(a.caja);
      s.tweens.add({ targets: a.caja, x: a.caja.x + (a.caja.x < s.scale.width / 2 ? -1 : 1) * s.scale.width * 0.3, alpha: 0, duration: quieto ? 1 : 900, onComplete: () => a.caja.destroy() });
    }
    for (const id of [e.yo, ...e.presentes.filter((p) => p !== e.yo)]) {
      const p = e.personas.get(id);
      if (!p || !e.presentes.includes(id) || actores.has(id)) continue;
      const suelo = s.add.graphics(), nombre = s.add.text(0, 0, id === e.yo ? 'Tú' : p.nombre.split(' ')[0]!, {
        fontFamily: FUENTE, fontSize: `${14 * nitidez}px`, fontStyle: '700', color: '#ffffff', backgroundColor: id === e.yo ? '#c9301c' : '#0f2f36', padding: { x: 7 * nitidez, y: 3 * nitidez },
      }).setOrigin(0.5, 0);
      const caja = s.add.container(0, 0, [suelo, nombre]).setSize(10, 10);
      caja.setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, 10, 10), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: id !== e.yo });
      if (id !== e.yo) caja.on('pointerup', () => alTocar(id));
      const a: Actor = { id, caja, suelo, nombre, foto: null, reflejo: null, orden: 0, alto: 0, globo: null };
      actores.set(id, a); vestir(s, a, p); mueve = true;
    }
    if (mueve) { let i = 0; for (const a of actores.values()) a.orden = i++; colocar(cambia); }
    for (const a of actores.values()) { iluminar(a); if (a.alto) medirMarca(a, e.elegida === a.id); }
  }
  const marcada = new WeakMap<Actor, boolean>();
  const medirMarca = (a: Actor, si: boolean) => { if (marcada.get(a) !== si) { marcada.set(a, si); medir(a); } };

  const juego = new Phaser.Game({
    type: Phaser.AUTO, parent: raiz, backgroundColor: '#0f2f36', banner: false, disableContextMenu: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: raiz.clientWidth * nitidez, height: raiz.clientHeight * nitidez, zoom: 1 / nitidez }, input: { keyboard: false }, fps: { limit: 30 }, render: { antialias: true },
    scene: {
      create(this: Phaser.Scene) {
        escena = this; if (estado) pintar(estado);
        this.scale.on('resize', () => { if (fondo) { encajar(fondo.dia); encajar(fondo.noche); } colocar(true); });
        // El resto de lugares se descarga con calma para que moverse sea inmediato.
        this.time.delayedCall(4000, () => { for (const l of Object.keys(LUGARES)) for (const luz of ['dia', 'noche'] as const) traer(this, `${l}-${luz}`, escenario(l, luz), () => {}); });
      },
    },
  });
  const mide = new ResizeObserver(() => { if (raiz.clientWidth && raiz.clientHeight) juego.scale.resize(raiz.clientWidth * nitidez, raiz.clientHeight * nitidez); });
  mide.observe(raiz);
  return {
    actualizar(e) { estado = e; if (escena) pintar(e); },
    decir(id, texto) {
      const a = actores.get(id), s = escena;
      if (!a || !s) return;
      a.globo?.destroy();
      const z = nitidez, t = s.add.text(0, 0, texto.length > 90 ? `${texto.slice(0, 88)}…` : texto, { fontFamily: FUENTE, fontSize: `${14 * z}px`, color: '#0c2228', wordWrap: { width: 180 * z }, align: 'center' }).setOrigin(0.5, 1);
      const f = s.add.graphics(); f.fillStyle(0xffffff).fillRoundedRect(-t.width / 2 - 11 * z, -t.height - 9 * z, t.width + 22 * z, t.height + 18 * z, 10 * z).fillTriangle(-8 * z, 8 * z, 8 * z, 8 * z, 0, 19 * z);
      const globo = s.add.container(0, -a.alto - 20 * z, [f, t]), antes = a.caja.depth;
      a.caja.add(globo).setDepth(20); a.globo = globo;
      s.time.delayedCall(5500, () => { if (a.globo === globo) { a.globo = null; if (a.caja.active) a.caja.setDepth(antes === 20 ? 12 : antes); } globo.destroy(); });
    },
    destruir() { mide.disconnect(); juego.destroy(true); },
  };
}
