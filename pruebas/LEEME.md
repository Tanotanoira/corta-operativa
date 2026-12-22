# Pruebas automáticas

Nadie tiene que probar a mano cada cambio. GitHub corre esto en cada pull request (workflow **Pruebas**; la app, en **Pruebas de la app**, solo si el cambio la toca):

| Qué | Dónde | Cómo |
|---|---|---|
| Script de la Base (`base-operativa/`) | `simulador/` | Un simulador de Google Sheets, Drive, calendario y mail, con la **estructura real** de la Base (`estructura-base.json`: solo encabezados) y **datos inventados**. Corre el código real: altas, bajas, pasar a gira, posteos, permisos, respaldo. No toca la Base real ni manda mails. |
| App (`app-corta/`) | `app/` | La demo con datos inventados en un **iPhone virtual (Safari/WebKit)**, un **Android virtual (Chrome)** y una **PC**, con y sin señal. Deja capturas. |

## Correrlas en una compu (o en la sesión del agente)
Todo junto: `bash pruebas/todo.sh` (o `bash pruebas/todo.sh rapido` sin la app). Si Playwright no puede bajar sus navegadores, usa un Chrome instalado y saltea el iPhone.

```
cd pruebas && npm install && npx playwright install chromium webkit
node simulador/prueba-base.js
DISPOSITIVO=iphone node app/correr.js      # o android, pc
```

## Al sumar algo
- Lógica de la Base → agregá casos en `simulador/prueba-base.js` (la Base de prueba se arma en `simulador/base-prueba.js`).
- Pantallas → un archivo nuevo en `app/` (copiá uno existente) y su nombre en `app/correr.js`.
- Si cambia la estructura de la Base (columnas o pestañas), actualizá `estructura-base.json` desde un respaldo: **solo los encabezados**, nunca datos.
- `simulador/gas.js` anota lo que el código usa y no está simulado (formatos, protecciones): eso no se está probando.

Qué no cubre: la app real con el Google real (permisos de Google, cuotas, Drive verdadero). Para eso, después de publicar, una pasada con un show de prueba.
