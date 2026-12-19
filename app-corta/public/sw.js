// Service worker: guarda la app en el teléfono para que abra sin señal. Los datos viven en IndexedDB (app.js).
const VERSION = 'corta-v23';
const SHELL = ['/', '/index.html', '/hoja.js', '/gestion.js', '/app.js', '/tareas.js', '/cierre.js', '/altas.js', '/posteos.js', '/buscar.js', '/invitados.js', '/calendario.js', '/cobros.js', '/mapa.js', '/hdrpdf.js', '/hdrlogos.js', '/vendor/jspdf.umd.min.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // la API (Google) no pasa por acá
  // red primero (para tener siempre la última versión), y si no hay señal, lo guardado
  // con señal floja no esperamos más de 4 segundos: se abre lo guardado
  const conTiempo = new Promise((ok, mal) => { const t = setTimeout(() => mal(new Error('lento')), 4000); fetch(e.request).then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); mal(err); }); });
  e.respondWith(
    conTiempo.then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(u.pathname === '/' ? '/index.html' : e.request, copia)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html')))
  );
});
