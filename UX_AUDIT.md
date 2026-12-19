# Auditoría UX/UI · App de Corta (app.cortaproducciones.ar)

**Fecha:** 19/12/2026 · **Método:** Playwright (Chromium) recorriendo la app como usuario real en escritorio (1440×900) y celular (390×844, iPhone), 40 capturas + axe-core (WCAG 2 A/AA) en cada pantalla + chequeos propios (scroll horizontal, tamaño de botones, textos cortados, foco con teclado).
**Sobre qué:** la demo con datos inventados (`node app-corta/demo/server.js`), que es el mismo código publicado. No la app real: Playwright abre un navegador limpio sin link personal, y así se pudieron forzar errores, estados vacíos y modo sin señal sin tocar la Base.
**Objetivo del usuario:** ver qué pasa hoy, resolver lo que falta de cada show y cargar gastos/staff, muchas veces sin señal.
**Público:** equipo de producción y road manager, desde el celular, de gira, con señal mala y poco tiempo.
**Cómo repetirla:** `node app-corta/demo/server.js` y en otra terminal `node auditoria/auditar.js` (capturas en `auditoria/capturas`, no se suben a GitHub).

---

## Puntaje

| Área | Puntaje | Por qué |
|---|---|---|
| Claridad visual | **7/10** | Jerarquía clara en Hoy, Calendario y Por gira; los botones principales naranjas no llegan al contraste mínimo, Pendientes está todo en rojo y no hay título de pantalla. |
| Flujo de usuario | **7/10** | Lo principal está a 1–2 toques y funciona sin señal; errores solo con un aviso abajo que queda pegado, y "Por subir" quedó escondido en la pastilla. |
| Responsive | **8/10** | Sin scroll horizontal en ninguna pantalla (390 ni 1440); el renglón de cada persona en Staff queda apretado en el celu y la columna izquierda de Hoy en PC queda vacía. |
| Accesibilidad | **5/10** | Contraste insuficiente en botones naranjas, avatares y modo claro; formulario de Gastos sin etiquetas asociadas; muchos botones de 29–36 px (mínimo 44); encabezados saltan de h1 a h3. El foco con teclado sí se ve bien. |

---

## Hallazgos críticos (rompen o confunden)

1. **Botones naranjas con texto blanco: contraste 3,1:1 (mínimo 4,5:1).** En todas las pantallas: "Hoja de ruta", "Cómo llegar", "Guardar gasto", "Copiar mi link", número de vencidos en la barra. De día, al sol y en la ruta, es lo primero que deja de leerse. *Componentes: `.btn.p`, `.accesos .pri`, `.badge`, `.diah`.*
2. **Formulario de Gastos.** Show, Pagó y Fecha no tienen etiqueta asociada (axe: crítico). Si se manda vacío, solo aparece "Completá concepto y monto." en un aviso abajo durante 4 segundos (corrección: en la primera versión de este informe decía que quedaba pegado; no, se va solo) y el campo que falta no se marca. El botón de foto es el nativo del navegador ("Choose File / No file chosen", en inglés en PC). El monto muestra "0" como si fuera un valor. *Pantalla: Gastos.*
3. **Botones chicos en acciones frecuentes (menos de 44 px).** "+ Agregar", "Convocar", "Copiar", "Renovar", botones de Choques de agenda y "Sin responsable" (29 px de alto); el selector de tema (36 px); la pastilla de estado (30 px), que ahora es **la única entrada a "Por subir"**. Con el pulgar, en un micro, se erra. *Componentes: `.btn.s`, `#estado`, `#tema`, `.volver`.*
4. **Banner de iPhone ocupa ~20% de cada pantalla.** Antes de instalar la app en Safari aparece arriba de todo en Hoy, Pendientes, Fechas, Gastos y el show. Es la primera impresión de cada persona del equipo nueva. *Pantallas: todas, solo iPhone sin instalar.*
5. **Modo claro con textos que casi no se leen.** "HOY" de la tira de días (2:1), el naranja sobre fondo durazno del banner y de la tarjeta del próximo show (2,5:1). *Pantalla: Hoy en modo claro.*

## Fricciones de UX y microcopy

- **Pendientes, todo en rojo.** Cuando hay muchos vencidos, el rojo deja de priorizar; además cada renglón repite "venció hace X días" en dos líneas. Sugerencia: rojo solo en el chip "Vencido" y el texto de detalle en gris.
- **"?" y "○" no se explican solos.** El círculo marca resuelto y el "?" abre para elegir persona; la ayuda está en letra de 12 px arriba a la derecha. Sugerencia: "+" (o un ícono de persona) para staff, y que el primer uso muestre una línea de ayuda.
- **Pestañas del show "Resumen 2 · Staff 1":** el número no dice qué cuenta. Sugerencia: punto rojo o "2 faltan".
- **Sin título de pantalla.** Arriba siempre dice "Corta"; el nombre de la pantalla solo está en la barra de abajo. Los lectores de pantalla saltan de h1 ("Corta") a h3. Sugerencia: título "Hoy", "Pendientes", "Fechas"… en la cabecera (h1) y las secciones en h2.
- **Staff en el celu:** nombre, teléfono, "Faltan datos para el seguro", Convocar, el desplegable y la ✕ en un mismo renglón: el nombre y el teléfono se parten en 2–3 líneas. Sugerencia: nombre y estado arriba, acciones abajo.
- **"Sin señal":** la pastilla lo dice, pero no que se puede seguir trabajando. Sugerencia: "Sin señal · se guarda en el celu".
- **Carga inicial:** con datos reales la primera bajada tarda ~13 s y solo se ve el texto "Bajando tus fechas…". Sugerencia: esqueleto de tarjetas y lo guardado primero.
- **Fecha del gasto en formato mm/dd** en Chrome de PC (12/19/2026). En el celu sale bien.
- **PC, pantalla Hoy:** la columna izquierda queda casi vacía y el staff a la derecha. Sugerencia: cronograma/próximo show a la izquierda y staff + pendientes debajo, o 3 columnas.
- **Avatares:** iniciales blancas sobre violeta/rojo a 9–11 px no llegan al contraste. Menor (son decorativos y el nombre está al lado): se puede marcar `aria-hidden`.

## Lo que está bien (no tocar)

- Sin scroll horizontal ni elementos fuera de pantalla en ninguna vista.
- Foco con teclado visible (contorno naranja de 2 px).
- Calendario mensual y matriz "Por gira": se entienden de un vistazo.
- Estado vacío de búsqueda claro ("Nada coincide con la búsqueda") y la cruz para borrar.
- Funciona sin señal y avisa en la pastilla; los cambios quedan en cola.
- Sin errores de JavaScript en la consola (el único aviso es el service worker, que la demo no sirve a propósito).

---

## Plan de acción priorizado

### Quick wins (CSS y textos, menos de una hora en total)

1. **Contraste de los botones naranjas:** fondo naranja más oscuro solo en botones (≈ `#D9480F`, 4,6:1 con blanco) o texto negro sobre el naranja actual. El naranja de marca queda para íconos, bordes y detalles. *Decisión de marca: elegir una de las dos.*
2. **Todos los botones a 44 px mínimo:** `.btn.s`, `#estado`, `#tema`, `.volver`, botones de Choques y Sin responsable.
3. **Gastos:** `for=` en las etiquetas de Show, Pagó y Fecha; placeholder del monto vacío; botón propio "Sacar foto del ticket"; el aviso de error se va solo y el campo que falta queda marcado en rojo con foco.
4. **Pendientes:** detalle en gris y rojo solo en el chip; "+" en vez de "?" para staff.
5. **Modo claro:** color de "HOY" y de los textos naranjas sobre fondo claro con contraste ≥ 4,5:1.
6. **Pastilla:** "Sin señal · se guarda en el celu".
7. **Avatares** `aria-hidden="true"`.

### Mejoras estructurales (para hacer juntos después de que apruebes)

1. **Título de pantalla en la cabecera** (h1 con el nombre de la vista) y encabezados en orden en todas las pantallas.
2. **Banner de iPhone:** una sola vez, compacto y descartable, solo en Hoy; después un recordatorio chico en Equipo.
3. **Renglón de staff en el celu:** rediseño en dos líneas (persona + estado / acciones) y botones de 44 px.
4. **Validación de formularios unificada:** error junto al campo, `aria-invalid`, aviso que se va solo; aplicar en Gastos, contactos, ficha del lugar y editor de la hoja de ruta.
5. **Carga inicial:** esqueleto de tarjetas mientras baja todo y mostrar primero lo guardado en el celu.
6. **Hoy en PC:** reacomodar en 2–3 columnas para no dejar media pantalla vacía.
7. **Pestañas del show:** reemplazar el número por un indicador que se entienda ("2 faltan" o punto rojo).

---

## Resultado después de los cambios (19/12, aprobados por Tano: todo, con naranja más oscuro)

Misma auditoría, mismas pantallas (46 capturas, ahora con Finalizados, Contabilidad y el menú Más).

| | Antes | Después |
|---|---|---|
| Problemas de accesibilidad (axe) | 72 de contraste + etiquetas faltantes + orden de encabezados | 0 (el último, un chip amarillo en modo claro, corregido después de la corrida) |
| Botones de menos de 44 px | ~40 distintos | 0 (quedan solo los círculos de tildar, que miden 26 px pero responden en 46 px) |
| Scroll horizontal | no | no |

Hecho:
- Naranja de botones `#CC4410` (4,8:1 con blanco); el naranja de marca `#FF5A1F` queda para logo, bordes y detalles. Avatares con los mismos tonos más oscuros. Modo claro: naranja de texto `#A8360A`, gris, verde y amarillo más oscuros.
- Todo lo tocable mide 44 px o más.
- Gastos: etiquetas asociadas, botón propio "Sacar o elegir foto", monto con ejemplo; el error marca el campo en rojo, dice qué falta y lleva el foco.
- Mismo aviso de error en staff ("Poné el nombre") y contactos.
- Título de cada pantalla arriba (Hoy, Pendientes, Fechas…) y encabezados en orden (h1 → h2 → h3).
- Aviso de iPhone: corto, solo en Hoy y con "Ahora no" (vuelve en 7 días).
- Staff en el celu en dos líneas (persona arriba, acciones abajo).
- Pendientes: detalle en gris, rojo solo en el chip; "+" para elegir persona.
- Pestañas del show con número en globo rojo y texto para lectores ("2 por resolver").
- Sin señal: la pastilla lo dice y aparece una línea "lo que cargues queda guardado en el celu".
- Carga inicial con esqueleto de tarjetas.
- PC: Hoy suma "Para resolver" en la columna derecha.

Pendiente (menor): la fecha del gasto se ve mm/dd en Chrome de PC con Windows en inglés (lo decide el navegador; en el celu sale bien).
