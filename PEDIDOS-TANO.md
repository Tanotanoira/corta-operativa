# Pedidos para Tano y su agente · 19/12/2026

> **Estado 19/12 a la noche:** A1 y A3 hechos. B1–B8 y B10 hechos (ver NOVEDADES, sección 5). Falta B9, que espera A4. Siguen pendientes A2, A4 y A5.

Dos partes:
- **A.** Lo que Tano tiene que hacer **a mano**. Son cosas que ningún agente puede hacer, porque piden sus claves o sus cuentas.
- **B.** Pedidos para **pegarle a su agente**, uno por vez.

Antes de cualquier pedido de la parte B, el agente tiene que leer `CLAUDE.md`, `DESIGN.md` y `NOVEDADES.md`.

---

## A. A mano (Tano)

### A1. Avisos push en el celu y la PC: tres claves en Cloudflare
Las claves no van en el repo ni en el chat.
1. Pedile a tu agente: *"Generá en mi compu un par de claves VAPID para avisos push (`npx web-push generate-vapid-keys`) y una clave al azar de 32 caracteres para PUSH_TOKEN. No las subas a GitHub: mostrámelas una sola vez para cargarlas en Cloudflare."*
2. Entrá a **dash.cloudflare.com → Workers & Pages → corta-app → Settings → Variables and Secrets → Add**. Cargá cuatro, todas de tipo **Secret**:
   - `VAPID_PUBLIC` = la clave pública.
   - `VAPID_PRIVATE` = la clave privada.
   - `VAPID_SUBJECT` = `mailto:` seguido de tu mail.
   - `PUSH_TOKEN` = la clave al azar.
3. Avisale a tu agente que ya están cargadas y pegale el pedido **B1**. Él solo va a guardar en el código la huella (SHA-256) de `PUSH_TOKEN`, nunca la clave.

### A2. Espejo en GitLab (es tu PR #6)
1. En GitLab, creá un token con permiso `write_repository` para el repo espejo.
2. En **github.com/Tanotanoira/corta-operativa → Settings → Secrets and variables → Actions**:
   - En **Secrets → New repository secret**, cargá `GITLAB_TOKEN` = el token.
   - En **Variables → New repository variable**, cargá `GITLAB_REPO` = `usuario/repo` de GitLab.
3. Aprobá y mergeá el #6.

### A3. Revisar tus PR #7 y #8
Si te parecen bien, aprobalos y mergealos. Las pruebas corren solas en cada uno.

### A4. Instagram: publicar desde la app
1. Pasá la cuenta de Instagram a **profesional** (Creador o Empresa) y vinculala a una **página de Facebook**.
2. En **developers.facebook.com**, creá una app (tipo Business) y sumale el producto **Instagram**. Pedí los permisos `instagram_basic`, `instagram_content_publish` y `pages_show_list`.
3. Generá un token de larga duración y anotá el **ID de la cuenta de Instagram**.
4. Cargá los dos datos como secretos en Cloudflare, igual que en A1: `IG_TOKEN` e `IG_USER_ID`.
5. Pegale el pedido **B9** a tu agente.

Ojo con lo que permite Instagram: **etiquetar personas y sumar colaboradores, sí; elegir música, no**. La música se elige en la app de Instagram al publicar o editar.

### A5. Cargar datos que la app no puede inventar
- **Seña y saldo** de los shows: en el Resumen de cada show, tarjeta "Cobro".
- **Mails del equipo** en la pestaña Equipo: sin mail no llegan las invitaciones del calendario.
- **Restricciones de comida** del staff: sin eso no sale el pedido de hospitality (B5).

---

## B. Pedidos para pegarle a tu agente (de a uno)

Para todos valen las reglas de siempre:
- Rama `claude/<tema>`, PR apenas arranca y pruebas nuevas en `pruebas/`.
- Diseño según `DESIGN.md`.
- Funciona sin señal.
- Nada inventado: lo que falta va como `[A COMPLETAR]`.
- No tocar datos reales de la Base sin mi OK.

### B1. Avisos push
> Implementá avisos push en la app (celu y PC, también en iPhone con la app instalada en la pantalla de inicio).
> - **Claves:** ya cargué en Cloudflare los secretos `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` y `PUSH_TOKEN`.
> - **Worker (`app-corta/worker.js`):**
>   - Ruta `/push/clave` que devuelve la clave pública.
>   - Envío Web Push con WebCrypto (VAPID ES256 + cifrado aes128gcm, sin librerías).
>   - Un cron cada 5 minutos que le pide a la Base los avisos pendientes con `PUSH_TOKEN`. En la Base solo va la huella SHA-256 del token, como en el respaldo.
> - **Base:** pestaña "Avisos" con suscripciones por persona y cola de avisos.
> - **Avisos:**
>   - cambio de horario en la hoja de ruta de un show tuyo;
>   - te asignaron en un show;
>   - pendiente que vence mañana;
>   - posteo a publicar en 1 hora;
>   - seña o saldo vencido (solo Tano).
> - **App:** en Más, "Avisos" con un interruptor por tipo y "Probar aviso". En iPhone, explicar que primero hay que instalar la app.
> - **`sw.js`:** `push` y `notificationclick`, que abre el show.
> - **Pruebas:** el Worker con WebCrypto simulado, la Base en el simulador y la app en los 3 dispositivos.

### B2. Setlist por show (formato del ejemplo)
> Sumá **Setlist** al detalle del show (pestaña o tarjeta en Hoja). El formato está en `docs/ejemplos/setlist-ejemplo.pdf`.
> - **Cargar:**
>   - las canciones una por renglón, con pegar una lista entera;
>   - reordenar con flechas;
>   - marcar "bis" para que quede separado con una raya;
>   - "Copiar de otro show" del mismo artista (el último por defecto).
> - **Exportar a PDF (como el ejemplo):**
>   - A4 vertical, Arial/Liberation Sans **Bold**, todo en MAYÚSCULAS.
>   - Encabezado chico en cada hoja: `ARTISTA EN CIUDAD DD/MM` a la izquierda y `1 / 2` a la derecha, con una raya debajo.
>   - Canciones grandes (para leer desde el piso), numeradas `01.` `02.`…, unas 8 o 9 por hoja. Los títulos largos se cortan en dos renglones con sangría bajo el título.
>   - La fecha y la ciudad salen del show.
>   - Usá `hdrpdf.js` / jsPDF, que ya están en la app, y que ande sin señal.
> - **Compartir:** "Copiar setlist" (texto para WhatsApp) y "Compartir PDF".
> - **Guardar** en la Base (pestaña "Setlists": ID del show, orden, canción, bis), con cola, conflictos e Historial como el resto.
> - **Pruebas:** que el PDF tenga el encabezado y la numeración del ejemplo y que pase de hoja en la canción 9.

### B3. Panel de Tano (solo Tano)
> Hacé una pantalla "Panel" visible solo para Tano (en Más o en el menú lateral de la PC), con datos que ya están en la Base y en el Resumen:
> - shows por mes y por artista;
> - cuánto falta en promedio a 30 días de cada show;
> - qué responsable tiene más pendientes vencidos;
> - staff sin cubrir en los próximos 15 días;
> - cobros vencidos y por vencer (de `Plata.js`);
> - resultado del año (del Resumen de liquidaciones);
> - errores y conflictos de sincronización de todos.
>
> Cada número se toca y abre el detalle. Gráficos simples (barras), sin librerías. Que se lea sin señal con lo último bajado.

### B4. Grilla de Instagram
> En Posteos, sumá una vista **Grilla** por cuenta: 3 columnas como el perfil de Instagram, de lo más nuevo a lo más viejo, con los programados y los publicados (los programados con un borde o chip).
> - Sirve para ver cómo va a quedar el feed antes de publicar.
> - En la grilla, arrastrar o usar ↑↓ cambia el orden de los posteos que todavía no salieron, intercambiando fecha y hora, siempre con Deshacer.
> - Usá las miniaturas que ya guarda `posteos.js`.

### B5. Hospitality desde las restricciones de comida
> Con la pestaña "Alimentación" (`Adjuntos.js`, `S.datos.alim`), armá por show el **pedido de hospitality**:
> - cuántas comidas;
> - cuántas vegetarianas, celíacas y otras, con el detalle;
> - quién es cada uno, solo si hace falta.
>
> Sale del staff confirmado de ese show. Si alguien no tiene la restricción cargada, se marca "[A COMPLETAR]".
> - Botones "Copiar para el venue" y "Exportar a Sheets".
> - Tarjeta en el Resumen del show y en Hoy el día del show.
> - Nunca mostrar datos de salud de más: solo lo necesario para la comida.

### B6. Posteo atado a "Anunciado"
> - Sumá al posteo un tilde **"Es el anuncio"**, que se usa cuando tiene un show relacionado.
> - Cuando ese posteo se marca **Publicado**, se marca solo el pendiente "Anunciado" de esa fecha (o de las fechas de la gira), con Historial y Deshacer.
> - Si se programa un posteo de anuncio para antes de que la fecha esté confirmada, avisar.
> - Desde un show sin anunciar: botón "Programar anuncio", que crea el posteo con el show ya cargado.

### B7. Recibos
> Generá **recibos en PDF** desde la app (solo Tano o el responsable de la producción):
> - **(a)** recibo de pago a cada persona del staff por show: nombre, puesto, show, fecha, monto, concepto y espacio para firma;
> - **(b)** comprobante de cobro de seña o saldo al promotor (de `Plata.js`).
>
> Numeración correlativa por año, guardados en Drive (carpeta "Recibos (app)") y anotados en una pestaña "Recibos" de la Base.
> - Los datos fiscales de Corta (razón social, CUIT, domicilio) salen de una configuración que carga Tano; si no están, van como "[A COMPLETAR]".
> - No es factura electrónica de AFIP: aclararlo en el recibo.
>
> **Confirmá conmigo si "recibos" es esto antes de construir.**

### B8. Historial de freelancers y aviso de choques al asignar
> - **Historial:** en la Base de staff, la ficha de cada freelancer muestra en qué shows trabajó, con qué artista, qué puesto, si confirmó o no y si faltó. Notas internas visibles solo para Tano y los responsables.
> - **Choques:** al asignar a alguien en el staff (app y Base), si esa persona ya está ese mismo día en otro show (o viajando en otra gira), avisar **antes de guardar**: "Ya está en X ese día". Se puede guardar igual, con confirmación.
> - El staff lo siguen cargando solo Tano, el Responsable, el 2° y el road manager.

### B9. Instagram desde la app (cuando esté A4)
> Con `IG_TOKEN` e `IG_USER_ID` en Cloudflare, sumá "Publicar ahora" y "Publicar a la hora programada" en los posteos:
> - imagen, carrusel o reel;
> - copy;
> - **colaboradores** (`collaborators`);
> - **personas etiquetadas** (`user_tags`, con posición en la imagen).
>
> La música no se puede por la API: dejá un campo "Música (elegir en Instagram)" como recordatorio.
> - Si falla, el posteo queda "Sin publicar" con el error a la vista.
> - Probalo primero en una cuenta de prueba, con mi OK.

### B10. Arreglos chicos que quedaron
> - El PDF de la hoja de ruta (`hdrpdf.js`) tiene que mostrar los tramos de viaje y la reserva del hotel nuevos.
> - En el simulador, falta simular la copia de la plantilla de liquidación de gira (hoy salen avisos "liquidación G0x" atrapados).
