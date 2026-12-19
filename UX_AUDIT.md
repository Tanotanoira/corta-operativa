# Auditoría UX/UI · App de Corta — 2ª ronda (uso en gira, sin señal, roles)

**Fecha:** 19/12/2026, 05:20 · **Herramienta:** Playwright (Chromium) + axe-core, script `auditoria/auditar2.js` (35 capturas en `auditoria/capturas2`, no se suben a GitHub).
**Entorno:** la demo con datos inventados y **service worker activo** (`set DEMO_SW=1 && node app-corta/demo/server.js`). No se tocó la Base real: así se pudo marcar pendientes y editar la hoja de ruta sin señal sin ensuciar shows reales. Contabilidad y Finalizados además se revisaron en la app real con los datos de Tano (solo lectura).
**Contexto evaluado:** celular con una mano, en movimiento, backstage oscuro, señal mala o nula. Objetivo: que nadie pregunte "¿qué falta?" ni "¿a qué hora es?".
**1ª ronda (más temprano el mismo día):** resuelta y publicada; resumen al final.

---

## Resultado en números

| Chequeo | Resultado |
|---|---|
| Primera carga hasta ver Hoy (demo, red local) | 0,2 s. Con datos reales la primera bajada tarda ~13 s (se ve el esqueleto). |
| Recarga **sin señal** hasta ver Hoy | 0,02 s: el service worker y lo guardado en el celu levantan todo, sin pantallas rotas. |
| Cambios sin señal | Tildar un pendiente y editar la hoja de ruta quedan en "Por subir" (2), con aviso; al volver la señal se suben solos. |
| Textos `undefined` / `null` / `NaN` | 0 en todas las vistas. |
| Scroll horizontal de página | 0. La matriz de gira con 3 fechas entra justa (332/332 px); con más fechas scrollea dentro de la tarjeta con la primera columna fija. |
| axe WCAG A/AA | 1 problema: texto del botón activo de la barra en **modo claro**. |
| Tocables de menos de 44×44 | 5 tipos, todos fuera de los flujos principales. |

**Bug encontrado y arreglado en el momento:** con señal lenta la app podía quedarse en "Cargando…" (arrancaba antes de terminar de bajar `cierre.js`). Ahora `inicio()` espera a que carguen todos los scripts (`app.js`, último renglón).

---

## Diagnóstico por pantalla

**Hoy** — Bien: en menos de 3 segundos se lee qué show viene, cuándo y cómo está el staff; el día del show, la tarjeta dice lo próximo con cuenta regresiva y el cronograma marca lo hecho y lo que sigue. Problemas: en iPhone sin instalar y sin señal se apilan **dos avisos** (instalar + sin señal) que empujan todo ~240 px; en PC la columna izquierda queda corta.

**Pendientes** — Bien agrupado y lo de gira junto ("2 fechas"); el círculo responde en 46 px. Problema: cuando el staff vencido de un mismo show son 4 puestos, son 4 renglones casi iguales; conviene "Staff de Club Muestra · 4 puestos".

**Fechas / Detalle del show** — Lista, calendario y matriz se leen bien. Problemas: en Staff el **teléfono** es un link de 17 px de alto; en la Hoja de ruta, "Google Maps / Waze" son links angostos (31 px) y el chip "Sin terminar" mide 40 px; en el editor, ↑ y ✕ miden 40 px y los atajos (Salida, Llegada…) 35 px de alto.

**Finalizados** — Bien: contadores que filtran, nota del parcial visible, nota obligatoria si es parcial. En la app real: 6 shows, sin filas de ejemplo.

**Contabilidad** — Bien en el celu. En PC las tablas quedan muy estiradas (4 columnas en 1100 px).

**Gastos** — Bien tras la 1ª ronda. Para el road manager aparece directo en la barra.

**Por subir** — Claro: cambios con hora y "Subir ahora". Se llega tocando la pastilla o desde ⋯.

**Cabecera (todas)** — Con señal mala la pastilla crece ("Sin señal · 2 por subir") y **corta el título** ("Pendi…", "Fecha…", "Por subir" en dos líneas).

## Roles y reglas de negocio (código + interfaz)

- La Base filtra por persona en `datosApp_` (`base-operativa/Api.js`, `asignados_`). La demo no filtra por persona: esto se verificó en el código.
- **Road manager:** barra Hoy · Pendientes · Fechas · Finalizados · **Gastos** directo. No ve Contabilidad ni liquidaciones (`liquidacionVisible_` en `Personas.js` es falso para artistas con road manager; `contaApp_` en `Cierre.js` solo devuelve producciones propias). No aparecen botones ni pantallas vacías.
- **Productor del equipo:** ve Contabilidad solo si es responsable de alguna producción que no sea management (`yo.conta`), y ahí solo sus shows y "Para vos"; marca el cobro solo de esas (`opCobro_`).
- **Dueño:** todo; "Arreglo" y "Pago" marcados "(solo Tano)".
- **[A COMPLETAR]:** contactos, hoja de ruta y Finalizados lo usan. Lugar o fecha faltantes dicen "A confirmar", que en el negocio significa otra cosa. Recomendación: "A confirmar" solo cuando lo dice el Estado; si el dato falta, `[A COMPLETAR]` (`app.js` `vistaShow`, `tarjeta`; `tareas.js` `vistaHoy`, `cardAhora`).

## Ergonomía en gira

| Elemento < 44 px | Medida | Dónde | Cambio |
|---|---|---|---|
| Teléfono del staff | 79×17 | Show › Staff | `app.js` `puestoHtml`: el link `tel:` como botón "Llamar" de 44 px |
| Google Maps / Waze | 31×44 | Hoja de ruta | `index.html` `.mapas a{padding:0 10px}` |
| Chip "Sin terminar / Lista" | 90×40 | Hoja de ruta | `.hcab .est{min-height:44px}` |
| ↑ y ✕ del editor | 40×45 | Editor de hoja | `.ed .ac .btn{min-width:44px}` |
| Atajos (Salida, Llegada…) | 35 alto | Editor de hoja | `.rapidos .chip{min-height:44px}` |
| Círculos de tildar | 26 (zona 46) | Pendientes | Bien: el `::after` agranda la zona. |

**Lectura en oscuridad:** el contraste está bien (texto `#f4f4f5` sobre `#0e0e10`, gris 6:1). El problema es el **tamaño**: fechas de la tira, chips y detalles van en 11–12 px; a un brazo de distancia en backstage cuesta. Subir a 13 px `.t2`, `.chip`, `.tira small`, `.tarea .cu span` (`index.html`).

**Sin señal:** sólido. Mejorable: no repetir el cartel grande en cada pantalla; con la pastilla y el aviso al guardar alcanza.

**Tablas en el celu:** la matriz scrollea dentro de la tarjeta con la primera columna fija. Para giras de 5+ fechas: filtro "solo lo que falta".

---

## Hallazgos con archivo y lugar

| # | Mejora | Archivo · lugar |
|---|---|---|
| 1 | Título cortado por la pastilla | `index.html`: ocultar `header h1 small` en < 400 px y limitar `#estado`; `app.js` `render()`: pastilla corta ("Sin señal · 2") |
| 2 | Dos avisos apilados | `app.js` `render()`: cartel de sin señal una vez por sesión o solo en Por subir |
| 3 | Barra activa en modo claro | `index.html`: `[data-tema="claro"] nav button.on{color:var(--n2)}` |
| 4 | Tocables chicos | `index.html` (`.mapas a`, `.hcab .est`, `.ed .ac .btn`, `.rapidos .chip`) y `app.js` `puestoHtml` |
| 5 | Texto chico para backstage | `index.html`: `.t2`, `.chip`, `.tira small`, `.tarea .cu span` a 13 px |
| 6 | Staff vencido repetido por puesto | `tareas.js` `gruposTareas()` |
| 7 | "A confirmar" vs `[A COMPLETAR]` | `app.js` `vistaShow`, `tarjeta`; `tareas.js` `vistaHoy`, `cardAhora` |
| 8 | Contabilidad estirada en PC | `index.html`: grid de 2 columnas o `max-width` para `.tabla` en ≥ 900 px |
| 9 | Matriz de gira larga | `app.js` `vistaGiras()`: filtro "solo lo que falta" |
| 10 | Primera bajada de ~13 s | `base-operativa/Api.js` `datosApp_`: abre cada planilla de staff en cada bajada; cachear por archivo o bajar staff solo de los próximos 30 días |

## Top 5 Quick Wins

1. Barra activa legible en modo claro (único error de axe que queda).
2. Un solo aviso de "sin señal" (pastilla + aviso al guardar).
3. Título que no se corte (pastilla corta, subtítulo oculto en celus angostos).
4. Todo a 44 px (teléfono del staff como "Llamar", Maps/Waze, chip de la hoja, editor).
5. Detalles a 13 px para leer en backstage.

---

## 1ª ronda (resuelta y publicada el mismo día)

Contraste de botones (naranja `#CC4410`), avatares y modo claro; tocables principales a 44 px; Gastos con etiquetas, botón de foto propio y error en el campo; títulos de pantalla y encabezados en orden; aviso de iPhone corto y descartable; staff en dos líneas; Pendientes con rojo solo en el chip y "+" para staff; esqueleto de carga; "Para resolver" en Hoy de PC. axe pasó de 72 problemas a 1.
