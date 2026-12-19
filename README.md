# Corta Producciones · operativa

- `base-operativa/`: Google Apps Script de la Base Operativa (Sheets). Incluye la API de la app (`Api.js`).
- `app-corta/`: app del celular y la PC (PWA offline) publicada en https://app.cortaproducciones.ar (Cloudflare Workers, archivos estáticos en `public/`).

## Publicación automática
Cada push a `main` publica solo lo que cambió (`.github/workflows/publicar.yml`):
- `base-operativa/**` → `clasp push` + nueva versión del despliegue web de la API (mismo URL).
- `app-corta/**` → `wrangler deploy` (app.cortaproducciones.ar).

Secretos del repositorio: `CLASPRC_JSON` (credencial de clasp de ignacio@cortaproducciones.ar), `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

## Respaldo
Copia de la Base antes de cada publicación y una por día en Drive, respaldo cada 6 horas en el repo privado `corta-respaldos` y etiqueta por publicación para volver atrás: ver `RESPALDO.md`.

## Reglas
- La Base es la fuente de verdad. La app nunca pisa: cola con id único por cambio, conflictos para decidir, todo en "Historial app".
- Posteos programados: pestaña "Posteos" de la Base (`base-operativa/Posteos.js`), imágenes en la carpeta "Posteos (app)" de Drive, aviso en el mail diario al responsable.
- Desde la app se crean y eliminan fechas y giras (`base-operativa/Altas.js`). Eliminar no borra: la fila pasa a la pestaña "Eliminados" con sus datos y links, y los archivos quedan en Drive.
- Antes de cambios grandes en la Base: probar con datos reales y revisar las planillas.
