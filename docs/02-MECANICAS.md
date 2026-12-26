# 2. Diseño de las mecánicas

## Ciclo de una historia

1. **Vida.** Los personajes se mueven, trabajan y conversan. El servidor registra quién coincidió con quién.
2. **Incidente.** Un antagonista humano toma decisiones abstractas. El servidor las convierte en rastros.
3. **Expediente.** Al descubrirse el incidente se abre el caso y se convocan plazas.
4. **Investigación.** Cada especialista lee rastros distintos. Hay que compartir y contrastar.
5. **Acusación.** La fiscalía acusa citando evidencias.
6. **Juicio.** Deciden personas. Pueden equivocarse, y eso también es historia.

## Incidentes sin procedimientos reales

El antagonista no describe cómo hace nada. Elige tres cartas:

| Decisión | Opciones | Efecto |
|---|---|---|
| Categoría | sustracción, sabotaje, fraude, desaparición, chantaje | Tipo de consecuencia en la ciudad |
| Enfoque | rápido, paciente, con cómplice | Más rastros físicos, más rastros de presencia, o un testigo que sabe |
| Encubrimiento | coartada, degradar rastro, desviar sospecha | Consume cautela y **deja otro rastro** |

No hay violencia explícita, víctimas menores ni texto libre sobre el método. El chantaje y la desaparición se muestran por sus consecuencias, nunca por su ejecución.

## Rastros y evidencias

Un **rastro** es una afirmación cierta y parcial: «alguien con calzado de trabajo estuvo en el museo entre las 20 y las 22». Lo genera una función pura de las decisiones, una semilla y la versión de las reglas. Al abrir el caso se publica el hash de la semilla. Cuando la verdad del caso se desclasifica, cualquiera puede comprobar que nadie cambió los rastros.

| Disciplina | Lee | Profesión |
|---|---|---|
| Presencia | quién pudo estar y cuándo | Detective |
| Materia | objetos y huellas de uso | Criminalista, forense |
| Digital | registros y comunicaciones | Analista digital |
| Conducta | incoherencias en declaraciones | Psicólogo criminal |
| Registro | transacciones, propiedad, vínculos | Fiscal |

Reglas:
- **Las evidencias nunca mienten; las personas sí.** Una lectura puede ser imprecisa, no falsa.
- **Suelo de resolución.** Ningún encubrimiento puede dejar menos de tres rastros discriminantes de dos disciplinas distintas. Es una regla pública e igual para todos. Garantiza que el caso *puede* resolverse, no que se resuelva.
- **Dependencia real.** Cada lectura llega solo a quien la hizo, hasta que decide compartirla.
- **Sin indicador de «faltan N pistas».** Al examinar un lugar vacío la respuesta es idéntica a la de un lugar ya agotado.

## El problema del grupo pequeño

Con diez jugadores, si siete investigan, el culpable salta a la vista. Medidas:

1. **Al menos ocho sospechosos plausibles por caso**, completados con personajes secundarios que tienen rutinas registradas. Los secundarios **nunca** son culpables. Se declara en las reglas que un caso siempre tiene un autor humano, pero la ficha pública **no distingue** qué personajes son secundarios.
2. **El antagonista puede entrar en el equipo.** Rechazarlo revelaría su rol. Puede callar lo que encuentra, pero no destruirlo: el servidor registra la custodia y otro especialista puede repetir el análisis.
3. **Retraso de descubrimiento** aleatorio, para que «quién estaba conectado» no sea una prueba.

La segunda parte de la medida 1 es delicada: un secundario que conversa mal se delata. En el prototipo solo responde con frases de su rutina, igual que pueden hacer los humanos mediante las preguntas predefinidas.

## Equipos

| Plantilla | Plazas obligatorias | Uso |
|---|---|---|
| Caso menor | comandante, detective, criminalista, fiscal | Prototipo |
| Caso mayor | comandante, 2 detectives, criminalista, forense, analista digital, psicólogo, fiscal | Fase 2 |

La investigación empieza al cubrirse la última plaza obligatoria. Si en 48 horas no se cubre, el caso ofrece plazas a otras profesiones con una penalización de precisión. Nunca pide pagar.

## Evaluación cada 72 horas

La hace un cálculo, no un modelo. **No lee la verdad**: un evaluador que supiera la respuesta la filtraría en sus consejos. Mide proceso, no acierto.

| Factor | Peso | Qué cuenta en el periodo |
|---|---|---|
| Evidencia nueva analizada | 30 | 10 por pieza, hasta 3 |
| Corroboración | 25 | hipótesis apoyada por dos disciplinas |
| Contradicciones tratadas | 15 | vinculadas o descartadas |
| Coordinación | 15 | proporción de lecturas compartidas |
| Participación | 15 | miembros con una acción útil |

| Puntos | Medida |
|---|---|
| 50 o más | Ninguna |
| 25 a 49 | Sesión de revisión de evidencias e invitación a un especialista |
| Menos de 25 | Se abre una plaza y se ofrece sustituir a quien lleve 72 h inactivo |
| Tres periodos seguidos por debajo de 25 | El caso pasa a «frío»: sigue abierto y otra unidad puede tomarlo |

Cada medida se notifica con su motivo. Los pesos son una propuesta inicial, por ajustar con partidas reales.

## Justicia

- La fiscalía acusa a una persona y cita evidencias **ya compartidas**.
- En el prototipo decide un jurado de tres personajes ajenos al equipo. Desde la fase 2 lo preside un juez jugador. El acusado puede declarar.
- El veredicto no comprueba la verdad. Una condena errónea se mantiene hasta que alguien aporte evidencia nueva y logre la reapertura.
- La verdad se desclasifica si el autor confiesa o 90 días después del cierre definitivo. El plazo es ajustable.
- La condena ficticia dura como máximo siete días reales y siempre deja algo que hacer: apelar, conversar, colaborar. Nunca bloquea la cuenta.

## Tiempo

Una hora real equivale a seis virtuales. Las 72 horas de la evaluación son **siempre reales**.

## Abandono y abuso

- Sustitución tras 72 h sin actividad. El sustituto hereda lo compartido, no las notas privadas.
- Un antagonista inactivo no invalida el caso: los rastros ya existen.
- Dos cuentas de la misma persona en un caso anulan su voto y pasan a moderación.
- Hablar del caso fuera del juego no se puede impedir. Se mitiga con rastros que exigen análisis dentro de él.
