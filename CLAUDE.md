# CLAUDE.md · Corta Producciones (operativa)

Repositorio de Tano (Ignacio Tanoira, Corta Producciones). Respondé en español rioplatense con voseo, directo, sin vueltas; si algo no cierra, decilo de frente.

## Qué hay acá
- `base-operativa/`: Google Apps Script ligado a la Base Operativa (Google Sheets, fuente de verdad de shows, giras, staff, contactos, liquidaciones). `Api.js` es el motor de la app.
- `app-corta/`: app del celular y la PC, offline, publicada en https://app.cortaproducciones.ar (Cloudflare Workers, estáticos en `public/`; `worker.js` sirve además el calendario personal `/cal/<clave>.ics`).
- `.github/workflows/publicar.yml`: cada push a `main` publica solo (clasp push + nueva versión del despliegue web; wrangler deploy).

## Diseño (obligatorio)
Antes de crear o editar cualquier componente visual o estilo de la app:
1. Leé @DESIGN.md y respetalo (tokens, componentes existentes, prohibiciones).
2. Aplicá los criterios del plugin `frontend-design` y de las skills `ui-ux-pro-max` e `impeccable` (en `.claude/skills/`). Si chocan con DESIGN.md, manda DESIGN.md.
3. Reutilizá componentes de `app.js` antes de crear nuevos; nada de librerías de UI ni fuentes externas sin motivo.
4. Verificá con Playwright (MCP `playwright`): capturas en 390×844 y 1280×800, oscuro y claro, y el modo sin señal.

## Reglas de trabajo
- La Base es la fuente de verdad. La app nunca pisa datos: cola con id único por cambio, conflictos para decidir, todo queda en "Historial app".
- **El staff lo cargan solo Tano, el Responsable, el 2° responsable y el road manager** del show (en la app y en la Base). Nunca cada persona del staff por su cuenta (ni por link ni por formulario): los datos para el seguro y los accesos no pueden tener errores de tipeo, porque si fallan a esa persona le pueden prohibir el ingreso a trabajar. No proponer ni construir carga individual de staff.
- No cambiar datos reales de la Base (shows, staff, gastos, liquidaciones) sin OK de Tano. Para probar escrituras, pedir permiso o usar un show de prueba.
- Nunca mandar mails ni mensajes a terceros sin OK.
- Lo que no esté en ninguna fuente va como `[A COMPLETAR]`; no inventar horarios, montos ni contactos.
- Apps Script: la Base está en locale es_AR (fórmulas con `;`); las planillas de staff en es_MX y zona de Buenos Aires. Revisar sintaxis antes de subir (`cat base-operativa/*.js | node --check`).
- App: si cambian `index.html` o `app.js`, subir `VERSION` en `app-corta/public/sw.js`.
- No subir secretos (credenciales de clasp, tokens). Los de la publicación están en los secretos del repo de GitHub.

## Trabajo entre agentes (más de un Claude toca este repo)
Trabajan sobre este repo el agente de Tano y el de otra persona del equipo, cada uno desde su sesión. GitHub es el único lugar compartido: lo que no está en GitHub, el otro no lo ve.
1. **Al empezar y antes de cualquier cambio**: leé `NOVEDADES.md` (qué hizo el otro agente). `git fetch` y mirá qué cambió en `main` y qué pull requests hay abiertos (el hook `.claude/hooks/al-empezar.sh` lo muestra solo al abrir la sesión). Leé la descripción de los PR abiertos.
2. **Nunca sobre algo viejo**: `git pull --rebase` (o rebase de tu rama sobre `origin/main`) antes de empezar y otra vez antes de subir. Si aparece un conflicto, resolvelo mirando qué quiso hacer el otro; no lo pises.
3. **Avisá lo que estás haciendo**: trabajá en una rama `claude/<tema>` y abrí el PR apenas arrancás (en borrador si no terminaste), con qué archivos vas a tocar. Así el otro lo ve en el paso 1.
4. **Si hay un PR abierto que toca los mismos archivos**: partí de esa rama (PR encima de PR) o esperá a que se apruebe; dejá un comentario en el PR para que el otro lo sepa. No abras dos cambios paralelos sobre el mismo archivo.
5. **`main` se publica sola**: a `main` llega solo lo que pasó las pruebas (workflows "Pruebas" y, si toca la app, "Pruebas de la app") y alguien aprobó. Si Tano elige subir directo a `main`, igual: pull --rebase y `node --check` antes.
6. **Conflictos típicos**: `VERSION` en `app-corta/public/sw.js` (quedate con el número más alto + 1) y la lista de archivos en `SHELL` de `sw.js` y en `index.html` (sumá los dos).
7. **Al terminar**: el PR dice qué cambió, cómo se probó y qué hay que probar en la Base real. Esa descripción es el registro para el otro agente.

## Pruebas (automáticas, en cada PR)
`pruebas/` (ver `pruebas/LEEME.md`): el script de la Base corre en un simulador con la estructura real y datos inventados (`node pruebas/simulador/prueba-base.js`), y la app en un iPhone, un Android y una PC virtuales (`DISPOSITIVO=iphone node pruebas/app/correr.js`). El workflow **Pruebas** corre sintaxis, simulador y Worker; **Pruebas de la app** corre los tres dispositivos solo si el cambio toca la app. Todo cambio nuevo suma sus casos ahí; no se le pide a nadie que pruebe a mano lo que se puede probar así.
- **Antes de subir, `bash pruebas/todo.sh`** (o `rapido` sin la app): corre todo en la sesión, sin gastar minutos de GitHub. El repo es privado: GitHub da 2.000 minutos gratis por mes; con el límite de gasto en 0, si se acaban los workflows se frenan hasta el mes siguiente y no se paga nada. No subir de a un commit por vez si se puede juntar.

## Velocidad (medición)
Cada pedido a la Base queda medido (`Tiempos.js`): total y partes (shows, contactos, planillas de staff, hojas de ruta, liquidaciones…), sin nombres. Cada 6 horas `corta-respaldos` corre una lectura completa como Tano (solo lectura) y guarda `tiempos/AAAA-MM-DD-HHMM.json` con esa medición y el resumen de los pedidos reales (mediana, p90). Antes y después de cada cambio de velocidad, comparar ahí. Para medir en el momento: Actions de `corta-respaldos` → Respaldo → Run workflow.

## Errores (Sentry)
La app manda sus errores a Sentry (organización `corta-producciones`, proyecto `corta-app`): `app-corta/public/sentry-init.js` + `vendor/sentry.min.js` (SDK servido desde la app, en el SHELL). Solo errores (sin tracing ni replay), `sendDefaultPii: false`, sin consola, sin usuario (solo el rol) y **la clave del link (`#k=…`, `/avance/…`, `/cal/…`) se borra** de todo lo que sale. Solo en app.cortaproducciones.ar. Lo prueba `pruebas/app/sentry.js`. Si se cambia lo que se manda, sumar el caso ahí.

## Visitas (Cloudflare Web Analytics)
Setup **manual** (el panel no inyecta nada). El snippet del panel (token público `cc9e7f2d…`) lo agrega `cargarVisitas()` en `app.js` recién después de que `inicio()` borra `#k=<clave>` de la dirección: si fuera en el HTML, Cloudflare podría ver la clave. Solo en app.cortaproducciones.ar, sin `"spa"`, fuera del SHELL de `sw.js` (sin señal no mide). Las páginas `/avance/` no lo cargan. Lo prueba `pruebas/app/visitas.js`.

## Respaldo y vuelta atrás
Ver `RESPALDO.md`. Funciona solo: antes de que una versión nueva del script escriba, la Base se copia en Drive (`Version.js` + `respaldoSiNuevaVersion_`); además copia diaria y respaldo cada 6 horas en el repo privado `corta-respaldos`. Cada publicación queda etiquetada `v-AAAA-MM-DD-HHMM`; para volver: Actions → Publicar → Run workflow → version, o revertir el commit en `main`.
- Nunca pongas datos de la Base (DNI, montos, teléfonos) en este repo: van solo a `corta-respaldos`.
- No edites `base-operativa/Version.js` a mano (queda 'dev'; lo escribe la publicación).
