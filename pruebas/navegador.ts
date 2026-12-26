// Diez navegadores juegan un caso entero tocando solo lo que se ve en pantalla. No hay jugadores automáticos del servidor.
// Requiere la interfaz compilada y Chrome (o VR_CHROMIUM con la ruta de un Chromium).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { arrancar } from '../servidor/aplicacion.ts';
import { crearBase } from './apoyo.ts';

const estaticos = new URL('../dist', import.meta.url).pathname, capturas = process.env.VR_CAPTURAS;
assert.ok(existsSync(`${estaticos}/index.html`), 'compila antes la interfaz: npm run construir');
if (capturas) mkdirSync(capturas, { recursive: true });
const OFICIOS = ['comandante', 'detective', 'criminalista', 'fiscal', 'ciudadano', 'ciudadano', 'periodista', 'ciudadano', 'ciudadano', 'periodista'];
const b = await crearBase(), app = await arrancar({ base: b.base, practica: false, invitacion: 'DIEZ-NAVEGADORES', seguro: false, estaticos, aceleracion: 600, pasoMs: 100, esperaMs: 300 });
const url = `http://127.0.0.1:${await app.escuchar(0, '127.0.0.1')}`;
const navegador = await chromium.launch(process.env.VR_CHROMIUM ? { executablePath: process.env.VR_CHROMIUM } : { channel: 'chrome' });
const errores: string[] = [];
let fin = false;

async function persona(i: number) {
  const oficio = OFICIOS[i]!, movil = i % 3 === 2;
  const c = await navegador.newContext({ viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  // Dibujar diez ciudades a la vez no aporta nada: dos navegadores la dibujan y el resto juega desde el panel.
  if (i > 1) await c.route('**/assets/ciudad-*.js', (r) => r.abort());
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errores.push(`${i}: ${e.message}`));
  p.on('dialog', (d) => void d.accept());
  await p.goto(url);
  await p.fill('#codigo', 'diez-navegadores'); await p.fill('#nombre', `${['Ana', 'Beto', 'Caro', 'Dani', 'Eva', 'Fito', 'Gala', 'Hugo', 'Inés', 'Juan'][i]} Prueba`);
  await p.check(`input[value=${oficio}]`); await p.check(`input[value=P0${i + 11}]`); await p.check('#mayor'); await p.click('text=Entrar en la ciudad');
  await p.waitForSelector('.juego');
  assert.match(await p.locator('header .rostro').getAttribute('src') ?? '', new RegExp(`P0${i + 11}-cara`));
  return { p, oficio, i };
}
const visible = (p: Page, sel: string) => p.locator(sel).first().isVisible();
/** Pulsa si está. Que desaparezca entre medias es normal: otra persona pudo adelantarse. */
const pulsar = async (p: Page, sel: string) => { if (!await visible(p, sel)) return false; try { await p.locator(sel).first().click({ timeout: 1500 }); return true; } catch { return false; } };
async function jugar({ p, oficio, i }: Awaited<ReturnType<typeof persona>>) {
  const lugares = ['Museo', 'Café', 'Laboratorio', 'Plaza Central'];
  let anterior = '', paseos = 0, miradas = 0, sinNada = false, reconecto = false;
  while (!fin) {
    await p.waitForTimeout(150 + Math.random() * 150);
    if (await visible(p, '.verdad')) return void console.log(`${i} ${oficio}: ${segundos()} s`);
    // Quien ya leyó el desenlace y pasó a otro caso puede volver a él con el selector.
    const primero = p.locator('#expediente option:has-text("VR-0001, cerrado")');
    if (await primero.count()) { await p.locator('#expediente').selectOption((await primero.getAttribute('value'))!); await p.waitForTimeout(150); if (await visible(p, '.verdad')) continue; }
    const paso = await p.locator('.paso').innerText();
    if (i < 2 && paso !== anterior) { anterior = paso; console.log(`  ${segundos()} s, ${oficio}: ${paso}`); }
    if (/ciudad está tranquila/.test(paso) || (/algo pendiente/.test(paso) && paseos < 5)) {
      // Al principio todos pasean; así hay testigos y otras personas dejan rastro.
      if (paseos++ < 6) { await pulsar(p, `nav button:text-is("${lugares[(i + paseos) % 4]}")`); continue; }
      await p.click('[role=tab]:has-text("Expediente")');   // por si el desenlace ya se marcó como leído
      continue;
    }
    if (/algo pendiente/.test(paso) && paseos >= 5) {
      await p.click('text=Privado'); await pulsar(p, 'button:text-is("Mostrar")');
      if (await visible(p, 'text=Prepara el incidente')) { await p.click('nav button:text-is("Museo")'); await p.waitForTimeout(200); if (capturas) await p.screenshot({ path: `${capturas}/privado.png` }); await p.check('text=Paciente'); await p.click('text=Llevarlo a cabo'); }
      else await pulsar(p, 'button:text-is("Confesar")');
      continue;
    }
    await p.locator('.paso').click();
    if (/mensaje privado/.test(paso)) { await pulsar(p, 'button:text-is("Mostrar")'); await pulsar(p, 'button:text-is("Aceptar")'); continue; }
    if (/(Hay veredicto|Ya se sabe)/.test(paso)) { await p.waitForTimeout(200); continue; }
    if (/necesita tu profesión/.test(paso)) { await pulsar(p, 'button:text-is("Unirme")'); continue; }
    if (/pregunta/.test(paso) && await pulsar(p, '.declarar button:text-is("Declarar")')) continue;
    if (/Te toca votar/.test(paso)) { if (capturas) await p.screenshot({ path: `${capturas}/jurado-${i}.png` }); await pulsar(p, `button:text-is("${i % 2 ? 'Condena' : 'Absolución'}")`); await pulsar(p, 'button:text-is("Confirmar voto")'); continue; }
    if (await pulsar(p, 'button:text-is("Leer")') || await pulsar(p, 'button:text-is("Compartir")')) continue;
    if (!sinNada && !['ciudadano', 'periodista'].includes(oficio)) {
      if (await visible(p, 'text=No encuentras nada nuevo')) sinNada = true;
      else if (await pulsar(p, '.caso .acciones button.fuerte:has-text("museo")') || await pulsar(p, 'button:text-is("Buscar rastros aquí")')) continue;
    }
    if (oficio === 'criminalista' && !reconecto && sinNada) { reconecto = true; await p.reload(); await p.waitForSelector('.juego'); continue; }   // recargar no pierde nada
    if (oficio === 'detective' && sinNada && !await visible(p, '.hipotesis.abierta, .hipotesis.sostenida') && await p.locator('.ficha').count() >= 3) {
      // Mira una evidencia distinta cada vez hasta dar con alguien que encaje, sea o no del equipo.
      await p.locator('.ficha button.cara').nth(miradas++ % await p.locator('.ficha button.cara').count()).click();
      const quien = p.locator('.caso .gente li.encaja:not(:has-text("(tú)")) .persona').first();
      if (await quien.count()) { await quien.click(); await pulsar(p, 'button:text-is("Plantear que es responsable")'); }
      continue;
    }
    if (oficio === 'detective' && await visible(p, '.hipotesis.abierta')) {
      const sin = p.locator('.hipotesis.abierta li:not(:has([aria-pressed=true]))').first();
      if (await sin.count()) await sin.locator('button').first().click({ timeout: 3000 }).catch((e: Error) => console.log(`  no se pudo enlazar: ${e.message.split('\n')[0]}`));
      if (capturas && i === 1) await p.screenshot({ path: `${capturas}/mesa.png` });
    }
    if (oficio === 'comandante' && await p.locator('.hipotesis.abierta .apoya[aria-pressed=true]').count() >= 2) await pulsar(p, 'button:text-is("Se sostiene")');
    if (oficio === 'fiscal' && await pulsar(p, '.hipotesis.sostenida button:has-text("Acusar a")')) await pulsar(p, 'button:text-is("Confirmar acusación")');
  }
}

const inicio = Date.now(), segundos = () => ((Date.now() - inicio) / 1000).toFixed(0);
const reloj = setTimeout(() => { fin = true; }, 180_000);   // en una máquina lenta tarda más de un minuto
let gente: Awaited<ReturnType<typeof persona>>[] = [];
try {
  gente = await Promise.all(OFICIOS.map((_, i) => persona(i)));
  await Promise.all(gente.map(jugar));
  if (fin) { for (const g of gente) console.error(g.i, g.oficio, await g.p.locator('.paso').innerText().catch(() => '?')); throw new Error('la partida no terminó a tiempo'); }
  for (const { p, i } of gente) {
    assert.match(await p.locator('.verdad').innerText(), /ha comprobado el sello/, `navegador ${i}`);
    const [ancho, ventana] = await p.evaluate('[document.documentElement.scrollWidth, innerWidth]') as [number, number];
    assert.ok(ancho <= ventana, `navegador ${i}: la página se desborda`);
  }
  assert.ok(await gente[0]!.p.locator('canvas').count() === 1 && await gente[5]!.p.locator('canvas').count() === 0);
  assert.deepEqual(errores, []);
  console.log(`ok - diez navegadores han jugado un caso completo\n${(await gente[4]!.p.locator('.verdad').innerText())}`);
} finally {
  clearTimeout(reloj); fin = true;
  if (capturas) for (const g of gente) await g.p.screenshot({ path: `${capturas}/fin-${g.i}.png` }).catch(() => {});
  await navegador.close(); await app.cerrar(); await b.borrar();
}
