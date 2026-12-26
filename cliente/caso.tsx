import { useEffect, useMemo, useState } from 'react';
import type { Id } from '../spec/contratos.ts';
import { textoDelSello } from '../motores/reglas.ts';
import { encaja, enEquipo, resumir, type CasoVista, type Evidencia, type Hipotesis } from './estado.ts';
import { Cara, Declarar, Rasgos, tituloCaso, type Props } from './juego.tsx';
import { confianza, DISCIPLINA, en, ESTADO, frase, lectura, profesion } from './textos.ts';

export function Caso({ m, hacer, nombre, k }: Props & { k: CasoVista }) {
  const v = m.vista, yo = v.yo, r = useMemo(() => resumir(m.eventos, k.id), [m.eventos, k.id]);
  const miembro = enEquipo(k, yo.id), activo = k.estado === 'activo', props = { m, hacer, nombre };
  const [marcada, setMarcada] = useState<Id | null>(null), [resultado, setResultado] = useState('');
  const compartidas = r.evidencias.filter((e) => e.compartida), luz = r.evidencias.find((e) => e.id === marcada && e.lectura);
  const abierta = k.estado === 'convocatoria' || k.estado === 'frio' || activo;

  const buscar = async () => {
    const antes = r.evidencias.length, x = await hacer('investigacion.examinar', { casoId: k.id, lugarId: yo.lugarId });
    if (x.ok) setResultado(`busca:${antes}`);
  };
  const nada = resultado === `busca:${r.evidencias.length}`;
  return <article className="caso">
    <header><p>{k.codigo}<span className={`sello ${k.estado}`}>{ESTADO[k.estado]}</span></p><h2>{tituloCaso(k)}</h2></header>

    {r.verdad ? <Verdad m={m} r={r} nombre={nombre} /> : r.resultado && <section className="llamada"><h3>{r.resultado === 'condena' ? 'Condena' : 'Absolución'} de {nombre(r.acusado ?? undefined)}</h3><p>Nadie ha confesado. El jurado decidió con lo que tenía y puede haberse equivocado.</p></section>}
    {k.estado === 'juicio' && <Juicio {...props} r={r} />}

    <section><h3>Equipo</h3>
      <ul className="equipo">{k.plazas.map((p) => <li key={p.id} className={p.ocupanteId ? 'conCara' : ''}><Cara p={m.personas.get(p.ocupanteId ?? '')} /><div><span>{profesion(p.profesion)}</span>
        {p.ocupanteId ? <b>{nombre(p.ocupanteId)}</b> : p.profesion === yo.profesion && !miembro && abierta ? <button className="fuerte" onClick={() => void hacer('equipo.solicitar', { plazaId: p.id }, 'Ya formas parte del equipo.')}>Unirme</button> : <em>Libre</em>}</div></li>)}</ul>
      {k.estado === 'convocatoria' && <p className="nota">Nadie investiga en solitario: hacen falta las cuatro plazas.</p>}
      {k.estado === 'frio' && <p className="nota">El equipo anterior no avanzó. Lo que compartió se conserva para quien retome el caso.</p>}
    </section>

    {miembro && <>
      <section><h3>Evidencias</h3>
        {activo && yo.disciplina && (yo.lugarId === k.lugarId
          ? <div className="acciones"><button className="fuerte" onClick={buscar}>Buscar rastros aquí</button>{nada && <p role="status">No encuentras nada nuevo.</p>}</div>
          : <div className="acciones"><button className="fuerte" onClick={() => void hacer('mundo.mover', { lugarId: k.lugarId })}>{`Ir a ${en(k.lugarId)}`.replace('a el ', 'al ')}</button><p>Los rastros están donde ocurrió.</p></div>)}
        {r.evidencias.length > 0 ? <ul className="fichas">{r.evidencias.map((e) => <Ficha key={e.id} e={e} elegida={marcada === e.id} elegir={() => setMarcada(marcada === e.id ? null : e.id)} activo={activo} hacer={hacer} />)}</ul>
          : <p>{yo.disciplina ? 'Todavía no hay ninguna. Cada especialidad encuentra rastros distintos.' : 'Tu puesto no lee rastros. Verás aquí lo que comparta el equipo.'}</p>}
      </section>

      <section><h3>Personas</h3>
        <p>{luz ? `Resaltadas: quienes encajan con «${lectura(luz.lectura!)}». Puede haber varias.` : 'Elige una evidencia leída para ver con quién encaja.'}</p>
        <Personas {...props} k={k} r={r} luz={luz} activo={activo} />
      </section>

      {r.hipotesis.length > 0 && <section><h3>Hipótesis</h3>{r.hipotesis.map((h) => <Tarjeta key={h.id} {...props} h={h} compartidas={compartidas} k={k} activo={activo} />).reverse()}</section>}

      <section><h3>Declaraciones</h3>{r.testimonios.length ? <ul className="simple">{r.testimonios.map((t) => <li key={t.id} className={t.choca ? 'choca' : ''}><b>{nombre(t.declaranteId)}:</b> {frase(t.afirmacion, nombre, v.tickInicial)}{t.choca && <strong> No cuadra con otra declaración.</strong>}</li>)}</ul>
        : <p>Nadie ha declarado. Toca a una persona en la ciudad para preguntarle.</p>}</section>
    </>}

    {(activo || k.estado === 'juicio') && <details><summary>Declarar en este caso</summary><p>Tu declaración llegará al equipo investigador.</p><Declarar {...props} casoId={k.id} modo="vio_a" /></details>}
    {r.sello && <Sello sello={r.sello} />}
  </article>;
}
const Sello = ({ sello }: { sello: string }) => <details><summary>Sello de la verdad</summary><p>Se publicó al abrir el caso. Si alguien confiesa, permite comprobar que nada se cambió después.</p><code>{sello}</code></details>;

function Ficha({ e, elegida, elegir, activo, hacer }: { e: Evidencia; elegida: boolean; elegir(): void; activo: boolean; hacer: Props['hacer'] }) {
  return <li className={`ficha ${e.disciplina} ${elegida ? 'elegida' : ''}`}>
    {e.lectura ? <button className="cara" aria-pressed={elegida} onClick={elegir}><span>{DISCIPLINA[e.disciplina]}</span><b>{e.lectura.rasgo?.valores.join(' o ')}</b><small>Lectura {confianza(e.confianza!)} ({e.confianza} %)</small></button>
      : <div className="cara"><span>{DISCIPLINA[e.disciplina]}</span><b>Sin leer</b></div>}
    {activo && e.mia && !e.lectura && <button onClick={() => void hacer('evidencia.analizar', { evidenciaId: e.id })}>Leer</button>}
    {activo && e.mia && e.lectura && !e.compartida && <button onClick={() => void hacer('evidencia.compartir', { evidenciaId: e.id }, 'El equipo ya puede verla.')}>Compartir</button>}
  </li>;
}

type R = ReturnType<typeof resumir>;
function Personas({ m, hacer, nombre, k, r, luz, activo }: Props & { k: CasoVista; r: R; luz: Evidencia | undefined; activo: boolean }) {
  const [abierta, setAbierta] = useState<Id | null>(null), equipo = new Set(k.plazas.map((p) => p.ocupanteId));
  const xs = [...m.personas.values()].sort((a, b) => Number(!!luz && encaja(b, luz.lectura)) - Number(!!luz && encaja(a, luz.lectura)) || a.nombre.localeCompare(b.nombre, 'es'));
  return <ul className="gente">{xs.map((p) => <li key={p.id} className={luz ? (encaja(p, luz.lectura) ? 'encaja' : 'no') : ''}>
    <button className="persona" aria-expanded={abierta === p.id} onClick={() => setAbierta(abierta === p.id ? null : p.id)}><Cara p={p} /><span className="datos"><b>{nombre(p.id)}</b> <span>{equipo.has(p.id) ? 'En el equipo' : profesion(p.profesion)}</span><Rasgos p={p} /></span></button>
    {abierta === p.id && activo && <div className="acciones">{r.hipotesis.some((h) => h.estado !== 'descartada' && h.enunciado.sujetoId === p.id) ? <p>Ya hay una hipótesis sobre {nombre(p.id)}.</p>
      : <button className="fuerte" onClick={() => void hacer('hipotesis.formular', { casoId: k.id, enunciado: { predicado: 'es_responsable', sujetoId: p.id } }, 'Hipótesis formulada. Ahora une las evidencias.')}>Plantear que es responsable</button>}</div>}
  </li>)}</ul>;
}

function Tarjeta({ m, hacer, nombre, h, compartidas, k, activo }: Props & { h: Hipotesis; compartidas: Evidencia[]; k: CasoVista; activo: boolean }) {
  const yo = m.vista.yo, [fuera, setFuera] = useState<ReadonlySet<Id>>(new Set()), editable = activo && h.estado === 'abierta';
  const acusa = activo && h.estado === 'sostenida' && yo.profesion === 'fiscal' && h.enunciado.predicado === 'es_responsable' && h.enunciado.sujetoId;
  const citadas = compartidas.filter((e) => !fuera.has(e.id));
  const [seguro, setSeguro] = useState(false);
  return <div className={`hipotesis ${h.estado}`}><h4>{frase(h.enunciado, nombre, m.vista.tickInicial)}<span>{h.estado}</span></h4>
    {compartidas.length ? <ul>{compartidas.map((e) => <li key={e.id}>
      <span>{acusa && <input type="checkbox" id={`cita-${h.id}-${e.id}`} aria-label={`Citar ${lectura(e.lectura!)}`} checked={!fuera.has(e.id)} onChange={() => { const n = new Set(fuera); if (!n.delete(e.id)) n.add(e.id); setFuera(n); }} />}{lectura(e.lectura!)} <small>{e.confianza} %</small></span>
      <span className="par" role="group" aria-label={lectura(e.lectura!)}>{(['apoya', 'contradice'] as const).map((x) => <button key={x} disabled={!editable} aria-pressed={h.vinculos[e.id] === x} className={x} onClick={() => void hacer('hipotesis.vincular', { hipotesisId: h.id, evidenciaId: e.id, relacion: x })}>{x === 'apoya' ? 'Apoya' : 'Contradice'}</button>)}</span></li>)}</ul>
      : <p>Hacen falta evidencias compartidas para sostenerla o descartarla.</p>}
    {editable && (yo.profesion === 'comandante' ? <div className="acciones"><button className="fuerte" onClick={() => void hacer('hipotesis.cerrar', { hipotesisId: h.id, estado: 'sostenida' }, 'La hipótesis se sostiene.')}>Se sostiene</button><button onClick={() => void hacer('hipotesis.cerrar', { hipotesisId: h.id, estado: 'descartada' }, 'Hipótesis descartada.')}>Descartar</button></div>
      : <p className="nota">La decisión final es del comandante.</p>)}
    {acusa && <div className="acciones">{seguro ? <><p>El caso irá a juicio con {citadas.length} {citadas.length === 1 ? 'evidencia citada' : 'evidencias citadas'}. No se puede deshacer.</p>
      <button className="fuerte" disabled={!citadas.length} onClick={() => void hacer('justicia.acusar', { casoId: k.id, acusadoId: h.enunciado.sujetoId!, evidenciaIds: citadas.slice(0, 20).map((e) => e.id) })}>Confirmar acusación</button><button onClick={() => setSeguro(false)}>Volver</button></>
      : <button className="fuerte" onClick={() => setSeguro(true)}>Acusar a {nombre(h.enunciado.sujetoId)}</button>}</div>}
  </div>;
}

function Juicio({ m, hacer, nombre, r }: Props & { r: R }) {
  const c = r.citadas, toca = !!c && m.vista.juradoPendiente.includes(c.acusacionId), p = m.personas.get(r.acusado ?? '');
  const [voto, setVoto] = useState<'condena' | 'absolucion' | null>(null);
  return <section className="llamada"><div className="conCara grande"><Cara p={p} /><div><h3>Juicio a {nombre(r.acusado ?? undefined)}</h3>{p && <Rasgos p={p} />}</div></div>
    {!c ? <p>Tres personas ajenas al equipo están decidiendo.</p> : <>
      <p>La fiscalía cita estas evidencias:</p><ul className="simple">{c.evidencias.map((e, i) => <li key={i}>{lectura(e.lectura)} <small>({e.confianza} %, {confianza(e.confianza)})</small></li>)}</ul>
      {!toca ? <p>Ya has votado o te han sustituido.</p> : voto ? <div className="acciones"><p>Tu voto será {voto === 'condena' ? 'condena' : 'absolución'} y no se puede cambiar.</p><button className="fuerte" onClick={() => void hacer('justicia.votar', { acusacionId: c.acusacionId, voto }, 'Voto registrado.')}>Confirmar voto</button><button onClick={() => setVoto(null)}>Volver</button></div>
        : <div className="acciones"><button onClick={() => setVoto('condena')}>Condena</button><button onClick={() => setVoto('absolucion')}>Absolución</button></div>}</>}
  </section>;
}

function Verdad({ m, r, nombre }: { m: Props['m']; r: R; nombre: Props['nombre'] }) {
  const x = r.verdad!, [vale, setVale] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    // Las páginas sin HTTPS no permiten calcular la huella, salvo en este mismo equipo.
    if (!crypto.subtle) return setVale(null);
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(textoDelSello(x.entrada, x.semilla)))
      .then((b) => setVale([...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('') === r.sello), () => setVale(null));
  }, [x, r.sello]);
  const acierto = r.acusado === x.autorId;
  return <section className="llamada verdad"><div className="conCara grande"><Cara p={m.personas.get(x.autorId)} /><h3>{nombre(x.autorId)} confiesa</h3></div>
    <p>{r.resultado === 'condena' ? (acierto ? 'El jurado condenó a la persona responsable.' : `El jurado condenó a ${nombre(r.acusado ?? undefined)}, que no tuvo nada que ver.`) : acierto ? 'La fiscalía acertó, pero el jurado no quedó convencido.' : `El jurado hizo bien en absolver a ${nombre(r.acusado ?? undefined)}.`}</p>
    <p className="nota">{vale === undefined ? 'Comprobando el sello…' : vale === null ? 'Este navegador no puede comprobar el sello sin HTTPS.' : vale ? 'Tu navegador ha comprobado el sello: los hechos son los mismos que cuando se abrió el caso.' : 'El sello no coincide. Los hechos publicados no son los originales.'}</p>
  </section>;
}
