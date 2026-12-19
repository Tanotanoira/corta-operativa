/** Gente que va a todos los shows de un artista (banda, management): Listas, columna D ("Siempre van").
 *  Se suman solos a la planilla de Staff y seguro de cada show del artista: confirmados y con el seguro por pedir,
 *  así entran en el seguro, en Comidas y en la app. Si alguien no va a un show: "No va" en esa planilla (no se vuelve a sumar).
 */
const FIJOS = { col: 'Siempre van', puestoSinRol: 'Banda' };

let FIJOS_CACHE_ = null;
/** Nombres (como en la Base de staff) que van siempre con el artista. */
function fijosDe_(art) {
  if (!FIJOS_CACHE_) {
    FIJOS_CACHE_ = {};
    try {
      const sh = base_().getSheetByName(LISTAS.hoja), n = sh ? sh.getLastRow() - 1 : 0;
      if (n > 0 && sh.getRange('D1').getDisplayValue().trim() === FIJOS.col) sh.getRange(2, 1, n, 4).getDisplayValues().forEach(r => {
        const a = r[0].trim(), l = r[3].split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
        if (a && l.length) FIJOS_CACHE_[a.toLowerCase()] = l;
      });
    } catch (e) { console.error('fijos: ' + e); }
  }
  return FIJOS_CACHE_[String(art || '').trim().toLowerCase()] || [];
}

/** Suma a la planilla los fijos que falten. Puesto = rol habitual de la Base de staff. Devuelve cuántos sumó. */
function asegurarFijos_(sss, st, art, L) {
  const fijos = fijosDe_(art); if (!fijos.length) return 0;
  const v = st.getRange(STF.fila0, 1, STF.nFilas, STF.nCols).getDisplayValues(), rol = {};
  L.staff.forEach(r => { rol[String(r[0]).trim().toLowerCase()] = String(r[3] || '').trim(); });
  let n = 0;
  fijos.forEach(nom => {
    if (v.some(r => r[1].trim().toLowerCase() === nom.toLowerCase())) return;
    const k = v.findIndex(r => !r[0].trim() && !r[1].trim());
    if (k < 0) { console.error('Staff y seguro de ' + art + ': no hay renglones libres para ' + nom); return; }
    const f = STF.fila0 + k;
    st.getRange(f, 1, 1, 2).setValues([[rol[nom.toLowerCase()] || FIJOS.puestoSinRol, nom]]);
    st.getRange(f, 6, 1, 2).setValues([['Sí', 'Pendiente']]);
    if (!st.getRange(f, 3).getFormula()) formulasStaffFila_(sss, st, f);
    v[k][0] = 'x'; v[k][1] = nom; n++;
  });
  return n;
}
