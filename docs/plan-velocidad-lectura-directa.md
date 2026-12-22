# Plan: app más rápida, con lectura directa de Sheets (para otro agente) — 20/12/2026

> Copia del doc del proyecto de Claude "Corta Operativa" (claude/plan-velocidad-lectura-directa.md). Si cambian, manda el del proyecto.

**Objetivo.** Hoy cada pedido de la app pasa por Apps Script, que tarda varios segundos. Pasar la LECTURA (`op: 'datos'`, abrir y actualizar) al servidor de Cloudflare: que lea la Base con la API de Google Sheets y guarde una copia rápida. Los CAMBIOS (`op: 'sync'`) siguen por Apps Script. No se migra todo.

Leer antes: `docs/traspaso-agente.md` (reglas de trabajo, commits, pruebas), `CLAUDE.md` y `NOVEDADES.md`.

## Dónde está cada cosa hoy
- App: `app-corta/public/app.js`.
  - Línea 6: `const API = …/exec` (la URL del web app de Apps Script).
  - Línea 58: `async function api(cuerpo, ms)`.
  - Línea 118: `api({ op: 'datos' }, 90000)`.
- Servidor Cloudflare: `app-corta/worker.js` (hoy sirve archivos, `/push/*` y `/avance/<clave>`) y `app-corta/wrangler.toml`.
- Script de la Base: `base-operativa/Api.js`.
  - `doPost`, línea 30.
  - `datosApp_(yo)`, línea 196: arma todo lo que ve cada uno.
  - `syncApp_`, línea 290.
- Datos de cada parte: Personas.js, StaffV3.js, GiraDia.js, PagoTodos.js, Convocatorias.js, Liquidacion.js, Cierre.js (`contaApp_`) y otros. `datosApp_` llama a todos.
- Quién es cada uno: los tokens viven en las propiedades del script (`tok_<k>` → `{nombre, mail, banda?}`). Permisos:
  - Tano ve todo.
  - Responsable, 2° responsable y road ven sus shows.
  - Banda: solo lo suyo (`datosBandaApp_`).
  - Contabilidad: solo Tano y el responsable de Producción.

## Fase 0: medir (hacer primero; chico y sin riesgo)
1. En `datosApp_`, cronometrar cada bloque (`Date.now()` antes y después) y devolver `tiempos: {bloque: ms}` en la respuesta. Si la respuesta tarda más de 5 s, guardar también una fila en "Historial app".
2. En `app.js`, medir el `api({op:'datos'})` de punta a punta y mostrarlo en Más → Panel (solo Tano).
3. PR, publicar, y pedirle a Tano que abra la app 3 o 4 veces desde el celu. Anotar en este doc qué bloques pesan más.
4. Arreglo rápido si aparece algo obvio: leer cada pestaña una sola vez por pedido (pasar `ss` y los valores ya leídos en vez de volver a leer), con `getValues` en bloque, nunca celda por celda.

### Resultado de la Fase 0 (20/12, agente del otro integrante; PR #36 y el de este arreglo)
- Medición: `Tiempos.js`. Cada pedido queda medido sin nombres; la respuesta de `datos` trae `tiempos`; lo que pasa de 5 s deja una fila en "Historial app" (Tipo "tiempo"); el Panel de Tano tiene la tarjeta "Velocidad" con lo medido en el celu.
- Medición automática: `corta-respaldos` corre cada 6 h una lectura completa como Tano (solo lectura) y guarda `tiempos/AAAA-MM-DD-HHMM.json`. Para medir en el momento: Actions de corta-respaldos → Respaldo → Run workflow.
- **Línea de base** (lectura como Tano, 18 fechas, 138 KB): **7,8 s / 8,4 s** (1ª y 2ª lectura seguidas).
  - Shows y giras: 3,0–3,8 s.
  - Antes de leer (link, chequeo de respaldo): 0,8–1,0 s.
  - Hojas de ruta (14 docs): 0,4–0,7 s.
  - Planillas de staff (17): 0,4–0,5 s.
  - Contactos: 0,6 s.
  - Convocatorias: 0,4–0,6 s.
  - Seña y saldo: 0,4–0,5 s.
- Pedidos reales: `datos` 18,3 s (solo 2 medidos todavía). `pushCola` (el Worker, cada 5 min) 9,6 s por pedido: ocupa la Base todo el día.
- **Arreglo rápido (punto 4):** `datosBase_` y `datosHoja_` leían formato y fórmulas (`getRichTextValues` + `getFormulas`) de TODAS las columnas de Shows y Giras. Ahora `urlsFilas_` (Personas.js) lee solo las columnas de links. El simulador comprueba que los links salen idénticos. **Después del arreglo (20/12 17:55): no mejoró** (shows y giras 3,4–3,5 s). El cuello no es el formato de los links, sino la lectura de valores misma; eso lo ataca la Fase 2.
- **Hallazgo clave para la Fase 1**: con la caché vencida (dura 30 min), la misma lectura tardó **22,6 s**: finalizados 10,5 s y gastos de los road managers 4,3 s. Con la caché caliente, 9,9 s.
- Pedidos reales hasta ahora (n = 18): `datos` **mediana 9,3 s, p90 18,3 s**. Los lentos son los que encuentran la caché vencida.
- `pushCola` (n = 11): mediana 0,4 s, p90 7 s.

**Prioridades de la Fase 1, según los números:**
1. Que finalizados y gastos **no vuelvan a calcularse en el pedido de un usuario**: recalcular en segundo plano antes de que venzan (disparador de tiempo cada 20–25 min, o recalcular al subir un cambio que los toque) y, cuando vencen, devolver la copia vieja mientras se recalcula.
2. Shows y giras (3,5 s, todas las veces): caché de los datos crudos con la regla del plan (10 min, borrar en `syncApp_` y `onEdit`), filtrando por persona en cada pedido.
3. "Antes de leer" (0,7–1,2 s): ver qué cuesta (`respaldoSiNuevaVersion_`, propiedades, abrir la Base).

## Fase 1: guardar en caché lo que no cambia (dentro de Apps Script, riesgo bajo)
- Usar `CacheService.getScriptCache()` para las partes estables: shows terminados y pagados, giras terminadas, Base de staff y contactos. Duración: 10 min, con un máximo de 100 KB por clave; partir en trozos si hace falta.
- Borrar esas claves en `syncApp_` cuando una operación toca esa parte, y en `onEdit` si la Base se edita a mano.
- Nunca guardar en el caché algo ya filtrado para una persona con una clave que otro pueda usar: guardar los datos crudos y filtrar por persona en cada pedido.

### Resultado de la Fase 1 (20/12, agente del otro integrante)
- **Lo que vence ya no vence a los 10–30 min.** Hojas de ruta (antes 1 h), finalizados y gastos (antes 30 min) pasan a 6 h, el máximo de Google. Planillas de staff ya estaban en 6 h. Siguen renovándose con cada cambio: desde la app (`syncApp_`), a mano en la Base (`alEditarShows`), a mano en un doc o planilla (`limpiarEditados_`, por fecha de modificación en Drive) y en las planillas de gastos (`alEditarGastos_`).
- **Lo crudo de Shows, Giras y Contactos** queda 10 min en caché (`crudoApp_`, en trozos de 40 KB, con las fechas reconstruidas), sin filtrar por persona. Se renueva con cualquier cambio desde la app y con cualquier edición a mano. **Lo que escriban otros scripts o menús de la planilla aparece en la app a más tardar en 10 min** (lo acepta el plan).
- `verCache_` ya no vuelve a "0" cuando se pierde la versión (antes podía devolver datos viejos de esa clave).
- Simulador: la respuesta con caché es **idéntica** a leer la Base; cada uno sigue viendo solo lo suyo.
- **Números (lectura completa como Tano, misma medición que la Fase 0):**
  - Antes: 7,8–9,9 s con caché caliente y 22,6 s con caché vencida.
  - **Después: 3,3–3,6 s.** Shows y giras sale de la caché y ya no aparece entre lo que más pesa.
  - Lo que queda son unos 0,3–0,7 s cada parte: antes de leer (link, respaldo), editados, planillas de staff, seña y saldo, hojas de ruta y convocatorias.
- **Ojo:** el primer pedido después de cada publicación tarda unos 35 s, porque hace la copia de seguridad de la Base (`respaldoSiNuevaVersion_`) y además arranca con las cachés vacías. Lo paga quien abre primero. Idea para después: que la copia la haga el propio workflow de Publicar, no el pedido de un usuario.
- Pendiente: medir con uso real durante algunos días (mediana y p90 de `datos` en `corta-respaldos/tiempos/`) y con el Panel → Velocidad del celu de Tano.

## Fase 2: lectura directa desde Cloudflare (el cambio grande)
**Lo hace Tano, guiado; nunca pasa por el chat:**
1. En Google Cloud: crear un proyecto, activar la API de Google Sheets y crear una cuenta de servicio con su clave JSON.
2. Compartir la Base solo con el mail de la cuenta de servicio, **como Lector**.
3. Cargar la clave con `npx wrangler secret put GSHEETS_SA` (pegando el archivo él mismo) y borrar el archivo.

**Lo hace el agente:**
1. En `worker.js`, nueva ruta `POST /api/datos`:
   - firmar un JWT con la clave (WebCrypto RS256) y pedir el token de acceso a Google (guardarlo hasta 55 min);
   - leer con `spreadsheets.values:batchGet` todas las pestañas necesarias en UN pedido;
   - usar `valueRenderOption=UNFORMATTED_VALUE` y `dateTimeRenderOption=SERIAL_NUMBER`, y convertir las fechas igual que Apps Script. Ojo: Shows tiene los encabezados en la fila 3, y Convocatorias usa los valores como se muestran.
2. Identidad y permisos:
   - el Worker NO tiene las propiedades `tok_*`. Agregar en Apps Script una op `tokens` (protegida con una clave compartida guardada como secret en los dos lados, guardando solo la huella como en CONVOCATORIAS) que devuelva la lista de huellas de token → `{nombre, banda, esTano}`;
   - el Worker la guarda 10 min en Cloudflare KV;
   - el token del usuario nunca se guarda en claro.
3. Portar `datosApp_` a un módulo `app-corta/datos.js` que reciba las filas crudas y `yo` y devuelva exactamente el mismo JSON que hoy. Es lo delicado: copiar la lógica de permisos tal cual, sin "mejorarla".
4. **Prueba de igualdad (obligatoria antes de usarlo):**
   - en `pruebas/worker/`, armar una Base de prueba con el simulador (`pruebas/simulador`) y comparar la salida de `datosApp_` del simulador contra `datos.js` para Tano, Ana, Beto, un road y un integrante de banda;
   - tienen que ser idénticas (ordenar las listas antes de comparar).
   - Probar sobre todo que la banda y el staff NO reciban montos, DNI, teléfonos ajenos ni contabilidad.
5. Copia rápida: guardar el resultado crudo en KV por 60 s. Cuando la app sube cambios (`sync` por Apps Script), llamar a `/api/datos?fresco=1` para saltear la copia.
6. Activación gradual:
   - en `app.js`, usar `/api/datos` solo si `localStorage.lecturaDirecta === '1'`, o para Tano primero;
   - si falla o tarda más de 8 s, volver a Apps Script;
   - una semana en paralelo comparando las dos respuestas (que el Worker registre las diferencias en "Problemas app" mediante una op de Apps Script). Recién ahí dejarlo para todos.
7. Subir la versión de `sw.js`, correr todas las suites de la app y el worker, PR, CI verde, merge.

### Avance de la Fase 2 (20/12, agente del otro integrante)
Antes de la Fase 2 se hizo la **"B"** (PR #42): la copia de una versión nueva va aparte en las lecturas, "editados" corre 1 vez por minuto, y directorio de staff, convocatorias y seña/saldo pasan a caché.

**Números después de la B:** lectura completa como Tano **3,2 s** (caché recién renovada) y **1,7 s** (caché caliente). Pedidos reales: 3–8 s.

**Paso 1 hecho: `app-corta/google.js`** (módulo del Worker, todavía sin usar):
- JWT RS256 con WebCrypto y token de Google guardado 55 min.
- `leerRangos`: batchGet en un pedido, crudo y como se ve.
- `leerLinks`: links de celdas, lo que Apps Script saca de RichText o `=HYPERLINK`.
- `fechaDeSerie`: número de serie → fecha en la zona de la Base.
- Prueba: `pruebas/worker/prueba-google.mjs`, con una clave RSA de prueba y Google simulado. El CI ahora corre todas las pruebas de `pruebas/worker/`.

**Lo que tiene que hacer Tano** (la clave privada nunca pasa por el chat ni por un agente en la nube). Si la cuenta ya está creada, saltear 1–3.
1. https://console.cloud.google.com → elegir o crear el proyecto (ej. "corta-app") → **APIs y servicios → Biblioteca → Google Sheets API → Habilitar**.
2. **IAM y administración → Cuentas de servicio → Crear cuenta de servicio**: nombre `lector-base`. **Sin roles**: no hace falta ninguno, el acceso lo da compartir la planilla.
3. En la cuenta creada: **Claves → Agregar clave → Crear clave nueva → JSON**. Se descarga un archivo `.json`.
4. Abrir la Base Operativa → **Compartir** → pegar el mail de la cuenta (termina en `iam.gserviceaccount.com`) → **Lector** → sin notificar.
5. Cargar la clave en Cloudflare, en la compu de Tano, en la carpeta `app-corta`:
   - `npx wrangler secret put GSHEETS_SA < ruta\al\archivo.json`
   - o en dash.cloudflare.com → Workers → corta-app → Settings → Variables and Secrets → Add → tipo Secret, nombre `GSHEETS_SA`, pegar el contenido del archivo.
6. **Borrar el archivo `.json`** de la compu (y de la papelera).
7. Pasarle al agente **solo el mail** de la cuenta de servicio, no la clave. Con eso se arma la verificación.

**Verificado (20/12 22:32):** la cuenta `lector-base@corta-app-518323.iam.gserviceaccount.com` lee la Base desde Cloudflare: token en 48 ms y Shows, Giras y Contactos en **0,63 s** (`/api/diag`; antes faltaba habilitar la Sheets API en el proyecto).

**Paso 2 hecho, con un cambio respecto del plan (acordado el 20/12):** sin op `tokens` ni secreto compartido. Cloudflare le pregunta a la Base de quién es cada link (op `quien`, solo lectura) y lo guarda 10 min en su caché, bajo la huella del link (`app-corta/identidad.js`). Para probarlo: `POST /api/yo {k}` devuelve nombre y si es Tano. Contra: un link dado de baja sigue andando en Cloudflare hasta 10 min.

**Mapa del paso 3 (para arrancar en sesión nueva).** `datosApp_` (Api.js) → `app-corta/datos.js`, en este orden, cada parte con su prueba de igualdad (misma entrada del simulador → mismo JSON que Apps Script):
1. **Lo crudo:** Shows (encabezado fila 3), Giras (fila 3) y Contactos, con `leerRangos` + `leerLinks` (solo columnas de links: `PERS.links` + Contabilidad, como `urlsFilas_`). Fechas con `fechaDeSerie`.
2. **Quién ve qué** (`asignados_`, Personas.js): Responsable, 2° responsable, road manager del artista (`rmDe_` → pestaña Listas) y tercer responsable (`terceroFila_`, Responsables.js). Tano ve todo. Banda: `yo.banda` (GiraDia.js).
3. **Cada fecha** (`tomar` en Api.js):
   - `idFila_`, `giraFila_`, `STF.cerrados`, `desde`;
   - `REQUISITOS` / `GIRA.req` + `ETIQ_REQ` + `nombreDetalle_`;
   - `claveLugar_`, `fidDe_`, `numId_` (orden);
   - `tipo` → `cat`, `equipo`;
   - solo Tano: arreglo, pago (`PAGO.col`) y Contabilidad;
   - `liquidacionVisible_` para el responsable de una producción.
4. **Lo que sale de otros archivos:** planillas de staff (`staffApp_`, 17 planillas, caché 6 h), hojas de ruta (Docs API, `hojaRutaApp_` + `sinCopiaHdr_`), gastos, finalizados, plata, invitados, setlists, convocatorias, liquidaciones, hdrs, pendientes, lugares, adjuntos, alimentación, posteos.
   - Mientras no esté portado, el Worker puede **pedirle a Apps Script solo esas partes** y armar el resto él.
5. Recién con todo igual: KV (copia rápida) y activación gradual, primero Tano.

**Paso 3, partes 1 y 2 hechas (21/12, agente de Tano; rama `claude/fase2-paso3-crudo`).** `app-corta/datos.js`:
- `leerCrudo(env)` → `{dS, dG, dc, rms, terceros}`: Shows y Giras como `datosBase_`/`datosHoja_` (`enc, vals, disp, urls`), Contactos como `datosContactos_`, road managers como `roadManagers_` y 3° responsables como `terceros_`. 6 pedidos a Google en 2 tandas en paralelo (valores de 4 pestañas + "Reemplazos (app)" aparte porque puede no existir; después los links de Shows y Giras). `porId` (= `porId_`).
- `asignados(cr, d, i)` (= `asignados_`) y `ve(cr, d, i, yo)`: Tano todo, equipo lo asignado, banda solo su artista.
- **Fechas:** la API no dice qué número es fecha. `valorCrudo` lo reconoce por cómo se ve (`20/12/2026`, `18:30`, `20 de dic 2026`). `/api/diag` ahora cuenta `fechasSinReconocer` en la Base real: **tiene que dar 0**; si no, hay un formato que falta en `PARECE_FECHA`.
- **Prueba de igualdad:** `pruebas/worker/prueba-datos.mjs` (35 casos) con `pruebas/worker/sheets-simulado.cjs` (API de Sheets simulada sobre la Base del simulador: recorta vacíos como la real, 400 si falta una pestaña). Compara campo por campo contra Apps Script en el simulador: lo crudo, asignados de cada fila y qué fechas y giras ve Tano, Ana, Beto, un road manager, un integrante de banda y alguien sin nada asignado. Tiene un control que verifica que la comparación detecta diferencias.
- Rareza que se copió tal cual (no es nueva): una fila vacía en el medio de Giras le aparece a Tano como una gira sin ID (`giras['']`). Si se quiere sacar, cambiarlo en los dos lados.
- `google.js`: con el Worker recién arrancado, varios pedidos en paralelo comparten un solo pedido de token.
- **Parte 3 hecha (21/12, agente de Tano; rama `claude/fase2-paso3-fechas`).** `fechasDe(cr, yo, ahora)` → `{fechas, giras, tano}` igual que `datosApp_` (y que `datosBandaApp_` para la banda), menos `staff` (queda []) y `plata` (seña y saldo, `plataApp_`), que son de la parte 4. Incluye: estado cerrado, fechas de hasta 2 días atrás (el "hoy" se arma en hora de Buenos Aires: el Worker corre en UTC), requisitos con detalle, contactos, `claveLugar`, orden, `equipo` (con el nombre de Tano de Equipo, como `tanoP_`), y lo que solo ve Tano / `liquidacionVisible`. `leerCrudo` suma Equipo y si existe "Mis shows (Tano)": 8 pedidos a Google en 2 tandas.
  - Prueba: `prueba-datos.mjs` (50 casos) compara `fechas` y `giras` campo por campo contra `datosApp_` para las 6 personas, con fechas pasadas (corte exacto de 2 días), un Booking a cargo de Tano, y una corrida con el reloj en UTC.
- **Parte 4a hecha (21/12, agente de Tano; rama `claude/fase2-paso3-pestanas`).** `datosParciales(cr, yo, ahora)` devuelve lo mismo que `datosApp_`, con las claves en el mismo orden, salvo lo de la parte 4b. Ya están: plata (seña y saldo), invitados, setlists, convocatorias, posteos, hojas de ruta de la app, pendientes y `pendCfg`, lugares, adjuntos, alimentación, pasos, `staffDir` y `equipo`. **Para la banda está completo** (sin `ts`).
  - **Cuota de Google:** la API de Sheets deja 60 lecturas por minuto por usuario, y la cuenta de servicio cuenta como uno solo. `leerCrudo` ahora lee la lista de pestañas (2 min en memoria), después todas las pestañas en un solo batchGet (crudo + como se ve) y los links de Shows y Giras en un solo pedido: **3 lecturas por apertura** (4 la primera). Igual, con mucha gente abriendo a la vez hace falta la copia rápida en KV (paso 5) y reintentar ante un 429.
  - Prueba: `prueba-datos.mjs` (78 casos). Carga datos en cada pestaña: con las operaciones reales de la app donde existen (cobros, invitados, posteos, convocatorias) y a mano en las ocultas, incluidas filas rotas. Compara todo contra `datosApp_` para las 6 personas.
  - **Bug que ya está en Apps Script, copiado tal cual:** `montoPlata_` (Plata.js) toma el punto decimal como separador de miles cuando lee un monto que la Base guardó como número, así que un saldo de 350000,50 vuelve como 3500005. Arreglarlo en los dos lados a la vez (con OK de Tano); la prueba lo marca como "conocido".
- **Parte 4b hecha (21/12, agente de Tano; rama `claude/fase2-paso3-archivos`, PR encima del de la 4a).** Lo que abre otros archivos (staff de cada fecha, hojas de ruta en Docs, gastos, finalizados, liquidaciones) **se le pide a Apps Script**: op nueva `archivos` (solo lectura, con el link de la persona, mismos permisos que `datos`). Por dentro es `datosApp_(yo, {soloArchivos: true})`: el mismo código, que se saltea lo que ya arma el Worker. Sin esa opción, `datosApp_` queda igual. El Worker lee la Base y pide `archivos` **en paralelo**, y junta todo (`datosCompletos`, `juntar`).
  - Prueba: `prueba-datos.mjs` (91 casos). **La respuesta completa del Worker es igual a la de Apps Script para las 6 personas**; para Tano, Ana y Beto, por el camino real (`doPost` con su link, ops `datos` y `archivos`). Incluye staff cargado con la operación real de la app.
  - **`POST /api/datos {k}`** (`app-corta/api-datos.js`): la respuesta armada en el Worker. **La app todavía no lo usa.** Con `comparar: true` (solo Tano) arma las dos y devuelve solo las rutas que difieren y los tiempos, nunca valores. Prueba: `prueba-api-datos.mjs` (15 casos).
  - **Paso 4 (igualdad en la Base real), armado:** `POST /api/datos {token, comparar: true}` con la clave del respaldo. El Worker no la valida ni la guarda: se la pasa a Apps Script (op nueva `compararTano`), que devuelve su respuesta como Tano. Esa misma clave ya baja la Base entera con la op `respaldo`, así que no expone nada nuevo. `corta-respaldos/.respaldo/medir.sh` la llama cada 6 horas y guarda `igualdad` en `tiempos/AAAA-MM-DD-HHMM.json`: si son iguales, qué difiere y los tiempos.
- **Siguiente:** que el respaldo dé `iguales: true` varias veces seguidas en la Base real. Después, **paso 5** (copia rápida en KV, 60 s, `fresco=1` después de un `sync`; también cuida la cuota de 60 lecturas por minuto) y **paso 6** (la app usa `/api/datos`, primero solo Tano, con vuelta a Apps Script si falla o tarda más de 8 s).
  - Ojo, velocidad: mientras `archivos` vaya por Apps Script, el Worker tarda lo que tarde la más lenta de las dos (Base ~1 s, `archivos` = lo que hoy tarda Apps Script sin las partes de pestañas). La ganancia grande llega con KV, y después portando staff, hojas, gastos y finalizados (necesita compartir esas carpetas con la cuenta de servicio).

- **Pasos 5 y 6 armados (22/12, agente de Tano; rama `claude/fase2-copia-rapida`).** Las partes 4a y 4b y el arreglo de los centavos (#55, #56, #57) están publicados.
  - **Copia rápida de 60 s** (`app-corta/copia.js`): en la caché del Worker, **no en KV**. KV puede tardar 60 s en mostrar un cambio y no asegura leer lo recién guardado. La Base cruda es una copia para todos (los permisos se aplican en cada pedido); lo de `archivos` es por persona, bajo la huella del link. `fresco: true` la saltea, la renueva y vuelve a leer la lista de pestañas. Prueba: `prueba-copia.mjs`.
  - **La app** (`public/lectura.js`): apagada de fábrica. En Panel → "Lectura nueva (en prueba)", Tano compara contra la Base real con su propio link y, si da igual, puede prenderla en ese dispositivo. Si una comparación deja de dar igual, se apaga sola. Si falla o tarda más de 8 s, baja por Apps Script y no reintenta por 10 min. Prueba: `pruebas/app/lectura.js`.
  - **Comparación automática frenada:** `corta-respaldos` es privado y GitHub no corre sus Actions por la facturación (falla desde el 21/12 a la tarde, el respaldo de cada 6 h incluido). Su PR #2 (medir la igualdad) espera eso.

- **Abrir al instante (22/12, rama `claude/lectura-al-instante`).** Lo que sale de otros archivos (staff, hojas, gastos, finalizados, liquidaciones) se devuelve con hasta 6 h de antigüedad y `vieja: true`, y se renueva por detrás (`ctx.waitUntil`). La app vuelve a pedir a los 8 s; si sigue viejo, pide fresco. Con esto **no hace falta compartir esas carpetas (DNI y montos) con la cuenta de servicio**.
- **Tano comparó desde varios dispositivos y dio igual (22/12).** Eso prueba su vista; la del equipo está probada solo en el simulador.
- **Comparación del equipo (rama `claude/comparar-equipo`):** Jose, Cam, Abru y Muri comparan desde Más con su propio link y permisos. No les cambia la lectura.

**Próximos pasos:**
- Tano compara varias veces en días distintos; si siempre da igual, una semana prendida solo para él.
- Después, para todo el equipo (sacar el `esTano` de `bajarDatos`).
- Portar staff, hojas, gastos y finalizados solo si, con lo anterior, la primera apertura del día sigue molestando.

## Fase 3 (después): mandar solo lo que cambió
- `datos` con `desde=<marca de tiempo>`: devolver solo filas con "Última modificación" posterior, más las bajas. Requiere marcar fecha de modificación en todas las pestañas que la app lee.

## No hacer
- No embeber la planilla en la app (expone todo, no anda sin señal).
- No darle permiso de Editor a la cuenta de servicio en esta etapa.
- No mover las escrituras (`sync`) fuera de Apps Script.
- No tocar datos reales de la Base sin OK de Tano.
- No pasar claves ni tokens por el chat ni dejarlos en archivos del repo.

## Cómo avisarle a Tano
Al terminar cada fase: qué cambió, cuánto bajó el tiempo de abrir y actualizar (antes y después, con los números de la Fase 0) y qué tiene que probar él.
