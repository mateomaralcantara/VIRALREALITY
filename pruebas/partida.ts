// Partida completa jugada por el bus con jugadores automáticos.
// Los jugadores deciden solo con lo que `eventosDe` y el directorio les muestran.
import { pathToFileURL } from 'node:url';
import type { Afirmacion, Eventos, Id, Resultado } from '../spec/contratos.ts';
import { azar } from '../motores/azar.ts';
import { compromiso } from '../motores/rastros.ts';
import { LUGARES } from '../servidor/mundo.ts';
import { MINUTO, montar, type Mundo } from './apoyo.ts';

type Lectura = { lectura: Afirmacion; confianza: number };
type Ficha = Awaited<ReturnType<Mundo['bus']['directorio']>>[number];
const encaja = (p: Ficha, l: Afirmacion) => !!l.rasgo && l.rasgo.valores.includes(p.rasgos[l.rasgo.cual]);
const puntos = (p: Ficha, ls: Lectura[]) => ls.reduce((n, x) => n + (encaja(p, x.lectura) ? x.confianza / x.lectura.rasgo!.valores.length : 0), 0);

export async function jugar(m: Mundo, semilla: string, contar: (linea: string) => void = () => {}, hastaJuicio = false) {
  const r = azar(semilla);
  const bien = async (p: Promise<Resultado>) => { const x = await p; if (!x.ok) throw new Error(`rechazado: ${x.codigo}`); return x.id!; };
  const eventos = async <K extends keyof Eventos>(quien: Id, tipo: K) =>
    (await m.bus.eventosDe(quien, 0, 5000)).filter((e) => e.tipo === tipo).map((e) => e.datos as Eventos[K]);

  const equipo = { comandante: await m.persona('Abril', 'comandante'), detective: await m.persona('Bruno', 'detective'),
    criminalista: await m.persona('Celia', 'criminalista'), fiscal: await m.persona('Darío', 'fiscal') };
  const vecinos: Id[] = [];
  for (const n of ['Elsa', 'Fabio', 'Greta', 'Hugo', 'Irene', 'Julio']) vecinos.push(await m.persona(n));
  const secundarios: Id[] = [];
  for (const n of ['Karen', 'Leo', 'Mara', 'Nico']) secundarios.push(await m.secundario(n));
  const todos = [...Object.values(equipo), ...vecinos, ...secundarios];
  const nombre = new Map((await m.bus.directorio()).map((p) => [p.id, p.nombre]));

  const antagonista = r.uno(vecinos);
  await m.verdad.otorgarAntagonista(antagonista);
  for (let ronda = 0; ronda < 3; ronda++) {
    for (const p of r.mezclar(todos)) await m.pedir(p, 'mundo.mover', { lugarId: r.uno(LUGARES)[0] });   // quedarse donde está se rechaza
    m.avanzar(r.entre(3, 12) * MINUTO);
  }
  const lugarId = 'museo';
  await m.pedir(antagonista, 'mundo.mover', { lugarId });
  await bien(m.pedir(antagonista, 'incidente.planear', {
    categoria: r.uno(['sustraccion', 'sabotaje'] as const), lugarId, enfoque: r.uno(['rapido', 'paciente', 'con_complice'] as const),
    encubrimiento: r.mezclar(['coartada', 'degradar_rastro', 'desviar_sospecha'] as const).slice(0, r.entre(0, 3)) }));
  m.avanzar(61 * MINUTO);
  await m.verdad.descubrirPendientes();

  const caso = (await eventos(equipo.comandante, 'caso.abierto'))[0]!, { casoId } = caso;
  contar(`Se abre ${caso.codigo} en el ${lugarId}. Se buscan: ${caso.plazas.join(', ')}.`);
  for (const plaza of await m.bus.plazasLibres(casoId)) {
    const quien = equipo[plaza.profesion as keyof typeof equipo];
    await bien(m.pedir(quien, 'equipo.solicitar', { plazaId: plaza.id }));
    contar(`${nombre.get(quien)} se une como ${plaza.profesion}.`);
  }

  for (const quien of [equipo.detective, equipo.criminalista, equipo.fiscal]) {
    await m.pedir(quien, 'mundo.mover', { lugarId });
    for (let antes = -1, n = 0; n > antes;) {
      antes = n;
      await bien(m.pedir(quien, 'investigacion.examinar', { casoId, lugarId }));
      n = (await eventos(quien, 'evidencia.descubierta')).length;
    }
    for (const { evidenciaId } of await eventos(quien, 'evidencia.descubierta')) {
      await bien(m.pedir(quien, 'evidencia.analizar', { evidenciaId }));
      await bien(m.pedir(quien, 'evidencia.compartir', { evidenciaId }));
    }
  }
  const pruebas = await eventos(equipo.comandante, 'evidencia.compartida');
  for (const x of pruebas) contar(`Evidencia de ${x.disciplina}: alguien con ${x.lectura.rasgo!.cual} «${x.lectura.rasgo!.valores.join(' o ')}» estuvo allí (confianza ${x.confianza}).`);

  // El equipo acusa a quien mejor encaja. No sabe si acierta.
  const fichas = await m.bus.directorio(), internos = new Set<Id>(Object.values(equipo));
  const orden = r.mezclar(fichas.filter((p) => !internos.has(p.id))).sort((a, b) => puntos(b, pruebas) - puntos(a, pruebas));
  const acusado = orden[0]!;
  const hipotesisId = await bien(m.pedir(equipo.detective, 'hipotesis.formular', { casoId, enunciado: { predicado: 'es_responsable', sujetoId: acusado.id } }));
  for (const x of pruebas) await bien(m.pedir(equipo.detective, 'hipotesis.vincular', { hipotesisId, evidenciaId: x.evidenciaId, relacion: encaja(acusado, x.lectura) ? 'apoya' : 'contradice' }));
  await bien(m.pedir(equipo.comandante, 'hipotesis.cerrar', { hipotesisId, estado: 'sostenida' }));
  const acusacionId = await bien(m.pedir(equipo.fiscal, 'justicia.acusar', { casoId, acusadoId: acusado.id, evidenciaIds: pruebas.map((x) => x.evidenciaId) }));
  contar(`La fiscalía acusa a ${acusado.nombre}.`);

  if (hastaJuicio) return { casoId, acusacionId, resultado: null, acerto: acusado.id === antagonista, selloValido: true, antagonista, equipo, vecinos, pruebas: pruebas.length };

  // Cada jurado pesa lo citado con su propia exigencia.
  for (const jurado of vecinos) {
    const cita = (await eventos(jurado, 'justicia.jurado_convocado'))[0];
    if (!cita) continue;
    const total = cita.evidencias.reduce((n, x) => n + x.confianza / x.lectura.rasgo!.valores.length, 0);
    const voto = puntos(acusado, cita.evidencias) / total >= 0.55 + r.siguiente() * 0.4 ? 'condena' : 'absolucion';
    await bien(m.pedir(jurado, 'justicia.votar', { acusacionId, voto }));
    contar(`${nombre.get(jurado)} vota ${voto === 'condena' ? 'condena' : 'absolución'}.`);
  }
  const { resultado } = (await eventos(equipo.comandante, 'justicia.resuelto'))[0]!;
  contar(`Veredicto: ${resultado === 'condena' ? 'condena' : 'absolución'} de ${acusado.nombre}.`);

  await bien(m.pedir(antagonista, 'justicia.confesar', { casoId }));
  const v = (await eventos(equipo.comandante, 'verdad.desclasificada'))[0]!, sello = (await eventos(equipo.comandante, 'incidente.descubierto'))[0]!.compromiso;
  const selloValido = compromiso(v.entrada as Parameters<typeof compromiso>[0], v.semilla) === sello;
  contar(`${nombre.get(v.autorId)} confiesa. El sello publicado al abrir el caso ${selloValido ? 'coincide' : 'NO coincide'}.`);
  return { casoId, acusacionId, resultado, acerto: acusado.id === antagonista, selloValido, antagonista, equipo, vecinos, pruebas: pruebas.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const m = await montar();
  try {
    const p = await jugar(m, process.argv[2] ?? String(Date.now()), console.log);
    console.log(p.acerto ? 'El equipo acertó.' : 'El equipo se equivocó de persona.');
  } finally { await m.cerrar(); }
}
