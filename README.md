# ViralReality OS

> El mundo no sigue un guion. Tú escribes la historia viviendo dentro de él.

Universo multijugador persistente donde las historias surgen de lo que hacen sus participantes. La primera modalidad es la investigación criminal, completamente ficticia.

**Estado: diseño terminado, prototipo sin empezar.** Todavía no hay nada que jugar. Lo único ejecutable es el modelo de datos con sus comprobaciones.

## Documentos previos a la programación

| # | Documento |
|---|---|
| 0 | [Auditoría de los sistemas TSER](docs/00-AUDITORIA-TSER.md) |
| 1 | [Arquitectura](docs/01-ARQUITECTURA.md) |
| 2 | [Mecánicas del juego](docs/02-MECANICAS.md) |
| 3 | [Modelo de datos](docs/03-MODELO-DE-DATOS.md) |
| 4 | [Contratos entre motores](docs/04-CONTRATOS.md) |
| 5 | [Permisos y visibilidad](docs/05-PERMISOS.md) |
| 6 | [Estrategia multiagente](docs/06-MULTIAGENTE.md) |
| 7 | [Infraestructura](docs/07-INFRAESTRUCTURA.md) |
| 8 | [Costos](docs/08-COSTOS.md) |
| 9 | [Seguridad y moderación](docs/09-SEGURIDAD-Y-MODERACION.md) |
| 10 | [Hoja de ruta](docs/10-HOJA-DE-RUTA.md) |
| 11 | [Criterios de aceptación](docs/11-ACEPTACION.md) |
| 12 | [Primer prototipo](docs/12-PROTOTIPO.md) |

## Comprobar el modelo de datos

Con PostgreSQL 16 y un usuario que pueda crear bases y roles:

```bash
PGHOST=localhost PGUSER=postgres ./spec/probar-esquema.sh
```
