# Respaldo y vuelta atrás

Todo lo que se carga (en la app o a mano en Sheets) vive en la **Base Operativa** de Google Sheets. Para que nada se pierda ni dependa de Claude, de la app o de una sola cuenta, hay seis capas. **Funcionan solas: no hay nada que activar.**

| Capa | Qué guarda | Cuándo | Dónde | Quién lo ve |
|---|---|---|---|---|
| Historial de versiones de Google | Cada cambio de cada celda | Siempre | Sheets → Archivo → Historial de versiones | Quien tenga acceso a la Base |
| Copia antes de cada publicación | La Base entera, **tal como estaba antes** de que el código nuevo escriba algo | La primera vez que corre cada versión publicada | Carpeta **"Respaldos de la Base"** (junto a la Base). Nombre: `… · antes de <versión>` | Solo Tano |
| Copia diaria | La Base entera (fórmulas, formatos, pestañas ocultas). Se guardan 90 copias | Una vez por día (la dispara Cloudflare; no depende de GitHub) | La misma carpeta. Nombre: `… · diario` | Solo Tano |
| Liquidaciones, staff y hojas de ruta | Cada liquidación (shows y giras, más las plantillas), cada planilla de Staff y seguro, cada hoja de ruta (Doc) y lo que haya en la carpeta de cada integrante del equipo. Solo lo que cambió, como mucho una copia por archivo por día. No se borran solas | Cada 6 horas se fija qué cambió (una vez por día si GitHub no corre) | **"Respaldos de la Base / Liquidaciones y equipo / <fecha>"**. Nombre: `… · respaldo <fecha hora>` | Solo Tano |
| Copia semanal (script aparte de Tano) | Base, Resumen de liquidaciones y planillas "Shows de …" de cada integrante | Domingos 4 hs | Carpeta "Respaldos Corta" | Solo Tano |
| Repo privado en GitHub | Cada pestaña en CSV + links, el staff de cada show y el texto de cada hoja de ruta. Cada respaldo es un commit | Cada 6 horas | **Tanotanoira/corta-respaldos** (privado) | Quien tenga acceso a ese repo |

Además, la app nunca borra: eliminar una fecha o gira la pasa a la pestaña **"Eliminados"** con todos sus datos y links, y borrar un posteo lo deja como **Cancelado**. Cada cambio hecho desde la app queda en **"Historial app"**.

## Volver atrás

**El código (app y script de la Base).** Cada publicación queda etiquetada `v-AAAA-MM-DD-HHMM` (pestaña *Tags* del repo).
- Para volver a una versión anterior: GitHub → corta-operativa → **Actions → Publicar → Run workflow** → en *version* poné la etiqueta → Run. Publica esa versión de la app y del script.
- O pedíselo a un agente: "volvé a la versión v-…". También puede revertir el commit en `main`, que publica solo.

**Los datos.**
- Un dato puntual: Historial de versiones de la Base, o "Historial app" (quién, cuándo y el valor anterior).
- Una fecha o gira eliminada desde la app: pestaña "Eliminados" → "Fila completa" tiene todo y los links a sus archivos (siguen en Drive).
- Todo como estaba antes de una publicación: en "Respaldos de la Base", abrí la copia `antes de <versión>` y copiá lo que haga falta. Para reemplazar la Base entera hay que cambiar `BASE_ID` en el script: pedíselo a un agente con este archivo a mano.
- Sin Google: en corta-respaldos, `hojas/*.csv` se abren con Excel o Sheets; cada archivo tiene su **History**.

## Cómo funciona por dentro

- `base-operativa/Version.js`: GitHub Actions escribe ahí el commit publicado. `Respaldo.js` (`respaldoSiNuevaVersion_`), al primer pedido con una versión nueva, copia la Base antes de seguir.
- `corta-respaldos/.github/workflows/respaldo.yml`: cada 6 horas pide `respaldo` a la API y guarda los archivos. Si la respuesta viene incompleta o con error, **no pisa** el respaldo anterior. Ese pedido también dispara la copia diaria en Drive.
- Si GitHub no corre (22/12/2026: se acabaron los minutos gratis del mes), la copia diaria sale igual: Cloudflare le habla a la Base cada 5 minutos (op `pushCola`) y, si pasaron más de 20 horas de la última copia, `respaldoDiarioAparte_` la programa. Si falla, reintenta a la hora y le avisa a Tano por mail.
- La clave del pedido está en `corta-respaldos/.respaldo/clave` (quien puede leer ese repo ya ve todos los datos). En el código de la Base solo está su huella SHA-256 (`RESP.huella`). Para cambiarla: nueva clave en ese archivo y su huella en `Respaldo.js`.
- El menú Corta de la Base tiene "Respaldo: hacer una copia ahora". En una copia de respaldo, el menú queda apagado para no tocar la Base real.

## Qué no entra (todavía)

- Las liquidaciones, el staff completo (con DNI) y las planillas del equipo se copian en Drive, pero no van al repo `corta-respaldos` (CSV).
- Las **imágenes** de posteos y fotos de tickets quedan en sus carpetas de Drive (en GitHub va el link).

Datos sensibles: corta-respaldos tiene DNI y nacimiento del staff y montos. Tiene que seguir **privado** y con la menor cantidad de gente posible.
