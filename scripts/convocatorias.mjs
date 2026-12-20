// Búsqueda semanal de festivales, mercados y convocatorias (sin Claude): Google Noticias → pestaña "Convocatorias" de la Base.
// La corre .github/workflows/convocatorias.yml los lunes. Sin CONVOCATORIAS_TOKEN solo muestra lo que encontró (prueba).
const SCRIPT = 'https://script.google.com/macros/s/AKfycbzx_phBC_qa1C25HzTl1zuMjaJd1QEkRAUumwTnRG_wzz9I0IOalDH01AAdoLoeBvIx/exec';
export const BUSQUEDAS = [
  'convocatoria bandas festival', 'convocatoria bandas emergentes', 'inscripción bandas festival Argentina', 'convocatoria showcase música',
  'convocatoria artistas mercado de música', 'BIME convocatoria', 'FIM Guadalajara convocatoria showcases', 'MICA convocatoria música',
  'Circulart convocatoria', 'Fimpro convocatoria', 'convocatoria músicos festival Uruguay', 'convocatoria bandas festival Chile', 'open call showcase festival latin artists'
];
export const FUERA = /navide|decoraci|literari|cuento|poes[ií]a|pintura|fotograf|gastronom|teatro|danza|cine|cortometraje|beca(s)? de estudio|\bfinal(istas)?\b|ganador|ganaron|se enfrentan|cerr[oó] la convocatoria/i; // noticias de concursos ya cerrados
const GENERICAS = new Set(['abre', 'abren', 'abrio', 'abrió', 'abierta', 'abierto', 'convocatoria', 'festival', 'inscripciones', 'concurso', 'cómo', 'como', 'tu', 'el', 'la', 'los', 'las', 'mendoza', 'buenos', 'aires']);
/** Firma del evento para no repetir la misma noticia de varios diarios: las dos primeras palabras propias del título. */
export const firma = t => (t.replace(/\s+-\s+[^-]+$/, '').match(/\b[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ]{3,}/g) || []).map(w => w.toLowerCase()).filter(w => !GENERICAS.has(w)).slice(0, 2).join(' ') || t.toLowerCase();
// Dónde: España sí (de Europa, solo España) y toda América sí, mientras se puedan anotar bandas argentinas.
// Afuera: el resto de Europa, Asia, África y Oceanía, y lo que es solo para músicos de otro país o de otra provincia.
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const OTRA_REGION = /\b(hungri|hungar|francia|frances|paris|alemania|aleman|berlin|italia|italian|portugal|portugues|lisboa|reino unido|britanic|londres|inglaterra|escocia|irlanda|holanda|paises bajos|belgica|suiza|austria|polonia|suecia|noruega|dinamarca|finlandia|grecia|rumania|chequia|ucrania|rusia|europe[oa]s? (?!.*espana)|china|japon|corea|india|tailandia|filipinas|indonesia|australia|nueva zelanda|africa|marruecos|nigeria|israel|turquia|dubai)/;
export const SOLO_LOCALES = /\b(bandas|artistas|musicos|solistas|grupos|agrupaciones|emergentes)( \w+)? (chilen|colombian|mexican|perua|uruguay|paraguay|bolivian|venezolan|ecuatorian|brasilen|espanol|madrilen|catalan|vasc|galleg|andaluz|valencian|hungar|mendocin|cordobes|santafesin|rosarin|tucuman|salten|sanjuanin|neuquin|chubutens|misioner|correntin|entrerrian|jujen|riojan|catamarquen|santiaguen|pampean|fuegin|santacrucen|rionegrin|formosen|chaquen|puntan|cuyan|patagonic|locales|de la (ciudad|provincia|region))/;
/** ¿Sirve para Corta? (ver arriba) */
export const sirve = titulo => { const t = sinTildes(titulo); return !OTRA_REGION.test(t) && !SOLO_LOCALES.test(t); };
export const PISTAS = /convocatoria|inscrip|postula|showcase|open call|call for|abre(n)? (la )?convocatoria|bandas emergentes|artistas emergentes|seleccion(ar|a)/i;

/** Lee un RSS de Google Noticias: [{titulo, link, fecha, fuente}] */
export function leerRss(xml) {
  const sacar = (s, t) => { const m = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>').exec(s); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : ''; };
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(it => ({ titulo: sacar(it, 'title'), link: sacar(it, 'link'), fecha: sacar(it, 'pubDate'), fuente: sacar(it, 'source') }));
}

export async function buscar(fetchFn = fetch) {
  const vistos = new Set(), out = [];
  for (const q of BUSQUEDAS) {
    const u = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:14d') + '&hl=es-419&gl=AR&ceid=AR:es-419';
    try {
      const xml = await (await fetchFn(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Corta Producciones; convocatorias)' } })).text();
      leerRss(xml).filter(x => PISTAS.test(x.titulo) && !FUERA.test(x.titulo) && sirve(x.titulo)).forEach(x => { const k = firma(x.titulo); if (!vistos.has(k)) { vistos.add(k); out.push(Object.assign(x, { query: q })); } });
    } catch (e) { console.error('No pude buscar "' + q + '": ' + e.message); }
  }
  return out;
}

// solo cuando se corre directo (no cuando lo importa la prueba)
if (process.argv[1] && (await import('node:url')).pathToFileURL(process.argv[1]).href === import.meta.url) {
  const items = await buscar();
  console.log('Encontradas: ' + items.length);
  items.slice(0, 40).forEach(x => console.log('- ' + x.titulo + ' (' + x.fuente + ')'));
  if (!process.env.CONVOCATORIAS_TOKEN) { console.log('Sin CONVOCATORIAS_TOKEN: no se manda a la Base.'); process.exit(0); }
  const r = await (await fetch(SCRIPT, { method: 'POST', body: JSON.stringify({ op: 'convocatoriasCarga', token: process.env.CONVOCATORIAS_TOKEN, items }), redirect: 'follow' })).json();
  if (!r.ok) { console.error('La Base no las aceptó: ' + (r.error || JSON.stringify(r))); process.exit(1); }
  console.log('Nuevas en la Base: ' + r.nuevas + ' (de ' + r.revisadas + ')');
  if (process.env.GITHUB_STEP_SUMMARY) (await import('node:fs')).appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Convocatorias\nNuevas en la Base: **' + r.nuevas + '** (de ' + r.revisadas + ' encontradas)\n');
}
