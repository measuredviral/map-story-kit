// Map data (Natural Earth, public domain) as Mercator paths in fixed world units.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Path2D } from '@napi-rs/canvas';
import { feature } from 'topojson-client';
import { geoArea, geoCentroid } from 'd3-geo';

const require = createRequire(import.meta.url);
export const WORLD = 65536;
const EARTH_KM = 40075;

export function project([lon, lat]) {
  const phi = Math.max(-84, Math.min(84, lat)) * Math.PI / 180;
  return [(lon + 180) / 360 * WORLD, (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * WORLD];
}
/** Width of a view in world units, for a width in km measured at that latitude. */
export const kmToUnits = (km, lat) => km / (EARTH_KM * Math.cos(lat * Math.PI / 180)) * WORLD;

const cache = {};
/** level: '110m' | '50m' | '10m' */
export function countries(level) {
  if (cache[level]) return cache[level];
  const topo = JSON.parse(readFileSync(require.resolve(`world-atlas/countries-${level}.json`)));
  return cache[level] = feature(topo, topo.objects.countries).features.map((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const path = new Path2D();
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    let biggest = polys[0], area = -1;
    for (const poly of polys) {
      const a = geoArea({ type: 'Polygon', coordinates: poly });
      if (a > area) { area = a; biggest = poly; }
      for (const ring of poly) {
        // Keep each ring in one piece across the 180° line, then draw a copy on the other side.
        let shift = 0;
        const pts = ring.map((pt, i) => {
          if (i) { const d = pt[0] - ring[i - 1][0]; if (d > 180) shift -= 360; else if (d < -180) shift += 360; }
          return project([pt[0] + shift, pt[1]]);
        });
        const xs = pts.map((q) => q[0]), min = Math.min(...xs), max = Math.max(...xs);
        for (const dx of [0, ...(min < 0 ? [WORLD] : []), ...(max > WORLD ? [-WORLD] : [])]) {
          pts.forEach(([x, y], i) => {
            if (i) path.lineTo(x + dx, y); else path.moveTo(x + dx, y);
            box[1] = Math.min(box[1], y); box[3] = Math.max(box[3], y);
          });
          path.closePath();
          box[0] = Math.min(box[0], min + dx); box[2] = Math.max(box[2], max + dx);
        }
      }
    }
    return { name: f.properties.name, path, box, center: geoCentroid({ type: 'Polygon', coordinates: biggest }) };
  });
}
export const countryNames = () => countries('110m').map((c) => c.name).concat(countries('50m').map((c) => c.name)).filter((n, i, all) => all.indexOf(n) === i).sort();
