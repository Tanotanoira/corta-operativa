# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Tano (Ignacio Tanoira)**, dueño de Corta Producciones (CABA): productor de eventos y manager de artistas (La Grecia, Jero Jones, Catalina Ammaturo; también booking de otros). Ve todo: fechas, staff, gastos, arreglos y liquidaciones.
- **Equipo de producción** (Jose, Cam, Abru, Muri): ven solo los shows y giras donde son responsables o road manager; cargan requisitos, staff y logística.
- **Road manager** de un artista (hoy Jose para La Grecia): ve todas las fechas de ese artista y carga sus gastos con foto del ticket; no ve liquidaciones ni arreglos.
- Situación: **en gira, mayormente desde el celular**, con una mano, a cualquier hora, con poca o ninguna señal (ruta, backstage, Uruguay). También desde la PC en la oficina.

## Product Purpose
Herramienta interna de la operativa de shows y giras de Corta: saber qué hay hoy y qué falta en cada fecha (staff, seguros, rider, backline, traslados), confirmar el staff por puesto, leer la hoja de ruta y cargar gastos, sin perder nada aunque no haya internet. Éxito: que nada se olvide ni se pise, y que el equipo no dependa de Tano ni de una compu.

## Positioning
Está conectada a la Base Operativa de Corta (Google Sheets) y a sus reglas propias (staff y seguros por show, partes iguales de La Grecia, road manager, liquidaciones privadas), funciona offline y Tano la puede modificar. Por eso la eligió en lugar de Bandit, que ya usa con La Grecia pero no puede adaptar.

## Operating Context
- Fuente de verdad: "Corta Producciones – Base Operativa" (Sheets) con Shows, Giras, Contactos, Base de staff; planillas de staff y seguro por show, hojas de ruta (Docs), liquidaciones (solo Tano).
- La app se instala desde un link personal por persona (funciona como contraseña). Se usa junto a WhatsApp, Google Calendar (calendario "La Grecia") y Drive.
- Seguros de accidentes personales por evento con Bruk & Bruk; Vorterix pide pólizas 72 h antes.

## Capabilities and Constraints
- Fechas por artista y "Corta Producciones" (eventos de la productora) aparte; giras con varias fechas; detalle con requisitos, contactos, hoja de ruta y staff.
- Staff: varias personas por puesto (Productor de campo, Sonidista, Monitorista, Luces, Stage, Fotógrafo); confirmar, sacar, "no va". Urgente desde 30 días antes del show.
- Offline obligatorio: todo se guarda en el teléfono; cada cambio va a una cola con id único y se sube solo al volver la señal; conflictos para decidir; nada se pierde ni se duplica. En iPhone tiene que estar instalada en la pantalla de inicio.
- Privacidad: arreglos y liquidaciones solo Tano; en shows de Producción el responsable puede ver la liquidación; road manager solo carga gastos.
- Técnica: PWA estática (HTML/CSS/JS sin framework) en Cloudflare; motor en Google Apps Script; publicación automática desde GitHub.
- Lo que no está en ninguna fuente se muestra como [A COMPLETAR]; nunca se inventan horarios, montos ni contactos.

## Brand Commitments
- Nombre: Corta Producciones ("Corta"). Color de marca: naranja `#FF5A1F`, reservado para Corta.
- Modo oscuro por defecto, con opción de claro.
- Voz: español rioplatense con voseo, directo, sin vueltas ni jerga técnica.
- Cada artista con su avatar (foto cuando Tano la mande; si no, iniciales).

## Evidence on Hand
- Datos reales en la Base (fechas 2027 de La Grecia, giras G01–G08). Fotos de artistas: pendientes (las manda Tano). No hay testimonios ni métricas: no inventar.

## Product Principles
1. Nada se pierde: el estado de cada dato (sin subir, subido, en conflicto) siempre visible.
2. Lo urgente primero: qué hay hoy y qué falta, en dos segundos y con una mano.
3. La Base manda: la app no pisa datos ni inventa información.
4. Cada uno ve lo suyo: permisos claros por rol, lo privado queda privado.
5. Simple y modificable: Tano puede pedir cambios desde el celular y se publican solos.

## Accessibility & Inclusion
Uso nocturno y con una mano: contraste AA, áreas táctiles de 44 px como mínimo, texto de 11 px o más, sin depender del hover.
