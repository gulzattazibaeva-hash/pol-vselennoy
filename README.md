# Пол-Вселенной

**Открыть сайт:** https://gulzattazibaeva-hash.github.io/pol-vselennoy/

Сайт с 3D-полётом от Земли до края видимой Вселенной. Нажимаешь на объект, подлетаешь и читаешь, что это, что у него внутри, зачем он нужен и как далеко от Земли.

**Запуск:** двойной щелчок по `index.html` или `start.bat`. Сервер не нужен. Из сети берутся только шрифты.

## Что настоящее, а что нет
- 54 объекта в `js/data.js` настоящие: координаты, расстояния и размеры. Координаты и расстояния сверены с Wikidata 27.12.2026.
- Ещё 8702 настоящие звезды, видимые глазом: [HYG Database v3.8](https://github.com/astronexus/HYG-Database), лицензия CC BY-SA 4.0. `js/stars.js` сделан из неё скриптом `tools/make_stars.py` и распространяется по той же лицензии. Температура и размер этих звёзд посчитаны по цвету и яркости, они примерные.
- Солнечная система: 8 планет, Плутон и 9 спутников. Планеты стоят там, где находятся сегодня: место считается по элементам орбит JPL. Спутники, кроме Луны, стоят на орбитах условно.
- 21 система у других звёзд, 73 планеты: орбиты, размеры и температуры из [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) (таблица pscomppars, 27.12.2026), `js/exo.js` сделан скриптом `tools/make_exo.py`. Поверхность этих планет придумана, их никто не видел вблизи. Место планеты на орбите условное.
- Остальные звёзды и галактики на фоне создаёт программа. На карточке это написано.
- Вид объектов нарисован по описаниям и снимкам, это модели, а не фотографии. Толщина слоёв в разрезах условная.

## Правки
Исходники: `src/page.html`, `css/`, `js/`. После правок:

    python build.py
    node tests/test.mjs

`vendor/three/three.slim.js` это сжатый Three.js только с нужными частями. Если в коде понадобилась новая часть, добавь её в `vendor/three/entry.js` и собери:

    npx esbuild vendor/three/entry.js --bundle --minify --format=esm --legal-comments=inline --charset=utf8 --outfile=vendor/three/three.slim.js

## Чужие материалы
- Звёзды: [HYG Database](https://github.com/astronexus/HYG-Database) (astronexus), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Отобраны звёзды ярче 6,5 величины, данные сокращены.
- Планеты у других звёзд: NASA Exoplanet Archive (Caltech, NASA).
- 3D: [Three.js](https://threejs.org) r160, лицензия MIT.
- Снимок Земли: NASA Blue Marble.
