import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Comandos, Id, Resultado } from '../spec/contratos.ts';
import type { Ciudad } from './ciudad.ts';
import { grabar, sePuedeGrabar, type Grabacion } from './grabacion.ts';
import { crearHabla, hayVoces, type Frase, type Habla } from './voz.ts';
import { leerTienda, pedir, usarTienda } from './conexion.ts';
import { Caso } from './caso.tsx';
import { claveFinal, de, preguntasPendientes, recuerdos, siguientePaso, type Mundo, type Zona } from './estado.ts';
import { Privado } from './privado.tsx';
import { apariencia } from '../motores/elenco.ts';
import { en, ESTADO, frase, hora, INCIDENTE, LUGARES, PREGUNTA, profesion, RASGO, RECHAZO, rostro } from './textos.ts';

export type Pedir = <K extends keyof Comandos>(tipo: K, datos: Comandos[K], logrado?: string) => Promise<Resultado>;
export interface Props { m: Mundo; hacer: Pedir; nombre(id: Id | undefined): string }

export function Juego({ mundo: m, practica, alSalir }: { mundo: Mundo; practica: boolean; alSalir(): void }) {
  const { conectado } = usarTienda(), v = m.vista;
  const [zona, setZona] = useState<Zona>('aqui'), [casoId, setCasoId] = useState<Id | null>(null), [elegida, setElegida] = useState<Id | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean; n: number } | null>(null), [respondidas, setRespondidas] = useState<ReadonlySet<Id>>(new Set());
  const [tick, setTick] = useState(v.tick);
  useEffect(() => { const f = () => setTick(Math.floor(m.vista.tick + ((Date.now() - m.recibido) / 1000) * m.minutosPorSegundo)); f(); const t = setInterval(f, 500); return () => clearInterval(t); }, [m]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 4500); return () => clearTimeout(t); }, [aviso]);
  const avisar = (texto: string, mal = false) => setAviso({ texto, mal, n: Date.now() });
  const nombre = (id: Id | undefined) => (id === v.yo.id ? `${v.yo.nombre} (tú)` : m.personas.get(id ?? '')?.nombre ?? 'Alguien');
  const hacer: Pedir = async (tipo, datos, logrado) => {
    if (!leerTienda().conectado) avisar(RECHAZO.SIN_RED, true);
    const r = await pedir(tipo, datos);
    if (!r.ok) avisar(RECHAZO[r.codigo], true); else if (logrado) avisar(logrado);
    return r;
  };
  // Los desenlaces ya vistos se recuerdan en este navegador para no repetir avisos antiguos.
  const [vistos, setVistos] = useState<ReadonlySet<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(`vistos:${v.yo.id}`) ?? '[]')); } catch { return new Set(); } });
  const paso = siguientePaso(m, respondidas, vistos), caso = v.casos.find((k) => k.id === casoId) ?? v.casos[0];
  // El expediente que se está leyendo no cambia solo porque se abra otro.
  useEffect(() => { if (zona === 'caso' && !casoId && caso) setCasoId(caso.id); }, [zona, casoId, caso?.id]);
  const final = zona === 'caso' && caso?.estado.startsWith('cerrado') ? claveFinal(m, caso) : null;
  useEffect(() => {
    if (!final || vistos.has(final)) return;
    const n = new Set([...vistos, final]); setVistos(n);
    try { localStorage.setItem(`vistos:${v.yo.id}`, JSON.stringify([...n])); } catch { /* sin almacenamiento: solo se repetirá el aviso */ }
  }, [final]);
  const ir = (z: Zona, k?: Id) => { setZona(z); if (k) setCasoId(k); };
  const props = { m, hacer, nombre };
  const presente = elegida && v.presentes.includes(elegida) ? elegida : null;

  const [sonido, setSonido] = useState(() => localStorage.getItem('voces') !== 'no'), [cine, setCine] = useState(false), [subtitulo, setSubtitulo] = useState<Frase | null>(null);
  useEffect(() => { try { localStorage.setItem('voces', sonido ? 'si' : 'no'); } catch { /* sin almacenamiento */ } }, [sonido]);
  useEffect(() => { if (!cine) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setCine(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [cine]);
  const [graba, setGraba] = useState(false), toma = useRef<Grabacion | null>(null);
  useEffect(() => { toma.current?.subtitulo(subtitulo ? nombre(subtitulo.id) : '', subtitulo?.texto ?? ''); }, [subtitulo, graba]);
  useEffect(() => { if (!cine) toma.current?.parar(); }, [cine]);
  useEffect(() => () => toma.current?.parar(), []);
  const alternarGrabacion = () => {
    if (toma.current) { toma.current.parar(); return; }
    toma.current = grabar((video, extension) => {
      toma.current = null; setGraba(false);
      const u = URL.createObjectURL(video), a = document.createElement('a'); a.href = u; a.download = `viralreality.${extension}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60_000);
      avisar('Vídeo guardado en tus descargas. Lleva subtítulos, pero no las voces.');
    });
    setGraba(true);
  };
  const alternarSonido = () => { if (!sonido && !hayVoces()) avisar('Este equipo no tiene voces en español instaladas. Verás los diálogos escritos.'); setSonido(!sonido); };

  const lugares = useRef<HTMLElement>(null);
  useEffect(() => { const n = lugares.current, b = n?.querySelector<HTMLElement>('[aria-current]'); if (n && b) n.scrollTo({ left: b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2 }); }, [v.yo.lugarId]);

  // Titulares: lo que cambia para toda la ciudad.
  const visto = useRef(0);
  useEffect(() => {
    const ultimo = m.eventos.at(-1)?.seq ?? 0, antes = visto.current; visto.current = ultimo;
    if (!antes) return;
    for (const e of m.eventos) if (e.seq > antes) {
      const codigo = v.casos.find((k) => k.id === e.casoId)?.codigo;
      if (e.tipo === 'caso.abierto') avisar(`Se abre ${codigo}: algo ha pasado en ${en(e.lugarId)}.`);
      if (e.tipo === 'caso.activado') avisar(`Empieza la investigación de ${codigo}.`);
      if (e.tipo === 'justicia.acusado') avisar(`La fiscalía acusa a ${nombre((e.datos as { acusadoId: Id }).acusadoId)}.`);
      if (e.tipo === 'justicia.resuelto') avisar(`Veredicto en ${codigo}: ${(e.datos as { resultado: string }).resultado === 'condena' ? 'condena' : 'absolución'}.`);
      if (e.tipo === 'verdad.desclasificada') avisar(`${nombre(e.actorId)} ha confesado ser responsable de ${codigo}.`);
    }
  }, [m]);

  const pestanas: [Zona, string, boolean][] = [['aqui', 'Aquí', preguntasPendientes(m, respondidas).length > 0], ['caso', 'Expediente', v.juradoPendiente.length > 0], ['privado', 'Privado', m.privado.oferta]];
  return (
    <div className={cine ? 'juego cine' : 'juego'}>
      <header>
        <strong className="marca">VIRALREALITY</strong><span className="hora">{hora(tick, v.tickInicial)}</span>
        <Cara p={m.personas.get(v.yo.id)} /><span className="quien">{v.yo.nombre}, {profesion(v.yo.profesion).toLowerCase()}</span><button className="liso" onClick={() => { if (confirm('Si sales, tu personaje deja la ciudad y no podrás volver con él. Si solo quieres parar un rato, cierra la ventana. ¿Salir?')) alSalir(); }}>Salir</button>
      </header>
      <section className="escena" aria-label="Ciudad">
        <Lienzo m={m} tick={tick} elegida={presente} alTocar={(id) => { setElegida(id); setZona('aqui'); }} sonido={sonido} cine={cine} alHablar={setSubtitulo} toma={graba ? toma.current : null} />
        <div className="mandos">{cine && sePuedeGrabar() && <button className={graba ? 'grabando' : ''} aria-pressed={graba} onClick={alternarGrabacion}>{graba ? 'Parar y guardar' : 'Grabar'}</button>}<button aria-pressed={sonido} onClick={alternarSonido}>{sonido ? 'Voces activadas' : 'Voces apagadas'}</button><button aria-pressed={cine} onClick={() => setCine(!cine)}>{cine ? 'Salir del cine' : 'Modo cine'}</button></div>
        {cine && <p className="subtitulo">{subtitulo && <><b>{nombre(subtitulo.id)}</b>{subtitulo.texto}</>}</p>}
        <nav ref={lugares} aria-label="Lugares">{['comisaria', 'juzgado', 'plaza', 'museo', 'cafe', 'laboratorio'].map((l) => (
          <button key={l} aria-current={l === v.yo.lugarId ? 'location' : undefined} className={v.casos.some((k) => k.lugarId === l && !k.estado.startsWith('cerrado')) ? 'conCaso' : ''}
            onClick={() => { if (l !== v.yo.lugarId) void hacer('mundo.mover', { lugarId: l }); }}>{LUGARES[l]!.nombre}</button>))}</nav>
        <div className="avisos" role="status" aria-live="polite">{!conectado && <p className="mal">Reconectando…</p>}{aviso && <p key={aviso.n} className={aviso.mal ? 'mal' : ''}>{aviso.texto}</p>}</div>
      </section>
      <section className="panel">
        <button className={`paso ${paso.urgente ? 'urgente' : ''}`} onClick={() => ir(paso.zona, paso.casoId)}>{paso.texto}</button>
        <div className="pestanas" role="tablist">{pestanas.map(([z, t, punto]) => <button key={z} role="tab" aria-selected={zona === z} onClick={() => setZona(z)}>{t}{punto && <i aria-label="pendiente" />}</button>)}</div>
        <div className="cuerpo" role="tabpanel">
          {zona === 'aqui' && <Aqui {...props} elegida={presente} elegir={setElegida} respondidas={respondidas} responder={(id) => setRespondidas(new Set([...respondidas, id]))} practica={practica} />}
          {zona === 'caso' && (caso ? <>
            {v.casos.length > 1 && <label className="elegir">Expediente<select id="expediente" value={caso.id} onChange={(e) => setCasoId(e.target.value)}>{v.casos.map((k) => <option key={k.id} value={k.id}>{k.codigo}, {ESTADO[k.estado]?.toLowerCase()}</option>)}</select></label>}
            <Caso key={caso.id} {...props} k={caso} />
          </> : <div className="vacio"><h2>Ningún expediente abierto</h2><p>Cuando ocurra algo en la ciudad, aparecerá aquí. Mientras tanto, muévete: cada persona que veas llegar a un sitio queda en tus recuerdos.</p></div>)}
          {zona === 'privado' && <Privado {...props} />}
        </div>
      </section>
    </div>
  );
}

function Lienzo({ m, tick, elegida, alTocar, sonido, cine, alHablar, toma }: { m: Mundo; tick: number; elegida: Id | null; alTocar(id: Id): void; sonido: boolean; cine: boolean; alHablar(f: Frase | null): void; toma: Grabacion | null }) {
  const caja = useRef<HTMLDivElement>(null), ciudad = useRef<Ciudad | null>(null), [lista, setLista] = useState(false), [fallo, setFallo] = useState(false);
  const toque = useRef(alTocar); toque.current = alTocar;
  const presentes = useRef(m.vista.presentes); presentes.current = m.vista.presentes;
  const dicho = useRef(-1), habla = useRef<Habla | null>(null);
  useEffect(() => {
    habla.current = crearHabla({ vigente: (id) => presentes.current.includes(id), empieza: (f) => { ciudad.current?.empezar(f.id, f.texto); alHablar(f); }, avanza: (f, letra) => ciudad.current?.avanzar(f.id, letra), termina: (f) => { ciudad.current?.terminar(f.id); alHablar(null); } });
    return () => habla.current?.callar();
  }, []);
  useEffect(() => { habla.current?.sonido(sonido); }, [sonido]);
  useEffect(() => { ciudad.current?.cine(cine); }, [cine, lista]);
  useEffect(() => { ciudad.current?.alDibujar(toma ? (l) => toma.copiar(l) : null); }, [toma, lista]);
  const lugar = m.vista.yo.lugarId;
  useEffect(() => { habla.current?.callar(); }, [lugar]);
  useEffect(() => {
    let viva = true;
    import('./ciudad.ts').then((x) => (viva ? x.crearCiudad(caja.current!, (id) => toque.current(id)) : null))
      .then((c) => { if (!c) return; if (!viva) return c.destruir(); ciudad.current = c; setLista(true); }).catch((e) => { console.error(e); if (viva) setFallo(true); });
    return () => { viva = false; ciudad.current?.destruir(); ciudad.current = null; };
  }, []);
  const v = m.vista;
  useEffect(() => {
    ciudad.current?.actualizar({ lugarId: v.yo.lugarId, presentes: v.presentes, personas: m.personas, yo: v.yo.id, elegida, tick });
  }, [m, elegida, tick, lista]);
  useEffect(() => {
    if (!lista) return;
    const antes = dicho.current; dicho.current = m.eventos.at(-1)?.seq ?? 0;
    if (antes < 0) return;
    const hablar = (id: Id, texto: string) => { const p = m.personas.get(id); if (p && v.presentes.includes(id)) habla.current?.decir({ id, retrato: p.retrato, edad: apariencia(p.retrato)?.edad ?? 35, texto }); };
    for (const e of m.eventos) if (e.seq > antes && e.actorId) {
      if (e.tipo === 'social.dicho' && e.texto) hablar(e.actorId, e.texto);
      if (e.tipo === 'investigacion.preguntado') hablar(e.actorId, PREGUNTA[(e.datos as { pregunta: 'donde_estabas' }).pregunta]);
    }
  }, [m, lista]);
  return <div className="lienzo" ref={caja}>{!lista && <p className="cargando">{fallo ? 'No se pudo dibujar la ciudad. Puedes jugar desde el panel.' : 'Dibujando la ciudad…'}</p>}</div>;
}

/** El nombre siempre acompaña a la cara, así que la imagen no necesita texto propio. */
export const Cara = ({ p }: { p: { retrato: string } | undefined }) => p ? <img className="rostro" src={rostro(p.retrato)} alt="" width="48" height="48" loading="lazy" /> : null;
export function Rasgos({ p }: { p: { rasgos: Record<string, string> } }) {
  return <span className="rasgos">{Object.entries(p.rasgos).map(([k, x]) => <span key={k}><em>{RASGO[k as 'fibra']}</em> {x}</span>)}</span>;
}

function Aqui({ m, hacer, nombre, elegida, elegir, respondidas, responder, practica }: Props & { elegida: Id | null; elegir(id: Id | null): void; respondidas: ReadonlySet<Id>; responder(id: Id): void; practica: boolean }) {
  const v = m.vista, [texto, setTexto] = useState('');
  const charla = useMemo(() => de(m.eventos, 'social.dicho').slice(-40), [m.eventos]);
  const caso = v.casos.find((k) => k.estado === 'activo' && k.plazas.some((p) => p.ocupanteId === v.yo.id));
  const pendientes = preguntasPendientes(m, respondidas), otros = v.presentes.filter((p) => p !== v.yo.id);
  const fin = useRef<HTMLLIElement>(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: 'nearest' }); }, [charla.length]);
  const decir = async (e: FormEvent) => {
    e.preventDefault(); const t = texto.trim(); if (!t) return;
    const r = await hacer('social.hablar', { texto: t, ...(elegida ? { destinatarioId: elegida } : {}) }); if (r.ok) setTexto('');
  };
  return <>
    {pendientes.slice(0, 1).map((p) => (
      <section key={p.id} className="llamada"><div className="conCara"><Cara p={m.personas.get(p.actorId ?? '')} /><h2>{nombre(p.actorId)} te pregunta: {PREGUNTA[p.datos.pregunta]}</h2></div>
        <p>Puedes decir la verdad o no. Lo que declares quedará en el expediente y podrán compararlo.</p>
        <Declarar m={m} hacer={hacer} nombre={nombre} casoId={p.datos.casoId} modo={p.datos.pregunta === 'a_quien_viste' ? 'vio_a' : 'estuvo_en'} alTerminar={() => responder(p.id)} />
        <button className="liso" onClick={() => responder(p.id)}>No contestar</button></section>))}
    <h2>{LUGARES[v.yo.lugarId]!.nombre}</h2>
    {otros.length ? <ul className="gente">{otros.map((id) => { const p = m.personas.get(id); return p && (
      <li key={id} className={elegida === id ? 'elegida' : ''}><button className="persona" aria-expanded={elegida === id} onClick={() => elegir(elegida === id ? null : id)}><Cara p={p} /><span className="datos"><b>{p.nombre}</b> <span>{profesion(p.profesion)}</span><Rasgos p={p} /></span></button>
        {elegida === id && caso && !caso.plazas.some((z) => z.ocupanteId === id) && <div className="acciones">{(['donde_estabas', 'a_quien_viste'] as const).map((q) =>
          <button key={q} onClick={() => void hacer('investigacion.preguntar', { casoId: caso.id, personajeId: id, pregunta: q }, 'Pregunta hecha. Si contesta, lo verás en el expediente.')}>{PREGUNTA[q]}</button>)}</div>}
      </li>); })}</ul> : <p>No hay nadie más aquí.</p>}
    <h2>Conversación</h2>
    {charla.length > 0 && <ol className="charla">{charla.map((e) => <li key={e.id}><b>{nombre(e.actorId)}</b>{e.audiencia === 'personajes' && <em> en privado</em>}: {e.texto ?? <em>mensaje retenido para revisión</em>}</li>)}<li ref={fin} className="fin" /></ol>}
    <form className="decir" onSubmit={decir}><label className="oculto" htmlFor="decir">{elegida ? `Decir a ${nombre(elegida)}` : 'Decir a todos'}</label>
      <input id="decir" value={texto} maxLength={500} autoComplete="off" onChange={(e) => setTexto(e.target.value)} placeholder={elegida ? `Solo a ${nombre(elegida)}` : 'A todos los presentes'} /><button>Decir</button></form>
    {practica && <p className="nota">Los personajes que maneja el juego contestan con lo que vieron. Prueba a preguntarles «¿A quién has visto?» o por alguien por su nombre.</p>}
    <Recuerdos m={m} nombre={nombre} />
  </>;
}
function Recuerdos({ m, nombre }: Pick<Props, 'm' | 'nombre'>) {
  const xs = useMemo(() => recuerdos(m).slice(0, 30), [m]);
  return <details><summary>Tus recuerdos ({xs.length})</summary>{xs.length ? <ul className="simple">{xs.map((x) => <li key={x.clave}>{x.afirmacion.predicado === 'estuvo_en' ? `Estuviste en ${en(x.afirmacion.objetoId)} desde el ${hora(x.afirmacion.desdeTick!, m.vista.tickInicial).replace('Día', 'día')}` : `Viste llegar a ${nombre(x.afirmacion.sujetoId)} a ${en(x.afirmacion.objetoId)} el ${hora(x.afirmacion.desdeTick!, m.vista.tickInicial).replace('Día', 'día')}`.replace(' a el ', ' al ')}</li>)}</ul> : <p>Aún no has visto nada.</p>}</details>;
}

/** Declarar parte de un recuerdo cierto, pero deja cambiarlo: mentir es posible y tiene riesgo. */
export function Declarar({ m, hacer, nombre, casoId, modo: inicial, alTerminar }: Props & { casoId: Id; modo: 'estuvo_en' | 'vio_a'; alTerminar?(): void }) {
  const [modo, setModo] = useState(inicial), lista = useMemo(() => recuerdos(m).filter((x) => x.afirmacion.predicado === modo).slice(0, 25), [m, modo]);
  const [clave, setClave] = useState(''), [lugar, setLugar] = useState(''), [quien, setQuien] = useState('');
  const base = lista.find((x) => x.clave === clave) ?? lista[0], a = base?.afirmacion, t = m.vista.tick;
  const donde = lugar || a?.objetoId || m.vista.yo.lugarId, sujeto = modo === 'estuvo_en' ? m.vista.yo.id : quien || a?.sujetoId || '';
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const r = await hacer('investigacion.declarar', { casoId, afirmacion: { predicado: modo, sujetoId: sujeto, objetoId: donde, desdeTick: a?.desdeTick ?? t - 60, hastaTick: a?.hastaTick ?? t } }, 'Declaración registrada.');
    if (r.ok) alTerminar?.();
  };
  return <form className="declarar" onSubmit={enviar}>
    <label>Qué declaras<select value={modo} onChange={(e) => { setModo(e.target.value as 'vio_a'); setClave(''); setLugar(''); setQuien(''); }}><option value="estuvo_en">Dónde estuve</option><option value="vio_a">A quién vi</option></select></label>
    <label>Cuándo<select value={base?.clave ?? ''} onChange={(e) => { setClave(e.target.value); setLugar(''); setQuien(''); }}>{lista.length ? lista.map((x) => <option key={x.clave} value={x.clave}>{hora(x.afirmacion.desdeTick!, m.vista.tickInicial)}{modo === 'vio_a' ? `, ${nombre(x.afirmacion.sujetoId)}` : ''}</option>) : <option value="">Hace un rato</option>}</select></label>
    {modo === 'vio_a' && <label>A quién<select value={sujeto} onChange={(e) => setQuien(e.target.value)} required><option value="" disabled>Elige</option>{[...m.personas.values()].filter((p) => p.id !== m.vista.yo.id).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
    <label>Lugar<select value={donde} onChange={(e) => setLugar(e.target.value)}>{Object.entries(LUGARES).map(([k, l]) => <option key={k} value={k}>{l.nombre}</option>)}</select></label>
    {sujeto && <p className="previa">«{frase({ predicado: modo, sujetoId: sujeto, objetoId: donde, ...(a ? { desdeTick: a.desdeTick!, hastaTick: a.hastaTick! } : {}) }, (id) => (id === m.vista.yo.id ? m.vista.yo.nombre : nombre(id)), m.vista.tickInicial)}»</p>}
    <button className="fuerte">Declarar</button>
  </form>;
}
export const tituloCaso = (k: { categoria: string; lugarId: Id }) => `${INCIDENTE[k.categoria as 'fraude']} en ${en(k.lugarId)}`;
