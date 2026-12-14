// Вписує геометрію ZTL з tools/src/ztl.osm.json у кінець data.js (між маркерами).
// node tools/ztl-from-osm.mjs tools/src/overpass-ztl.json > tools/src/ztl.osm.json && node tools/ztl-to-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const geo = JSON.parse(readFileSync('tools/src/ztl.osm.json', 'utf8'));
const round = c => Array.isArray(c[0]) ? c.map(round) : [+c[0].toFixed(6), +c[1].toFixed(6)];
for (const f of geo.features) f.geometry.coordinates = round(f.geometry.coordinates);
const M1 = '// --- ZTL з OpenStreetMap (ODbL), згенеровано tools/ztl-to-data.mjs ---', M2 = '// --- кінець ZTL ---';
let src = readFileSync('data.js', 'utf8');
const i = src.indexOf(M1);
if (i >= 0) src = src.slice(0, i).trimEnd() + '\n';
src += `\n${M1}\nTRIP.ztlGeo = ${JSON.stringify(geo)};\n${M2}\nif (typeof module !== 'undefined') module.exports = TRIP;\n`;
writeFileSync('data.js', src);
console.log('ZTL полігонів:', geo.features.length);
