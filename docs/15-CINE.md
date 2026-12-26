# Personajes vivos y cine

## Lo que funciona hoy, sin coste y sin enviar nada fuera

| Motor | Archivo | Qué hace |
|---|---|---|
| Movimiento | `cliente/movimiento.ts` | Convierte cada foto en 12 fotogramas de andar y 8 de gesticular |
| Diálogo y memoria | `motores/dialogo.ts` | Responde con lo que el personaje vivió: a quién vio llegar, dónde y cuándo |
| Voz | `cliente/voz.ts` | Voces en español instaladas en el equipo. Descarta las que mandarían el texto a internet |
| Cámara | `cliente/ciudad.ts` | Modo cine: primer plano de quien habla, plano general y subtítulos |

Reglas del diálogo: un personaje no menciona nada que no haya visto. Quien es responsable de un caso contesta igual que cualquiera, así que la charla no delata a nadie. Solo conversan si hay una persona presente.

Límites: los labios no se mueven, solo andan de frente y el diálogo son frases preparadas. Eso lo resuelven los motores de pago.

## Motores de pago, sin conectar

Precios del catálogo de Vercel AI Gateway consultados el 26 de diciembre de 2026, en dólares. No se ha hecho ninguna llamada.

| Motor | Para qué | Modelo de partida | Precio |
|---|---|---|---|
| Clips del personaje | Andar, sentarse y hablar con labios | Wan 2.6 imagen a vídeo Flash, 720p | 0,05 por segundo |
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
