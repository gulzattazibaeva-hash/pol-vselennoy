# Таблица планет из NASA Exoplanet Archive (pscomppars, csv) -> js/exo.js
# python -I tools/make_exo.py p.csv
import csv, json, pathlib, sys
M = {'Radial Velocity': 'v', 'Transit': 't', 'Imaging': 'i', 'Pulsar Timing': 'p'}
f = lambda v, n=4: float(f'%.{n}g' % float(v)) if v else 0
S = {}
for r in csv.DictReader(open(sys.argv[1], encoding='utf-8')):
    s = S.setdefault(r['hostname'], {'ra': round(float(r['ra']), 4), 'dec': round(float(r['dec']), 4), 'd': round(float(r['sy_dist']) * 3.26156, 3), 'T': round(f(r['st_teff'])), 'R': f(r['st_rad']), 'hip': int((r['hip_name'] or 'HIP 0').split()[1]), 'p': []})
    s['p'].append([r['pl_letter'], f(r['pl_orbsmax']), f(r['pl_rade'], 3), f(r['pl_orbper']), round(f(r['pl_eqt'])), int(r['disc_year']), M[r['discoverymethod']], int(r['rcalc'])])
out = '// Сделано tools/make_exo.py из NASA Exoplanet Archive. Планета: [буква, орбита а. е., радиус Земель, год в сутках, температура K, открыта, способ, радиус посчитан по массе]\nexport const EXO = {\n' + ''.join(f'  {json.dumps(k)}: {json.dumps(v)},\n' for k, v in S.items()) + '};\n'
(pathlib.Path(__file__).parent.parent / 'js/exo.js').write_text(out, encoding='utf-8', newline='\n')
print(len(S), sum(len(s['p']) for s in S.values()))
