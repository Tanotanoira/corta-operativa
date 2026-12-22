# Traspaso para otro agente (se actualiza en cada paso) — 20/12/2026, noche

> El traspaso vive acá (docs/traspaso-agente.md). Es la única copia: la del proyecto de Claude solo apunta acá. Reglas de trabajo también en .claude/skills/corta-app-dev/SKILL.md.

Si este agente se queda sin tokens, otro con los mismos accesos (PC de Tano por Claude Desktop, D:\Corta Scripts, gh autenticado, conectores Google, navegador integrado con sesión de GitLab) sigue desde acá. Leer antes: CLAUDE.md, NOVEDADES.md.

## PRÓXIMO TRABAJO: velocidad de la app
**Herramientas de calidad (21/12, agente del otro integrante):**
- **Sentry hecho** (PR #49): proyecto corta-app, solo errores, sin datos personales y sin la clave del link.
- **Cloudflare Web Analytics hecho** (este PR): setup manual, el script lo agrega la app después de limpiar `#k=`.
- Skill `corta-app-dev` y traspaso unificados en el repo (PR #52): este archivo es la única copia.

**Estado (20/12, 22:45, agente del otro integrante):** Fases 0, 1 y "B" publicadas: la lectura completa como Tano pasó de 8–22 s a **1,7–3,2 s**. **Fase 2:** paso 1 (`google.js`, PR #43), verificación (`/api/diag`, PR #45) y **paso 2 (identidad por link sin secreto compartido: op `quien` + `identidad.js` + `/api/yo`, PR #46) hechos y verificados en producción**: Cloudflare lee Shows, Giras y Contactos en 0,4–0,6 s, y un link inventado da `auth` pasando por Cloudflare → Base. **Paso 3 en curso (21/12, agente de Tano):** partes 1 y 2 (PR #50), 3 (cada fecha, PR #54) y 4a (todo lo que vive en pestañas de la Base; para la banda está completo) hechas en `app-corta/datos.js`, con prueba de igualdad `pruebas/worker/prueba-datos.mjs`. `/api/diag` verificado en la Base real: `fechasSinReconocer: 0`. Cuota de Google: 60 lecturas por minuto para la cuenta de servicio; cada apertura usa 3. Parte 4b armada (PR encima del #55): el Worker le pide a Apps Script lo de otros archivos (op `archivos`); la respuesta completa da igual a la de Apps Script en el simulador. `POST /api/datos` existe pero **la app no lo usa todavía**. Paso 4 armado: `corta-respaldos` compara Worker vs Apps Script en la Base real cada 6 horas (`igualdad` en `tiempos/`). **Siguiente:** ver `igualdad` en verde, después paso 5 (KV) y 6 (activación, primero Tano). Ojo: GitHub Actions estuvo frenado por facturación el 21/12; si los workflows fallan sin pasos, es eso. Hay un bug viejo de Apps Script anotado en el plan (montos con centavos ×10 en `montoPlata_`), para arreglar con OK de Tano. La app todavía no usa nada de la Fase 2. Mediciones y verificación en `corta-respaldos/tiempos/` (campo `lectura_directa`).
Seguir **docs/plan-velocidad-lectura-directa.md**, en este orden:
1. Fase 0: medir.
2. Fase 1: caché en Apps Script.
3. Fase 2: lectura directa desde Cloudflare con la API de Sheets.

La Fase 2 necesita que Tano cree la cuenta de servicio de Google (está guiado en el plan).

**Al 22/12:** publicados logos (#61), Fase 2 partes 4a y 4b (#55, #56) y centavos (#57). El #58 se cerró sin mergear (lo reemplazó el #59). En la rama `claude/fase2-copia-rapida`: copia rápida y Panel → "Lectura nueva". Detalle y próximos pasos, en el plan. **Urgente:** el respaldo de cada 6 h de `corta-respaldos` no corre desde el 21/12 a la tarde, por la facturación de GitHub.

**Accesos del equipo (22/12, rama `claude/accesos-equipo`):** Tano le da acceso a cualquier show o gira a quien quiera y suma o da de baja gente (`Accesos.js`, `accesos.js`, pestaña oculta "Accesos (app)"). El acceso extra da todo lo operativo y NUNCA la plata (`soloAcceso_`). Si se tocan los permisos, cambiarlos también en `app-corta/datos.js`.

## Reglas de trabajo
- Repo Tanotanoira/corta-operativa en D:\Corta Scripts. La rama claude/<tema> se crea desde origin/main: el main local puede estar viejo, así que hacer `git fetch` y `git reset --hard origin/main` en la rama nueva. Después: PR → esperar "Pruebas" verde → `gh pr merge N --squash` → Publicar sale solo.
- Commits: `git -c user.name="Claude (agente de Tano)" -c user.email="noreply@anthropic.com" commit`. Push con `git -c "credential.helper=!gh auth git-credential" push`.
- Editar con scripts node en C:\Users\Public\edNN.js (reemplazo exacto). Nunca usar Set-Content de PowerShell (rompe UTF-8). Nada de `node -e` con comillas en PowerShell. jq de gh en PowerShell: evitar las comillas simples.
- Pruebas:
  - simulador: `cd pruebas; node simulador\prueba-base.js` (165 OK);
  - app: `$env:DISPOSITIVO='pc'|'iphone'|'android'; node app\correr.js <suite>`;
  - worker: `node pruebas\worker\*.mjs`.
  - En las pruebas de la app, para casillas usar click en la `label`, no `p.check` (en el iPhone del CI se cuelga).
- Subir la versión de app-corta/public/sw.js en cada cambio de la app. Va por corta-v46.
- Apps Script: todos los .js de base-operativa comparten el mismo espacio de nombres. El simulador avisa si hay nombres repetidos.
- Nunca pasar claves ni tokens por el chat ni dejarlos en archivos. No tocar datos reales de la Base sin OK de Tano. Mails y mensajes: solo borradores.

## Pedidos del 20/12: TODOS HECHOS y publicados
1. **Contabilidad vacía.** PR #34.
   - Causa: hojaLiq_ duplicado; se renombró a hojaLiqApp_.
   - Tano confirmó que volvieron las liquidaciones.
2. **Postulaciones como sección aparte, con tilde de hecha.** PR #35.
3. **Token viejo de GitLab.**
   - El token personal "espejo-github" quedó revocado en GitLab.
   - El secreto GITLAB_TOKEN se borró de GitHub.
   - El espejo sigue con GITLAB_SSH_KEY.
4. **Antes, el mismo día:**
   - espejo GitLab (#6 y #31);
   - Pago a todos (#32);
   - Modo gira y banda (#33);
   - mercados del C-m01 al C-m25.

## Pendiente de Tano (no hacer sin él)
- Completar los [A COMPLETAR] de convocatorias y mercados; prioridades por artista.
- Probar con el road en la próxima fecha:
  - tildes, horarios y avisos "Gira";
  - links a la banda;
  - Pago a todos en un show real.
- Pendientes previos:
  - Instagram (A4/B9);
  - "Datos de Corta" para recibos;
  - columna Teléfono en Equipo;
  - horarios en las hojas de ruta.

## HECHO (21/12, 04:00): herramientas de calidad (Tano: "mandemosle con los 3 puntos")
**Sentry: hecho (PR #49). Cloudflare Web Analytics: hecho (PR #51).** El snippet NO quedó en index.html: lo agrega `cargarVisitas()` en app.js después de borrar `#k=`, porque el script podía cargar antes y ver la clave (ver CLAUDE.md, "Visitas"). Lo de abajo queda como registro.
1. **Errores y velocidad desde los celulares reales.**
   - Sentry: existe la organización corta-producciones, pero sin proyectos (al 20/12, 22:40). NO usar el instalador del "agent handoff" (curl/irm | iex). Ir a https://corta-producciones.sentry.io/projects/new/ → "Set up manually" → Browser JavaScript → nombre corta-app. El DSN es público. Cargar el SDK en app-corta/public (solo errores, `sendDefaultPii: false`, sin repetición de sesión, borrar textos de la Base en `beforeSend`). Si se sirve desde otro dominio, va fuera del SHELL de sw.js. Subir VERSION. Pruebas, PR, merge.
   - Cloudflare Web Analytics (21/12, 03:45): el sitio app.cortaproducciones.ar está en setup MANUAL (Manage site solo muestra hostname + JS Snippet): hoy no mide nada y no hay filtración. Hacer:
     - pegar el snippet del panel (su token es público) solo en app-corta/public/index.html, sin "spa": true;
     - dejarlo fuera del SHELL de sw.js y subir VERSION;
     - verificar que /avance/* (HTML del Worker) no lo cargue y que el pedido a cloudflareinsights.com no lleve "#k=";
     - sumar una prueba en pruebas/app/;
     - anotar en CLAUDE.md la sección "Visitas (Cloudflare Web Analytics)".
   - La sesión de Cloudflare en el navegador integrado puede estar vencida: Tano vuelve a entrar.
2. **Lighthouse y axe: instalados** globales en la PC de Tano.
   - Uso: `cmd /c "lighthouse ..."` con `CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`; con el Chromium de Playwright da "spawn UNKNOWN".
   - Resultado en el celu (20/12): rendimiento 98, accesibilidad 100, buenas prácticas 100. Tiempos: FCP 1,6 s; LCP 2,2 s; TBT 0; CLS 0.
   - Conclusión: lo que se ve de la app es rápido; lo lento es la Base.
   - Mejoras menores: render-blocking de unos 690 ms (`defer` en los scripts), JS sin minificar (6 KB).
3. **Skill corta-app-dev** en .claude/skills/corta-app-dev/. La mantienen los dos agentes.
4. Ofrecido a Tano, sin confirmar: un botón "Algo anda mal" en la app que mande captura y nota a "Problemas app".

## Cuenta de servicio (Fase 2 del plan de velocidad)
- `lector-base@corta-app-518323.iam.gserviceaccount.com` (proyecto corta-app-518323). La Base Operativa está compartida con ella como **Lector** (20/12, 21:00).
- La clave que pasó por el chat (0f7730b7…) ya no existe.
- La clave activa es 63aca892…: Tano confirmó que no la mandó a ningún lado. Está cargada como secreto `GSHEETS_SA` en el Worker corta-app, verificado en el panel de Cloudflare el 20/12.
- Para poder crear claves se anuló la política `iam.managed.disableServiceAccountKeyCreation` en el proyecto. Confirmar que quedó solo ahí.

## Logos (21/12, pedido de Tano)
- Ícono de la app: el isotipo de Corta, sin letras, sobre negro. Está en app-corta/public/icons/ (icon-192, icon-512, apple-touch-icon). PR #59.
- Logos blancos con fondo transparente: app-corta/public/logos/corta-isotipo-blanco.png y la-grecia-blanco.png.
- HECHO (22/12, agente de Tano, PR "Logos de cada evento"): cada evento muestra su logo donde antes iban las iniciales: tarjeta del show, encabezado del show, Hoy, filtros y el resto de los lugares que usan `avatar()`.
  - Producciones de Corta (categoría "Corta Producciones": Tipo Producción o Booking): isotipo blanco en un cuadrado negro (Tano lo pidió negro el 22/12). La Grecia: su logo en un círculo negro. Los dos con borde de 1px.
  - En vez de invertir en modo claro, el fondo del avatar es el mismo en los dos modos. Invertir un logo blanco lo vuelve negro, y negro sobre el fondo oscuro no se lee.
  - Los dos PNG están en el SHELL de sw.js (versión corta-v45): se ven sin señal. Prueba: `pruebas/app/logos.js`.
  - hdrlogos.js NO reusa los archivos: el PDF lleva el logotipo con letras, que es otra pieza, embebido para que jsPDF lo use sin señal. El isotipo cambiaría la marca del PDF. Si Tano quiere el logo de La Grecia en el PDF de sus hojas de ruta, es un pedido aparte.
- OJO: el otro agente también usa C:\Users\Public\edNN.js con la misma numeración. Usar nombres únicos (por ejemplo, ed-<tema>.js).
