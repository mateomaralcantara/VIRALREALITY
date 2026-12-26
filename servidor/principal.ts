// npm run jugar            práctica en este equipo, con base de datos incluida
// npm run jugar -- --de-cero   borra la partida guardada y empieza otra
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { arrancar } from './aplicacion.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url)), e = process.env;
const estaticos = join(raiz, 'dist'), esquema = readFileSync(join(raiz, 'spec/schema.sql'), 'utf8');
const real = e.VR_MODO === 'real', maquina = e.HOST ?? '127.0.0.1', puerto = Number(e.PORT ?? 3000);
const invitacion = (e.VR_INVITACION ?? '').trim(), local = ['127.0.0.1', 'localhost', '::1'].includes(maquina);
const fin = (m: string): never => { console.error(m); process.exit(1); };
if (!existsSync(join(estaticos, 'index.html'))) fin('Falta compilar la interfaz: ejecuta «npm run construir».');
if ((real || !local) && invitacion.length < 8) fin('Para abrir el juego a otras personas define VR_INVITACION con al menos 8 caracteres.');
if (real && !(e.VR_URL_JUEGO && e.VR_URL_VERDAD && e.VR_URL_CUENTA)) fin('En modo real define VR_URL_JUEGO, VR_URL_VERDAD y VR_URL_CUENTA.');

const conexion: { juego?: string; verdad?: string; cuenta?: string } = {};
let apagarBase = async () => {};
if (real) Object.assign(conexion, { juego: e.VR_URL_JUEGO, verdad: e.VR_URL_VERDAD, cuenta: e.VR_URL_CUENTA });
else {
  let url = e.DATABASE_URL;
  if (!url) {
    // La carpeta lleva la huella del esquema: si el esquema cambia, se empieza otra sin tocar la anterior.
    const carpeta = join(raiz, '.datos', createHash('sha256').update(esquema).digest('hex').slice(0, 8)), datos = join(carpeta, 'pg'), secreto = join(carpeta, 'clave');
    if (process.argv.includes('--de-cero')) rmSync(carpeta, { recursive: true, force: true });
    mkdirSync(carpeta, { recursive: true });
    const nueva = !existsSync(secreto);
    if (nueva) rmSync(datos, { recursive: true, force: true });   // instalación anterior a medias
    const clave = nueva ? randomBytes(24).toString('hex') : readFileSync(secreto, 'utf8');
    const libre = await new Promise<number>((ok, mal) => { const s = createServer().once('error', mal).listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
    const { default: Embebida } = await import('embedded-postgres').catch(() => fin('Falta la base incluida: ejecuta «npm ci» o define DATABASE_URL.'));
    const registro: string[] = [], anotar = (m: unknown) => { registro.push(String(m)); if (registro.length > 40) registro.shift(); };
    const base = new Embebida({ databaseDir: datos, port: libre, user: 'postgres', password: clave, authMethod: 'scram-sha-256', persistent: true,
      initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: anotar, onError: anotar });
    try {
      if (nueva) { console.log('Preparando la base de datos por primera vez…'); await base.initialise(); writeFileSync(secreto, clave, { mode: 0o600 }); }
      await base.start();
    } catch (x) { console.error(registro.join('')); fin(`No se pudo iniciar la base de datos incluida. ${x ?? ''}`); }
    apagarBase = () => base.stop();
    url = `postgres://postgres:${clave}@127.0.0.1:${libre}/postgres`;
  }
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  if (!(await c.query(`select to_regnamespace('juego') as s`)).rows[0].s) await c.query(esquema);
  await c.end();
  Object.assign(conexion, { juego: url, verdad: url, cuenta: url });
}

const app = await arrancar({ conexion, practica: !real, invitacion, seguro: real, estaticos, aceleracion: real ? 1 : 60 });
const p = await app.escuchar(puerto, maquina).catch((x: NodeJS.ErrnoException) => fin(x.code === 'EADDRINUSE' ? `El puerto ${puerto} está ocupado. Prueba con PORT=${puerto + 1}.` : String(x)));
console.log(`VIRALREALITY está en http://${local ? 'localhost' : maquina}:${p}${real ? '' : '  (modo práctica)'}\nPara cerrarlo pulsa Ctrl+C. La partida queda guardada.`);

let cerrando = false;
const cerrar = async () => { if (cerrando) return; cerrando = true; await app.cerrar().catch(() => {}); await apagarBase().catch(() => {}); process.exit(0); };
process.on('SIGINT', cerrar); process.on('SIGTERM', cerrar);
