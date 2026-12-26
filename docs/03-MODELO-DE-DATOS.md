# 3. Modelo de datos

La fuente es [`spec/schema.sql`](../spec/schema.sql). No es un boceto: se ejecuta en PostgreSQL 16 y [`spec/probar-esquema.sh`](../spec/probar-esquema.sh) comprueba sus invariantes.

## Tres esquemas, tres niveles de secreto

| Esquema | Contiene | Lo leen |
|---|---|---|
| `cuenta` | correo, verificación de edad, consentimientos | Solo el módulo de cuentas |
| `juego` | personajes, eventos, casos, plazas, evidencias, acusaciones, gasto de IA | `vr_juego`; los agentes, solo la vista de eventos públicos |
| `verdad` | roles secretos, incidentes, rastros | Solo `vr_verdad` |

```
usuario 1─1 personaje ─< evento >─ caso ─< plaza
                │                    ├─< evidencia >─< hipotesis
                │                    ├─< testimonio
                │                    ├─< evaluacion_72h
                │                    └─< acusacion ─< voto_jurado
                └─ rol_secreto ─< incidente ─< rastro        (verdad)
```

## Invariantes comprobadas

Resultado: **24 de 24**.

- Los eventos no se pueden editar, borrar ni vaciar, tampoco como dueño de la tabla. El servidor calcula el hash e ignora el que le envíen.
- El rol del juego y el de los agentes no pueden leer la verdad ni las cuentas.
- Ni siquiera el motor de verdad puede cambiar al autor o un rastro ya generado.
- Dos jugadores que piden la misma plaza a la vez: gana exactamente uno.
- El caso se activa solo con todas las plazas obligatorias, y agenda la evaluación a 72 horas.
- Un periodo se evalúa una vez, aunque el trabajador se reinicie.
- Veinte reservas simultáneas de IA nunca superan el tope.
- Cien eventos simultáneos no rompen la cadena. **La primera versión fallaba aquí**: el número de secuencia se repartía antes del bloqueo. Está corregido.

## Límites conocidos

- La cadena de hash revela manipulaciones, pero un superusuario podría reescribirla entera. Desde la beta se publicará a diario el último hash fuera de la base.
- El encadenado escribe los eventos de uno en uno. Basta para el prototipo; si limita, se usará una cadena por ciudad. Por eso el movimiento fino **no** genera eventos, solo el cambio de lugar.

## Borrado de datos personales

«Ningún acontecimiento desaparece» y el derecho a borrar datos conviven así: los eventos solo guardan identificadores y datos estructurados. El correo está en `cuenta` y el texto libre en `juego.texto`, ambos borrables. Al darse de baja, el nombre del personaje se cambia por uno genérico y la historia sigue siendo coherente.
