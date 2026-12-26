# ViralReality OS

> El mundo no sigue un guion. Tú escribes la historia viviendo dentro de él.

Universo multijugador persistente donde las historias surgen de lo que hacen sus participantes. La primera modalidad es la investigación criminal, completamente ficticia.

**Estado: el núcleo del servidor funciona; todavía no hay interfaz.** Una partida completa se juega por pruebas automáticas: incidente, expediente, equipo, evidencias, acusación, jurado y veredicto. Aún no pueden jugar personas.

## Ver una partida

Requiere Node 22.18 o posterior y Docker (o un PostgreSQL 16 propio).

```bash
docker compose up -d --wait
```

```bash
npm ci
```

```bash
PGHOST=localhost PGUSER=postgres npm run partida
```

En PowerShell, define antes las variables con `$env:PGHOST='localhost'; $env:PGUSER='postgres'` y ejecuta `npm run partida`.

Cada ejecución crea una base desechable, narra una historia distinta y la borra. Los jugadores automáticos solo ven lo que vería una persona en su lugar.

## Comprobarlo todo

```bash
PGHOST=localhost PGUSER=postgres npm run validar
```

Ejecuta los tipos, las comprobaciones del esquema y las pruebas. La parte del esquema es un script de Bash y necesita `psql`; en Windows, úsala desde WSL.

## Qué hay y qué falta

| Paso del prototipo | Estado |
|---|---|
| 1. Bus de comandos y registro de eventos | Hecho |
| 2. Generador de rastros, 10.000 casos verificados | Hecho |
| 3. Partida completa por pruebas automáticas | Hecho |
| 4. Salas en tiempo real y sesiones | Pendiente |
| 5. Interfaz y ciudad 2D | Pendiente |
| 6. Partida con diez navegadores | Pendiente |
| 7. Partidas con personas | Pendiente |

**Límites conocidos:** un jurado ausente deja el juicio esperando; un caso «frío» aún no puede retomarse; los personajes secundarios no responden preguntas; `cine.autorizar` está definido, pero no implementado.

```
motores/   lógica pura: rastros, azar repetible, contradicciones, evaluación
servidor/  bus de comandos, módulo de verdad, trabajos periódicos
spec/      esquema SQL y contratos
pruebas/   pruebas y jugadores automáticos
```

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
