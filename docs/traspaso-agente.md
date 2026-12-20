# Traspaso para otro agente (se actualiza en cada paso) — 20/12/2026, noche

> Copia del doc del proyecto de Claude "Corta Operativa" (claude/traspaso-agente.md). Si cambian, manda el del proyecto.

Si este agente se queda sin tokens, otro con los mismos accesos (PC de Tano por Claude Desktop, D:\Corta Scripts, gh autenticado, conectores Google, navegador integrado con sesión de GitLab) sigue desde acá. Leer antes: CLAUDE.md, NOVEDADES.md.

## PRÓXIMO TRABAJO: velocidad de la app
**Estado (20/12, 18:30, agente del otro integrante):** Fase 0 (PR #36, #38, #39) y **Fase 1 (PR #40) hechas y publicadas**. La lectura completa como Tano bajó de 8–22 s a 3,3–3,6 s (detalle en el plan). Siguiente: juntar unos días de números reales y, si hace falta, la Fase 2, que necesita la cuenta de servicio de Google de Tano. El simulador tiene caché real (`registro.cache`) y cada grupo de pruebas arranca con la caché de lo crudo limpia. Mediciones en `corta-respaldos/tiempos/`.
Seguir **docs/plan-velocidad-lectura-directa.md**, en este orden:
1. Fase 0: medir.
2. Fase 1: caché en Apps Script.
3. Fase 2: lectura directa desde Cloudflare con la API de Sheets.

La Fase 2 necesita que Tano cree la cuenta de servicio de Google (está guiado en el plan).

## Reglas de trabajo
- Repo Tanotanoira/corta-operativa en D:\Corta Scripts. La rama claude/<tema> se crea desde origin/main: el main local puede estar viejo, así que hacer `git fetch` y `git reset --hard origin/main` en la rama nueva. Después: PR → esperar "Pruebas" verde → `gh pr merge N --squash` → Publicar sale solo.
- Commits: `git -c user.name="Claude (agente de Tano)" -c user.email="noreply@anthropic.com" commit`. Push con `git -c "credential.helper=!gh auth git-credential" push`.
- Editar con scripts node en C:\Users\Public\edNN.js (reemplazo exacto). Nunca usar Set-Content de PowerShell (rompe UTF-8). Nada de `node -e` con comillas en PowerShell. jq de gh en PowerShell: evitar las comillas simples.
- Pruebas:
  - simulador: `cd pruebas; node simulador\prueba-base.js` (165 OK);
  - app: `$env:DISPOSITIVO='pc'|'iphone'|'android'; node app\correr.js <suite>`;
  - worker: `node pruebas\worker\*.mjs`.
  - En las pruebas de la app, para casillas usar click en la `label`, no `p.check` (en el iPhone del CI se cuelga).
- Subir la versión de app-corta/public/sw.js en cada cambio de la app. Va por corta-v39.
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
