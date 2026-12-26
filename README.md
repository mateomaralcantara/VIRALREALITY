# ViralReality OS

> El mundo no sigue un guion. Tú escribes la historia viviendo dentro de él.

Universo multijugador persistente donde las historias surgen de lo que hacen sus participantes. La primera modalidad es la investigación criminal, completamente ficticia.

**Estado: ya se puede jugar desde el navegador.** El modo práctica completa con personajes automáticos los papeles que falten. Todavía no se ha probado con un grupo de personas.

## Jugar

Requiere [Node](https://nodejs.org) 22.18 o posterior. No hace falta Docker ni instalar una base de datos.

```bash
npm ci
```

```bash
npm run jugar
```

Abre `http://localhost:3000`, crea un personaje y espera: en uno o dos minutos ocurrirá algo. Para jugar con varias personas en el mismo equipo, usa ventanas privadas o navegadores distintos. La partida se guarda en `.datos/`; para empezar otra:

```bash
npm run jugar -- --de-cero
```

**Con otras personas de tu red** hay que fijar un código de invitación. En macOS y Linux:

```bash
HOST=0.0.0.0 VR_INVITACION=un-codigo-largo npm run jugar
```

En PowerShell, define antes `$env:HOST='0.0.0.0'; $env:VR_INVITACION='un-codigo-largo'` y ejecuta `npm run jugar`. Úsalo solo en una red de confianza: sin HTTPS, el tráfico no va cifrado.

El modo real (`VR_MODO=real`, sin automáticos ni tiempo acelerado) exige HTTPS por delante y tres conexiones de base de datos con roles distintos: `VR_URL_JUEGO`, `VR_URL_VERDAD` y `VR_URL_CUENTA`. No se ha desplegado todavía.

## Comprobarlo todo

Las pruebas necesitan un PostgreSQL 16 propio. Con Docker: `docker compose up -d --wait`.

```bash
PGHOST=localhost PGUSER=postgres npm run validar
```

Diez navegadores que juegan un caso entero (necesita Chrome):

```bash
npm run construir && PGHOST=localhost PGUSER=postgres npm run prueba:navegador
```

Ejecuta los tipos, las comprobaciones del esquema y las pruebas. La parte del esquema es un script de Bash y necesita `psql`; en Windows, úsala desde WSL.

## Qué hay y qué falta

| Paso del prototipo | Estado |
|---|---|
| 1. Bus de comandos y registro de eventos | Hecho |
| 2. Generador de rastros, 10.000 casos verificados | Hecho |
| 3. Partida completa por pruebas automáticas | Hecho |
| 4. Tiempo real, sesiones y reconexión | Hecho |
| 5. Interfaz y ciudad 2D | Hecho |
| 6. Partida con diez navegadores | Hecho |
| 7. Partidas con personas | Pendiente |

Los personajes son las cuarenta apariencias realistas de [docs/13-ELENCO.md](docs/13-ELENCO.md) y los lugares se renderizan como explica [docs/14-ESCENARIOS.md](docs/14-ESCENARIOS.md).

**Límites conocidos:**

- Salir de la sesión, borrar las cookies o cambiar de navegador hace perder el personaje: aún no hay cuentas con correo.
- La mayoría de edad es una declaración, no una verificación.
- Los personajes automáticos conversan con frases preparadas y sus propios recuerdos, sin IA. Los labios no se mueven: hace falta un motor de vídeo ([docs/15-CINE.md](docs/15-CINE.md)).
- Los mensajes retenidos por contener datos de contacto no tienen todavía panel de revisión.
- `cine.autorizar` está definido, pero no implementado.

```
cliente/   interfaz: ciudad en Phaser y paneles en React
motores/   lógica pura: rastros, azar repetible, contradicciones, evaluación
servidor/  red, bus de comandos, módulo de verdad, automáticos y trabajos periódicos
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
