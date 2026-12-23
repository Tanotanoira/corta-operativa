/* Guía paso a paso para el que entra por primera vez (pedido de Tano, 22/12). Recorre la app de verdad, con los shows de cada uno, y
 * marca en la pantalla de qué se habla. Cambia según el rol. No escribe nada: solo se mueve entre pantallas.
 * Se abre sola una vez por dispositivo; después, desde Más → "Cómo se usa la app". */
const GUIA = { i: -1, pasos: [], reloj: 0, volver: null };

function pasosGuia() {
  const yo = S.datos.yo, banda = esBanda(), f = proximo() || S.datos.fechas.find(x => !x.nuevo), ir = (v, mas) => () => Object.assign(S, { vista: v, show: null, tab: 'resumen', modo: '', pen: '', agregando: '' }, mas);
  const show = tab => () => { S.show = f.id; S.tab = tab; S.volverA = 'fechas'; S.vista = ancho() ? 'fechas' : 'show'; };
  const nav = v => '#nav [data-v="' + v + '"]', tab = t => '.seg [data-tab="' + t + '"]';
  // iPhone desde Safari: al instalarla arranca de cero, así que la guía completa se ve ya instalada
  if (esIOS() && !instalada()) return [{ t: 'Primero, instalá la app', x: 'Tocá "Copiar mi link". Después, en Safari: Compartir → Agregar a inicio. Abrila desde el ícono nuevo y pegá el link: ahí sigue la guía.', copiar: true }];
  const p = [{ antes: ir('hoy'), en: nav('hoy'), t: 'Hola, ' + yo.nombre.split(' ')[0] + '. Arrancá por Hoy', x: banda ? 'Acá ves el próximo show y los horarios del día.' : 'Acá ves tu próximo show, los horarios del día y lo que hay que resolver ya.' }];
  if (!banda) p.push({ antes: ir('tareas'), en: nav('tareas'), t: 'Pendientes: lo que falta', x: 'Todo lo que falta en tus shows, ordenado por urgencia. Cuando algo está listo, tocá el círculo y queda tildado para todos.' });
  p.push({ antes: ir('fechas'), en: f ? '[data-show="' + f.id + '"]' : nav('fechas'), t: 'Fechas: tus shows', x: f ? 'Acá están ' + (yo.esTano ? 'todos los shows' : banda ? 'los shows de la banda' : 'los shows que tenés a cargo') + '. Tocá uno para entrar.' : 'Todavía no tenés shows. Cuando te den acceso a uno, aparece acá.' });
  if (f) {
    p.push({ antes: show('resumen'), en: '.seg:has([data-tab])', t: 'Todo el show, en un lugar', x: banda ? 'Con estas pestañas pasás de una parte a otra del show.' : 'Resumen, staff, hoja de ruta, contactos e invitados. El número rojo es lo que falta.' });
    if (!banda) p.push({ antes: show('staff'), en: tab('staff'), t: 'Staff: quién trabaja', x: 'En cada puesto tocá "+ Agregar" y elegí a la persona. Cuando te confirme, cambiá "Pendiente" por "Sí".' });
    p.push({ antes: show('hoja'), en: tab('hoja'), t: 'Hoja de ruta', x: 'Horarios, viajes, hotel y direcciones del show.' + (banda ? '' : ' Si cambia un horario, lo cambiás acá y le llega a todos.') });
  }
  p.push({ antes: ir('hoy'), en: '#estado', t: 'Anda sin señal', x: banda ? 'Lo que ya se bajó lo ves igual, aunque no haya internet.' : 'Cargá tranquilo aunque no haya internet: queda guardado y se sube solo. Acá ves si está al día o si falta subir algo.' });
  if (yo.esTano) p.push({ antes: ir('equipo'), en: '[data-acc="nueva"]', t: 'Tu equipo', x: 'Desde Más → Equipo sumás gente y le mandás su link. El acceso a cada show se lo das en el show, en Datos.' });
  p.push({ antes: ir('hoy'), en: '#masB', t: 'Lo demás está en ⋯', x: 'Avisos, calendario y esta guía, para verla cuando quieras. Te conviene activar los avisos: te enterás de los cambios al toque.', avisos: true });
  return p;
}

function guiaPrimeraVez() {
  try { if (localStorage.getItem('guiaVista')) return; } catch (e) { return; }
  if (!S.datos || S.authMal || GUIA.i >= 0 || /[#&](show|hoy)/.test(location.hash) || S.vista !== 'hoy') return; // entró desde un aviso o ya está haciendo algo: no se interrumpe
  abrirGuia();
}
function abrirGuia() {
  GUIA.volver = document.activeElement; GUIA.pasos = pasosGuia(); GUIA.i = 0; $('#guia').hidden = false;
  clearInterval(GUIA.reloj); GUIA.reloj = setInterval(ubicarGuia, 100); // la pantalla se redibuja sola al sincronizar
  pintarGuia();
}
function cerrarGuia(vista) {
  const quedarse = GUIA.pasos.length === 1; clearInterval(GUIA.reloj); GUIA.i = -1; $('#guia').hidden = true; $('#guia').innerHTML = '';
  if (!quedarse) { try { localStorage.setItem('guiaVista', '1'); } catch (e) {} }
  Object.assign(S, { vista: vista || 'hoy', show: null, tab: 'resumen', pen: '', agregando: '' }); render(); window.scrollTo(0, 0);
  if (GUIA.volver && GUIA.volver.isConnected) GUIA.volver.focus({ preventScroll: true });
}
function pintarGuia() {
  const p = GUIA.pasos[GUIA.i], n = GUIA.pasos.length, ult = GUIA.i === n - 1;
  if (p.antes) { p.antes(); render(); window.scrollTo(0, 0); }
  const blanco = p.en && $(p.en); if (blanco && !blanco.closest('nav,header')) blanco.scrollIntoView({ block: 'center' });
  $('#guia').innerHTML = '<div class="foco"></div><div class="paso"><div class="arr"><span>' + (n > 1 ? 'Paso ' + (GUIA.i + 1) + ' de ' + n : '') + '</span>' + (ult ? '' : '<button data-guia="saltar">Saltar</button>') + '</div>' +
    '<h2 id="guiaT">' + esc(p.t) + '</h2><p>' + esc(p.x) + '</p><div class="cta">' + (GUIA.i ? '<button class="btn" data-guia="atras">Atrás</button>' : '') +
    (p.avisos ? '<button class="btn" data-guia="avisos">Activar avisos</button>' : '') + (p.copiar ? '<button class="btn p" data-guia="copiar">Copiar mi link</button><button class="btn" data-guia="saltar">Ahora no</button>' : '<button class="btn p" data-guia="sigue">' + (ult ? 'Listo' : 'Siguiente') + '</button>') + '</div></div>';
  ubicarGuia(); const b = $('#guia .btn.p'); if (b) b.focus({ preventScroll: true });
}
/** Marca el lugar y pone el texto donde no lo tape. Si no está en pantalla, el texto va al medio. */
function ubicarGuia() {
  const p = GUIA.pasos[GUIA.i], foco = $('#guia .foco'), paso = $('#guia .paso'); if (!p || !foco) return;
  const e = p.en && $(p.en), r = e && e.getBoundingClientRect(), H = window.innerHeight, alto = paso.offsetHeight;
  if (!r || !r.width) { Object.assign(foco.style, { left: '50%', top: '50%', width: '0', height: '0', outlineWidth: '0' }); Object.assign(paso.style, { top: Math.max(12, (H - alto) / 2) + 'px', bottom: 'auto' }); return; }
  const m = 4; Object.assign(foco.style, { left: r.left - m + 'px', top: r.top - m + 'px', width: r.width + 2 * m + 'px', height: r.height + 2 * m + 'px', outlineWidth: '2px' });
  const abajo = r.bottom + 16 + alto < H - 8; Object.assign(paso.style, { top: (abajo ? r.bottom + 16 : Math.max(12, r.top - 16 - alto)) + 'px', bottom: 'auto' });
}

document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-guia]'); if (!t || !S.datos) return;
  const a = t.dataset.guia; ev.stopPropagation();
  if (a === 'abrir') { abrirGuia(); return; }
  if (GUIA.i < 0) return;
  if (a === 'saltar') { cerrarGuia(); return; }
  if (a === 'avisos') { cerrarGuia('avisos'); return; }
  if (a === 'copiar') { const l = location.origin + '/#k=' + S.k; try { await navigator.clipboard.writeText(l); toast('Link copiado. Ahora: Compartir → Agregar a inicio.'); } catch (e) { prompt('Copiá tu link:', l); } cerrarGuia(); return; }
  if (a === 'atras') GUIA.i = Math.max(0, GUIA.i - 1); else if (GUIA.i === GUIA.pasos.length - 1) { cerrarGuia(); return; } else GUIA.i++;
  pintarGuia();
});
document.addEventListener('keydown', ev => {
  if (GUIA.i < 0) return;
  if (ev.key === 'Escape') { ev.preventDefault(); cerrarGuia(); return; }
  if (ev.key === 'Tab') { const bs = [...document.querySelectorAll('#guia button')], k = bs.indexOf(document.activeElement); ev.preventDefault(); bs[(k + (ev.shiftKey ? -1 : 1) + bs.length) % bs.length].focus(); } // el foco no sale de la guía
});
