# 5. Permisos y visibilidad

## Cuatro preguntas, en orden

1. ¿Hay una sesión válida?
2. ¿La profesión permite esta acción?
3. ¿El contexto la permite? Mismo lugar, miembro del equipo, estado del caso.
4. ¿Quién percibe el resultado? Se fija una audiencia al escribir el evento, no al leerlo.

Todo lo que no está permitido se deniega.

## Quién ve qué

| Información | Ciudadano | Miembro del equipo | Especialista | Fiscal | Jurado | Autor | Administrador |
|---|---|---|---|---|---|---|---|
| Existencia del caso | sí | sí | sí | sí | sí | sí | sí |
| Evidencia sin compartir | no | no | la suya | no | no | no | con motivo |
| Evidencia compartida | no | sí | sí | sí | la citada en el juicio | solo si es del equipo | sí |
| Hipótesis | no | sí | sí | sí | no | solo si es del equipo | sí |
| Rol secreto | no | no | no | no | no | el suyo | no |
| Verdad del caso | no | no | no | no | no | la suya | solo con acceso de emergencia |

El **acceso de emergencia** exige dos administradores y un motivo, caduca en una hora y queda registrado. Quien lo usa no puede jugar en ese caso.

## Fugas indirectas

Ocultar el campo no basta. Cada fuga tiene su prueba:

| Fuga | Defensa |
|---|---|
| Rechazo distinto según el rol | Códigos genéricos y mismo camino de ejecución |
| Compra visible del rol de antagonista | El derecho a jugar roles secretos viene en todos los planes; el recibo no lo nombra |
| Conexión coincidente con el incidente | Descubrimiento con retraso aleatorio |
| Tamaño o ritmo de los mensajes | El plan secreto viaja como un comando corriente, relleno a tamaño fijo |
| Marcadores y logros | Los del antagonista se conceden al desclasificar el caso |
| Panel de administración | «Actividad sospechosa» habla de cuentas, nunca de roles |
| Noticias o textos de IA | Los agentes solo reciben eventos públicos |
| Identificadores ordenados | Se usan UUID aleatorios |

## Agentes que actúan por un jugador desconectado

Lista cerrada: descansar, trabajar, desplazarse por su rutina y responder con frases predefinidas. No pueden acusar, votar, declarar en un caso, gastar, compartir evidencias ni cambiar relaciones. Requiere consentimiento y se apaga en un clic.
