/* Corta · Errores de la app en Sentry (proyecto corta-app de la organización corta-producciones).
 * - Solo errores: sin rendimiento (tracing), sin repetición de sesión (replay), sin logs.
 * - sendDefaultPii: false. Además se borra la clave del link personal (#k=…, ?k=…) de toda dirección que se mande,
 *   no se mandan los mensajes de la consola y no va el nombre de la persona: solo el rol (tano / equipo / banda).
 * - Solo en app.cortaproducciones.ar (la demo y las pruebas no mandan nada).
 * - El SDK se sirve desde la app (vendor/sentry.min.js, en el SHELL del service worker): abre igual sin señal;
 *   los errores sin señal se pierden (no se guardan para después).
 */
(function () {
  if (!window.Sentry || location.hostname !== 'app.cortaproducciones.ar') return;
  var limpiar = function (s) { return typeof s === 'string' ? s.replace(/([#?&]k=)[^&#\s"']+/gi, '$1[oculto]').replace(/\/(avance|cal)\/[a-f0-9]{24,64}/gi, '/$1/[oculto]') : s; };
  var limpiarObj = function (o) { if (!o || typeof o !== 'object') return o; Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') o[k] = limpiar(o[k]); }); return o; };
  window.Sentry.init({
    dsn: 'https://f248408b483de7fd23e864f305101cf0@o4512637045243904.ingest.us.sentry.io/4512638113939456',
    sendDefaultPii: false,
    tracesSampleRate: 0,
    release: (document.querySelector('meta[name="corta-version"]') || {}).content || undefined,
    environment: 'produccion',
    beforeBreadcrumb: function (b) {
      if (b.category === 'console') return null; // la consola puede tener datos de la Base
      if (b.data) { b.data = limpiarObj(b.data); }
      b.message = limpiar(b.message);
      return b;
    },
    beforeSend: function (e) {
      if (e.request) { e.request.url = limpiar(e.request.url); delete e.request.cookies; if (e.request.headers) delete e.request.headers.Referer; }
      if (e.message) e.message = limpiar(e.message);
      (e.exception && e.exception.values || []).forEach(function (x) { x.value = limpiar(x.value); });
      delete e.user;
      if (typeof window.__sentryPrueba === 'function') { window.__sentryPrueba(JSON.parse(JSON.stringify(e))); return null; } // solo las pruebas (pruebas/app/sentry.js) lo definen: ven el evento ya limpio y no se manda
      return e;
    }
  });
  try { window.Sentry.setTag('sin_senal', String(!navigator.onLine)); } catch (e) {}
})();
