// Runs a program inside a pretend PC, moves the date forward, and compares the files each time.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const WATCH = fileURLToPath(new URL('./watch.js', import.meta.url));
export const DAYS = [0, 1, 3, 7];

function makePC(dir) {
  for (const d of ['Photos', 'Documents', 'Startup']) mkdirSync(join(dir, d), { recursive: true });
  for (const n of ['beach', 'birthday', 'dog', 'graduation'])
    writeFileSync(join(dir, 'Photos', n + '.jpg'), 'pretend photo: ' + n);
  writeFileSync(join(dir, 'Documents', 'my cv.txt'), 'pretend document');
  writeFileSync(join(dir, 'Browser home page.txt'), 'https://home.example');
  writeFileSync(join(dir, '.pretend-pc'), 'Everything in this folder is fake.');
}
function snapshot(dir) {
  const out = {};
  for (const e of readdirSync(dir, { recursive: true, withFileTypes: true }))
    if (e.isFile() && !e.name.startsWith('.')) {
      const p = join(e.parentPath, e.name);
      out[relative(dir, p).replaceAll('\\', '/')] = createHash('sha256').update(readFileSync(p)).digest('hex');
    }
  return out;
}
export function compare(before, after, contacts) {
  const added = Object.keys(after).filter(f => !(f in before)),
    gone = Object.keys(before).filter(f => !(f in after));
  const changed = Object.keys(after).filter(f => f in before && before[f] !== after[f]),
    out = [];
  if (added.some(f => f.startsWith('Startup/')))
    out.push({ text: 'It set itself to start every time you turn on your PC.', bad: true });
  if (changed.includes('Browser home page.txt')) out.push({ text: "It changed your browser's home page.", bad: true });
  const lost = gone.filter(f => /^(Photos|Documents)\//.test(f));
  const locked = lost.filter(f => added.some(a => a.startsWith(f + '.'))),
    missing = lost.length - locked.length;
  if (locked.length) out.push({ text: `It locked ${locked.length} of your files.`, bad: true });
  if (missing) out.push({ text: `It deleted ${missing} of your files.`, bad: true });
  const notes = added.filter(f => !f.includes('/'));
  if (notes.length) out.push({ text: `It left something on your desktop: ${notes.join(', ')}.`, bad: false });
  for (const c of new Set(contacts)) out.push({ text: `It tried to contact ${c}. That was blocked.`, bad: true });
  return out;
}
function runHere(app, dir, day) {
  const r = spawnSync(
    process.execPath,
    [
      '--permission',
      `--allow-fs-read=${dir}`,
      `--allow-fs-read=${app}`,
      `--allow-fs-read=${WATCH}`,
      `--allow-fs-write=${dir}`,
      '--import',
      new URL('./watch.js', import.meta.url).href,
      app
    ],
    {
      cwd: dir,
      encoding: 'utf8',
      timeout: 10000,
      env: { DAYS_AHEAD: String(day), SystemRoot: process.env.SystemRoot ?? '' }
    }
  );
  return { r, contacts: [...(r.stdout || '').matchAll(/^@@contact (\S+)$/gm)].map(m => m[1]) };
}
// On the Sprite the whole computer's date moves, and the program gets no internet.
function runOnSprite(app, dir, day, start) {
  const log = dir + '.contacts';
  rmSync(log, { force: true });
  setClock(start, day);
  const r = spawnSync(
    'unshare',
    ['--net', '--mount', 'sh', fileURLToPath(new URL('./netbox.sh', import.meta.url)), process.execPath, log, dir, app],
    { encoding: 'utf8', timeout: 25000 }
  );
  return { r, contacts: existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [] };
}
function setClock({ wall, tick }, day) {
  const now = wall + Number(process.hrtime.bigint() - tick) / 1e6 + day * 864e5;
  const r = spawnSync('date', ['-s', '@' + (now / 1000).toFixed(3)]);
  if (r.status !== 0) throw new Error('Could not move the date.');
}
export async function liveWith(program, dir, { onSprite = false, giveToGuest = () => {} } = {}) {
  makePC(dir);
  const app = program + '.run.mjs';
  renameSync(program, app);
  giveToGuest(dir);
  const start = { wall: Date.now(), tick: process.hrtime.bigint() };
  let before = snapshot(dir);
  const timeline = [];
  try {
    for (const day of DAYS) {
      const { r, contacts } = onSprite ? runOnSprite(app, dir, day, start) : runHere(app, dir, day),
        after = snapshot(dir);
      if (r.error || r.status !== 0)
        throw new Error('The program could not run: ' + (r.error?.message || r.stderr.slice(-400)));
      timeline.push({ day, files: Object.keys(after), changes: compare(before, after, contacts) });
      before = after;
    }
  } finally {
    if (onSprite) setClock(start, 0);
  }
  return timeline;
}
