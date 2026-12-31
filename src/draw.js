// Draws one frame. Everything is laid out for 1920x1080 and scaled.
import { createRequire } from 'node:module';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { interpolateZoom } from 'd3-interpolate';
import { WORLD, countries, kmToUnits, project } from './geo.js';
import { chunks } from './story.js';

const require = createRequire(import.meta.url);
for (const w of [500, 800]) GlobalFonts.registerFromPath(require.resolve(`@fontsource/archivo/files/archivo-latin-${w}-normal.woff2`), `Archivo${w}`);
const font = (w, px) => `${px}px Archivo${w}, sans-serif`;
const C = { sea: '#14323D', land: '#E8E1CF', border: '#B9B09A', coast: '#0C2129', hot: '#FFD21F', ink: '#14130F', route: '#FF5A36', paper: '#FFFFFF' };
const W = 1920, H = 1080;
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
const out = (t) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;

function target(scene) {
  if (scene.view === 'world') return [WORLD / 2, project([0, 22])[1], WORLD * 0.98];
  const { center, width_km } = scene.view, [x, y] = project(center), w = kmToUnits(width_km, center[1]);
  return [x - (scene.number || scene.bars.length ? w * 0.14 : 0), y, w]; // leave room for the card on the left
}

export function makePainter(story, width) {
  const canvas = createCanvas(width, Math.round(width * 9 / 16)), ctx = canvas.getContext('2d');
  const views = story.scenes.map(target);
  const moves = views.map((v, i) => (i ? interpolateZoom(views[i - 1], v) : null));
  const subs = story.scenes.map((s) => chunks(s));

  return function paint(t) {
    let i = story.scenes.findIndex((s) => t < s.start + s.seconds);
    if (i < 0) i = story.scenes.length - 1;
    const s = story.scenes[i], local = t - s.start, travel = i ? Math.min(1.8, s.seconds * 0.4) : 0;
    let [cx, cy, vw] = travel && local < travel ? moves[i](ease(local / travel)) : views[i];
    vw *= 1 - 0.03 * (local / s.seconds) * (local >= travel ? (local - travel) / (s.seconds - travel) : 0); // slow push in
    const k = W / vw, sx = (x) => (x - cx) * k + W / 2, sy = (y) => (y - cy) * k + H / 2;
    const seen = out((local - travel * 0.8) / 0.6); // overlays wait for the camera

    ctx.setTransform(width / W, 0, 0, width / W, 0, 0);
    ctx.fillStyle = C.sea; ctx.fillRect(0, 0, W, H);

    // land
    const level = k > 0.35 ? '10m' : k > 0.06 ? '50m' : '110m', px = width / W;
    const inView = countries(level).filter((c) => sx(c.box[2]) > 0 && sx(c.box[0]) < W && sy(c.box[3]) > 0 && sy(c.box[1]) < H);
    ctx.setTransform(k * px, 0, 0, k * px, (W / 2 - cx * k) * px, (H / 2 - cy * k) * px);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.coast; ctx.lineWidth = 7 / k; for (const c of inView) ctx.stroke(c.path);
    ctx.fillStyle = C.land; for (const c of inView) ctx.fill(c.path);
    const hot = inView.filter((c) => s.highlight.includes(c.name));
    ctx.globalAlpha = seen; ctx.fillStyle = C.hot; for (const c of hot) ctx.fill(c.path); ctx.globalAlpha = 1;
    ctx.strokeStyle = C.border; ctx.lineWidth = 1.6 / k; for (const c of inView) ctx.stroke(c.path);
    ctx.setTransform(px, 0, 0, px, 0, 0);

    for (const l of s.labels) { const [x, y] = project(l.at); text(l.text, sx(x), sy(y), { size: 38, color: C.ink, align: 'center', alpha: seen }); }

    // routes draw themselves in
    const grow = ease((local - travel) / Math.min(2.4, Math.max(0.8, (s.seconds - travel) * 0.6)));
    for (const l of s.lines) route(l, grow, sx, sy);

    s.pins.forEach((p, n) => {
      const a = out((local - travel * 0.8 - n * 0.18) / 0.45); if (a <= 0) return;
      const [x, y] = project(p.at).map((v, d) => (d ? sy(v) : sx(v)));
      ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, 13 * a, 0, 7); ctx.fillStyle = C.route; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = C.paper; ctx.stroke(); ctx.globalAlpha = 1;
      if (p.label) tag(p.label, p.side === 'left' ? x - 26 : x + 26, y, p.side, a);
    });

    if (s.heading) heading(s.heading, seen);
    const cardAge = local - travel * 0.8;
    if (s.number) numberCard(s.number, seen, cardAge);
    if (s.bars.length) barCard(s, seen, cardAge);
    if (s.source) text(`Source: ${s.source}`, 60, H - 34, { size: 24, weight: 500, color: '#DCE7EA', alpha: seen, back: 'rgba(12,33,41,.78)' });
    if (story.subtitles) { const c = subs[i].find((x) => t < x.to); if (c) subtitle(c.text); }
    return canvas;
  };

  function text(str, x, y, { size, weight = 800, color, align = 'left', alpha = 1, back }) {
    ctx.globalAlpha = alpha; ctx.font = font(weight, size); ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (back) { const w = ctx.measureText(str).width; ctx.fillStyle = back; ctx.fillRect(x - 12, y - size * 0.8, w + 24, size * 1.6); }
    ctx.fillStyle = color; ctx.fillText(str, x, y); ctx.globalAlpha = 1;
  }
  function tag(str, x, y, side, a) {
    ctx.font = font(800, 30); const w = ctx.measureText(str).width + 28, left = side === 'left' ? x - w : x;
    ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.fillRect(left, y - 25, w, 50); ctx.globalAlpha = 1;
    text(str, left + 14, y + 1, { size: 30, color: C.paper, alpha: a });
  }
  function wrap(str, size, max) {
    ctx.font = font(800, size); const lines = ['']; 
    for (const w of str.split(/\s+/)) { const next = `${lines.at(-1)} ${w}`.trim(); if (lines.at(-1) && ctx.measureText(next).width > max) lines.push(w); else lines[lines.length - 1] = next; }
    return lines;
  }
  function heading(str, a) {
    ctx.font = font(800, 62);
    wrap(str, 62, 1500).forEach((line, n) => {
      const w = ctx.measureText(line).width; ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.fillRect(60, 56 + n * 88, (w + 44) * a, 88); ctx.globalAlpha = 1;
      text(line, 82, 102 + n * 88, { size: 62, color: C.hot, alpha: a });
    });
  }
  function card(h, a) { ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.fillRect(60, 560 - h / 2, 600, h); ctx.fillStyle = C.hot; ctx.fillRect(60, 560 - h / 2, 10, h); ctx.globalAlpha = 1; return 560 - h / 2; }
  function numberCard(n, a, age) {
    const d = n.decimals ?? (Number.isInteger(n.value) ? 0 : 1), from = n.from ?? 0, v = from + (n.value - from) * out(age / 1.4);
    const str = `${n.prefix || ''}${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}${n.suffix || ''}`;
    const lines = wrap(n.label || '', 34, 520), top = card(210 + lines.length * 44, a);
    let size = 150; ctx.font = font(800, size); const full = ctx.measureText(str).width; if (full > 520) size *= 520 / full;
    text(str, 100, top + 105, { size, color: C.hot, alpha: a });
    lines.forEach((l, i) => text(l, 100, top + 208 + i * 44, { size: 34, weight: 500, color: C.paper, alpha: a }));
  }
  function barCard(s, a, age) {
    const max = Math.max(...s.bars.map((b) => b.value)) || 1, top = card(60 + s.bars.length * 104, a);
    s.bars.forEach((b, i) => {
      const y = top + 34 + i * 104, g = out((age - i * 0.35) / 0.9);
      text(b.label, 100, y + 16, { size: 28, weight: 500, color: C.paper, alpha: a });
      ctx.globalAlpha = a; ctx.fillStyle = i === s.bars.length - 1 ? C.route : C.hot; ctx.fillRect(100, y + 40, 390 * b.value / max * g, 40); ctx.globalAlpha = 1;
      text(b.show ?? String(b.value), 112 + 390 * b.value / max * g, y + 61, { size: 34, color: C.paper, alpha: a * g });
    });
  }
  function route(l, g, sx, sy) {
    if (g <= 0) return;
    const p = l.points.map((q) => project(q)).map(([x, y]) => [sx(x), sy(y)]), pts = [];
    for (let i = 0; i < p.length - 1; i++) { // Catmull-Rom, so a few points make a smooth route
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
      for (let j = 0; j < 24; j++) { const t = j / 24, m = (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3); pts.push([m(0), m(1)]); }
    }
    pts.push(p.at(-1));
    const last = g * (pts.length - 1), n = Math.floor(last), head = pts[n + 1] ? pts[n].map((v, d) => v + (pts[n + 1][d] - v) * (last - n)) : pts[n];
    ctx.beginPath(); pts.slice(0, n + 1).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.lineTo(...head);
    ctx.lineCap = 'round'; ctx.setLineDash(l.dashed ? [22, 20] : []); ctx.strokeStyle = C.coast; ctx.lineWidth = 15; if (!l.dashed) ctx.stroke(); ctx.strokeStyle = C.route; ctx.lineWidth = 8; ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(...head, 11, 0, 7); ctx.fillStyle = C.paper; ctx.fill();
  }
  function subtitle(str) {
    const lines = wrap(str, 44, 1300), h = lines.length * 58; let y = H - 92 - h;
    for (const l of lines) { ctx.font = font(800, 44); const w = ctx.measureText(l).width; ctx.fillStyle = 'rgba(20,19,15,.86)'; ctx.fillRect(W / 2 - w / 2 - 22, y, w + 44, 58); text(l, W / 2, y + 30, { size: 44, color: C.paper, align: 'center' }); y += 58; }
  }
}
