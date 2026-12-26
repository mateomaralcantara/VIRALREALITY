// La ciudad: seis escenarios renderizados (herramientas/escenarios.py), de día y de noche, con quien está contigo dentro.
import * as Phaser from 'phaser';
import type { Id } from '../spec/contratos.ts';
import type { Persona } from '../servidor/red.ts';
import { animar, apertura, gesticular, GESTOS, PASOS, type Gestos } from './movimiento.ts';
import { ROSTROS } from './rostros.ts';
import { cuerpo, escenario, LUGARES } from './textos.ts';

const FUENTE = '"Archivo Variable", Arial, sans-serif', ROJO = 0xe23d28;
/** La cámara de los escenarios: mira al frente desde 1,55 m y a cada metro de distancia abarca 0,643 m de alto. */
const PROPORCION = 1.6, OJOS = 1.55, ESTATURA = 1.75, ABARCA = 0.643, HORIZONTE = 0.508, CERCA = 6.5, LEJOS = 7.9, ENTRADA = 9.2, METROS_POR_SEGUNDO = 1.25;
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
export interface Ciudad { actualizar(e: EstadoCiudad): void; empezar(id: Id, texto: string): void; terminar(id: Id): void; /** La voz va por esta letra del texto. */ avanzar(id: Id, letra: number): void;
  /** Avisa después de dibujar cada fotograma, cuando el lienzo se puede copiar. */ alDibujar(f: ((lienzo: HTMLCanvasElement) => void) | null): void; cine(si: boolean): void; destruir(): void }
interface Actor {
  id: Id; caja: Phaser.GameObjects.Container; suelo: Phaser.GameObjects.Graphics; nombre: Phaser.GameObjects.Text;
  foto: Phaser.GameObjects.Image | null; reflejo: Phaser.GameObjects.Image | null; orden: number; alto: number; globo: Phaser.GameObjects.Container | null;
  cara: Phaser.GameObjects.Image | null; gestos: Gestos | null; texto: string; letra: number; marca: number; parpadeo: number; cabe: boolean; habla: boolean; anda: boolean; desde: number; d: number;
}

export async function crearCiudad(raiz: HTMLElement, alTocar: (id: Id) => void): Promise<Ciudad> {
  await document.fonts.load('700 20px "Archivo Variable"').catch(() => {});
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Las fotos necesitan los píxeles reales de la pantalla; más de dos por punto no se aprecian.
  const nitidez = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  let escena: Phaser.Scene | null = null, estado: EstadoCiudad | null = null, donde = '', oscuridad = 0, cine = false, plano = 0;
  let fondo: { dia: Phaser.GameObjects.Image; noche: Phaser.GameObjects.Image } | null = null;
  const actores = new Map<Id, Actor>(), rostros = new Map<string, Gestos>();
  let copiar: ((lienzo: HTMLCanvasElement) => void) | null = null, anterior: Id | null = null, tomas = 0;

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
      const clave = `${p.retrato}-vivo`;
      if (!s.textures.exists(clave)) {
        const h = animar(s.textures.get(p.retrato).getSourceImage() as HTMLImageElement), t = s.textures.addCanvas(clave, h.lienzo)!;
        for (let i = 0; i < h.total; i++) t.add(String(i), 0, i * h.ancho, 0, h.ancho, h.alto);
        const r = ROSTROS[p.retrato];
        if (r) {
          const g = gesticular(s.textures.get(p.retrato).getSourceImage() as HTMLImageElement, r, h), n = g.lienzo.height, tc = s.textures.addCanvas(`${p.retrato}-gestos`, g.lienzo)!;
          for (let i = 0; i < 6; i++) tc.add(String(i), 0, i * n, 0, n, n);
          rostros.set(p.retrato, g);
        }
      }
      a.reflejo = s.add.image(0, 0, clave, '0').setOrigin(0.5, 1).setFlipY(true).setAlpha(LUZ[donde]![2]);
      a.foto = s.add.image(0, 0, clave, '0').setOrigin(0.5, 1);
      a.caja.addAt(a.reflejo, 1); a.caja.addAt(a.foto, 2);
      a.gestos = rostros.get(p.retrato) ?? null;
      if (a.gestos) { a.cara = s.add.image(0, 0, `${p.retrato}-gestos`, '0').setVisible(false); a.caja.addAt(a.cara, 3); }
      medir(a); iluminar(a);
    });
  }
  const iluminar = (a: Actor) => { const [dia, noche] = LUZ[donde]!, t = mezclar(dia, noche, oscuridad); a.foto?.setTint(t); a.reflejo?.setTint(t); a.cara?.setTint(t); };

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
      if (!a.habla) a.caja.setDepth(d === CERCA ? 12 : 10);
      if (a.alto !== alto) { a.alto = alto; medir(a); }
      // En pantallas estrechas y con mucha gente, los nombres de atrás no caben: siguen en la lista del panel.
      a.cabe = d === CERCA || (2 * paso * c.H) / ABARCA > 104 * nitidez; a.nombre.setVisible(a.cabe && !cine);
      escena!.tweens.killTweensOf(a.caja);
      if (deGolpe || quieto) { a.d = d; a.anda = false; a.caja.setPosition(x, y).setScale(1).setAlpha(1); continue; }
      // Quien llega se acerca andando desde el fondo; quien ya está, camina hasta su nuevo sitio.
      if (nueva) { a.caja.setPosition(x + (a.orden % 2 ? -1 : 1) * alto * 0.7, c.y + pies(ENTRADA) * c.H).setAlpha(0).setScale(d / ENTRADA); }
      else if (Math.abs(a.caja.x - x) < alto * 0.03 && Math.abs(a.caja.y - y) < 2) { a.anda = false; a.caja.setPosition(x, y).setScale(1).setAlpha(1); a.d = d; continue; }
      else a.caja.setScale(talla(a.d) / talla(d) * a.caja.scale);
      const metros = Math.hypot(((a.caja.x - x) / alto) * ESTATURA, (nueva ? ENTRADA : a.d) - d); a.d = d;
      if (!a.anda) a.desde = escena!.time.now;
      a.anda = true;
      const duration = Phaser.Math.Clamp((metros / METROS_POR_SEGUNDO) * 1000, 500, 3200);
      escena!.tweens.add({ targets: a.caja, alpha: 1, duration: Math.min(400, duration) });
      escena!.tweens.add({ targets: a.caja, x, y, scale: 1, duration, ease: 'Sine.easeInOut', onComplete: () => { a.anda = false; } });
    }
  }

  function pintar(e: EstadoCiudad) {
    const s = escena!, cambia = donde !== e.lugarId, h = (e.tick % 1440) / 60;
    oscuridad = h < 5 || h >= 21 ? 1 : h < 8 ? (8 - h) / 3 : h < 18 ? 0 : (h - 18) / 3;
    if (cambia) { llegar(s, e.lugarId); enfocar(null, 1); }
    fondo?.noche.setAlpha(oscuridad);
    let mueve = cambia;
    for (const [id, a] of actores) if (!e.presentes.includes(id)) {
      actores.delete(id); mueve = true; s.tweens.killTweensOf(a.caja);
      s.tweens.add({ targets: a.caja, x: a.caja.x + (a.caja.x < s.scale.width / 2 ? -1 : 1) * s.scale.width * 0.3, alpha: 0, duration: quieto ? 1 : 1500, onComplete: () => a.caja.destroy() });
      a.anda = !quieto; a.desde = s.time.now; saliendo.add(a); a.caja.once('destroy', () => saliendo.delete(a));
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
      const a: Actor = { id, caja, suelo, nombre, foto: null, reflejo: null, orden: 0, alto: 0, globo: null, cara: null, gestos: null, texto: '', letra: 0, marca: 0, parpadeo: 0, cabe: true, habla: false, anda: false, desde: 0, d: LEJOS };
      actores.set(id, a); vestir(s, a, p); mueve = true;
    }
    if (mueve) { let i = 0; for (const a of actores.values()) a.orden = i++; colocar(cambia); }
    for (const a of actores.values()) { iluminar(a); if (a.alto) medirMarca(a, e.elegida === a.id); }
  }
  const saliendo = new Set<Actor>();
  /** Elige el fotograma de cada persona: andar, hablar o estar. */
  function animarTodos() {
    const t = escena!.time.now;
    for (const a of [...actores.values(), ...saliendo]) {
      if (!a.foto || !a.reflejo) continue;
      const f = quieto ? 0 : a.anda ? 1 + (Math.floor((t - a.desde) / 85) % PASOS) : a.habla ? 1 + PASOS + (Math.floor((t - a.desde) / 130) % GESTOS) : 0;
      if (a.foto.frame.name !== String(f)) { a.foto.setFrame(String(f), false, false); a.reflejo.setFrame(String(f), false, false); }
      // La cara va encima del cuerpo: boca según la letra que toca y un parpadeo cada pocos segundos.
      if (a.cara && a.gestos) {
        if (t > a.parpadeo + 130) a.parpadeo = t + 1800 + Math.random() * 4200;
        const cierra = !quieto && t >= a.parpadeo, boca = a.habla && !quieto ? apertura(a.texto[Math.floor(a.letra + ((t - a.marca) / 1000) * 15)]) : 0;
        a.cara.setVisible(cierra || boca > 0);
        if (a.cara.visible) {
          const g = a.gestos, k = a.foto.scaleX, [mx, my] = g.mover(f);
          a.cara.setFrame(String(boca + (cierra ? 3 : 0))).setScale((k * g.lado) / a.cara.width, (a.foto.scaleY * g.lado) / a.cara.height).setPosition((g.x + mx - a.foto.width / 2) * k, a.foto.y + (g.y + my - a.foto.height) * a.foto.scaleY);
        }
      }
      a.foto.y = a.alto * (0.008 - (a.anda ? Math.abs(Math.sin(((t - a.desde) / (85 * PASOS)) * 2 * Math.PI)) * 0.009 : 0));
    }
  }
  /** Encuadra a alguien o, sin nadie, el plano general. `z` es lo cerca que está la cámara y `con`, quien comparte el plano. */
  function enfocar(a: Actor | null, ms = 1100, z = a ? 1.9 : 1, con: Actor | null = null) {
    const s = escena!, w = s.scale.width, h = s.scale.height, cam = s.cameras.main;
    const x = Phaser.Math.Clamp(a ? (con ? (a.caja.x + con.caja.x) / 2 : a.caja.x) : w / 2, w / 2 / z, w - w / 2 / z), y = Phaser.Math.Clamp(a ? a.caja.y - a.alto * (z > 3 ? 0.88 : z > 2.1 ? 0.8 : 0.74) : h / 2, h / 2 / z, h - h / 2 / z);
    if (quieto || ms < 2) { cam.panEffect.reset(); cam.zoomEffect.reset(); cam.setZoom(z).centerOn(x, y); return; }
    cam.pan(x, y, ms, 'Sine.easeInOut', true); cam.zoomTo(z, ms, 'Sine.easeInOut', true);
  }
  /** Como en una película: corte seco a quien habla y acercamiento lento mientras dura la frase. Alterna tres tamaños de plano. */
  function rodar(a: Actor, texto: string) {
    const otro = anterior && anterior !== a.id ? actores.get(anterior) ?? null : null, junto = otro && Math.abs(otro.caja.x - a.caja.x) < escena!.scale.width * 0.42 ? otro : null;
    const tipo = tomas++ % 3, z = tipo === 1 && junto ? 1.55 : tipo === 2 ? 2.5 : 4.2;
    enfocar(a, 1, z, z === 1.55 ? junto : null);
    if (!quieto) enfocar(a, 2000 + texto.length * 60, z * 1.07, z === 1.55 ? junto : null);
    anterior = a.id;
  }
  const marcada = new WeakMap<Actor, boolean>();
  const medirMarca = (a: Actor, si: boolean) => { if (marcada.get(a) !== si) { marcada.set(a, si); medir(a); } };

  const juego = new Phaser.Game({
    type: Phaser.AUTO, parent: raiz, backgroundColor: '#0f2f36', banner: false, disableContextMenu: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: raiz.clientWidth * nitidez, height: raiz.clientHeight * nitidez, zoom: 1 / nitidez }, input: { keyboard: false }, fps: { limit: 30 }, render: { antialias: true },
    scene: {
      create(this: Phaser.Scene) {
        escena = this; if (estado) pintar(estado);
        this.events.on('update', animarTodos);
        // Nadie se queda clavado: de vez en cuando dos personas cambian de sitio andando.
        if (!quieto) this.time.addEvent({ delay: 9000, loop: true, callback: () => {
          const xs = [...actores.values()].filter((a) => a.id !== estado?.yo && !a.anda && !a.habla && a.id !== estado?.elegida);
          if (xs.length < 2) return;
          const [p, q] = Phaser.Utils.Array.Shuffle(xs) as [Actor, Actor]; [p.orden, q.orden] = [q.orden, p.orden]; colocar(false);
        } });
        // En modo cine, cuando nadie habla, el plano cambia solo.
        this.time.addEvent({ delay: 6500, loop: true, callback: () => {
          const xs = [...actores.values()]; if (!cine || xs.some((a) => a.habla)) return;
          enfocar(plano++ % 2 ? null : Phaser.Utils.Array.GetRandom(xs) ?? null, 2600);
        } });
        this.scale.on('resize', () => { if (fondo) { encajar(fondo.dia); encajar(fondo.noche); } colocar(true); this.cameras.main.setSize(this.scale.width, this.scale.height); enfocar(cine ? [...actores.values()].find((a) => a.habla) ?? null : null, 1); });
        // El resto de lugares se descarga con calma para que moverse sea inmediato.
        this.time.delayedCall(4000, () => { for (const l of Object.keys(LUGARES)) for (const luz of ['dia', 'noche'] as const) traer(this, `${l}-${luz}`, escenario(l, luz), () => {}); });
      },
    },
  });
  juego.events.on('postrender', () => copiar?.(juego.canvas));
  const mide = new ResizeObserver(() => { if (raiz.clientWidth && raiz.clientHeight) juego.scale.resize(raiz.clientWidth * nitidez, raiz.clientHeight * nitidez); });
  mide.observe(raiz);
  return {
    actualizar(e) { estado = e; if (escena) pintar(e); },
    empezar(id, texto) {
      const a = actores.get(id), s = escena;
      if (!a || !s) return;
      a.globo?.destroy(); a.globo = null; a.habla = true; if (!a.anda) a.desde = s.time.now;
      a.texto = texto; a.letra = 0; a.marca = s.time.now;
      if (cine) { rodar(a, texto); return; }
      const z = nitidez, t = s.add.text(0, 0, texto.length > 90 ? `${texto.slice(0, 88)}…` : texto, { fontFamily: FUENTE, fontSize: `${14 * z}px`, color: '#0c2228', wordWrap: { width: 180 * z }, align: 'center' }).setOrigin(0.5, 1);
      const f = s.add.graphics(); f.fillStyle(0xffffff).fillRoundedRect(-t.width / 2 - 11 * z, -t.height - 9 * z, t.width + 22 * z, t.height + 18 * z, 10 * z).fillTriangle(-8 * z, 8 * z, 8 * z, 8 * z, 0, 19 * z);
      const globo = s.add.container(0, -a.alto - 20 * z, [f, t]);
      a.caja.add(globo).setDepth(20); a.globo = globo;
    },
    terminar(id) {
      const a = actores.get(id); if (!a) return;
      a.habla = false; a.globo?.destroy(); a.globo = null; a.caja.setDepth(a.d === CERCA ? 12 : 10);
    },
    avanzar(id, letra) { const a = actores.get(id); if (a && escena) { a.letra = letra; a.marca = escena.time.now; } },
    alDibujar(f) { copiar = f; },
    cine(si) {
      cine = si; if (!escena) return;
      for (const a of actores.values()) { a.nombre.setVisible(a.cabe && !si); if (si) { a.globo?.destroy(); a.globo = null; } }
      const h = [...actores.values()].find((a) => a.habla); enfocar(si ? h ?? null : null);
    },
    destruir() { mide.disconnect(); juego.destroy(true); },
  };
}
