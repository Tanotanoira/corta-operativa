// Prueba de la búsqueda semanal de convocatorias (scripts/convocatorias.mjs) con Google Noticias simulado.
import { leerRss, buscar, firma, BUSQUEDAS } from '../../scripts/convocatorias.mjs';
const res = [], ok = (c, m) => res.push((c ? 'OK    ' : 'FALLA ') + m);
const rss = items => '<rss><channel>' + items.map(([t, l, s]) => '<item><title><![CDATA[' + t + ']]></title><link>' + l + '</link><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate><source url="x">' + s + '</source></item>').join('') + '</channel></rss>';
const xs = leerRss(rss([['Festival Inventado abre la convocatoria para bandas - Diario &amp; Cía', 'https://news.example/1', 'Diario & Cía']]));
ok(xs.length === 1 && xs[0].titulo === 'Festival Inventado abre la convocatoria para bandas - Diario & Cía' && xs[0].fuente === 'Diario & Cía', 'lee título, link, fecha y medio (con &amp;)');
ok(firma('Tu banda podría ser parte: Lollapalooza Chile abre la convocatoria - Diario') === firma('Lollapalooza Chile 2027 abre convocatoria para bandas - TVN'), 'la misma convocatoria en dos diarios tiene la misma firma');
let pedidos = 0;
const falso = async () => { pedidos++; return new Response(rss([
  ['Festival Inventado 2027 abre la convocatoria para bandas - Diario A', 'https://a/1', 'Diario A'],
  ['Festival Inventado 2027: abrió la convocatoria para bandas - Diario B', 'https://b/1', 'Diario B'],
  ['Concurso de decoración navideña: inscripciones abiertas - Diario C', 'https://c/1', 'Diario C'],
  ['Una banda tocó en el club - Diario D', 'https://d/1', 'Diario D']])); };
const r = await buscar(falso);
ok(pedidos === BUSQUEDAS.length, 'hace una búsqueda por cada tema (' + BUSQUEDAS.length + ')');
ok(r.length === 1 && /Festival Inventado/.test(r[0].titulo) && r[0].query, 'se queda con una sola, sin lo que no es música ni lo que no es convocatoria');
console.log(res.join('\n')); const f = res.filter(x => x.startsWith('FALLA'));
console.log('\n' + (f.length ? f.length + ' FALLAS' : 'Todo bien') + ' · ' + (res.length - f.length) + ' pruebas OK'); process.exit(f.length ? 1 : 0);
