# 4. Contratos entre motores

La fuente es [`spec/contratos.ts`](../spec/contratos.ts), que compila en modo estricto.

## Reglas

1. **Comando**: petición que puede rechazarse. **Evento**: hecho consumado que no se rechaza.
2. El actor sale de la sesión. Un comando que incluya un actor se rechaza.
3. Cada comando lleva `comandoId`. Repetirlo tras una reconexión no duplica el efecto.
4. Evento y cambio de estado se guardan en la misma transacción. Los demás motores reaccionan después; deben tolerar entregas repetidas.
5. Un cambio incompatible crea una versión nueva. La anterior se sigue leyendo siempre, porque el registro es permanente.
6. Los rechazos son genéricos. «No puedes unirte porque eres sospechoso» sería una filtración.

## Quién habla con quién

| Motor | Comandos que atiende | Emite | Escucha |
|---|---|---|---|
| Avatar | `personaje.crear` | `personaje.creado` | — |
| World | `mundo.mover` | `mundo.movido` | `personaje.creado` |
| Social | `social.hablar` | `social.dicho` | — |
| Crime Simulation | `incidente.planear` | `incidente.descubierto` | `mundo.movido` |
| Matchmaking | `equipo.solicitar` | `caso.abierto`, `equipo.plaza_ocupada`, `caso.activado` | `incidente.descubierto`, `investigacion.evaluada` |
| Evidence | `investigacion.examinar`, `evidencia.*` | `evidencia.*` | `caso.activado` |
| Investigation | `hipotesis.*`, `investigacion.preguntar`, `investigacion.declarar` | `testimonio.registrado`, `contradiccion.detectada`, `investigacion.evaluada` | `evidencia.compartida` |
| Antagonist | `rol.responder` (oferta privada) | — | — |
| Justice | `justicia.*`, `hipotesis.cerrar` | `justicia.acusado`, `justicia.resuelto` | `contradiccion.detectada` |
| News | — | `noticia.publicada` | eventos públicos |
| Cinema | `cine.autorizar` | — | `justicia.resuelto` |

`contradiccion.detectada` compara declaraciones y lecturas que el equipo **ya tiene**. No consulta la verdad.

## Frontera con la verdad

`MotorVerdad` tiene dos operaciones. `generarRastros` es pura y repetible. `examinar` devuelve lo que ese especialista puede leer en ese lugar, sin contar lo que queda.

## Telemetría común

Cada comando registra tipo, duración, resultado y motor. Nunca registra texto de jugadores, y las trazas del motor de verdad van a un destino aparte.
