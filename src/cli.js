import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createCanvas } from '@napi-rs/canvas';
import { countryNames } from './geo.js';
import { makePainter } from './draw.js';
import { prepare, toSrt, wordsIn } from './story.js';

const HELP = `Map Story Kit

  ./mapstory check  story.json                 find mistakes, show scene times
  ./mapstory sheet  story.json                 one picture with every scene
  ./mapstory still  story.json --at 12         one frame at 12 seconds
  ./mapstory render story.json [--draft] [--audio voice.mp3]
  ./mapstory countries [part of a name]        names that "highlight" accepts

Results are saved in out/<story name>/.`;
const fail = (msg) => { throw Object.assign(new Error(msg), { friendly: true }); };

function load(file) {
  if (!file) fail('Which story? For example: ./mapstory check examples/chokepoints.json');
  if (!existsSync(file)) fail(`File not found: ${file}`);
  let raw; try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { fail(`${file} is not valid JSON: ${e.message}`); }
  return prepare(raw);
}
async function run(cmd, args) {
  const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr.on('data', (d) => { err += d; });
  p.on('error', () => {}); const [code] = await Promise.race([once(p, 'close'), once(p, 'error').then(() => ['missing'])]);
  if (code === 'missing') fail(`${cmd} is not installed. See https://ffmpeg.org/download.html`);
  if (code) fail(`${cmd} stopped: ${err.trim().split('\n').slice(-3).join('\n')}`);
}
async function segment(story, { width, fps, from, to, file }) {
  const paint = makePainter(story, width), h = Math.round(width * 9 / 16);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${h}`, '-r', String(fps), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-threads', '2', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(ff, 'close');
  for (let f = from; f < to; f++) if (!ff.stdin.write(paint(f / fps).data())) await once(ff.stdin, 'drain');
  ff.stdin.end(); const [code] = await done; if (code) fail('ffmpeg could not write the video.');
}

async function main() {
  const { values: o, positionals: [cmd, arg] } = parseArgs({ allowPositionals: true, options: { at: { type: 'string' }, draft: { type: 'boolean' }, audio: { type: 'string' }, segment: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help || !cmd) return console.log(HELP);
  if (cmd === 'countries') return console.log(countryNames().filter((n) => n.toLowerCase().includes((arg || '').toLowerCase())).join('\n'));
  if (!['check', 'sheet', 'still', 'render'].includes(cmd)) fail(`Unknown command "${cmd}".\n\n${HELP}`);
  const story = load(arg);
  if (o.segment) return segment(story, JSON.parse(o.segment));
  const dir = resolve('out', basename(arg).replace(/\.json$/, '')); 

  if (cmd === 'check') {
    story.scenes.forEach((s, i) => console.log(`${String(i + 1).padStart(2)}  ${s.start.toFixed(1).padStart(5)}s  ${s.seconds.toFixed(1)}s  ${(s.heading || s.say).slice(0, 60)}${s.source ? `  [${s.source}]` : ''}`));
    return console.log(`OK: ${story.scenes.length} scenes, ${story.seconds.toFixed(1)} seconds, ${story.scenes.reduce((n, s) => n + wordsIn(s.say).length, 0)} words.`);
  }
  mkdirSync(dir, { recursive: true });
  if (cmd === 'still') {
    const at = Number(o.at ?? 0); if (!(at >= 0 && at <= story.seconds)) fail(`--at must be between 0 and ${story.seconds.toFixed(1)}.`);
    const file = join(dir, `still-${at}s.png`); writeFileSync(file, makePainter(story, 1920)(at).toBuffer('image/png')); return console.log(file);
  }
  if (cmd === 'sheet') {
    const cols = 3, w = 640, h = 360, sheet = createCanvas(cols * w, Math.ceil(story.scenes.length / cols) * h), ctx = sheet.getContext('2d'), paint = makePainter(story, 1280);
    story.scenes.forEach((s, i) => ctx.drawImage(paint(s.start + s.seconds * 0.92), (i % cols) * w, Math.floor(i / cols) * h, w, h));
    const file = join(dir, 'sheet.png'); writeFileSync(file, sheet.toBuffer('image/png')); return console.log(file);
  }
  if (o.audio && !existsSync(o.audio)) fail(`Audio not found: ${o.audio}`);
  const began = Date.now(), width = o.draft ? 960 : 1920, fps = o.draft ? 15 : 30, frames = Math.round(story.seconds * fps);
  const jobs = Math.max(1, Math.min(6, availableParallelism() - 2, Math.ceil(frames / 30))), tmp = mkdtempSync(join(tmpdir(), 'mapstory-'));
  try {
    const files = Array.from({ length: jobs }, (_, i) => join(tmp, `${i}.mp4`));
    await run('ffmpeg', ['-version']);
    await Promise.all(files.map(async (file, i) => {
      const spec = { width, fps, from: Math.floor(frames * i / jobs), to: Math.floor(frames * (i + 1) / jobs), file };
      await run(process.execPath, [fileURLToPath(import.meta.url), 'render', arg, '--segment', JSON.stringify(spec)]);
    }));
    writeFileSync(join(tmp, 'list.txt'), files.map((f) => `file '${f}'`).join('\n'));
    const target = join(dir, o.draft ? 'draft.mp4' : 'video.mp4');
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), ...(o.audio ? ['-i', o.audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'copy', '-movflags', '+faststart', target]);
    writeFileSync(join(dir, 'subtitles.srt'), toSrt(story));
    writeFileSync(join(dir, 'narration.txt'), story.scenes.map((s) => s.say).filter(Boolean).join('\n\n') + '\n');
    writeFileSync(join(dir, 'sources.txt'), [...new Set(story.scenes.map((s) => s.source).filter(Boolean))].join('\n') + '\n');
    console.log(`${target}\n${story.seconds.toFixed(1)} s of video in ${((Date.now() - began) / 1000).toFixed(0)} s`);
    if (o.audio) {
      const len = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o.audio], { encoding: 'utf8' }).stdout);
      if (Math.abs(len - story.seconds) > 0.5) console.log(`Note: the audio is ${len.toFixed(1)} s and the picture ${story.seconds.toFixed(1)} s. Set "seconds" in the scenes, or "wordsPerMinute", to match your voice.`);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(e.friendly || e.code?.startsWith('ERR_PARSE') ? e.message : e); process.exitCode = 1; });
