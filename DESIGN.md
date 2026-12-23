# DESIGN.md · Sistema de diseño de la app de Corta

App: `app-corta/public/` (PWA offline: `index.html` con los estilos, `app.js` con el render, `sw.js`). Stack: **HTML + CSS + JavaScript sin framework ni build**. Estilos con variables CSS en `:root` y `[data-tema="claro"]`; íconos SVG inline (`ICO` en `app.js`). No se agregan librerías de UI, Tailwind ni fuentes externas sin una razón fuerte: la app tiene que abrir sin señal y rápido en un celular viejo.

## Contexto de uso (manda sobre todo lo demás)
- Se usa **en gira, con una mano, de noche, con poca o ninguna señal**: backstage, ruta, hotel. Lo primero que se ve tiene que responder "¿qué tengo hoy y qué falta?".
- Usuarios: Tano (dueño, ve todo), el equipo de producción y road managers. Español rioplatense con voseo, frases cortas, sin jerga técnica ("Sin señal · 2 por subir", no "Offline · queue: 2").
- Cada dato puede estar **sin subir, subido o en conflicto**: ese estado siempre tiene que ser visible.

## Identidad
- Marca: **Corta Producciones**. Acento único: **naranja Corta `#FF5A1F`** (hover/claro `#FF7A47`, fondo suave `rgba(255,90,31,.14)`). El naranja es de Corta: no se usa para artistas ni para decorar.
- **Modo oscuro por defecto**; modo claro opcional (fila "Pasar a modo claro/oscuro" en Más, se guarda en `localStorage.tema`).
- Alto contraste, superficies planas, jerarquía por tipografía y espacio, no por efectos.

## Tokens
| Token | Oscuro | Claro | Uso |
|---|---|---|---|
| `--bg` | `#0e0e10` | `#f6f6f7` | fondo |
| `--card` | `#18181c` | `#ffffff` | tarjetas |
| `--card2` | `#212126` | `#f1f1f3` | controles, chips neutros |
| `--line` | `#26262c` | `#e6e6ea` | bordes 1px |
| `--tx` | `#f4f4f5` | `#141416` | texto |
| `--mut` | `#9b9ba3` | `#6b6b74` | texto secundario (mín. 4.5:1 sobre `--card`) |
| `--ok` / `--okbg` | `#3ecf8e` | `#178a52` | confirmado, resuelto, al día |
| `--warn` / `--warnbg` | `#f5b83d` | `#9a6b00` | a confirmar, por subir |
| `--bad` / `--badbg` | `#ff6b5e` | `#c23a2e` | falta, error, borrar |

Colores semánticos **solo** con su significado. Avatares de artistas: colores planos de una paleta fija sin naranjas (o foto); "Corta Producciones" usa un cuadrado **negro** con el **isotipo** blanco (antes, naranja con la C; cambio pedido por Tano el 22/12). Los que tienen logo (`LOGOS` en `app.js`, PNG blancos en `public/logos/`, en el SHELL de `sw.js`) lo muestran en vez de las iniciales, sobre un fondo fijo que no cambia entre modo oscuro y claro (así el logo blanco siempre se lee): Corta, cuadrado `#141416`; La Grecia, círculo `#141416`; los dos con borde de 1px `--line`. Para sumar otro artista: su PNG blanco en `logos/`, una línea en `LOGOS` y el archivo en el SHELL.

## Tipografía
- Stack del sistema, a propósito (cero descargas, nítida en cada plataforma): `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`, con `-webkit-font-smoothing: antialiased`.
- Escala: 11 (etiquetas en mayúscula, tracking .12em, peso 800) · 13 (secundario) · 15 (base) · 17 (título de tarjeta destacada) · 22 (título de pantalla, peso 750–850, tracking −.4px). Fechas grandes (día del mes) 22 peso 850.
- Números (montos, fechas, conteos): `font-variant-numeric: tabular-nums`. Montos con formato `$ 1.234.567`.
- Nunca menos de 11px. Nunca texto en gris sobre gris sin chequear contraste.

## Espacio, forma y movimiento
- Escala de 4px: 4 · 8 · 12 · 16 · 20 · 24. Padding de tarjeta 13–14px; separación entre tarjetas 10px.
- Radios: tarjetas 16 · controles 11 · chips 7 · avatares círculo (Corta: cuadrado 30%).
- Sombras: ninguna difusa. Solo borde de 1px (`--line`) y, en claro, `0 1px 2px rgba(0,0,0,.05)`. El desenfoque de fondo se usa únicamente en header y barra de navegación fijos.
- Movimiento mínimo y con función (estado "Sincronizando" que late). Respetar `prefers-reduced-motion`.

## Layout
- **Celular primero**: una columna, barra de navegación abajo (íconos + texto, alcance del pulgar), header pegajoso con el estado de sincronización siempre visible.
- **PC ≥ 900px**: menú lateral de 210px, lista de fechas a la izquierda (330–420px) y detalle del show a la derecha, con scroll propio.
- Áreas táctiles ≥ 44×44px. Respetar `env(safe-area-inset-*)` (iPhone).

## Componentes (ya existen en `app.js` y `hoja.js`; reutilizar antes de crear)
> La lista puede quedar atrás del código (pantalla Hoy, vista por gira, show en pestañas y editor de hoja de ruta se sumaron el 19/12): ante la duda, manda lo que está en `app.js` / `hoja.js` y se actualiza esta sección.
- **Estado (pill del header)**: Al día (verde) · N por subir (ámbar) · Sincronizando (azul, late) · Sin señal (gris). Tocarlo sincroniza.
- **Tarjeta de fecha**: día grande + día de semana · avatar · venue (t1) · artista y ciudad (t2) · chips (estado, gira, formato, "⏳ sin subir") · barra de % listo.
- **Próxima fecha**: tarjeta destacada con la cuenta regresiva ("En 17 días"), solo en celular.
- **Filtros**: chips horizontales con avatar por categoría (artistas de management + "Corta Producciones").
- **Detalle del show**: cabecera con avatar grande · datos clave en filas clave/valor · links · Staff por puesto (varias personas, selector de confirmación, ✕) · Requisitos con chip semántico · Contactos (Llamar / WA) · Hoja de ruta en texto (se lee sin señal).
- **Pendientes** (`gestion.js`): tarjeta por grupo (Técnica, Comunicación y logística, Administrativo) · círculo para marcar con un toque (punteado con + = staff: abre el puesto para elegir persona, confirmar o "no lleva") · panel con estado, fecha límite, responsable y nota. Rojo solo si venció.
- **Calendario** (`gestion.js`): mes con un punto por show del color del artista (hueco = a confirmar), raya gris = viaje, borde rojo = choque; siempre con leyenda.
- **Ficha de lugar** (`gestion.js`): dirección, acceso, contacto técnico y notas; reutiliza `ficha()` de `hoja.js`.
- **Lo importante** (`gestion.js`): primera tarjeta del Resumen con notas, contacto clave y, solo para Tano, arreglo y pago.
- **Contacto** (`contactoHtml`): nombre, rol, notas y Llamar / WhatsApp / Mail; se edita en el lugar. Sin teléfono ofrece cargarlo.
- **Tilde de gira** (`.tilde`): copia lo que se guarda a las otras fechas de la gira; nunca pisa lo que otra persona ya cargó en staff.
- **Seguro por persona** (`chipSeguro`): Asegurado · Seguro pedido · Seguro sin pedir · Faltan datos. Nunca muestra DNI ni nacimiento.
- **Altas y bajas** (`altas.js`): "+ Nueva" en Fechas abre la pantalla de alta (Fecha suelta / Gira, varias fechas por gira); "+ Sumar fecha" y "Eliminar gira" en Por gira; "Eliminar fecha" al pie del detalle (solo Tano o el Responsable, con confirmación). Lo que no se subió se ve con "⏳ sin subir" y se puede descartar. Una fecha suelta se pasa a una gira desde su detalle ("Pasar a una gira": una del mismo artista o una nueva) o desde "Sumar fecha" de la gira.
- **Posteos** (`posteos.js`): sección propia con Próximos (por día, atrasados en rojo) y Calendario aparte del de fechas (punto por posteo con el color de la cuenta; hueco = sin publicar). Fila de posteo: miniatura 56px · hora y cuenta · primera línea del copy · chips (Programado / Publicado / Sin publicar, formato). Detalle con imagen, copy con "Copiar copy", colaboradores y "Marcar publicado". En Hoy solo aparece "Para postear hoy" si ese día hay posteos programados.
- **Header**: logo · título · estado · lupa (Buscar en todo: fechas, giras, staff, contactos, lugares y posteos; atajo "/" en PC) · Más.
- **Fechas**: segmento Lista · Calendario · Por gira · Finalizados (Finalizados ya no está en la barra de abajo).
- **Deshacer** (`toast(msg, deshacer)`): las acciones chicas y reversibles (sacar a alguien del staff, "no lleva", marcar varios pendientes) se hacen sin preguntar y muestran "Deshacer" 6 segundos. Borrar fechas o giras sigue pidiendo confirmación.
- **Borradores**: el alta de fechas/giras y el posteo nuevo se guardan solos mientras se escriben; al volver se ofrecen con "Empezar de cero".
- **Sin dato**: lo que falta se muestra como `[A COMPLETAR]` (lugar: `Lugar [A COMPLETAR]`); "A confirmar" solo cuando el estado del show lo dice.
- **Posteos en PC**: lista y detalle en dos columnas, como Fechas.
- **Invitados** (`invitados.js`, pestaña del show): Invitados y Prensa en dos listas A→Z con el total de personas (con acompañantes) · fila con nombre +N, de parte de / medio y chip (Confirmado / Pendiente / No va tachado) · formulario en el lugar · "Copiar lista" (anda sin señal) y "Exportar a Sheets" (una planilla por show, siempre la misma). En PC ancha, las dos listas lado a lado.
- **Sumar a mi calendario** (`calendario.js`, en Más): link personal de solo lectura con botones para Google Calendar y para iPhone/Mac/Outlook (webcal), "Sumar mis posteos", copiar y renovar. Explica que los shows a cargo ya llegan como invitación por mail.
- **Cobro del show** (`cobros.js`, en el Resumen; solo Tano y producciones propias): seña y saldo con monto, vencimiento y "Cobré la seña / el saldo" con Deshacer; chip de vencimiento (rojo solo si venció) y estado Sin cobrar / Parcial / Cobrado calculado solo. En Hoy, "Cobros que vencen" (vencidos y próximos 7 días).
- **Viajes y hotel como datos** (`hoja.js`): en cada día de la hoja de ruta, tramos (Vuelo/Micro/Van/Auto/Tren, número, desde → hasta, sale/llega, reserva con "Copiar", quiénes viajan) y hotel con check-in, check-out y reserva. Salen en la hoja, en "Compartir día" y en el Mapa del día.
- **Mapa del día** (`mapa.js`, en Hoy): los lugares del día en orden (encuentro, viajes, hotel, horarios con dirección, lugar) con "Cómo llegar" a cada uno, "Recorrido en Google Maps", el mapa solo si se pide y hay señal, y "Cerca del lugar" (farmacia, comida, cajero, estacionamiento, súper, guardia).
- **Lectura nueva** (`lectura.js`: Tano en el Panel; el equipo en Más, sin la tilde): última comparación con chip Iguales / N diferencias, tiempos, "Comparar ahora" y tilde para usarla en ese dispositivo.
- **Accesos del equipo** (`accesos.js`, solo Tano): en Datos del show, "También con acceso" con el panel de tildes (una por persona, y "Para toda la gira"). En Equipo, "+ Sumar persona" y "Dar de baja" (con confirmación).
- **Guía de la primera vez** (`guia.js`): se abre sola la primera vez que alguien entra en un dispositivo y después desde Más → "Cómo se usa la app". Recorre las pantallas reales marcando dónde está cada cosa, según el rol (Tano, equipo, banda). Un título y una o dos frases por paso; siempre se puede saltar; nunca cambia datos.
- **Bandas** (`bandas.js`, en Más, todo el equipo): "+ Añadir banda" y sus integrantes fijos, con chip Datos completos / Faltan datos. Nunca muestra DNI ni nacimiento. Errores al lado del campo.
- **Mis bandas** (`misbandas.js`, solo Tano; en PC en el menú, en el celular en Más): selector de banda con avatar y cuatro pestañas. Archivos (carpetas de Drive de la banda, vacías marcadas, rider con chip Vigente, carpetas compartidas por otros y archivos sueltos) · Merch (vendido, deuda con el proveedor, por show, + Venta / + Proveedor / Cargar lo cobrado) · Tarifas (vigente e historial por persona, acuerdos) · Prensa (gráfica por show, lanzamientos con sus pasos, notas, contactos). Cada una con "Abrir planilla". Anda sin señal con lo último bajado.
- **Quién entró** (`persona.js`): Más muestra "Entraste como X" con "Cambiar de link". Si se abre el link de otra persona en un dispositivo que ya es de alguien, se pregunta antes de cambiar (la opción principal es seguir como estabas). Sin fechas, lo dice con el nombre.
- **De quién es el show** (alta): Corta Producciones / Management (Tano, también Booking). Corta: Show propio o Festival propio. Management: banda de la lista, con "+ Añadir banda".
- **Banners**: avisos que requieren acción (instalar en iPhone, conflictos). No para decorar.

## Prohibido (estética genérica de IA y errores comunes)
- Fondos blancos planos con degradados violeta/azul, "glassmorphism" en todo, sombras difusas grandes sin función, bordes de colores de arcoíris.
- Tipografía sin configurar (tamaños por defecto, pesos al azar, interlineado sin definir) o fuentes web decorativas.
- Emojis como íconos de navegación o de interfaz (se aceptan ⏳ y ✕ como marcas de estado puntuales). Íconos: SVG de trazo 1.9, 24px, `currentColor`.
- Héroes, ilustraciones de relleno, textos de marketing, "¡Bienvenido!" gigantes: es una herramienta de trabajo.
- Información escondida en hover (no hay hover en el celular) o acciones destructivas sin confirmación.
- Texto que no esté en español rioplatense con voseo.

## Checklist antes de publicar un cambio visual
1. Se ve bien en 390×844 (iPhone) y en 1280×800 (PC), en oscuro y en claro (capturas con Playwright).
2. Con la app sin señal: abre, muestra los datos guardados y el estado "Sin señal".
3. Contraste AA en texto y chips; áreas táctiles ≥ 44px.
4. Subir la versión del service worker (`VERSION` en `sw.js`) cuando cambian `index.html` o `app.js`.
