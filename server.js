// The website. It decides what to click; the other PC does the clicking.
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { makeAge } from './age.js';
import { makeBrain } from './brain.js';
import { clickFirst } from './clicker.js';
import { sortLink } from './links.js';
import { startDrive } from './drive.js';
import { explain, lookAt } from './look.js';
import { makeMemory } from './memory.js';
import { farPC, makePC } from './pc.js';
import { PAGES } from './practice/pages.js';
const here = p => new URL(p, import.meta.url),
  CONF = '/etc/clickfirst.json';
const conf = existsSync(CONF) ? JSON.parse(readFileSync(CONF, 'utf8')) : {},
  onSprite = !!conf.pc;
const PORT = Number(process.env.PORT || (onSprite ? 8080 : 4100)),
  PACE = Number(process.env.PACE || 900);
const origin = conf.origin || `http://127.0.0.1:${PORT}`,
  password = conf.password || process.env.PASSWORD || '';
if (onSprite && !password) throw new Error('Set a password first.');
const program = readFileSync(here('./practice/setup.mjs')),
  sha = s => createHash('sha256').update(s).digest();
const right = q => {
  try {
    return !password || timingSafeEqual(sha(decodeURIComponent(q.headers['x-password'] || '')), sha(password));
  } catch {
    return false;
  }
};
const html = { 'content-type': 'text/html; charset=utf-8' };
const brain = makeBrain(conf.openai, conf.exa),
  age = makeAge(),
  memory = makeMemory(conf.memory);
const FILES = {
    'style.css': 'text/css',
    'poster.woff2': 'font/woff2',
    'story.woff2': 'font/woff2',
    'hand.woff2': 'font/woff2',
    'plain.woff2': 'font/woff2',
    'plain-bold.woff2': 'font/woff2',
    'proof.png': 'image/png',
    'icon.svg': 'image/svg+xml',
    'social.jpg': 'image/jpeg'
  },
  VIEWS = { '/': 'index.html', '/check': 'check.html', '/result': 'check.html' };
// Only our own scripts may run on our pages. Each one is allowed by its fingerprint.
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()'
};
const ours = name => {
  const page = readFileSync(here('./public/' + name), 'utf8');
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
    .join(' ');
  return {
    page,
    headers: {
      ...html,
      'content-security-policy': `default-src 'none'; script-src ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
    }
  };
};
const FREE = Number(process.env.FREE || 40),
  freeRuns = []; // practice runs an hour without the password
let busy = false,
  drive = null,
  wiped = 0;
const wipe = async pc => {
  drive = null;
  try {
    await pc.close();
    busy = false;
    wiped++;
  } catch (e) {
    console.error(e, 'STAYING BUSY: the other PC was not wiped');
  }
};

createServer(async (q, r) => {
  const get = q.method === 'GET' || q.method === 'HEAD'; // link previews often ask with HEAD first
  const path = q.url.split('?')[0],
    json = (code, v) => {
      r.writeHead(code, { 'content-type': 'application/json' });
      r.end(JSON.stringify(v));
    },
    no = (code, error) => json(code, { error });
  for (const [k, v] of Object.entries(SAFE)) r.setHeader(k, v);
  if (path === '/practice/SunnyPlayerSetup.mjs') {
    r.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="SunnyPlayerSetup.mjs"'
    });
    return r.end(program);
  }
  if (path.startsWith('/practice/')) {
    q.resume();
    r.writeHead(PAGES[path] ? 200 : 404, html);
    return r.end(PAGES[path] || 'Not found');
  }
  if (get && Object.hasOwn(VIEWS, path)) {
    const { page, headers } = ours(VIEWS[path]);
    r.writeHead(200, headers);
    return r.end(page);
  }
  const file = path.startsWith('/files/') && path.slice(7);
  if (get && file && Object.hasOwn(FILES, file)) {
    r.writeHead(200, { 'content-type': FILES[file], 'cache-control': 'max-age=600' });
    return r.end(readFileSync(here('./public/files/' + file)));
  }
  if (get && path === '/config') return json(200, { locked: !!password, real: !!conf.real, wiped });
  if (q.method !== 'POST' || (path !== '/click' && path !== '/drive')) {
    r.writeHead(404);
    return r.end();
  }
  if (q.headers['content-type'] !== 'application/json') return no(415, 'Send JSON.');
  let body = '';
  for await (const c of q) {
    body += c;
    if (body.length > 5000) return no(413, 'That link is too long.');
  }
  if (path === '/drive') {
    if (!right(q)) return no(401, "That password isn't right.");
    let o;
    try {
      o = JSON.parse(body);
    } catch {
      return no(400, 'Send JSON.');
    }
    if (!drive || o.token !== drive.token) return no(410, 'That PC has been wiped.');
    try {
      const v = await drive.act(o);
      return v ? json(200, v) : no(410, "Time's up. That PC is being wiped.");
    } catch (e) {
      console.error(e);
      return no(500, "That didn't work. Try again.");
    }
  }
  let link;
  try {
    link = sortLink(JSON.parse(body).url, { origin, real: onSprite && conf.real === true });
  } catch {
    return no(400, "That doesn't look like a link.");
  }
  // Practice links are open to everyone, up to a limit. Anything else needs the password.
  const free = link.mode === 'practice' && !right(q);
  if (link.code !== 400 && link.mode !== 'practice' && !right(q))
    return no(401, "Real links need the right password. Practice links don't.");
  if (link.error) return no(link.code, link.error);
  if (busy) return no(429, 'The other PC is busy. Try again in a moment.');
  if (free) {
    const now = Date.now();
    while (freeRuns[0] < now - 36e5) freeRuns.shift();
    if (freeRuns.length >= FREE)
      return no(503, 'Lots of people are trying the practice links. Please come back in a little while.');
    freeRuns.push(now);
  }
  busy = true;
  r.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
  const tell = m => r.write(JSON.stringify(m) + '\n'),
    pc = onSprite ? farPC(conf.pc) : makePC();
  tell({ type: 'start', wiped });
  // One visit is remembered once, even if someone drives afterwards.
  let last,
    asked = false,
    seen = null;
  const recall = async v => {
    if (v.verdict === 'bad' && !asked) {
      asked = true;
      seen = await memory(link.url, v, link.mode === 'practice' ? 'practice' : 'real');
    }
    const { trick, excuse, ...rest } = v;
    return { ...rest, seen: v.verdict === 'bad' ? seen : null };
  };
  try {
    last = {
      type: 'done',
      ...(await recall(
        await (link.mode === 'look'
          ? lookAt(link.url, tell, pc, { brain, age })
          : clickFirst(link.url, tell, pc, { pace: PACE, brain }))
      ))
    };
  } catch (e) {
    console.error(e);
    last = { type: 'error', text: 'The other PC stopped working. Please try again.' };
  }
  // A real page stays open for a minute, in case the person wants to drive.
  if (last.drive) {
    drive = startDrive(pc, {
      onEnd: () => wipe(pc),
      finish: async () => {
        const said = [],
          w = await pc.where(),
          v = await explain(
            link.url,
            m => {
              if (m.type === 'say' && !m.trap) said.push(m);
            },
            pc,
            { brain, age },
            { ok: w.status > 0 && w.status < 400, status: w.status }
          );
        return { type: 'done', ...(await recall(v)), drive: false, said };
      }
    });
    tell({ ...last, drive: drive.token });
    return r.end();
  }
  // Here we wipe before answering. On the Sprite the answer comes first, and it stays busy until the rewind is done.
  if (onSprite) {
    tell(last);
    r.end();
  }
  let clean = false;
  try {
    await pc.close();
    clean = true;
    if (!onSprite) wiped++;
  } catch (e) {
    console.error(e);
  }
  if (!onSprite) {
    tell(last);
    r.end();
  }
  if (clean) {
    busy = false;
    if (onSprite) wiped++;
  } else console.error('STAYING BUSY: the other PC was not wiped');
}).listen(PORT, onSprite ? '0.0.0.0' : '127.0.0.1', () => console.log(`Open ${origin}`));
