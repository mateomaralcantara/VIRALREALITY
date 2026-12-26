import '@fontsource-variable/archivo/wdth.css';
import './estilos.css';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { conectar, desconectar, usarTienda } from './conexion.ts';
import { Entrada } from './entrada.tsx';
import { Juego } from './juego.tsx';

export interface Sesion { sesion: boolean; personaje: string | null; practica: boolean; pideCodigo: boolean; ocupados: string[] }
function App() {
  const [s, setS] = useState<Sesion | null>(null), [fallo, setFallo] = useState(false), { mundo, expulsado } = usarTienda();
  const mirar = useCallback(async () => {
    try { setS(await (await fetch('/api/yo')).json()); setFallo(false); } catch { setFallo(true); }
  }, []);
  useEffect(() => { void mirar(); }, [mirar]);
  useEffect(() => { if (expulsado) { desconectar(); void mirar(); } }, [expulsado, mirar]);
  useEffect(() => { if (s?.personaje) conectar(); }, [s?.personaje]);
  if (fallo) return <main className="aviso"><p>No se puede hablar con el servidor.</p><button onClick={mirar}>Reintentar</button></main>;
  if (!s) return <main className="aviso"><p>Abriendo la ciudad…</p></main>;
  if (!s.personaje) return <Entrada sesion={s} alEntrar={mirar} />;
  if (!mundo) return <main className="aviso"><p>Llegando a la Plaza Central…</p></main>;
  const salir = async () => { desconectar(); await fetch('/api/salir', { method: 'POST' }); await mirar(); };
  return <Juego mundo={mundo} practica={s.practica} alSalir={salir} />;
}
createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>);
