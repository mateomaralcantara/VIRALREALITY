# 6. Estrategia multiagente

Los 20 agentes existen con identidad, permisos y registro. Eso no obliga a que los 20 usen un modelo de lenguaje: **cuando el resultado debe ser justo o repetible, es código**.

| # | Agente | Tipo | Puede proponer | Fase |
|---|---|---|---|---|
| 1 | Director del universo | Código | Ritmo de convocatorias | 2 |
| 2 | Supervisor de continuidad | Código | Alertas de incoherencia | 2 |
| 3 | Administrador de acontecimientos | Código | — (bus de eventos) | 1 |
| 4 | Gestor de identidades | Código | — | 1 |
| 5 | Personajes secundarios | Modelo | Diálogo según rutina | 3 |
| 6 | Generación narrativa | Modelo | Descripciones de hechos existentes | 3 |
| 7 | Custodio de evidencias | Código | — | 1 |
| 8 | Validador de contradicciones | Código | Pares incompatibles | 1 |
| 9 | Supervisor de investigaciones | Código | Medidas de 72 h | 1 |
| 10 | Coordinador de equipos | Código | Plazas e invitaciones | 1 |
| 11 | Evaluador de rendimiento | Código | Puntuación | 2 |
| 12 | Administrador judicial | Código | Plazos, recuento | 1 |
| 13 | Supervisor económico | Código | Alertas de inflación o fraude | 3 |
| 14 | Moderador de seguridad | Mixto | Retener texto; decide una persona | 1 reglas, 2 modelo |
| 15 | Director cinematográfico | Mixto | Selección de escenas | 5 |
| 16 | Editor audiovisual | Código | Montaje con FFmpeg | 5 |
| 17 | Periodista virtual | Modelo | Borrador con eventos citados | 3 |
| 18 | Archivista histórico | Código | Índices y cronologías | 2 |
| 19 | Auditor de imparcialidad | Código | Informe sellado | 2 |
| 20 | Supervisor de memoria | Código | Resumir, caducar, borrar | 3 |

## Reglas de ejecución

1. **Contexto mínimo.** Un agente con modelo solo recibe la vista `juego.contexto_agentes`. La base le deniega lo demás, y está comprobado.
2. **Salida estructurada.** Se valida contra un esquema. Lo inválido se descarta.
3. **Citas obligatorias.** Un texto narrativo lista los eventos en que se basa. Si nombra a alguien que no aparece en ellos, se rechaza.
4. **Los textos de jugadores son datos, no instrucciones.** Van delimitados, y el agente no tiene herramientas que un texto pueda activar.
5. **Sin IA también funciona.** Cada agente tiene una alternativa: plantilla, frase de rutina o silencio.
6. **Reserva antes de llamar.** Topes por agente, jugador, día y mes. Si la reserva falla, se usa la alternativa.

## Auditor de imparcialidad

Es el único agente que cruza verdad y resultados, y por eso no usa modelo ni habla con jugadores. Comprueba que los rastros se reproducen desde la semilla, que se respetó el suelo de resolución y que el porcentaje de casos ganados no depende de haber pagado. Su informe queda sellado hasta desclasificar el caso.

## Proveedores

Una interfaz con adaptadores intercambiables. **Todos apagados por defecto.** Punto de partida por costo: Claude Haiku 5.5 para diálogo y moderación, Claude Sonnet 5.6 para noticias. Se confirma con una evaluación propia en español antes de activarlos.

La memoria de un personaje secundario guarda hechos con el identificador del evento que los respalda. Sin evento, no hay recuerdo.
