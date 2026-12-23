/* Simulador de Google Apps Script para probar el código de base-operativa/ SIN tocar la Base real.
 * Hojas en memoria (valores, fórmulas, links, validaciones), Drive, propiedades, calendario y mails falsos.
 * Lo que el código pide y no está simulado (formatos, protecciones, agrupaciones) responde sin hacer nada
 * y queda anotado en sim.noop, para saber qué no se está probando.
 * Uso: const sim = require('./gas'); const g = sim.crear({ tz }); vm.runInContext(código, g.contexto); */
'use strict';
const vm = require('vm');
const crypto = require('crypto');

function crear(op = {}) {
  const tz = op.tz || 'America/Argentina/Buenos_Aires';
  const registro = { mails: [], noop: new Set(), triggers: [], eventosCal: {}, archivos: {} };
  let nId = 1;
  const nuevoId = p => p + String(nId++).padStart(6, '0') + 'x'.repeat(30);

  /* ---------- formato de celdas ---------- */
  const fmtFecha = (d, f) => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
    const g = t => (p.find(x => x.type === t) || {}).value;
    const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const dow = new Date(d.toLocaleString('en-US', { timeZone: tz })).getDay();
    return f.replace(/yyyy/g, g('year')).replace(/yy/g, g('year').slice(2)).replace(/MM/g, g('month')).replace(/dd/g, g('day'))
      .replace(/HH/g, g('hour') === '24' ? '00' : g('hour')).replace(/mm/g, g('minute')).replace(/ss/g, g('second')).replace(/EEEE/g, dias[dow]).replace(/EEE/g, dias[dow].slice(0, 3));
  };
  const mostrar = (v, nf) => {
    if (v === null || v === undefined || v === '') return '';
    if (v instanceof Date) {
      const f = (nf || 'dd/mm/yyyy').replace(/m{2}(?=\/|$)/i, 'MM').replace(/mm\/yyyy/, 'MM/yyyy');
      return fmtFecha(v, /hh/i.test(nf || '') ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy');
    }
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    return String(v);
  };

  /* ---------- objetos genéricos: lo no simulado no hace nada pero queda anotado ---------- */
  const tolerante = (nombre, obj) => new Proxy(obj, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol' || k === 'then' || k === 'toJSON') return undefined;
      registro.noop.add(nombre + '.' + String(k));
      if (/^(has|is)[A-Z]/.test(String(k))) return () => false; // nunca un bucle infinito por un iterador no simulado
      return function () { return this && this !== globalThis ? this : t; };
    }
  });

  /* ---------- texto enriquecido (links) ---------- */
  const rich = (texto, url) => tolerante('RichTextValue', {
    getText: () => texto, getLinkUrl: () => url || null,
    getRuns: () => [tolerante('Run', { getLinkUrl: () => url || null, getText: () => texto })]
  });
  const constructorRich = () => {
    let texto = '', url = null;
    const b = tolerante('RichTextBuilder', {
      setText(t) { texto = t; return b; }, setLinkUrl(a, bb, c) { url = c === undefined ? a : c; return b; },
      setTextStyle() { return b; }, build: () => rich(texto, url)
    });
    return b;
  };

  /* ---------- hoja ---------- */
  function hoja(ss, nombre, filas, cols) {
    const c = { v: [], f: [], l: [], nf: [], dv: [] }; // valores, fórmulas, links, formato, validaciones
    let maxR = filas || 1000, maxC = cols || 26, ocultas = new Set();
    const asegurar = (r, k) => { for (const m of ['v', 'f', 'l', 'nf', 'dv']) { while (c[m].length < r) c[m].push([]); } if (k > maxC) maxC = k; if (r > maxR) maxR = r; };
    const ultimaFila = () => { for (let r = c.v.length; r >= 1; r--) { const fila = c.v[r - 1] || []; if (fila.some(x => x !== '' && x != null) || (c.f[r - 1] || []).some(Boolean)) return r; } return 0; };
    const ultimaCol = () => { let m = 0; c.v.forEach((fila, i) => fila.forEach((x, j) => { if ((x !== '' && x != null) || (c.f[i] || [])[j]) m = Math.max(m, j + 1); })); return m; };
    const celda = (m, r, k) => ((c[m][r - 1] || [])[k - 1]);
    const poner = (m, r, k, x) => { asegurar(r, k); c[m][r - 1][k - 1] = x; };
    let SH; const sh = {
      getName: () => nombre, setName(n) { nombre = n; return SH; }, getParent: () => ss, getSheetId: () => nombre.length * 7,
      getLastRow: ultimaFila, getLastColumn: ultimaCol, getMaxRows: () => maxR, getMaxColumns: () => maxC,
      insertRowAfter(r) { return sh.insertRowsAfter(r, 1); },
      insertRowsAfter(r, n) { for (const m of ['v', 'f', 'l', 'nf', 'dv']) { asegurar(r, 1); c[m].splice(r, 0, ...Array.from({ length: n }, () => [])); } maxR += n; return SH; },
      insertRowBefore(r) { return sh.insertRowsAfter(r - 1, 1); },
      insertRowsBefore(r, n) { return sh.insertRowsAfter(r - 1, n); },
      deleteRow(r) { return sh.deleteRows(r, 1); },
      deleteRows(r, n) { for (const m of ['v', 'f', 'l', 'nf', 'dv']) c[m].splice(r - 1, n); maxR -= n; return SH; },
      appendRow(xs) { const r = ultimaFila() + 1; xs.forEach((x, j) => poner('v', r, j + 1, x)); return SH; },
      getRange(a, b, nr, nc) {
        if (typeof a === 'string') { // A1, A1:C9, A:C, E2:E1000
          const col = s => s.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0);
          const m = /^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(a); if (!m) throw new Error('Rango no simulado: ' + a);
          const c1 = col(m[1]), c2 = m[3] ? col(m[3]) : c1, r1 = m[2] ? +m[2] : 1, r2 = m[3] ? (m[4] ? +m[4] : Math.max(maxR, 1)) : r1;
          return rango(r1, c1, r2 - r1 + 1, c2 - c1 + 1);
        }
        return rango(a, b, nr || 1, nc || 1);
      },
      getDataRange: () => rango(1, 1, Math.max(ultimaFila(), 1), Math.max(ultimaCol(), 1)),
      hideColumns(k) { ocultas.add(k); return SH; }, isColumnHiddenByUser: k => ocultas.has(k),
      _celdas: c
    };
    function rango(r0, c0, nr, nc) {
      const recorrer = (m, fn) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(r0 + i, c0 + j, m)));
      const cadaUno = fn => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) fn(r0 + i, c0 + j, i, j); };
      const rg = {
        getRow: () => r0, getColumn: () => c0, getNumRows: () => nr, getNumColumns: () => nc, getLastRow: () => r0 + nr - 1, getSheet: () => sh,
        getValues: () => recorrer('v', (r, k) => { const x = celda('v', r, k); return x === undefined || x === null ? '' : x; }),
        getValue: () => P.getValues()[0][0],
        getDisplayValues: () => recorrer('v', (r, k) => mostrar(celda('v', r, k), celda('nf', r, k))),
        getDisplayValue: () => P.getDisplayValues()[0][0],
        getFormulas: () => recorrer('f', (r, k) => celda('f', r, k) || ''),
        getFormula: () => P.getFormulas()[0][0],
        getRichTextValues: () => recorrer('l', (r, k) => { const x = celda('v', r, k); if (x instanceof Date || typeof x === 'number' || typeof x === 'boolean') return null; return rich(mostrar(x), celda('l', r, k)); }),
        getRichTextValue: () => P.getRichTextValues()[0][0],
        setValues(xs) { cadaUno((r, k, i, j) => { poner('v', r, k, xs[i][j]); poner('f', r, k, ''); poner('l', r, k, null); }); return P; },
        setValue(x) { cadaUno((r, k) => { const dv = celda('dv', r, k); if (dv && dv.lista && dv.estricta && x !== '' && x != null && dv.lista.indexOf(String(x)) < 0) throw new Error('Los datos que ingresaste en la celda R' + r + 'C' + k + ' infringen las reglas de validación de datos establecidas.'); poner('v', r, k, x); poner('f', r, k, ''); poner('l', r, k, null); }); return P; },
        setFormula(f) { cadaUno((r, k) => { poner('f', r, k, f); poner('v', r, k, ''); }); return P; },
        setFormulas(fs) { cadaUno((r, k, i, j) => { poner('f', r, k, fs[i][j]); poner('v', r, k, ''); }); return P; },
        setFormulaR1C1(f) { return rg.setFormula(f); },
        setRichTextValue(t) { cadaUno((r, k) => { poner('v', r, k, t.getText()); poner('l', r, k, t.getLinkUrl()); poner('f', r, k, ''); }); return P; },
        setRichTextValues(ts) { cadaUno((r, k, i, j) => { const t = ts[i][j]; poner('v', r, k, t ? t.getText() : ''); poner('l', r, k, t ? t.getLinkUrl() : null); }); return P; },
        clearContent() { cadaUno((r, k) => { poner('v', r, k, ''); poner('f', r, k, ''); poner('l', r, k, null); }); return P; },
        clear() { return rg.clearContent(); },
        setNumberFormat(nf) { cadaUno((r, k) => poner('nf', r, k, nf)); return P; },
        setNumberFormats(nfs) { cadaUno((r, k, i, j) => poner('nf', r, k, nfs[i][j])); return P; },
        setDataValidation(dv) { cadaUno((r, k) => poner('dv', r, k, dv)); return P; },
        clearDataValidations() { cadaUno((r, k) => poner('dv', r, k, null)); return P; },
        getDataValidation: () => celda('dv', r0, c0) || null,
        copyTo(dest, tipo) { // valores, validaciones o todo
          const src = { v: rg.getValues(), f: rg.getFormulas(), dv: recorrer('dv', (r, k) => celda('dv', r, k) || null) };
          const d = dest; const dr = d.getRow(), dc = d.getColumn(), dsh = d.getSheet();
          for (let i = 0; i < Math.max(d.getNumRows(), nr); i++) for (let j = 0; j < Math.max(d.getNumColumns(), nc); j++) {
            const si = i % nr, sj = j % nc;
            if (String(tipo || '').indexOf('DATA_VALIDATION') >= 0) dsh._celdas.dv[dr + i - 1] = dsh._celdas.dv[dr + i - 1] || [], dsh._celdas.dv[dr + i - 1][dc + j - 1] = src.dv[si][sj];
            else if (!tipo || String(tipo).indexOf('VALUES') >= 0 || String(tipo).indexOf('NORMAL') >= 0) { dsh.getRange(dr + i, dc + j).setValue(src.v[si][sj]); if (src.f[si][sj] && String(tipo || '').indexOf('VALUES') < 0) dsh.getRange(dr + i, dc + j).setFormula(src.f[si][sj]); }
          }
          return P;
        },
        offset: (dr, dc, nnr, nnc) => rango(r0 + dr, c0 + dc, nnr || nr, nnc || nc),
        getA1Notation: () => 'R' + r0 + 'C' + c0
      };
      const P = tolerante('Range', rg); return P;
    }
    SH = tolerante('Sheet', sh); return SH;
  }

  /* ---------- planillas y Drive ---------- */
  const planillas = {}, archivos = {}, carpetas = {};
  /** Plantilla fija de Drive (ID real del código): trae la pestaña "Liquidación" como la plantilla de liquidación real. */
  function plantillaFija(id) { const ss = planilla('Plantilla ' + id.slice(0, 6), id); ss.insertSheet('Liquidación'); return ss; }
  function planilla(nombre, id) {
    id = id || nuevoId('ss');
    const hojas = [];
    const ss = {
      getId: () => id, getName: () => nombre, rename(n) { nombre = n; }, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id + '/edit',
      getSheets: () => hojas.slice(), getSheetByName: n => hojas.find(h => h.getName() === n) || null,
      insertSheet(n) { const h = hoja(ss, n || 'Hoja ' + (hojas.length + 1)); hojas.push(h); return h; },
      deleteSheet(h) { const i = hojas.indexOf(h); if (i >= 0) hojas.splice(i, 1); },
      getSheets_: hojas, getSpreadsheetTimeZone: () => tz, getSpreadsheetLocale: () => 'es_AR', toast() {}, getUi: () => ui
    };
    const t = tolerante('Spreadsheet', ss);
    hojas.push(hoja(t, 'Hoja 1'));
    planillas[id] = t;
    archivo(nombre, id, 'application/vnd.google-apps.spreadsheet', t);
    return t;
  }
  function carpeta(nombre, padre, idFijo) {
    const id = idFijo || nuevoId('fo'), hijos = { archivos: [], carpetas: [] }, editores = new Set();
    const iter = xs => { let i = 0; return { hasNext: () => i < xs.length, next: () => xs[i++] }; };
    const f = tolerante('Folder', {
      getId: () => id, getName: () => nombre, getUrl: () => 'https://drive.google.com/drive/folders/' + id,
      getFiles: () => iter(hijos.archivos.filter(a => !a.isTrashed())), getFolders: () => iter(hijos.carpetas),
      getFilesByName: n => iter(hijos.archivos.filter(a => a.getName() === n && !a.isTrashed())), getFoldersByName: n => iter(hijos.carpetas.filter(c => c.getName() === n)),
      createFolder: n => { const c = carpeta(n, f); hijos.carpetas.push(c); return c; },
      createFile(blob) { const a = archivo(blob.getName(), null, blob.getContentType(), null, f); return a; },
      addFile(a) { hijos.archivos.push(a); return f; }, removeFile(a) { const i = hijos.archivos.indexOf(a); if (i >= 0) hijos.archivos.splice(i, 1); return f; },
      getEditors: () => [...editores].map(e => ({ getEmail: () => e })), addEditor(e) { editores.add(String(e).toLowerCase()); return f; }, removeEditor(u) { editores.delete(typeof u === 'string' ? u : u.getEmail()); return f; },
      getParents: () => iter(padre ? [padre] : []), getDateCreated: () => new Date(), _hijos: hijos
    });
    carpetas[id] = f;
    return f;
  }
  const raiz = carpeta('Mi unidad');
  function buscarDrive(xs, q) {
    let r = [];
    if (/title (=|contains) /.test(q) && !/modifiedDate/.test(q)) r = xs.filter(x => {
      const n = x.getName().toLowerCase(), js = q.replace(/title = '((?:[^'\\]|\\.)*)'/g, (_, t) => String(n === t.replace(/\\(.)/g, '$1').toLowerCase())).replace(/title contains '((?:[^'\\]|\\.)*)'/g, (_, t) => String(n.includes(t.replace(/\\(.)/g, '$1').toLowerCase())))
        .replace(/mimeType (!?=) '([^']*)'/g, (_, o, m) => String((x.getMimeType && x.getMimeType() === m) === (o === '='))).replace(/sharedWithMe = true/g, 'false').replace(/trashed = false|'me' in owners/g, 'true').replace(/\band\b/g, '&&').replace(/\bor\b/g, '||');
      return /^[truefals&|() ]+$/.test(js) && new Function('return ' + js)();
    });
    let i = 0; return { hasNext: () => i < r.length, next: () => r[i++] };
  }
  function archivo(nombre, id, mime, ss, padre) {
    id = id || nuevoId('fi');
    let papelera = false; const dueno = padre || raiz;
    const a = tolerante('File', {
      getId: () => id, getName: () => nombre, setName(n) { nombre = n; if (ss) ss.rename(n); return a; }, getUrl: () => (ss ? ss.getUrl() : 'https://drive.google.com/file/d/' + id + '/view'),
      getMimeType: () => mime, isTrashed: () => papelera, setTrashed(x) { papelera = !!x; return a; }, getDateCreated: () => new Date(), getLastUpdated: () => new Date(),
      getParents: () => { let i = 0; const xs = [dueno]; return { hasNext: () => i < xs.length, next: () => xs[i++] }; },
      makeCopy(n, dest) { // copia (planillas: copia profunda de hojas)
        let nueva;
        if (ss) { nueva = planilla(n || 'Copia de ' + nombre); ss.getSheets().forEach(h => { const h2 = nueva.insertSheet(h.getName()); const d = h.getDataRange(); h2.getRange(1, 1, d.getNumRows(), d.getNumColumns()).setValues(d.getValues()); }); }
        const c = ss ? archivos[nueva.getId()] : archivo(n || 'Copia de ' + nombre, null, mime, null, dest || dueno);
        (dest || dueno).addFile(c); return c;
      },
      moveTo(dest) { dueno.removeFile(a); dest.addFile(a); return a; }, addEditor() { return a; }, addViewer() { return a; }, getEditors: () => [], getBlob: () => blob('', mime, nombre)
    });
    archivos[id] = a; dueno.addFile(a); registro.archivos[id] = { nombre, mime };
    return a;
  }
  const blob = (datos, tipo, nombre) => tolerante('Blob', { getName: () => nombre, getContentType: () => tipo, getBytes: () => datos, setName(n) { nombre = n; return this; } });

  /* ---------- servicios ---------- */
  const props = () => { const m = {}; return tolerante('Properties', { getProperty: k => (k in m ? m[k] : null), setProperty(k, v) { m[k] = String(v); return this; }, deleteProperty(k) { delete m[k]; return this; }, getProperties: () => Object.assign({}, m), setProperties(o) { Object.assign(m, o); return this; }, getKeys: () => Object.keys(m) }); };
  const propsScript = props(), propsDoc = props(), propsUser = props();
  // caché del script en memoria (como la real: textos, hasta 100 KB por clave; el vencimiento no se simula)
  const memCache = new Map();
  registro.cache = memCache;
  const cache = tolerante('Cache', {
    get: k => memCache.has(k) ? memCache.get(k) : null,
    put(k, v) { if (String(v).length > 100000) throw new Error('Valor de caché demasiado grande'); memCache.set(k, String(v)); },
    remove(k) { memCache.delete(k); }, removeAll(ks) { ks.forEach(k => memCache.delete(k)); },
    getAll: ks => { const o = {}; ks.forEach(k => { if (memCache.has(k)) o[k] = memCache.get(k); }); return o; },
    putAll(o) { Object.keys(o).forEach(k => memCache.set(k, String(o[k]))); }
  });
  const lock = tolerante('Lock', { tryLock: () => true, waitLock() {}, releaseLock() {}, hasLock: () => true });
  const ui = tolerante('Ui', { alert() {}, prompt: () => tolerante('Prompt', { getResponseText: () => '', getSelectedButton: () => 'OK' }), createMenu: () => tolerante('Menu', {}), showModalDialog() {}, Button: { OK: 'OK', YES: 'YES', NO: 'NO', CANCEL: 'CANCEL' }, ButtonSet: {} });
  const cal = tolerante('Calendar', {
    createEvent(t, a, b, o) { const id = nuevoId('ev'); registro.eventosCal[id] = { t, a, b, o }; return tolerante('Event', { getId: () => id, deleteEvent() { delete registro.eventosCal[id]; }, setTitle() {}, setTime() {}, setAllDayDate() {}, setDescription() {}, setLocation() {} }); },
    createAllDayEvent(t, a, o) { return cal.createEvent(t, a, a, o); },
    getEventById: id => registro.eventosCal[id] ? tolerante('Event', { getId: () => id, deleteEvent() { delete registro.eventosCal[id]; } }) : null,
    getEvents: () => []
  });

  const contexto = {
    console: Object.assign(Object.create(console), { log: (...a) => { if (!/^tiempos /.test(String(a[0]))) console.log(...a); } }), Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Intl, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN,
    SpreadsheetApp: tolerante('SpreadsheetApp', {
      openById: id => planillas[id] || (() => { throw new Error('No existe la planilla ' + id); })(),
      openByUrl: u => contexto.SpreadsheetApp.openById((/\/d\/([^/]+)/.exec(u) || [])[1]), getActive: () => contexto._activa, getActiveSpreadsheet: () => contexto._activa,
      create: n => planilla(n), flush() {}, newRichTextValue: constructorRich, getUi: () => ui,
      newDataValidation: () => { const d = { dv: true, estricta: true }; const o = tolerante('DVBuilder', { requireValueInList: l => { d.lista = l.map(String); return o; }, setAllowInvalid: x => { d.estricta = !x; return o; }, build: () => d }); return o; },
      CopyPasteType: { PASTE_DATA_VALIDATION: 'PASTE_DATA_VALIDATION', PASTE_VALUES: 'PASTE_VALUES', PASTE_FORMAT: 'PASTE_FORMAT', PASTE_NORMAL: 'PASTE_NORMAL' },
      BorderStyle: {}, WrapStrategy: {}, ProtectionType: {}, DataValidationCriteria: {}, Dimension: {}, GroupControlTogglePosition: {}
    }),
    DriveApp: tolerante('DriveApp', {
      // ids que el código trae fijos (plantillas, carpetas de la Base real): se crean vacíos la primera vez
      getFileById: id => archivos[id] || (/^[A-Za-z0-9_-]{20,}$/.test(id) ? (registro.noop.add('Drive: archivo fijo ' + id.slice(0, 8)), archivos[plantillaFija(id).getId()]) : (() => { throw new Error('No existe el archivo ' + id); })()),
      getFolderById: id => carpetas[id] || (/^[A-Za-z0-9_-]{20,}$/.test(id) ? carpeta('Carpeta ' + id.slice(0, 6), raiz, id) : (() => { throw new Error('No existe la carpeta ' + id); })()),
      // búsquedas por nombre (title = 'x', title contains 'x' con and/or y paréntesis); el resto de las consultas no devuelve nada
      searchFiles: q => buscarDrive(Object.values(archivos).filter(a => !a.isTrashed()), q), searchFolders: q => buscarDrive(Object.values(carpetas), q),
      getFilesByName: () => ({ hasNext: () => false, next: () => null }), getFoldersByName: () => ({ hasNext: () => false, next: () => null }),
      getRootFolder: () => raiz, createFolder: n => raiz.createFolder(n), createFile: b => raiz.createFile(b), Permission: { VIEW: 'VIEW', EDIT: 'EDIT' }, Access: { ANYONE_WITH_LINK: 'A' }
    }),
    PropertiesService: { getScriptProperties: () => propsScript, getDocumentProperties: () => propsDoc, getUserProperties: () => propsUser },
    LockService: { getScriptLock: () => lock, getDocumentLock: () => lock, getUserLock: () => lock },
    CacheService: { getScriptCache: () => cache, getDocumentCache: () => cache },
    CalendarApp: tolerante('CalendarApp', { getCalendarById: () => cal, getDefaultCalendar: () => cal }),
    MailApp: { sendEmail(a, b, c, d) { registro.mails.push(typeof a === 'object' ? a : { to: a, subject: b, body: c, opciones: d }); }, getRemainingDailyQuota: () => 100 },
    GmailApp: { sendEmail(a, b, c, d) { registro.mails.push({ to: a, subject: b, body: c, opciones: d }); } },
    ScriptApp: tolerante('ScriptApp', {
      getProjectTriggers: () => registro.triggers.slice(), deleteTrigger(t) { registro.triggers.splice(registro.triggers.indexOf(t), 1); }, getScriptId: () => 'simulador',
      newTrigger(fn) { const b = tolerante('TriggerBuilder', { create() { const t = { getHandlerFunction: () => fn, getUniqueId: () => fn }; registro.triggers.push(t); return t; } }); return b; },
      getOAuthToken: () => 'x', AuthMode: {}
    }),
    Session: { getEffectiveUser: () => ({ getEmail: () => op.yo || 'tano@cortaproducciones.ar' }), getActiveUser: () => ({ getEmail: () => op.yo || 'tano@cortaproducciones.ar' }), getScriptTimeZone: () => tz },
    Utilities: {
      formatDate: (d, z, f) => fmtFecha(d, f), getUuid: () => crypto.randomUUID(), sleep() {},
      computeDigest: (alg, s) => [...crypto.createHash('sha256').update(String(s), 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'SHA_256', MD5: 'MD5' }, Charset: { UTF_8: 'UTF_8' },
      base64Decode: s => [...Buffer.from(s, 'base64')], base64Encode: b => Buffer.from(b).toString('base64'),
      newBlob: (d, t, n) => blob(d, t, n), parseCsv: s => s.split('\n').map(l => l.split(','))
    },
    HtmlService: tolerante('HtmlService', { createHtmlOutput: () => tolerante('HtmlOutput', {}) }),
    ContentService: { createTextOutput: s => tolerante('TextOutput', { getContent: () => s, setMimeType() { return this; } }), MimeType: { JSON: 'JSON', TEXT: 'TEXT', ICAL: 'ICAL' } },
    UrlFetchApp: { fetch() { throw new Error('UrlFetchApp no está permitido en el simulador'); } },
    MimeType: { GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet', GOOGLE_DOCS: 'application/vnd.google-apps.document', SHORTCUT: 'application/vnd.google-apps.shortcut', FOLDER: 'application/vnd.google-apps.folder', PDF: 'application/pdf' },
    DocumentApp: tolerante('DocumentApp', { openById: id => tolerante('Document', { getId: () => id, getBody: () => tolerante('Body', { getText: () => '', getParagraphs: () => [] }), saveAndClose() {} }) })
  };
  vm.createContext(contexto);
  return { contexto, registro, planilla, carpeta, raiz, archivos, planillas };
}

module.exports = { crear };
