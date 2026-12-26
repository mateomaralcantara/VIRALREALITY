# 12. Primer prototipo funcional

## Qué debe demostrar

Un grupo real provoca un incidente ficticio, forma un equipo, investiga y llega a un veredicto que nadie había decidido.

## La partida

| Elemento | Valor |
|---|---|
| Jugadores | 8 a 12: 1 antagonista, 4 de equipo, 3 de jurado, el resto ciudadanos |
| Sospechosos | Al menos 8, completados con secundarios de rutina fija |
| Ciudad | 6 lugares: plaza, museo, café, comisaría, laboratorio, juzgado |
| Profesiones | Ciudadano, comandante, detective, criminalista, fiscal, periodista |
| Incidentes | 2 categorías: sustracción y sabotaje |
| Modos | **Real:** días, con evaluación a las 72 h. **Sesión:** 90 minutos, con el reloj acelerado para pruebas |

Con cuatro plazas quedan cubiertas tres disciplinas: presencia, materia y registro. El comandante no analiza: asigna, cierra hipótesis y autoriza la acusación.

## Una partida posible

1. Doce personas entran con invitación y crean su personaje. A una se le ofrece en privado el papel de antagonista y puede rechazarlo sin que nadie lo sepa.
2. Durante el prólogo, todos se mueven y conversan. Elige sustracción en el museo, enfoque paciente y una coartada.
3. El servidor genera los rastros y los sella. Pasado un tiempo aleatorio aparece el expediente VR-0001.
4. Se cubren las cuatro plazas y empieza la investigación.
5. La criminalista halla un objeto; el detective, una presencia; ninguna basta por sí sola. La coartada contradice a un testigo.
6. La fiscalía acusa citando tres evidencias. El jurado vota.
7. Tras el veredicto, el autor puede confesar y se comprueba la semilla. O callar.

## Pantallas

Entrada y ficha · ciudad 2D con chat · tablón de expedientes y plazas · mesa de investigación (evidencias, hipótesis, contradicciones) · juicio · panel mínimo de administración.

El panel de administración queda pendiente. En **modo práctica**, personajes automáticos cubren los papeles que falten y 72 horas de juego pasan en 72 minutos. Usan las mismas órdenes que las personas y solo leen lo que esas órdenes les muestran.

## Orden de construcción

| Paso | Resultado comprobable |
|---|---|
| 1 | Bus de comandos y eventos sobre `schema.sql`, con pruebas en PostgreSQL real |
| 2 | Generador de rastros puro y 10.000 combinaciones verificadas |
| 3 | Partida completa **por pruebas automáticas**, sin interfaz |
| 4 | Tiempo real, sesiones y reconexión |
| 5 | Interfaz React y ciudad Phaser |
| 6 | Diez navegadores simulados juegan un caso entero |
| 7 | Cinco partidas con personas |

La interfaz llega en el paso 5 a propósito: así no puede existir una pantalla sin función detrás.

## Fuera del prototipo

IA, pagos, voz, 3D, vídeo, vivienda, economía, avatares con foto y conectores externos.

## Qué se medirá

- Casos en que el equipo acierta: se busca entre el 35 % y el 75 %.
- Acierto a ciegas antes de investigar: por debajo del 30 %.
- Lecturas compartidas por miembro, para saber si dependen unos de otros.
- Respuesta a «¿jugarías otro caso?»: al menos 7 de cada 10.

**Primera medición, con jugadores automáticos.** Un equipo que comparte todo y pesa bien las pruebas señala al autor en el 84 % de 5.000 casos con diez apariencias del elenco, frente al 10 % a ciegas. Es un techo: supera el rango buscado, así que probablemente haya que hacer los rastros más ambiguos. Se decidirá con las partidas de personas, que razonan y colaboran peor que un cálculo.

Son hipótesis de equilibrio. Si fallan se cambian las reglas, no los resultados.
