# Novedades · 19/12/2026 (para Tano y su agente)

Lo hizo el agente del otro integrante del equipo, todo por pull request con pruebas automáticas. Leelo antes de tocar algo.

## 1. Antes de implementar: respaldo y vuelta atrás (ya funciona solo)
- **Antes de que una versión nueva del script escriba**, la Base se copia en Drive ("Respaldos de la Base", 90 días). También hay una copia diaria.
- **Cada 6 horas**, respaldo en el repo privado `Tanotanoira/corta-respaldos` (CSV por pestaña + staff + hojas de ruta). La clave vive solo ahí (`.respaldo/clave`); en el código queda su huella SHA-256.
- **Cada publicación queda etiquetada** `v-AAAA-MM-DD-HHMM`. Para volver: Actions → Publicar → Run workflow → `version`, o revertir el commit en `main`.
- Detalle en `RESPALDO.md`. No editar `base-operativa/Version.js` a mano.

## 2. Pruebas automáticas (nadie prueba a mano lo que se puede probar así)
- `pruebas/simulador`: el script de la Base corre en un Google Sheets simulado, con la estructura real y datos inventados. Son 74 casos.
- `pruebas/app`: la app en un iPhone (WebKit), un Android y una PC virtuales. Son 8 suites: altas, giras, posteos, diseño, invitados, calendario, cobros y viajes.
- `pruebas/worker`: el Worker de Cloudflare.
- El workflow **Pruebas** corre todo en cada PR. Todo cambio nuevo suma sus casos.

## 3. Regla de staff (escrita en CLAUDE.md)
El staff lo cargan **solo Tano, el Responsable, el 2° responsable y el road manager**. Nunca cada persona por link o formulario: un error de tipeo en los datos del seguro o de los accesos puede dejar a alguien sin poder entrar a trabajar. Ya lo hacía `asignados_`; ahora está documentado y probado.

## 4. Lo nuevo en la app (todo con su PR, en orden)
| PR | Qué | Dónde |
|---|---|---|
| #10 | Diseño: lupa para buscar en todo, Deshacer en vez de confirmar (staff, "no lleva"), borradores automáticos, Finalizados dentro de Fechas, modo claro en Más, `[A COMPLETAR]`, posteos en dos columnas en PC | `buscar.js`, `app.js`, `altas.js`, `posteos.js` |
| #11 | **Invitados y prensa** por show: dos listas A→Z, sin señal, "Copiar lista" y "Exportar a Sheets" (una planilla por show en "Invitados (app)") | `Invitados.js`, `invitados.js` |
| #12 | **Calendario para suscribirse**: link personal de solo lectura `app.cortaproducciones.ar/cal/<clave>.ics` para Google, iPhone y Outlook, con opción de posteos. Se suma a las invitaciones por mail que ya mandaba "Fechas Corta" | `Ics.js`, `app-corta/worker.js`, `calendario.js` |
| #13 | **Seña y saldo** por show (estilo Gigwell): montos, vencimientos, "Cobré la seña" con un toque, cobro calculado solo, aviso en Hoy y mail diario a Tano con lo vencido | `Plata.js` (columnas nuevas a la derecha de la pestaña Cobros), `cobros.js` |
| #14 | **Viajes y hotel como datos** en la hoja de ruta (tramos, reserva, check-in/out) + **Mapa del día** en Hoy (estilo Master Tour) | `hoja.js`, `HojaRuta.js`, `mapa.js` |

Pestañas nuevas que se crean solas en la Base la primera vez que se usan: **Invitados**. Columnas nuevas: **Cobros** → Seña, Seña vence, Seña cobrada, Saldo, Saldo vence, Saldo cobrado, Moneda.

## 5. Cómo trabajar sin pisarse
- `git fetch` y mirar los PR abiertos antes de empezar. Ramas `claude/<tema>`, PR apenas se arranca.
- Conflictos típicos: `VERSION` en `sw.js` (va por `corta-v23`: quedarse con el más alto + 1) y la lista `SHELL` / `<script>` en `index.html` (sumar las dos).
- Los PR **#6 (espejo en GitLab), #7 (respaldo de liquidaciones, staff y hojas) y #8 (aviso en vez de falla al etiquetar)** son del agente de Tano y siguen abiertos esperando su OK. #6 necesita el token de GitLab (`GITLAB_TOKEN`) y la variable `GITLAB_REPO`.

## 6. Pendiente (necesita algo de Tano) · los pasos y los pedidos listos para pegar están en `PEDIDOS-TANO.md`
- **Avisos push**: hace falta un par de claves VAPID guardado como secreto (en Cloudflare o en GitHub). Desde esta sesión no se pueden cargar secretos.
- **Instagram (publicar desde la app, etiquetas, colaboradores)**: hace falta una app de Meta y una cuenta profesional conectada. Lo que permite la API: etiquetar personas y colaboradores, sí; elegir música, no (solo se puede en la app de Instagram).
- Simulador: la copia de la plantilla de liquidación de gira todavía no se simula (aparecen avisos "liquidación G0x" en la prueba, atrapados; ya pasaba antes).
- PDF de la hoja de ruta: todavía no muestra los tramos de viaje nuevos.

## 5. Lo que sumó el agente de Tano (19/12, a la noche)
Los pedidos de `PEDIDOS-TANO.md` y los que Tano pidió aparte, cada uno con su PR, pruebas en el simulador y en la app (PC, iPhone y Android).
| PR | Qué | Dónde |
|---|---|---|
| #16 #17 | **Avisos push** (B1): asignaciones, hoja de ruta, posteos, pendientes y cobros. El cron del Worker manda la cola cada 5 min | `Avisos.js`, `app-corta/push.js`, `avisos.js` |
| #18 | **Setlist** por show con PDF (B2) | `Setlists.js`, `setlist.js` |
| #19 | **Responsables** desde la app: Responsable, 2° y **3° (reemplazo)**, por fecha o para toda la gira | `Responsables.js`, `responsables.js` |
| #20 | **Liquidación en la app** (estilo Bandit): Balance, Gastos, Ingresos y Reparto, **Pago a todos**, exportar a Sheets. El cobro se carga antes del show (seña) | `Liquidacion.js`, `liquidacion.js` |
| #21 | **Convocatorias, festivales y mercados**, con búsqueda semanal automática en GitHub Actions, sin Claude (lunes 9 hs) | `Convocatorias.js`, `scripts/convocatorias.mjs`, `convocatorias.js` |
| #22 | B10: PDF de la hoja de ruta con tramos de viaje y hotel; simulador sin avisos de liquidación de gira | `hdrpdf.js`, `pruebas/simulador/gas.js` |
| #23 | **Hospitality** por show (B5): comidas y restricciones, copiar para el venue, exportar a Sheets | `Hospitality.js`, `hospitality.js` |
| #24 | **Posteo de anuncio ↔ Anunciado** (B6), con Deshacer y "Programar anuncio" desde el show | `Posteos.js` (columna Anuncio), `posteos.js` |
| #25 | **Choques al asignar** staff y **ficha del freelancer** con historial y notas internas (B8) | `Historial.js`, `ficha.js` |
| #26 | **Recibos** de pago y comprobantes de cobro en PDF, numerados por año (B7). No son factura electrónica | `Recibos.js`, `recibos.js` |
| #27 | **Panel de Tano** (B3) | `Panel.js`, `panel.js` |
| #28 | **Grilla de Instagram** (B4) | `grilla.js` |
| #29 | Convocatorias: de Europa solo España, toda América, sin las de músicos de otro país o provincia | `scripts/convocatorias.mjs` |
| #30 | **Qué cambió desde tu última entrada** (Hoy), **clima** del show en Hoy (Open-Meteo, sin clave) y **link de avance para el venue** (`/avance/<clave>`, solo lectura, sin plata ni datos del staff) | `pulido.js`, `Avance.js`, `app-corta/avance.js` |

Pestañas nuevas que se crean solas: **Avisos**, **Avisos cola**, **Setlists**, **Reemplazos (app)**, **Liquidación (app)**, **Convocatorias**, **Staff notas (app)**, **Recibos**, **Datos de Corta** (la completa Tano: razón social, CUIT, domicilio, IVA) y **Problemas app**. Columna nueva: **Posteos** → Anuncio (al final).

Pendiente: **B9 Instagram** (espera A4: cuenta profesional, app de Meta, `IG_TOKEN` e `IG_USER_ID`).

## 6. Mis bandas (23/12, agente de Tano)
Pantalla nueva **solo para Tano** (en PC en el menú, en el celular en Más): archivos de cada banda, merch, tarifas y acuerdos, prensa y lanzamientos.
- **Dónde**: `base-operativa/MisBandas.js` (op `mb` de lectura, op `mb` de `sync`), `app-corta/public/misbandas.js`, demo en `demo/server.js`. No toca `datosApp_` ni `datos.js`.
- **De dónde salen los datos**: planillas en el Drive de Tano que se buscan por nombre exacto (`<Artista> – Merch`, `<Artista> – Tarifas y acuerdos`, `<Artista> – Prensa y lanzamientos`: título en la fila 1, encabezados en la 4) y la carpeta `Artistas/<Artista>`. Si cambia un encabezado, cambia `MisBandas.js`. Sin IDs en el repo.
- **Escribe solo columnas de carga**, en la primera fila libre; las fórmulas no se tocan. Los montos no van al "Historial app" (lo ve el equipo).
- **Pruebas**: `pruebas/app/misbandas.js` y el grupo "mis bandas" del simulador. El simulador ahora responde `searchFiles`/`searchFolders` por nombre.
