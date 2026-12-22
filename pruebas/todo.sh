#!/usr/bin/env bash
# Corre TODAS las pruebas en la compu (o en la sesión del agente), sin gastar minutos de GitHub. Correrlo antes de subir.
#   bash pruebas/todo.sh          → sintaxis, script de la Base, Worker y la app en iPhone, Android y PC
#   bash pruebas/todo.sh rapido   → todo menos la app (para cambios del Worker o del script de la Base)
# La app necesita Playwright: la primera vez, `cd pruebas && npm install && npx playwright install chromium webkit`.
# Si no puede bajar los navegadores, usa un Chrome instalado (CHROME=/ruta, o lo busca solo) y saltea el iPhone (Safari).
set -u
cd "$(dirname "$0")/.." || exit 1
export TZ=America/Argentina/Buenos_Aires
mal=0; paso() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
paso 'Sintaxis'
cat base-operativa/*.js > /tmp/corta-todo.js && node --check /tmp/corta-todo.js || mal=1
for f in app-corta/public/*.js app-corta/demo/*.js; do node --check "$f" || mal=1; done
paso 'Script de la Base (simulador)'; node pruebas/simulador/prueba-base.js | tail -3 || mal=1
[ "${PIPESTATUS[0]}" = 0 ] || mal=1
paso 'Worker'
for f in pruebas/worker/*.mjs; do printf '%-45s ' "$f"; out=$(node "$f" 2>&1); r=$?; echo "$out" | tail -1; [ $r = 0 ] || { echo "$out" | grep FALLA; mal=1; }; done
if [ "${1:-}" != rapido ]; then
  if [ -d pruebas/node_modules/playwright ]; then
    # si Playwright no pudo bajar sus navegadores, usar un Chrome instalado (para Android y PC)
    if [ -z "${CHROME:-}" ] && ! ls ~/.cache/ms-playwright/chromium-* >/dev/null 2>&1; then
      for c in /opt/pw-browsers/chromium-*/chrome-linux*/chrome "$(command -v google-chrome || true)" "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do [ -x "$c" ] && { export CHROME="$c"; break; }; done
    fi
    disp="android pc"; ls ~/.cache/ms-playwright/webkit-* >/dev/null 2>&1 && disp="iphone $disp" || paso 'iPhone salteado: falta Safari (WebKit) de Playwright; lo prueba GitHub'
    for d in $disp; do paso "App en $d"; DISPOSITIVO=$d node pruebas/app/correr.js | grep -E "^(== |FALLA|ROTO|Todo bien|[0-9]+ prueba)" || true; [ "${PIPESTATUS[0]}" = 0 ] || mal=1; done
  else
    paso 'App: salteada (falta Playwright; ver arriba cómo instalarlo)'
  fi
fi
echo; [ $mal = 0 ] && echo 'Todo bien' || echo 'HAY FALLAS'
exit $mal
