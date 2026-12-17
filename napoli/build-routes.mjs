// Один раз прораховує всі відрізки маршрутів через OpenRouteService і пише routes.geojson.
//   ORS_KEY=ваш_ключ node build-routes.mjs        (або покладіть ключ у файл .ors_key; запускати можна з будь-якої папки)
// Пішки — foot-walking; машина — driving-car з avoid_polygons = ZTL цього дня;
// таксі — driving-car без обмежень (таксі можна в ZTL); фунікулер — колія з OSM.
// Збірка падає, якщо машина заходить у ZTL або на пішохідну вулицю.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TRIP = require('./data.js');
const FUN = JSON.parse(readFileSync(new URL('./tools/src/funicular-centrale.json', import.meta.url), 'utf8')).coordinates;   // Augusteo → Fuga
const FUN_CHIAIA = JSON.parse(readFileSync(new URL('./tools/src/funicular-chiaia.json', import.meta.url), 'utf8')).coordinates;  // Parco Margherita → Cimarosa
const here = f => new URL(f, import.meta.url);               // шляхи відносно папки скрипта
const keyFile = ['./.ors_key', '../.ors_key'].map(here).find(u => existsSync(u));
const KEY = (process.env.ORS_KEY || (keyFile ? readFileSync(keyFile, 'utf8') : '')).trim();
if (!KEY) { console.error('Немає ключа: задайте ORS_KEY=... або покладіть ключ у файл .ors_key (у napoli/ або в корені репозиторію)'); process.exit(1); }

const ll = ([lat, lng]) => [lng, lat];
const pt = id => TRIP.points[id];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function avoidFor(dayId) {
  const polys = [];
  for (const z of TRIP.ztl) {
    if (z.avoid !== 'always' && !z.avoid.includes(dayId)) continue;
    const f = TRIP.ztlGeo.features.find(f => f.properties.osm === z.osm);
    polys.push(...f.geometry.coordinates);
  }
  for (const z of TRIP.noCarZones || []) polys.push(z.poly);
  return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
}

// --- геометрія для перевірки ZTL ---
function inRing([x, y], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segX(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
function ztlHits(line, dayId) {
  const hits = new Set();
  for (const z of TRIP.ztl) {
    if (z.avoid !== 'always' && !z.avoid.includes(dayId)) continue;
    const rings = TRIP.ztlGeo.features.find(f => f.properties.osm === z.osm).geometry.coordinates.map(p => p[0]);
    for (const ring of rings) {
      if (line.some(p => inRing(p, ring))) { hits.add(z.name); break; }
      for (let i = 1; i < line.length && !hits.has(z.name); i++)
        for (let k = 1; k < ring.length; k++) if (segX(line[i - 1], line[i], ring[k - 1], ring[k])) { hits.add(z.name); break; }
    }
  }
  return [...hits];
}

// --- ORS ---
let lastCall = 0;
async function ors(profile, coords, avoid) {
  const body = { coordinates: coords, instructions: true, language: 'en' };
  if (avoid) body.options = { avoid_polygons: avoid };
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = 1600 - (Date.now() - lastCall);          // ліміт 40 запитів/хв
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const res = await fetch(`https://api.heigit.org/openrouteservice/v2/directions/${profile}/geojson`, {
      method: 'POST',
      headers: { Authorization: KEY, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify(body)
    });
    if (res.status === 429) { await sleep(15000); continue; }
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { throw new Error(`ORS ${res.status}: ${text.slice(0, 200)}`); }
    if (!res.ok) throw new Error(`ORS ${res.status}: ${JSON.stringify(json.error || json)}`);
    return json.features[0];
  }
  throw new Error('ORS: забагато запитів (429)');
}

// ORS рахує серпантин узбережжя як звичайну дорогу. На SS163 й дорогах до Равелло/Позітано
// реальний час у ~1,6 раза більший (вузько, автобуси, повороти) — множимо час цих ділянок.
const SERPENTINE = /SS163|Amalfitana|Meta Amalfi|SR373|Cigliano|Via della Repubblica|SP1\b|Strada Provinciale 1\b|Via Pasitea|Cristoforo Colombo|Guglielmo Marconi|Pantaleone Comite|Mortora San Liborio|SP255/;
const SLOW = 1.6;

const cache = new Map();
async function leg(dayId, from, to, step) {
  const a = pt(from), b = pt(to);
  if (step.m === 'fun') {
    const chiaia = [from, to].some(p => p === 'pmarg' || p === 'cimar');
    const track = chiaia ? FUN_CHIAIA : FUN;
    const up = from === 'augusteo' || from === 'pmarg';
    const line = up ? track : [...track].reverse();
    return chiaia ? { line, km: 0.5, min: 5, roads: ['Funicolare di Chiaia'] } : { line, km: 0.8, min: 5, roads: ['Funicolare Centrale'] };
  }
  const profile = step.m === 'walk' ? 'foot-walking' : 'driving-car';
  const coords = [ll(a), ...(step.via || []).map(v => ll(TRIP.via[v])), ll(b)];
  const avoid = step.m === 'car' ? avoidFor(dayId) : null;
  const key = JSON.stringify([profile, coords, avoid ? dayId : 0]);
  if (!cache.has(key)) {
    const f = await ors(profile, coords, avoid);
    const roads = [];
    let sec = 0, curvy = 0;
    for (const s of f.properties.segments) for (const st of s.steps) {
      if (st.name && st.name !== '-' && st.distance > 150 && roads.at(-1) !== st.name) roads.push(st.name);
      const slow = profile === 'driving-car' && SERPENTINE.test(st.name || '');
      sec += st.duration * (slow ? SLOW : 1);
      if (slow) curvy += st.duration;
    }
    cache.set(key, {
      line: f.geometry.coordinates.map(([x, y]) => [+x.toFixed(6), +y.toFixed(6)]),
      km: +(f.properties.summary.distance / 1000).toFixed(1),
      min: Math.round(sec / 60),                                   // з поправкою на серпантин
      minOrs: Math.round(f.properties.summary.duration / 60),      // як порахував ORS
      curvy: curvy > 300,                                          // >5 хв серпантину
      roads,
      allNames: f.properties.segments.flatMap(s => s.steps.map(st => st.name || ''))
    });
  }
  return cache.get(key);
}

const features = [], problems = [];
for (const day of TRIP.days) {
  for (let i = 1; i < day.steps.length; i++) {
    const s = day.steps[i], from = day.steps[i - 1].p;
    if (!s.m) continue;
    const r = await leg(day.id, from, s.p, s);
    process.stdout.write(`${day.id} #${i + 1} ${from} → ${s.p} [${s.m}] ${r.km} км, ${r.min} хв${r.curvy ? ` (ORS ${r.minOrs})` : ''}${s.m === 'car' || s.m === 'taxi' ? ' · ' + r.roads.slice(0, 8).join(' → ') : ''}\n`);
    if (s.m === 'car') {
      const hits = ztlHits(r.line, day.id);
      if (hits.length) problems.push(`${day.id} #${i + 1} ${from} → ${s.p}: заходить у ${hits.join(', ')}`);
      const bad = TRIP.noCarStreets.filter(n => r.allNames.some(x => x.includes(n)));
      if (bad.length) problems.push(`${day.id} #${i + 1} ${from} → ${s.p}: пішохідна вулиця ${bad.join(', ')}`);
    }
    features.push({
      type: 'Feature',
      properties: { day: day.id, i, mode: s.m, km: r.km, min: r.min, minOrs: r.minOrs, curvy: r.curvy, roads: r.roads.slice(0, 10) },
      geometry: { type: 'LineString', coordinates: r.line }
    });
  }
}

const out = JSON.stringify({ type: 'FeatureCollection', generated: new Date().toISOString(), features });
if (problems.length) {
  writeFileSync(here('./routes.failed.geojson'), out);
  console.error('\nМАРШРУТИ ЗАХОДЯТЬ У ЗАБОРОНЕНІ ЗОНИ (routes.geojson не змінено, див. routes.failed.geojson):\n' + problems.join('\n'));
  console.error('Додайте проміжні точки (via) у data.js і запустіть знову.');
  process.exit(2);
}
writeFileSync(here('./routes.geojson'), out);
console.log(`\nГотово: routes.geojson, ${features.length} відрізків, ZTL-перевірку пройдено.`);
