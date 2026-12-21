---
name: corta-app-dev
description: Reglas para trabajar en la app de Corta (repo corta-operativa: PWA, script de la Base y Worker): editar, probar, publicar y qué no tocar.
---

# Trabajar en la app de Corta (repo corta-operativa)

Usar siempre que haya que cambiar, arreglar o revisar la app de Corta Producciones (app.cortaproducciones.ar), el script de la Base Operativa o el Worker de Cloudflare. La mantienen los dos agentes: si la cambiás, cambiala acá en el repo.

## Antes de empezar
1. Leer docs/traspaso-agente.md (el traspaso vive en el repo) y, si existe, el plan en curso (docs/plan-velocidad-lectura-directa.md).
2. Leer CLAUDE.md y NOVEDADES.md del repo.
3. Repo: Tanotanoira/corta-operativa, en la PC de Tano en D:\Corta Scripts (acceso por las herramientas de escritorio). Partes:
   - base-operativa/: Apps Script de la Base. Todos los .js comparten un solo espacio de nombres: nunca repetir un nombre de función o constante global entre archivos (el simulador lo controla).
   - app-corta/public/: PWA en JS sin framework. sw.js tiene una VERSION que se sube en cada cambio; los archivos nuevos van al SHELL de sw.js y a index.html.
   - app-corta/worker.js: Worker de Cloudflare.
   - pruebas/: simulador de la Base, pruebas de la app (Playwright) y del Worker.

## Flujo
1. `git fetch` y crear la rama desde origin/main: `git checkout -B claude/<tema> origin/main`. El main local puede estar viejo.
2. Editar con scripts de Node en C:\Users\Public\edNN.js que hacen reemplazo exacto (normalizando CRLF).
   - Nunca Set-Content de PowerShell (rompe UTF-8).
   - Nada de `node -e` con comillas en PowerShell.
   - npm desde PowerShell: `cmd /c "npm ..."`.
3. Probar:
   - `cd pruebas; node simulador\prueba-base.js` (tiene que dar "Todo bien").
   - `$env:DISPOSITIVO='pc'|'iphone'|'android'; node app\correr.js <suite>`.
   - `node pruebas\worker\<prueba>.mjs`.
   - En pruebas de la app, para tildar casillas hacer click en la `label`, no `p.check`.
4. Commit como `git -c user.name="Claude (agente de Tano)" -c user.email="noreply@anthropic.com" commit`. Push con `git -c "credential.helper=!gh auth git-credential" push`.
5. Publicar:
   - `gh pr create`, esperar "Pruebas" en verde, `gh pr merge N --squash`.
   - El workflow "Publicar" despliega solo (script y app). Verificar que termine bien.
6. Actualizar docs/traspaso-agente.md con lo hecho y lo que falta.

## Nunca
- Pasar claves, tokens o archivos de clave por el chat, ni guardarlos en el repo. Las claves las carga Tano con `gh secret set` o en el panel de Cloudflare.
- Poner datos de la Base (DNI, montos, teléfonos, mails) en el repo.
- Tocar datos reales de la Base sin OK de Tano. Mails o mensajes: solo borradores.
- Editar base-operativa/Version.js a mano.
- Proponer o construir carga individual de staff: el staff lo cargan solo Tano, el Responsable, el 2° responsable y el road manager.
- Inventar horarios, montos, contactos o condiciones: lo que no esté en una fuente va como [A COMPLETAR].

## Al terminar
Contarle a Tano en voseo, directo: qué cambió, qué tiene que probar él y qué quedó pendiente.
