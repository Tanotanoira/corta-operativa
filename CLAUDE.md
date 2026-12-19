# CLAUDE.md · Corta Producciones (operativa)

Repositorio de Tano (Ignacio Tanoira, Corta Producciones). Respondé en español rioplatense con voseo, directo, sin vueltas; si algo no cierra, decilo de frente.

## Qué hay acá
- `base-operativa/`: Google Apps Script ligado a la Base Operativa (Google Sheets, fuente de verdad de shows, giras, staff, contactos, liquidaciones). `Api.js` es el motor de la app.
- `app-corta/`: app del celular y la PC, offline, publicada en https://app.cortaproducciones.ar (Cloudflare Workers, estáticos en `public/`).
- `.github/workflows/publicar.yml`: cada push a `main` publica solo (clasp push + nueva versión del despliegue web; wrangler deploy).

## Diseño (obligatorio)
Antes de crear o editar cualquier componente visual o estilo de la app:
1. Leé @DESIGN.md y respetalo (tokens, componentes existentes, prohibiciones).
2. Aplicá los criterios del plugin `frontend-design` y de las skills `ui-ux-pro-max` e `impeccable` (en `.claude/skills/`). Si chocan con DESIGN.md, manda DESIGN.md.
3. Reutilizá componentes de `app.js` antes de crear nuevos; nada de librerías de UI ni fuentes externas sin motivo.
4. Verificá con Playwright (MCP `playwright`): capturas en 390×844 y 1280×800, oscuro y claro, y el modo sin señal.

## Reglas de trabajo
- La Base es la fuente de verdad. La app nunca pisa datos: cola con id único por cambio, conflictos para decidir, todo queda en "Historial app".
- No cambiar datos reales de la Base (shows, staff, gastos, liquidaciones) sin OK de Tano. Para probar escrituras, pedir permiso o usar un show de prueba.
- Nunca mandar mails ni mensajes a terceros sin OK.
- Lo que no esté en ninguna fuente va como `[A COMPLETAR]`; no inventar horarios, montos ni contactos.
- Apps Script: la Base está en locale es_AR (fórmulas con `;`); las planillas de staff en es_MX y zona de Buenos Aires. Revisar sintaxis antes de subir (`cat base-operativa/*.js | node --check`).
- App: si cambian `index.html` o `app.js`, subir `VERSION` en `app-corta/public/sw.js`.
- No subir secretos (credenciales de clasp, tokens). Los de la publicación están en los secretos del repo de GitHub.
