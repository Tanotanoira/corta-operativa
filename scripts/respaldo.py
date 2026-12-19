#!/usr/bin/env python3
"""Convierte el respaldo de la API (JSON) en archivos legibles para el repo corta-respaldos.

Uso: python3 scripts/respaldo.py respuesta.json carpeta-destino
- hojas/<pestaña>.csv     cada pestaña de la Base, tal como se ve
- hojas/<pestaña>.links.csv   los links de esa pestaña (fila, columna, url)
- staff/<ID>.json          el staff de cada show activo (sin DNI ni nacimiento: esos están en hojas/Base de staff.csv)
- hojas-de-ruta/<ID>.txt   el texto de cada hoja de ruta
- respaldo.json            todo junto
Si la respuesta no parece completa, sale con error y NO toca la carpeta (no se pisa un respaldo bueno con uno roto).
"""
import csv, json, os, re, shutil, sys

def nombre(s):
    return re.sub(r'[^\w .()-]+', '_', s, flags=re.UNICODE).strip() or 'sin-nombre'

def main(entrada, destino):
    with open(entrada, encoding='utf-8') as f:
        txt = f.read()
    try:
        j = json.loads(txt)
    except ValueError:
        sys.exit('La API no devolvió JSON (¿clave mal cargada o Google caído?): ' + txt[:200])
    if not j.get('ok'):
        sys.exit('La API rechazó el pedido: ' + json.dumps(j)[:300])
    r = j['respaldo']
    hojas = r.get('hojas') or {}
    faltan = [h for h in ('Shows', 'Equipo') if h not in hojas]
    if faltan or len(hojas) < 3:
        sys.exit('Respaldo incompleto (faltan pestañas: %s). No se guarda.' % ', '.join(faltan))
    if len(hojas.get('Shows', [])) < 3:
        sys.exit('La pestaña Shows vino vacía. No se guarda.')

    tmp = destino.rstrip('/') + '.nuevo'
    shutil.rmtree(tmp, ignore_errors=True)
    for d in ('hojas', 'staff', 'hojas-de-ruta'):
        os.makedirs(os.path.join(tmp, d))
    for h, filas in hojas.items():
        with open(os.path.join(tmp, 'hojas', nombre(h) + '.csv'), 'w', encoding='utf-8', newline='') as f:
            csv.writer(f).writerows(filas)
    for h, ls in (r.get('links') or {}).items():
        with open(os.path.join(tmp, 'hojas', nombre(h) + '.links.csv'), 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f); w.writerow(['fila', 'columna', 'url'])
            for k in sorted(ls, key=lambda x: tuple(int(n) for n in x.split(','))):
                fila, col = k.split(','); w.writerow([fila, col, ls[k]])
    for i, st in (r.get('staff') or {}).items():
        with open(os.path.join(tmp, 'staff', nombre(i) + '.json'), 'w', encoding='utf-8') as f:
            json.dump(st, f, ensure_ascii=False, indent=1)
    for fid, x in (r.get('hojasDeRuta') or {}).items():
        with open(os.path.join(tmp, 'hojas-de-ruta', nombre(x.get('id', '') + ' ' + fid) + '.txt'), 'w', encoding='utf-8') as f:
            f.write(x.get('texto', ''))
    with open(os.path.join(tmp, 'respaldo.json'), 'w', encoding='utf-8') as f:
        json.dump(r, f, ensure_ascii=False, indent=1)
    with open(os.path.join(tmp, 'README.md'), 'w', encoding='utf-8') as f:
        f.write('# Respaldo de la Base Operativa de Corta\n\nÚltimo respaldo: %s\n\n'
                '- `hojas/`: cada pestaña en CSV (se abre con Excel o Google Sheets) y sus links.\n'
                '- `staff/`: staff de cada show activo. `hojas-de-ruta/`: texto de cada hoja de ruta.\n'
                '- `respaldo.json`: todo junto.\n\n'
                'Cada respaldo es un commit: para ver cómo estaba algo en otra fecha, mirá el historial (History) del archivo.\n'
                'Cómo recuperar: RESPALDO.md del repo corta-operativa.\n' % r.get('ts', ''))
    # recién ahora se reemplaza (lo que no es del respaldo, como .git, queda)
    for d in ('hojas', 'staff', 'hojas-de-ruta'):
        shutil.rmtree(os.path.join(destino, d), ignore_errors=True)
    for x in os.listdir(tmp):
        viejo = os.path.join(destino, x)
        if os.path.isfile(viejo):
            os.remove(viejo)
        shutil.move(os.path.join(tmp, x), viejo)
    shutil.rmtree(tmp, ignore_errors=True)
    print('Respaldo OK: %d pestañas, %d shows con staff, %d hojas de ruta.' % (len(hojas), len(r.get('staff') or {}), len(r.get('hojasDeRuta') or {})))

if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
