// Conexión que se recupera sola. Un comando sin respuesta se reenvía con el mismo identificador: el servidor no lo repite.
import { useSyncExternalStore } from 'react';
import type { Comandos, Id, Resultado } from '../spec/contratos.ts';
import type { MensajeServidor } from '../servidor/red.ts';
import { aplicar, type Mundo } from './estado.ts';

interface Tienda { mundo: Mundo | null; conectado: boolean; expulsado: boolean }
let tienda: Tienda = { mundo: null, conectado: false, expulsado: false };
const oyentes = new Set<() => void>();
const poner = (x: Partial<Tienda>) => { tienda = { ...tienda, ...x }; oyentes.forEach((f) => f()); };
export const usarTienda = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => tienda);
export const leerTienda = () => tienda;

const pendientes = new Map<Id, { mensaje: string; listo(r: Resultado): void }>();
let ws: WebSocket | null = null, abierta = false, fallos = 0, reintento = 0;

/** crypto.randomUUID solo existe en páginas seguras; en una red local sin HTTPS hay que componerlo. */
function nuevoId(): Id {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function pedir<K extends keyof Comandos>(tipo: K, datos: Comandos[K]): Promise<Resultado> {
  const comandoId = nuevoId(), mensaje = JSON.stringify({ comandoId, tipo, version: 1, datos });
  return new Promise((listo) => {
    pendientes.set(comandoId, { mensaje, listo });
    if (ws?.readyState === WebSocket.OPEN) ws.send(mensaje);
  });
}
export function conectar() {
  if (abierta) return;
  abierta = true; abrir();
}
export function desconectar() { abierta = false; clearTimeout(reintento); ws?.close(); ws = null; pendientes.clear(); poner({ mundo: null, conectado: false, expulsado: false }); }
function abrir() {
  const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/juego`);
  ws = s;
  s.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as MensajeServidor;
    if (m.t === 'estado') {
      if (!tienda.conectado) { fallos = 0; pendientes.forEach((p) => s.send(p.mensaje)); }
      poner({ mundo: aplicar(tienda.mundo, m, Date.now()), conectado: true });
    } else { const p = pendientes.get(m.comandoId); pendientes.delete(m.comandoId); p?.listo(m.resultado); }
  };
  s.onclose = async () => {
    if (ws !== s || !abierta) return;
    poner({ conectado: false });
    fallos++;
    // Si la sesión caducó, reintentar no sirve.
    if (fallos > 1) {
      const yo = await fetch('/api/yo').then((r) => r.json() as Promise<{ sesion: boolean; personaje: Id | null }>).catch(() => null);
      if (yo && !yo.personaje) { abierta = false; return poner({ expulsado: true }); }
    }
    reintento = window.setTimeout(abrir, Math.min(8000, 400 * 2 ** fallos) * (0.7 + Math.random() * 0.6));
  };
}
