# 8. Estimación de costos

Órdenes de magnitud en USD, sin impuestos. Fecha: 26 de diciembre de 2026. Distingo precio consultado de supuesto.

## IA

Precios de la referencia de la API de Claude (copia del 10 de diciembre de 2026), por millón de tokens de entrada y salida: Haiku 5.5, 0,10 y 0,50. Sonnet 5.6, 2 y 10.

**Supuestos por jugador activo y día:** 40 mensajes moderados (600 tokens de entrada, 130 de salida) y 15 turnos con personajes secundarios (3.000 y 550). Para todo el mundo, 50 noticias diarias (6.000 y 3.000).

| Jugadores activos al día | Moderación y diálogo | Noticias | Total al mes | Si todo el diálogo usara Sonnet |
|---|---|---|---|---|
| 100 | 41 | 63 | **104** | 817 + noticias |
| 1.000 | 409 | 63 | **472** | 8.175 + noticias |
| 10.000 | 4.088 | 63 | **4.151** | 81.750 + noticias |

El modelo elegido cambia el costo unas veinte veces. Por eso los topes son parte del diseño.

El prototipo funciona **sin IA**: costo cero.

## Infraestructura

| Etapa | Supuesto | Al mes |
|---|---|---|
| Prototipo | Equipo propio o un servidor pequeño | 0 a 30 |
| Beta, 100 activos | Un servidor, base gestionada (Supabase Pro desde 25), correo, dominio | 60 a 150 |
| 1.000 activos | Dos servidores, base mayor, Redis, monitorización | 250 a 600 |
| 10.000 activos | Varios servidores, réplica, más tráfico | 1.500 a 4.000 |

**Sin confirmar en la fuente oficial:** los precios de Supabase y de Veo proceden de resúmenes de terceros, porque las páginas oficiales no eran accesibles al redactar esto. Los rangos de servidores son supuestos, no cotizaciones; Hetzner subió sus precios dos veces en 2026. Hay que confirmarlos antes de contratar.

## Vídeo

| Vía | Costo de un minuto |
|---|---|
| Repetición 2D desde el registro, montada con FFmpeg | Solo cómputo |
| Vídeo generativo (Veo 3.1 Lite, Fast, Standard a 720p) | 3, 6 y 24 por toma aceptada |

Con tres intentos por toma, el vídeo generativo se triplica. El cine de la fase 5 empieza por la repetición 2D; el generativo se cobra como servicio aparte.

## Equipo humano

Es el mayor costo y depende de las tarifas, así que se estima en persona-meses.

| Fase | Persona-meses | Perfiles |
|---|---|---|
| Prototipo | 2 a 4 | 1 o 2 desarrolladores, diseño de juego parcial |
| 2 | 6 a 10 | + arte 2D, pruebas |
| 3 | 8 a 14 | + moderación |
| 4 | 5 a 8 | + soporte, asesoría legal |
| 5 | 6 a 10 | + audiovisual |

Las fases 6 y 7 no se estiman hasta conocer la retención real.

## Ingresos necesarios

Con una comisión de pago del 2,9 % + 0,30, una suscripción de 4,99 deja 4,55. Cubrir 1.000 activos (unos 1.070 al mes en el extremo alto) exige unas **235 suscripciones**, sin contar sueldos. Es una cuenta de equilibrio, no una previsión.

## Topes desde el primer día

- Global diario y mensual, por agente y por jugador, con reserva atómica comprobada en la base.
- Aviso al 80 %, corte al 100 % y paso a la alternativa sin IA.
- Límite de gasto también en la cuenta del proveedor.
