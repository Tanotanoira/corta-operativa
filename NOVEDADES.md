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
