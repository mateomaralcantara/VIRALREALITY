# Personajes vivos y cine

## Lo que funciona hoy, sin coste y sin enviar nada fuera

| Motor | Archivo | Qué hace |
|---|---|---|
| Movimiento | `cliente/movimiento.ts` | Convierte cada foto en 12 fotogramas de andar y 8 de gesticular |
| Labios y parpadeo | `cliente/movimiento.ts`, `cliente/rostros.ts` | Abre la boca según la letra que toca y cierra los párpados cada pocos segundos |
| Diálogo y memoria | `motores/dialogo.ts` | Responde con lo que el personaje vivió: a quién vio llegar, dónde y cuándo |
| Voz | `cliente/voz.ts` | Voces en español instaladas en el equipo. Descarta las que mandarían el texto a internet |
| Cámara | `cliente/ciudad.ts` | Modo cine: corte a quien habla con tres tamaños de plano, acercamiento lento y subtítulos |
| Grabación | `cliente/grabacion.ts` | Guarda la escena en MP4 o WebM de 1280 × 720, hasta cinco minutos. No sube nada |

Reglas del diálogo: un personaje no menciona nada que no haya visto. Quien es responsable de un caso contesta igual que cualquiera, así que la charla no delata a nadie. Solo conversan si hay una persona presente.

Límites: solo andan de frente, las expresiones son boca, párpados y cabeza, y el diálogo son frases preparadas. El navegador no permite grabar las voces del equipo, así que el vídeo lleva subtítulos y no sonido.

Las caras se midieron una vez con el modelo local de `@vladmandic/human`, que no forma parte del juego. Si cambia una foto hay que volver a medirla en `cliente/rostros.ts`.

## Motores de pago, sin conectar

Precios del catálogo de Vercel AI Gateway consultados el 26 de diciembre de 2026, en dólares. No se ha hecho ninguna llamada.

| Motor | Para qué | Modelo de partida | Precio |
|---|---|---|---|
| Clips del personaje | Andar de lado, sentarse y expresiones completas | Wan 2.6 imagen a vídeo Flash, 720p | 0,05 por segundo |
| Escena de cine con sonido | Diálogo rodado a partir de lo ocurrido | Veo 3.1 Fast, 720p | 0,15 por segundo |
| Voz | Actuación con emoción | Eleven v4 | 0,08 por 1.000 caracteres |
| Diálogo | Conversación libre | Claude Haiku 5.5 | 0,10 entrada y 0,50 salida por millón de tokens |

Cálculo, sin contar repeticiones de tomas fallidas:

- Un personaje con tres clips de 5 segundos: 0,75. El reparto de 12: 9. El elenco de 40: 30.
- Un minuto de escena con sonido: 9.

Los clips del personaje se generan una vez y se reutilizan. Las escenas se generan solo cuando alguien las pide.

## Antes de activar cualquiera

1. Autorización expresa del gasto y tope en `juego.ia_presupuesto`, además del tope en la cuenta del proveedor.
2. Reserva del importe antes de llamar. Si no queda, se usa el motor gratuito.
3. Solo se envían personajes ficticios del elenco. Ni textos ni datos de quienes juegan sin su permiso.
4. El motor recibe hechos ya registrados y no puede cambiarlos.
