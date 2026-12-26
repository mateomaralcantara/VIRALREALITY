# 1. Documento maestro de arquitectura

## Decisión central

**Un monolito modular con un servidor autoritativo**, no 24 servicios. Los 24 motores son módulos con contrato propio dentro de un proceso. Pueden evolucionar por separado porque solo se comunican mediante comandos y eventos ([contratos](04-CONTRATOS.md)). Se extrae uno a otro proceso cuando una medición lo justifique.

## Los tres principios que no se negocian

1. **Lo ocurrido no se reescribe.** Todo hecho es un evento de un registro que solo admite anexar, encadenado por hash.
2. **La verdad está separada de lo que se ve.** Quién cometió un incidente vive en otro esquema de la base, con otro rol de acceso. El código que atiende a los jugadores no puede leerlo.
3. **La IA propone y el servidor decide.** Ningún modelo escribe hechos, ve la verdad ni influye en un veredicto.

## Flujo

```
Cliente (React + Phaser)
   │ comando {comandoId, tipo, datos}            ▲ solo eventos de su audiencia
   ▼                                             │
WebSocket: vista propia de cada personaje ───────┤
   ▼                                             │
Bus de comandos: sesión → permiso → regla → transacción
   │                     │
   │ rol vr_juego        │ rol vr_verdad (módulo aislado)
   ▼                     ▼
esquema juego        esquema verdad: incidentes y rastros
eventos, casos       
   │ bandeja de salida
   ▼
Trabajador: evaluación 72 h, noticias, IA con presupuesto, cine
```

**No hay estado compartido entre clientes.** El servidor calcula para cada personaje lo que tiene derecho a ver y se lo envía solo a él. Quién está en un lugar es una pista: publicarlo a todos señalaría al antagonista.

**Quien se marcha no bloquea a nadie.** Salir libera su plaza al momento. En modo práctica también se libera a los tres minutos de cerrar la ventana.

**Cambio respecto al diseño inicial:** se descartó Colyseus. Su ventaja es sincronizar un estado común, que aquí sería una fuga; la reconexión se resuelve releyendo los eventos propios, y basta `ws`.

## Tecnología

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript, Node 22.18+ | Ejecuta TypeScript sin compilar el servidor |
| Tiempo real | WebSocket con `ws` (MIT) | Cada conexión recibe solo la vista de su personaje |
| Cliente | React + Phaser 4 con Vite | Phaser para la ciudad, React para expedientes y paneles |
| Datos | PostgreSQL 16 | Transacciones, roles y bloqueo; todo el dominio vive aquí |
| Trabajos | Cola en PostgreSQL (`for update skip locked`) | Evita un servicio más; sobrevive a reinicios |
| Cuentas | Supabase Auth desde la beta | En el prototipo, invitaciones locales |

**Aplazado, con su condición de entrada:** Next.js (cuando haya portal público que posicionar), Redis (cuando haga falta más de un proceso de salas), Babylon.js (fase 6), FFmpeg (fase 5), almacenamiento de objetos (primeras imágenes de usuario). **Godot** se descarta mientras el cliente web cumpla: serían dos clientes que mantener.

## Los 24 motores

| Motor | Responsabilidad | Fase |
|---|---|---|
| World | Lugares, movimiento, tiempo virtual | 1 |
| Avatar | Identidad y ficha del personaje | 1 |
| Event | Registro inmutable y audiencias | 1 |
| Multiplayer | Salas, presencia, reconexión | 1 |
| Matchmaking | Plazas, solicitudes, sustituciones | 1 |
| Security | Sesiones, permisos, límites de uso | 1 |
| Moderation | Texto, denuncias, sanciones | 1 |
| Administration | Panel y auditoría | 1, básico |
| Crime Simulation | Convierte decisiones en rastros | 1, mínimo |
| Evidence | Hallazgo, análisis, custodia | 1, mínimo |
| Investigation | Hipótesis, contradicciones, 72 h | 1, mínimo; 2, completo |
| Justice | Acusación, jurado, reapertura | 1, mínimo; 2, completo |
| Continuity | Detecta violaciones de invariantes | 2 |
| Agentic | Ejecuta agentes con permiso y tope | 2 |
| Memory | Memoria por personaje, con procedencia | 3 |
| Life | Vivienda, empleo, actividad sin conexión | 3 |
| Social | Relaciones y reputación | 3 |
| Economy | Moneda ficticia, contabilidad de doble entrada | 3 |
| News | Periódico del universo | 3 |
| Narrative | Descripciones, sin crear hechos | 3 |
| Progression | Experiencia y formación | 4 |
| Subscription | Planes y derechos de acceso | 4 |
| Analytics | Métricas sin identificar personas | 2 |
| Cinema | Paquete de escenas y montaje | 5 |

## Estructura objetivo del repositorio

La actual, más simple, está en el [README](../README.md). Se dividirá cuando exista el cliente.

```
apps/servidor   red, bus de comandos, trabajador
apps/cliente    React + Phaser
apps/admin      Panel, desde la fase 2
motores/*       Un paquete por motor: contrato, lógica, pruebas
spec/           schema.sql, contratos.ts y sus comprobaciones
```

Una prueba de arquitectura, pendiente, impedirá que un motor importe el interior de otro, y que cualquiera salvo `crime-simulation` importe el acceso a `verdad`.
