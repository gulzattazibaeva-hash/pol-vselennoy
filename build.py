"""Собирает index.html, который открывается двойным щелчком без сервера: python build.py
Исходники: src/page.html, css/style.css, js/*.js, vendor/."""
import base64, pathlib, re

ROOT = pathlib.Path(__file__).parent
read = lambda p: (ROOT / p).read_text(encoding='utf-8')
b64 = lambda b: base64.b64encode(b).decode('ascii')
# Текст без base64: сервер сжимает его в несколько раз лучше, страница быстрее открывается на телефоне
ESC = {'%': '%25', '#': '%23', '\n': '%0A', '\r': '', '\t': '%09', '"': '%22', '<': '%3C', '\\': '%5C'}
data_url = lambda t: 'data:text/javascript;charset=utf-8,' + ''.join(ESC.get(c, c) for c in t)
local = lambda c: re.sub(r"from '\./([\w-]+\.js)'", r"from 'pv/\1'", c)

imports = {'three': data_url(read('vendor/three/three.slim.js'))}
for name in ('data.js', 'nav.js', 'models.js', 'stars.js', 'starinfo.js', 'exo.js', 'systems.js'):
    imports['pv/' + name] = data_url(local(read('js/' + name)))
importmap = '{"imports":{' + ',\n'.join(f'"{k}":"{v}"' for k, v in imports.items()) + '}}'
main = local(read('js/app.js')).replace('</script', r'<\/script')
earth = 'data:image/jpeg;base64,' + b64((ROOT / 'vendor/earth.jpg').read_bytes())

page = read('src/page.html')
page = page.replace('<link rel="stylesheet" href="../css/style.css" />', f'<style>\n{read("css/style.css")}</style>')
page = re.sub(r'<script type="importmap">.*?</script>', lambda m: f'<script type="importmap">{importmap}</script>', page, flags=re.S)
page = page.replace('<script type="module" src="../js/app.js"></script>', f'<script>window.PV_EARTH="{earth}"</script>\n<script type="module">\n{main}\n</script>')
assert '../' not in re.sub(r'"data:[^"]+"', '', page), 'в странице остались внешние пути'
(ROOT / 'index.html').write_text(page, encoding='utf-8', newline='\n')
print('index.html собран:', round(len(page.encode()) / 1048576, 2), 'МБ')
