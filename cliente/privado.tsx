// Esta pestaña existe para todo el mundo: tenerla abierta no delata a nadie.
import { useState } from 'react';
import type { Encubrimiento, Enfoque } from '../spec/contratos.ts';
import { COSTO_ENCUBRIR } from '../motores/reglas.ts';
import { tituloCaso, type Props } from './juego.tsx';
import { en, ENCUBRIR, ENFOQUE, INCIDENTE } from './textos.ts';

export function Privado({ m, hacer }: Props) {
  const p = m.privado, v = m.vista, [ver, setVer] = useState(false);
  const [categoria, setCategoria] = useState<'sustraccion' | 'sabotaje'>('sustraccion'), [enfoque, setEnfoque] = useState<Enfoque>('rapido'), [cartas, setCartas] = useState<Encubrimiento[]>([]);
  if (!ver) return <div className="vacio"><h2>Solo para ti</h2><p>Aquí verás lo que nadie más sabe. Mira que no haya nadie delante de tu pantalla.</p><button className="fuerte" onClick={() => setVer(true)}>Mostrar</button></div>;
  const propios = p.propios.map((id) => v.casos.find((k) => k.id === id)).filter((k) => !!k);
  return <>
    <button className="liso" onClick={() => setVer(false)}>Ocultar</button>
    {p.oferta && <section className="llamada"><h2>¿Quieres ser la persona responsable del próximo caso?</h2>
      <p>Provocarás un incidente ficticio y tratarás de que no te descubran. Nadie sabrá si aceptas o no.</p>
      <div className="acciones"><button className="fuerte" onClick={() => void hacer('rol.responder', { aceptar: true }, 'Hecho.')}>Aceptar</button><button onClick={() => void hacer('rol.responder', { aceptar: false }, 'Hecho.')}>Rechazar</button></div></section>}
    {p.puedePlanear && !p.enMarcha && <section><h2>Prepara el incidente</h2>
      <p>Ocurrirá donde estás ahora: <b>{en(v.yo.lugarId)}</b>. Muévete antes si prefieres otro sitio. Quien te haya visto llegar podrá contarlo.</p>
      <fieldset><legend>Qué ocurre</legend><div className="opciones">{(['sustraccion', 'sabotaje'] as const).map((c) => <label key={c}><input type="radio" name="categoria" checked={categoria === c} onChange={() => setCategoria(c)} /><span><b>{INCIDENTE[c]}</b></span></label>)}</div></fieldset>
      <fieldset><legend>Cómo actúas</legend><div className="opciones">{(Object.keys(ENFOQUE) as Enfoque[]).map((e) => <label key={e}><input type="radio" name="enfoque" checked={enfoque === e} onChange={() => setEnfoque(e)} /><span><b>{ENFOQUE[e][0]}</b>{ENFOQUE[e][1]}</span></label>)}</div></fieldset>
      <fieldset><legend>Cómo lo ocultas: te quedan {(p.cautela ?? 0) - cartas.length * COSTO_ENCUBRIR} puntos de cautela</legend><div className="opciones">{(Object.keys(ENCUBRIR) as Encubrimiento[]).map((c) => { const si = cartas.includes(c); return <label key={c}><input type="checkbox" checked={si} disabled={!si && (cartas.length + 1) * COSTO_ENCUBRIR > (p.cautela ?? 0)} onChange={() => setCartas(si ? cartas.filter((x) => x !== c) : [...cartas, c])} /><span><b>{ENCUBRIR[c][0]}</b>{ENCUBRIR[c][1]}</span></label>; })}</div></fieldset>
      <p className="nota">Siempre quedan rastros suficientes para descubrirte. Ocultar los vuelve más confusos.</p>
      <button className="fuerte" onClick={() => void hacer('incidente.planear', { categoria, lugarId: v.yo.lugarId, enfoque, encubrimiento: cartas }, 'Hecho. Actúa con normalidad.')}>Llevarlo a cabo</button></section>}
    {p.enMarcha && !propios.length && <section><h2>Ya está hecho</h2><p>Alguien lo descubrirá pronto. Actúa con normalidad.</p></section>}
    {propios.map((k) => <section key={k.id}><h2>{k.codigo}: {tituloCaso(k).toLowerCase()}</h2>
      {k.estado.startsWith('cerrado') ? <><p>El caso está cerrado. Puedes confesar y que todos conozcan la verdad, o callar para siempre.</p><button className="fuerte" onClick={() => void hacer('justicia.confesar', { casoId: k.id })}>Confesar</button></>
        : <p>Fuiste tú. Si te preguntan, puedes mentir, pero otra declaración podría contradecirte.</p>}</section>)}
    {!p.oferta && !p.puedePlanear && !p.enMarcha && !propios.length && <p>No tienes ningún secreto por ahora. A veces el juego hace una oferta en privado a alguien.</p>}
  </>;
}
