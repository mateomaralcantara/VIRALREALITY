import { useEffect, useState, type FormEvent } from 'react';
import { apariencia, ELENCO } from '../motores/elenco.ts';
import type { Profesion } from '../spec/contratos.ts';
import type { Sesion } from './principal.tsx';
import { cuerpo, PROFESION, RECHAZO, rostro } from './textos.ts';

const enviar = async (ruta: string, datos: unknown): Promise<string | null> => {
  try {
    const r = await fetch(ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) });
    return r.ok ? null : ((await r.json()) as { codigo: string }).codigo;
  } catch { return 'SIN_RED'; }
};
export function Entrada({ sesion, alEntrar }: { sesion: Sesion; alEntrar(): Promise<void> }) {
  const [codigo, setCodigo] = useState(''), [mayor, setMayor] = useState(false), [nombre, setNombre] = useState(''), [edad, setEdad] = useState('');
  const [oficio, setOficio] = useState<Profesion>('detective'), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  // Primero las apariencias pensadas para la profesión. Si ya no queda ninguna libre, se pueden repetir.
  const todas = ELENCO.every((x) => sesion.ocupados.includes(x.id)), libre = (id: string) => todas || !sesion.ocupados.includes(id);
  // El orden cambia en cada visita: así no se propone la misma cara a quienes entran a la vez.
  const [suerte] = useState(() => new Map(ELENCO.map((x) => [x.id, Math.random()])));
  const caras = ELENCO.filter((x) => libre(x.id)).sort((a, b) => Number(b.oficio === oficio) - Number(a.oficio === oficio) || suerte.get(a.id)! - suerte.get(b.id)!);
  const [elegida, setElegida] = useState<string | null>(null), cara = (elegida && libre(elegida) ? apariencia(elegida) : undefined) ?? caras[0]!;
  // Nombre y edad acompañan a la apariencia mientras no se escriban otros.
  const [propio, setPropio] = useState({ nombre: false, edad: false });
  useEffect(() => { if (!propio.nombre) setNombre(cara.nombre); if (!propio.edad) setEdad(String(cara.edad)); }, [cara.id]);
  const entrar = async (e: FormEvent) => {
    e.preventDefault(); setOcupado(true); setError('');
    try {
      if (!sesion.sesion) {
        const c = await enviar('/api/entrar', { codigo, mayorDeEdad: mayor });
        if (c) return setError(c === 'NO_PERMITIDO' ? 'Ese código de invitación no es válido.' : RECHAZO[c as 'LIMITE'] ?? 'Algo falló. Inténtalo otra vez.');
      }
      const c = await enviar('/api/personaje', { nombre, edadFicticia: Number(edad), profesion: oficio, retrato: cara.id });
      if (c) setError(c === 'NO_DISPONIBLE' ? 'Alguien acaba de elegir esa apariencia. Prueba con otra.' : c === 'CONFLICTO' ? 'Ya hay alguien con ese nombre. Elige otro.' : c === 'DATOS_INVALIDOS' ? 'Usa un nombre de 2 a 40 letras y una edad de 18 a 99.' : RECHAZO[c as 'LIMITE'] ?? 'Algo falló. Inténtalo otra vez.');
      await alEntrar();
    } finally { setOcupado(false); }
  };
  return (
    <main className="entrada">
      <div className="cartel" aria-hidden="true"><Cartel /><img key={cara.id} src={cuerpo(cara.id)} alt="" /></div>
      <form onSubmit={entrar}>
        <h1>VIRALREALITY</h1>
        <p className="lema">El mundo no sigue un guion. Tú escribes la historia viviendo dentro de él.</p>
        {!sesion.sesion && sesion.pideCodigo && <label>Código de invitación<input id="codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" required /></label>}
        <fieldset><legend>Profesión</legend>
          <div className="oficios">{Object.entries(PROFESION).map(([k, p]) => (
            <label key={k} className="oficio"><input type="radio" name="oficio" value={k} checked={oficio === k} onChange={() => setOficio(k as Profesion)} /><span><b>{p.nombre}</b>{p.hace}</span></label>
          ))}</div>
        </fieldset>
        <fieldset><legend>Apariencia</legend>
          <div className="caras">{caras.map((x) => (
            <label key={x.id} title={x.papel}><input type="radio" name="retrato" value={x.id} checked={cara.id === x.id} onChange={() => setElegida(x.id)} aria-label={`${x.nombre}, ${x.papel.toLowerCase()}`} /><img src={rostro(x.id)} alt="" width="64" height="64" loading="lazy" /></label>
          ))}</div>
          <p className="nota">{cara.papel}. Ropa: {cara.fibra}. Calzado: {cara.calzado}. En la ciudad, lo que llevas puesto puede convertirse en una pista.</p>
        </fieldset>
        <div className="fila">
          <label className="crece">Nombre de tu personaje<input id="nombre" value={nombre} onChange={(e) => { setNombre(e.target.value); setPropio({ ...propio, nombre: true }); }} minLength={2} maxLength={40} autoComplete="off" required /></label>
          <label className="corto">Edad<input id="edad" type="number" min={18} max={99} value={edad} onChange={(e) => { setEdad(e.target.value); setPropio({ ...propio, edad: true }); }} required /></label>
        </div>
        <p className="nota">Puedes cambiarlo por otro inventado. No uses el de una persona real.</p>
        {!sesion.sesion && <label className="casilla"><input id="mayor" type="checkbox" checked={mayor} onChange={(e) => setMayor(e.target.checked)} required />Tengo 18 años o más y entiendo que todo lo que ocurre aquí es ficción.</label>}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="fuerte" disabled={ocupado}>Entrar en la ciudad</button>
        {sesion.practica && <p className="nota">Modo práctica: el juego maneja a los personajes que falten. Una historia dura entre 5 y 15 minutos.</p>}
      </form>
    </main>
  );
}
/** El museo al atardecer. Delante se coloca la apariencia elegida. */
const Cartel = () => (
  <svg viewBox="0 0 700 900" preserveAspectRatio="xMidYMax slice">
    <defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2674f" /><stop offset="1" stopColor="#f9d3b4" /></linearGradient>
      <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d4a52" /><stop offset="1" stopColor="#0c2228" /></linearGradient></defs>
    <rect width="700" height="900" fill="url(#c)" /><circle cx="470" cy="330" r="120" fill="#fff0cf" />
    <path d="M0 560V430h70v-60h80v90h60v-50h90v80h110v-90h80v70h90v-110h70v80h50v170z" fill="#d9917c" />
    <path d="M70 660V440h560v220z" fill="#a04434" /><path d="M70 660V440h400v220z" fill="#c65a45" />
    <path d="M225 440a125 125 0 0 1 250 0z" fill="#e3785f" /><path d="M350 315a125 125 0 0 1 125 125H350z" fill="#c65a45" />
    <path d="M52 428h596v20H52z" fill="#f6dccb" />
    {[110, 190, 460, 540].map((x) => <path key={x} d={`M${x} 610v-80a26 26 0 0 1 52 0v80z`} fill="#ffe3a0" stroke="#7d3226" strokeWidth="8" />)}
    <path d="M300 660V540a50 50 0 0 1 100 0v120z" fill="#ffe3a0" stroke="#5e2419" strokeWidth="10" />
    <path d="M0 655h700v245H0z" fill="url(#s)" /><path d="M306 660h88l150 240H156z" fill="#ffe3a0" opacity=".32" />
    <path d="M52 900l22-420 12-2 6 422z" fill="#3a2a2a" /><path d="M80 480l-90-30 30-20zM80 480l100-20-40-24zM80 480l-60-90 50 20zM80 480l70-80-54 16z" fill="#173f3a" />
  </svg>
);
