# 11. Criterios de aceptación y pruebas

Un criterio se cumple con evidencia: prueba automática, medición o acta de partida. Una pantalla no es evidencia.

## Fase 1 · Núcleo

| # | Criterio | Prueba |
|---|---|---|
| 1.1 | Diez clientes comparten la ciudad y ven los mismos hechos públicos | Integración con 10 clientes |
| 1.2 | Cortar la conexión a mitad de un comando no lo pierde ni lo duplica | Corte forzado y repetición |
| 1.3 | Un comando falsificado (otro actor, otra profesión, otro lugar) se rechaza | Contrato, por cada comando |
| 1.4 | Los mensajes que recibe un investigador son iguales sea quien sea el autor | Se graban dos partidas idénticas salvo el autor y se comparan |
| 1.5 | El caso empieza solo con todas las plazas obligatorias | Esquema, ya comprobado |
| 1.6 | Los mismos datos y semilla producen los mismos rastros | 1.000 casos generados |
| 1.7 | Todo caso generado respeta el suelo de resolución | 10.000 combinaciones |
| 1.8 | Reiniciar el servidor conserva partida y evaluaciones | Reinicio durante un caso |
| 1.9 | Un grupo real completa incidente, equipo, investigación y veredicto | 5 actas; aparecen condena y absolución |

## Fase 2 · Investigación

- La evaluación ocurre una vez por periodo con el reloj adelantado, aunque caiga el trabajador.
- La puntuación no cambia si se sustituye al autor verdadero.
- Una condena se revierte con evidencia nueva.
- Retener un texto tarda menos de 5 segundos; toda sanción tiene motivo y apelación.
- Un agente no accede a la verdad ni con un texto hostil en su contexto.

## Fase 3 · Sociedad

- La suma de la moneda cuadra tras 100.000 transacciones simultáneas simuladas.
- El agente de un jugador desconectado no ejecuta ninguna acción fuera de la lista.
- Todo recuerdo y toda noticia apuntan a eventos existentes.
- Con la IA apagada, el mundo sigue funcionando.

## Fase 4 · Monetización

- Los avisos de pago repetidos o desordenados dejan el mismo saldo.
- Cancelar es tan fácil como comprar.
- La proporción de casos ganados no difiere de forma significativa entre quienes pagan y quienes no, a igual experiencia.

## Fase 5 · Cine

- Cada escena cita sus eventos; ninguna contradice el registro.
- Sin el permiso de un participante, la exportación falla o lo anonimiza.
- La etiqueta de ficción está en todos los fotogramas exportados.

## Fases 6 y 7

- El cliente 3D usa los mismos contratos, y un caso puede jugarse mezclando clientes 2D y 3D.
- Dos universos no comparten datos salvo los autorizados.

## En todas las fases

Cobertura de cada comando con un caso válido y uno rechazado, dependencias sin vulnerabilidades altas, copia restaurada con éxito y métricas de gasto visibles.
