// Перетворює відповідь Overpass (out geom) з ZTL-релаціями Неаполя на GeoJSON-полігони.
// node tools/ztl-from-osm.mjs overpass.json > ztl.osm.geojson
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const key = p => p[0].toFixed(7) + ',' + p[1].toFixed(7);
function rings(ways) {
  const segs = ways.map(w => w.geometry.map(g => [g.lon, g.lat]));
  const out = [];
  while (segs.length) {
    let ring = segs.shift();
    let grown = true;
    while (key(ring[0]) !== key(ring[ring.length - 1]) && grown) {
      grown = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], end = key(ring[ring.length - 1]);
        if (key(s[0]) === end) ring = ring.concat(s.slice(1));
        else if (key(s[s.length - 1]) === end) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        segs.splice(i, 1); grown = true; break;
      }
    }
    if (key(ring[0]) !== key(ring[ring.length - 1])) throw new Error('незамкнене кільце');
    out.push(ring);
  }
  return out;
}
const features = d.elements.filter(e => e.type === 'relation' && e.bounds.minlat > 40.8).map(e => ({
  type: 'Feature',
  properties: { osm: 'relation/' + e.id, name: e.tags.name },
  geometry: { type: 'MultiPolygon', coordinates: rings(e.members.filter(m => m.type === 'way' && m.role !== 'inner')).map(r => [r]) }
}));
console.log(JSON.stringify({ type: 'FeatureCollection', features }));
