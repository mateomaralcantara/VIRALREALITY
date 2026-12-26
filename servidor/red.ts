// Puerta de entrada: HTTP para la sesión y WebSocket para jugar.
// Cada conexión recibe solo la vista de su personaje. No hay estado compartido que filtrar.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Comando, Id, Profesion, Rasgos, Resultado } from '../spec/contratos.ts';
import { Rechazado, type Pool, type Reloj } from './base.ts';
import { retener, type Bus, type Vista } from './bus.ts';
import { DURACION_SESION_MS, type Cuentas } from './cuentas.ts';
import { crearLector } from './lector.ts';
import { crearPersonaje, personajeDe, retratosEnUso } from './mundo.ts';
import type { Privado, Verdad } from './verdad.ts';

export type EventoVisto = Awaited<ReturnType<Bus['eventosDe']>>[number];
export type Persona = { id: Id; nombre: string; profesion: Profesion; rasgos: Rasgos; retrato: string };
/** Mensajes del servidor al navegador. */
export type MensajeServidor =
  | { t: 'estado'; vista: Vista; privado: Privado; directorio?: Persona[]; reinicio: boolean; eventos: EventoVisto[]; minutosPorSegundo: number }
  | { t: 'resultado'; comandoId: Id; resultado: Resultado };

const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
const CABECERAS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  // Phaser crea texturas y trabajadores desde blobs; nada se carga de fuera.
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'",
};
const cookie = (r: IncomingMessage) => /(?:^|;\s*)vr=([\w-]{20,100})/.exec(r.headers.cookie ?? '')?.[1];
/** Una página ajena no puede usar la sesión del visitante. */
const mismoOrigen = (r: IncomingMessage) => { try { return new URL(r.headers.origin ?? '').host === r.headers.host; } catch { return false; } };

/** Cubo de fichas: `porSegundo` de media con ráfagas de `max`. */
export function limite(max: number, porSegundo: number) {
  let n = max, t = Date.now();
  return () => { const a = Date.now(); n = Math.min(max, n + ((a - t) / 1000) * porSegundo); t = a; return n >= 1 ? (n--, true) : false; };
}

export function crearRed(o: {
  bus: Bus; verdad: Verdad; cuentas: Cuentas; juego: Pool; reloj: Reloj;
  estaticos: string; practica: boolean; pideCodigo: boolean; seguro: boolean; ritmo: number;
}) {
  const { bus, verdad, cuentas, juego, reloj } = o;
  const intentos = new Map<string, () => boolean>();
  const freno = (r: IncomingMessage) => {
    const ip = r.socket.remoteAddress ?? '';
    if (intentos.size > 10_000) intentos.clear();
    if (!intentos.has(ip)) intentos.set(ip, limite(20, 0.2));
    return intentos.get(ip)!();
  };
  const galleta = (valor: string, ms: number) => `vr=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}${o.seguro ? '; Secure' : ''}`;
  const json = (s: ServerResponse, estado: number, cuerpo: unknown, extra = {}) =>
    s.writeHead(estado, { 'content-type': 'application/json', 'cache-control': 'no-store', ...CABECERAS, ...extra }).end(JSON.stringify(cuerpo));
  const leerCuerpo = async (r: IncomingMessage) => {
    let t = '';
    for await (const x of r) { t += x; if (t.length > 4096) throw new Rechazado('DATOS_INVALIDOS'); }
    try { const v = JSON.parse(t || '{}'); if (v && typeof v === 'object') return v as Record<string, unknown>; } catch { /* sigue */ }
    throw new Rechazado('DATOS_INVALIDOS');
  };

  async function api(r: IncomingMessage, s: ServerResponse, ruta: string) {
    if (ruta === '/api/yo' && r.method === 'GET') {
      const u = await cuentas.usuarioDe(cookie(r));
      return json(s, 200, { sesion: !!u, personaje: u ? await personajeDe(juego, u) : null, practica: o.practica, pideCodigo: o.pideCodigo, ocupados: await retratosEnUso(juego) });
    }
    if (r.method !== 'POST') return json(s, 404, {});
    if (!mismoOrigen(r)) return json(s, 403, { codigo: 'NO_PERMITIDO' });
    if (!freno(r)) return json(s, 429, { codigo: 'LIMITE' });
    if (ruta === '/api/entrar') {
      const d = await leerCuerpo(r);
      return json(s, 200, { ok: true }, { 'set-cookie': galleta(await cuentas.entrar(d.codigo, d.mayorDeEdad), DURACION_SESION_MS) });
    }
    const u = await cuentas.usuarioDe(cookie(r));
    if (!u) return json(s, 401, { codigo: 'NO_PERMITIDO' });
    if (ruta === '/api/salir') {
      const id = await personajeDe(juego, u);
      if (id) { await bus.liberar(id, true); for (const c of conexiones) if (c.id === id) c.ws.close(1000); avisar(); }
      await cuentas.salir(cookie(r)!); return json(s, 200, { ok: true }, { 'set-cookie': galleta('', 0) }); }
    if (ruta === '/api/personaje') {
      const d = await leerCuerpo(r);
      if (typeof d.nombre !== 'string' || retener(d.nombre) || typeof d.profesion !== 'string' || (d.retrato !== undefined && typeof d.retrato !== 'string')) throw new Rechazado('DATOS_INVALIDOS');
      const id = await crearPersonaje(juego, reloj, u, { nombre: d.nombre, edadFicticia: Number(d.edadFicticia), profesion: d.profesion as Profesion, ...(d.retrato ? { retrato: d.retrato } : {}) });
      avisar();
      return json(s, 200, { id });
    }
    return json(s, 404, {});
  }

  async function estatico(r: IncomingMessage, s: ServerResponse, ruta: string) {
    if (r.method !== 'GET' && r.method !== 'HEAD') return json(s, 405, {});
    let archivo: string;
    try { archivo = normalize(join(o.estaticos, decodeURIComponent(ruta === '/' ? '/index.html' : ruta))); } catch { return json(s, 400, {}); }
    if (!archivo.startsWith(normalize(o.estaticos) + sep) || archivo.includes('\0') || !(await stat(archivo).catch(() => null))?.isFile()) return json(s, 404, {});
    s.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream', ...CABECERAS,
      'cache-control': ruta.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (r.method === 'HEAD') return s.end();
    createReadStream(archivo).on('error', () => s.destroy()).pipe(s);
  }

  const servidor = createServer((r, s) => {
    const ruta = (r.url ?? '/').split('?')[0]!;
    (ruta.startsWith('/api/') ? api(r, s, ruta) : estatico(r, s, ruta)).catch((e: unknown) => {
      if (s.headersSent) return s.destroy();
      if (e instanceof Rechazado) return json(s, 400, { codigo: e.codigo });
      if ((e as { code?: string }).code === '23505') return json(s, 409, { codigo: 'CONFLICTO' });
      console.error('[http]', e); json(s, 500, { codigo: 'ERROR' });
    });
  });

  // ── Conexiones de juego
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 8192 });
  interface Conexion { id: Id; ws: WebSocket; refrescar(): Promise<void>; vivo: boolean }
  const conexiones = new Set<Conexion>();
  let directorio: Persona[] = [];

  servidor.on('upgrade', (r, socket, cabeza) => {
    const negar = (n: string) => socket.end(`HTTP/1.1 ${n}\r\nConnection: close\r\n\r\n`);
    socket.on('error', () => socket.destroy());
    (async () => {
      if (r.url !== '/juego' || !mismoOrigen(r)) return negar('403 Forbidden');
      const u = await cuentas.usuarioDe(cookie(r)), id = u && await personajeDe(juego, u);
      if (!id) return negar('401 Unauthorized');
      if ([...conexiones].filter((c) => c.id === id).length >= 5) return negar('429 Too Many Requests');
      sockets.handleUpgrade(r, socket, cabeza, (ws) => conectar(ws, id));
    })().catch((e) => { console.error('[ws]', e); negar('500 Internal Server Error'); });
  });

  function conectar(ws: WebSocket, id: Id) {
    const lector = crearLector(bus, id), permitir = limite(20, 5);
    const enviar = (m: MensajeServidor) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
    let conocidos = -1, primera = true, ultimo = '', enCurso: Promise<void> | null = null, otra: Promise<void> | null = null;
    const una = async () => {
      const v = await bus.vista(id);
      if (!v) return;
      const [{ nuevos, reinicio }, privado] = await Promise.all([lector.leer(v), verdad.privadoDe(id)]);
      if (directorio.length < 1 || nuevos.some((e) => e.tipo === 'personaje.creado')) directorio = await bus.directorio();
      const { tick: _, ...quieto } = v, huella = JSON.stringify([quieto, privado]);
      if (!primera && !nuevos.length && !reinicio && huella === ultimo) return;
      ultimo = huella;
      enviar({ t: 'estado', vista: v, privado, eventos: nuevos, reinicio: reinicio || primera, minutosPorSegundo: o.ritmo,
        ...(directorio.length !== conocidos ? { directorio } : {}) });
      conocidos = directorio.length; primera = false;
    };
    /** Las peticiones simultáneas se agrupan, pero quien llama siempre obtiene una lectura posterior a su llamada. */
    const refrescar = (): Promise<void> => {
      if (!enCurso) return enCurso = una().finally(() => { enCurso = null; });
      return otra ??= enCurso.catch(() => {}).then(() => { otra = null; return refrescar(); });
    };
    const c: Conexion = { id, ws, refrescar, vivo: true };
    conexiones.add(c);
    ws.on('pong', () => { c.vivo = true; });
    ws.on('close', () => conexiones.delete(c));
    ws.on('error', () => ws.terminate());
    ws.on('message', (bruto) => {
      (async () => {
        let m: Comando & { t?: string };
        try { m = JSON.parse(String(bruto)); } catch { return ws.close(1007); }
        if (!m || typeof m !== 'object' || typeof m.comandoId !== 'string') return ws.close(1007);
        const resultado = permitir() ? await bus.ejecutar(id, { comandoId: m.comandoId, tipo: m.tipo, datos: m.datos }) : { ok: false as const, codigo: 'LIMITE' as const };
        if (resultado.ok) await refrescar();                 // lo ocurrido llega antes que la confirmación
        enviar({ t: 'resultado', comandoId: m.comandoId, resultado });
        if (resultado.ok) avisar();
      })().catch((e) => { console.error('[orden]', e); ws.close(1011); });
    });
    refrescar().catch((e) => { console.error('[ws]', e); ws.close(1011); });
  }

  let aviso: NodeJS.Timeout | null = null;
  /** Actualiza a todas las conexiones, como mucho cinco veces por segundo. */
  function avisar() {
    aviso ??= setTimeout(() => {
      aviso = null;
      for (const c of conexiones) c.refrescar().catch((e) => { console.error('[ws]', e); c.ws.close(1011); });
    }, 200);
  }
  const latido = setInterval(() => {
    for (const c of conexiones) { if (!c.vivo) { c.ws.terminate(); continue; } c.vivo = false; c.ws.ping(); }
  }, 20_000);

  return {
    servidor, avisar,
    conectados: () => new Set([...conexiones].map((c) => c.id)) as ReadonlySet<Id>,
    async cerrar() {
      clearInterval(latido); if (aviso) clearTimeout(aviso);
      for (const c of conexiones) c.ws.terminate();
      await new Promise((r) => { servidor.close(r); servidor.closeAllConnections(); });
    },
  };
}
