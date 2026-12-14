# Неаполь 18–21.12

Мобільний веб-застосунок (PWA) з маршрутами поїздки: карта, кроки по днях, ZTL, кнопки «Відкрити в Google Maps».
Статичний сайт без бекенда та без збірки: `index.html` + `data.js` + `routes.geojson`.

## Як оновити маршрути

1. Отримайте ключ на [openrouteservice.org](https://openrouteservice.org/dev/#/signup).
2. Прорахуйте маршрути (Node 20+):

   ```sh
   ORS_KEY=ваш_ключ node napoli/build-routes.mjs
   ```

   У PowerShell: `$env:ORS_KEY="ваш_ключ"; node napoli/build-routes.mjs`.
   Можна також покласти ключ у файл `.ors_key` у корені репозиторію або в `napoli/` (його немає в git).

   Скрипт перевіряє, що машина не заходить у ZTL цього дня і на пішохідні вулиці.
   Якщо перевірка не проходить, `routes.geojson` не змінюється. Додайте проміжні точки (`via`) у `data.js` і запустіть скрипт знову.
3. `git commit` і `git push`. Через хвилину GitHub Pages оновить сайт.

## Як увімкнути GitHub Pages

Settings → Pages → Build and deployment → Source: **Deploy from a branch**, Branch: **main**, папка **/(root)** → Save.
Сайт поїздки відкривається з підпапки: https://vadymchernysh.github.io/travel101/napoli/

## Відкрити з телефона

https://vadymchernysh.github.io/travel101/napoli/ — або QR-код:

![QR](qr.png)

У Safari: «Поділитися» → «На початковий екран».

## Що де лежить

| Файл | Що в ньому |
|---|---|
| `data.js` | точки, кроки днів, проміжні точки для машини, ZTL (розклад + межі з OpenStreetMap) |
| `routes.geojson` | прораховані відрізки (ORS), генерується `build-routes.mjs` |
| `index.html` | увесь інтерфейс (Leaflet 1.9.4 з unpkg, тайли OpenStreetMap) |
| `sw.js`, `manifest.json`, `icons/` | PWA: робота без інтернету, «Додати на головний екран» |
| `tools/` | оновлення ZTL з OSM, іконки, QR-код |

Оновити межі ZTL з OpenStreetMap (з папки `napoli/`): збережіть відповідь Overpass у `tools/src/overpass-ztl.json`, потім

```sh
node tools/ztl-from-osm.mjs tools/src/overpass-ztl.json > tools/src/ztl.osm.json && node tools/ztl-to-data.mjs
```

## Джерела

- Межі ZTL Неаполя: OpenStreetMap (relations 19164566, 19164565, 19164567, 19164564), © учасники OpenStreetMap, ODbL.
- Розклад ZTL Morelli–Filangieri–Mille: [comune.napoli.it](https://www.comune.napoli.it/ztl-morelli-filangieri-mille).
- Різдвяна ZTL Сорренто (7.12–6.01; у свята 10–13 і з 19:30): [ilmattino.it](https://www.ilmattino.it/napoli/area_metropolitana/ztl_di_natale_centro_di_sorrento-9933357.html).
- Маршрути: [openrouteservice.org](https://openrouteservice.org).
