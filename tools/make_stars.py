"""Делает js/stars.js из каталога HYG: python -I tools/make_stars.py путь/hyg_v38.csv.gz
Берёт звёзды ярче 6,5 величины (видны глазом) с известным расстоянием. Звёзды, у которых уже есть своя карточка, пропускает."""
import csv, gzip, json, pathlib, sys

HAVE = {'Sol', 'Sirius', 'Vega', 'Arcturus', 'Aldebaran', 'Polaris', 'Betelgeuse', 'Rigel', 'Antares', 'Mira', 'Rigil Kentaurus', 'Copernicus', 'Helvetios'}
CI = dict(O=-.3, B=-.15, A=.1, F=.4, G=.7, K=1.1, M=1.6)
out, unknown = [], 0
for x in csv.DictReader(gzip.open(sys.argv[1], 'rt', encoding='utf-8')):
    if not x['mag'] or float(x['mag']) > 6.5 or x['proper'] in HAVE or (x['bayer'], x['con']) == ('Eta', 'Car'): continue
    d = float(x['dist'])
    if d >= 100000: unknown += 1; continue
    ci = float(x['ci']) if x['ci'] else CI.get(x['spect'][:1], .7)
    out.append([round(float(x['ra']) * 15, 3), round(float(x['dec']), 3), float(f'{d * 3.26156:.4g}'), round(float(x['absmag']), 2), round(ci, 2),
                x['spect'], x['proper'], x['bayer'], x['flam'], x['con'], int(x['hip'] or 0), round(float(x['mag']), 1)])
out.sort(key=lambda r: r[11])
p = pathlib.Path(__file__).parent.parent / 'js/stars.js'
p.write_text('// Создано tools/make_stars.py из HYG Database v3.8 (astronexus). Прямое восхождение°, склонение°, расстояние св. лет, абс. величина, B−V, спектр, имя, Байер, Флемстид, созвездие, HIP, величина\nexport const STARS = '
             + json.dumps(out, ensure_ascii=False, separators=(',', ':')).replace('],[', '],\n[') + ';\n', encoding='utf-8', newline='\n')
print('звёзд:', len(out), 'без расстояния:', unknown, 'КБ:', p.stat().st_size // 1024)
print([(r[6], r[7], r[9]) for r in out if r[6]][:110])
print('спектры без буквы:', sum(not r[5] for r in out), 'байер примеры', sorted({r[7] for r in out})[:60])
