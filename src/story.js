// Reads and checks a story file. Every problem is reported at once, in plain words.
import { countryNames } from './geo.js';

const KEYS = ['say', 'seconds', 'view', 'heading', 'highlight', 'labels', 'pins', 'lines', 'number', 'bars', 'source'];
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

export function wordsIn(text = '') { return text.split(/\s+/).filter(Boolean); }

export function prepare(raw) {
  const errors = [], names = new Set(countryNames()), places = raw.places || {};
  const point = (p, where) => {
    if (typeof p === 'string') { if (places[p]) return places[p]; errors.push(`${where}: "${p}" is not in "places".`); return [0, 0]; }
    if (isPoint(p)) return p;
    errors.push(`${where}: a point is a name from "places" or [longitude, latitude].`); return [0, 0];
  };
  for (const [name, p] of Object.entries(places)) if (!isPoint(p)) errors.push(`places.${name}: must be [longitude, latitude].`);
  if (!Array.isArray(raw.scenes) || !raw.scenes.length) errors.push('"scenes" must hold at least one scene.');

  const pace = raw.wordsPerMinute || 165;
  let start = 0;
  const scenes = (Array.isArray(raw.scenes) ? raw.scenes : []).map((s, i) => {
    const at = `Scene ${i + 1}`;
    for (const k of Object.keys(s)) if (!KEYS.includes(k)) errors.push(`${at}: unknown key "${k}". Known: ${KEYS.join(', ')}.`);
    const list = (k) => { if (s[k] === undefined) return []; if (Array.isArray(s[k])) return s[k]; errors.push(`${at}: "${k}" must be a list.`); return []; };
    let view = null;
    if (s.view === undefined && i === 0) view = 'world';
    else if (s.view === 'world') view = 'world';
    else if (s.view) {
      if (!(s.view.width_km > 0)) errors.push(`${at}: "view" needs "width_km", for example 900.`);
      view = { center: point(s.view.center, `${at} view`), width_km: s.view.width_km || 5000 };
    }
    const highlight = list('highlight');
    for (const n of highlight) if (!names.has(n)) {
      const near = [...names].filter((x) => x.toLowerCase().includes(String(n).toLowerCase().slice(0, 4))).slice(0, 4);
      errors.push(`${at}: no country called "${n}".${near.length ? ` Did you mean ${near.join(', ')}?` : ''}`);
    }
    const pins = list('pins').map((p) => (typeof p === 'string' ? { at: p, label: p } : p)).map((p) => ({ at: point(p.at, `${at} pin`), label: p.label || '', side: p.side === 'left' ? 'left' : 'right' }));
    const labels = list('labels').map((l) => { if (!l.text) errors.push(`${at}: a label needs "text".`); return { at: point(l.at, `${at} label`), text: l.text || '' }; });
    const lines = list('lines').map((l) => ({ points: (l.through || []).map((p) => point(p, `${at} line`)), dashed: !!l.dashed }));
    lines.forEach((l) => { if (l.points.length < 2) errors.push(`${at}: a line needs "through" with two or more points.`); });
    if (s.number && !Number.isFinite(s.number.value)) errors.push(`${at}: "number" needs a numeric "value".`);
    const bars = list('bars');
    bars.forEach((b) => { if (!Number.isFinite(b.value) || b.value < 0 || !b.label) errors.push(`${at}: every bar needs a "label" and a "value" of 0 or more.`); });
    if (s.number && bars.length) errors.push(`${at}: use "number" or "bars", not both.`);
    if ((s.number || bars.length || /\d/.test(`${s.say || ''}${s.heading || ''}`)) && !s.source) errors.push(`${at}: shows a figure but has no "source".`);
    if (s.seconds !== undefined && !(s.seconds >= 1)) errors.push(`${at}: "seconds" must be 1 or more.`);
    const seconds = s.seconds || Math.max(3, wordsIn(s.say).length / pace * 60 + 0.8);
    const scene = { say: s.say || '', heading: s.heading || '', source: s.source || '', number: s.number || null, view, highlight, labels, pins, lines, bars, start, seconds };
    start += seconds;
    return scene;
  });
  if (errors.length) throw Object.assign(new Error(errors.join('\n')), { friendly: true });
  scenes.forEach((s, i) => { s.view ??= scenes[i - 1].view; });
  return { title: raw.title || 'Map story', subtitles: raw.subtitles !== false, scenes, seconds: start };
}

/** Subtitle chunks of a scene: whole sentences, long ones split evenly, timed by word count. */
export function chunks(scene, size = 9) {
  const words = wordsIn(scene.say), per = scene.seconds / (words.length || 1), out = [];
  let sentence = [], t = scene.start;
  words.forEach((w, i) => {
    sentence.push(w);
    if (!/[.!?]["”]?$/.test(w) && i < words.length - 1) return;
    const parts = Math.ceil(sentence.length / size), n = sentence.length;
    for (let p = 0; p < parts; p++) {
      const part = sentence.slice(Math.round(n * p / parts), Math.round(n * (p + 1) / parts));
      out.push({ from: t, to: t += part.length * per, text: part.join(' ') });
    }
    sentence = [];
  });
  return out;
}
const stamp = (t) => { const ms = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const toSrt = (story) => story.scenes.flatMap((s) => chunks(s)).map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join('\n');
