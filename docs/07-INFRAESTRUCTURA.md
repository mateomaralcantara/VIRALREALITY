# 7. Infraestructura

## Prototipo

```
Equipo de desarrollo o un servidor pequeño
└─ docker compose
   ├─ servidor   Node 22: HTTP, WebSocket y trabajador en un proceso
   ├─ cliente    archivos estáticos
   └─ postgres   PostgreSQL 16, volumen y copia diaria
```

## Beta y producto

```
Jugadores ─ HTTPS/WSS ─► CDN + proxy con límite de peticiones
                             ├─► cliente estático
                             └─► servidor(es) de salas ──► Redis (desde 2 procesos)
                                      │ vr_juego / vr_verdad
                                      ▼
                             PostgreSQL gestionado ◄── trabajador
                                      │                 ├─► proveedores de IA (con tope)
                                      ▼                 └─► FFmpeg (fase 5)
                             copias cifradas en otra región
```

| Decisión | Motivo |
|---|---|
| Las salas no van en funciones sin servidor | Necesitan conexiones largas y memoria |
| `vr_juego` y `vr_verdad` usan credenciales distintas | Un fallo en el código de juego no abre la verdad |
| El trabajador se separa del servidor en la beta | Un montaje de vídeo no debe retrasar a los jugadores |
| Cliente y servidor se versionan juntos | Un cliente viejo recibe aviso de recarga |

## Objetivos iniciales, por medir

| Métrica | Objetivo |
|---|---|
| Comando confirmado, p95 | menos de 250 ms |
| Recuperación tras reinicio | menos de 60 s, sin perder eventos |
| Jugadores simultáneos por proceso | 300, por comprobar con carga simulada |
| Pérdida máxima de datos en desastre | 5 minutos en la beta |

## Operación

- Tres entornos: local, pruebas y producción. Los secretos viven en el gestor del proveedor.
- Integración continua: tipos, pruebas, `spec/probar-esquema.sh` y análisis de dependencias.
- Alertas: cadena de hash rota, evaluación con más de una hora de retraso, gasto de IA al 80 %, errores por encima del 1 %.
- Se ensaya una restauración completa cada mes. Una copia sin ensayar no cuenta.
