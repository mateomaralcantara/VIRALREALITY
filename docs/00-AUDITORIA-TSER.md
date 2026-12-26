# Auditoría del ecosistema TSER

Lectura estática del código, 26 de diciembre de 2026. **No se ejecutó ningún sistema ni se modificó ningún repositorio.** Un conector no se programa hasta probar su contrato contra el sistema real.

## Resumen

| Sistema | Supuesto del prompt | Lo que hay en el código | Decisión |
|---|---|---|---|
| ViralCine `bcc2c38` | Producción cinematográfica | Confirmado. Tiene un modelo de película, derechos por actor y voz, control de gasto y exportación OTIO | Primer conector, en la fase 5 |
| CAPTIA `75ecaff` | Captura y procesamiento audiovisual | **Parcial.** Su API NestJS es un panel de organizaciones y dispositivos. La captura vive en herramientas Python locales (`tools/captia-local-v2`: grabador, clips, publicación) | Sin conector por ahora. No hay una API de captura en la nube que llamar |
| MonSEO `653073c` | Promoción y distribución | Controladores de Facebook en estado inicial. Hay otra versión de MonSEO dentro de CAPTIA | No conectar este repositorio. Evaluar la versión de CAPTIA |
| CiDios `fc7c23b` | Coordinación multiagente reutilizable | Confirmado como diseño: registro de agentes con permisos, presupuesto con reserva atómica, ejecución reanudable. Está en Python | Reutilizar las ideas, no el código: el servidor es TypeScript |
| VACoder `5a6baf8` y VACORE `6f49d78` | Asistencia al desarrollo | VACoder es un IDE en la nube con cola de trabajos. VACORE es local y genera programas pequeños | Herramientas del equipo. No forman parte del producto |
| Actualizard `a41b084` | Sección de ficción separada | **No existe.** `Article` no tiene ningún campo de ficción; `POST /api/articles` guarda en memoria (`store.articles`) y fija el autor «Redacción Actualizard» | Bloqueado hasta que Actualizard añada esa separación |

Ninguno de los repositorios auditados tiene un archivo de licencia en la raíz. Si todo es del mismo titular no impide la reutilización interna, pero conviene dejarlo por escrito.

## ViralCine: qué se puede conectar

- `POST /api/v7/films` acepta `title`, `story` (20 a 20.000 caracteres), `durationMinutes` (1 a 180), `genre`, `aspectRatio`, `language`, `budgetUsd` y `quality`. Con el mismo `requestId` no crea duplicados.
- Crear el borrador no gasta: responde `externalApis: false` y `apiCostUsd: 0`. Con `budgetUsd: 0`, la producción pagada queda bloqueada.
- `RightsGrant` admite `status: 'consented'` y `consentReference`. Ahí encaja nuestro identificador de consentimiento.
- La sesión local solo admite `localhost` en modo desarrollo. **Un servidor remoto no puede usar esa vía.** El primer conector exportará un archivo que una persona importa.

## Actualizard: lo mínimo antes de publicar ficción

1. Un campo obligatorio `esFiccion` en la base de datos y en la API.
2. Ruta, portada, RSS y mapa del sitio propios, con aviso visible en la página y en la imagen para redes.
3. Exclusión de las noticias reales: portada, agrupación de historias y Google News.
4. Autoría distinta de «Redacción Actualizard».

Hasta entonces, el periódico del universo se publica solo dentro de ViralReality.
