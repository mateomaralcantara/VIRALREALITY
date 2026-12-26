// Lectura incremental de lo que un personaje puede ver. La usan las conexiones y los jugadores automáticos.
import type { Id } from '../spec/contratos.ts';
import type { Bus, Vista } from './bus.ts';

type EventoVisto = Awaited<ReturnType<Bus['eventosDe']>>[number];
const PAGINA = 1000;

export function crearLector(bus: Bus, id: Id) {
  let eventos: EventoVisto[] = [], equipos = '';
  return {
    /**
     * Entrar o salir de un equipo cambia lo que se puede ver del pasado: entonces se relee todo
     * (`reinicio`) y quien recibe debe sustituir lo que tenía.
     */
    async leer(v: Vista): Promise<{ eventos: EventoVisto[]; nuevos: EventoVisto[]; reinicio: boolean }> {
      const ahora = v.casos.filter((k) => k.plazas.some((p) => p.ocupanteId === id)).map((k) => k.id).sort().join();
      const reinicio = ahora !== equipos;
      if (reinicio) { eventos = []; equipos = ahora; }
      const nuevos: EventoVisto[] = [];
      for (let pagina; !pagina || pagina.length === PAGINA;) {
        pagina = await bus.eventosDe(id, (nuevos.at(-1) ?? eventos.at(-1))?.seq ?? 0, PAGINA);
        nuevos.push(...pagina);
      }
      eventos.push(...nuevos);
      return { eventos, nuevos, reinicio };
    },
  };
}
export type Lector = ReturnType<typeof crearLector>;
