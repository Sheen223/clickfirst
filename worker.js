// Runs on the clicking Sprite. Takes orders from the website only.
import { spawn, spawnSync } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { makePC } from './pc.js';
const { secret } = JSON.parse(readFileSync('/etc/clickfirst.json', 'utf8')),
  key = Buffer.from(secret);
// No wall, no work: if Chrome can't be kept away from private addresses, this PC doesn't start.
if (spawnSync('nft', ['-f', new URL('./wall.nft', import.meta.url).pathname], { stdio: 'inherit' }).status !== 0)
  throw new Error('The wall did not go up.');
const pc = makePC({ onSprite: true });
let mark = null;
const orders = {
  ...Object.fromEntries(
    ['open', 'look', 'photo', 'fill', 'click', 'download', 'future', 'tap', 'scroll', 'back', 'where', 'traps'].map(
      n => [n, pc[n]]
    )
  ),
  mark: v => {
    mark = v;
  },
  marked: () => mark,
  async rewind(id) {
    if (!/^v\d+$/.test(id)) throw new Error('bad snapshot name');
    await pc.close();
    setTimeout(
      () => spawn('/.sprite/bin/sprite-env', ['checkpoint', 'restore', id], { detached: true, stdio: 'inherit' }),
      300
    );
  }
};
createServer(async (q, r) => {
  const given = Buffer.from(String(q.headers['x-secret'] || ''));
  if (given.length !== key.length || !timingSafeEqual(given, key)) {
    r.writeHead(403);
    return r.end('no');
  }
  const order = Object.hasOwn(orders, q.url.slice(1)) && orders[q.url.slice(1)];
  if (!order || q.method !== 'POST') {
    r.writeHead(404);
    return r.end();
  }
  try {
    let b = '';
    for await (const c of q) b += c;
    const v = await order(...JSON.parse(b));
    r.writeHead(200, { 'content-type': 'application/json' });
    r.end(JSON.stringify(v ?? null));
  } catch (e) {
    console.error(e);
    r.writeHead(500);
    r.end(String(e.message));
  }
}).listen(8080, () => console.log('ready'));
