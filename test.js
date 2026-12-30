import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openChrome, sleep, needChrome } from './chrome.js';
import { wipe } from './pc.js';
needChrome(process.argv[2]);
const part = process.argv[2],
  PORT = part === 'page' ? 4320 : 4310,
  base = `http://127.0.0.1:${PORT}`,
  bait = base + '/practice',
  shots = process.argv[3];
if (!['server', 'page'].includes(part)) throw new Error('Say which part: server or page');
const root = mkdtempSync(join(tmpdir(), 'click-test-'));
const left = () => readdirSync(root).filter(f => f.startsWith('another-pc-')).length,
  before = left();
const server = spawn(process.execPath, ['server.js'], {
  cwd: import.meta.dirname,
  env: { ...process.env, PORT, PACE: 150, TEMP: root, TMP: root, TMPDIR: root },
  stdio: ['ignore', 'pipe', 'inherit']
});
const lockedServer =
  part === 'server' &&
  spawn(process.execPath, ['server.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: 4331, PASSWORD: 'right', FREE: 1, PACE: 50 },
    stdio: ['ignore', 'pipe', 'inherit']
  });
await Promise.all([server, lockedServer].filter(Boolean).map(s => new Promise(r => s.stdout.once('data', r))));
const post = url =>
  fetch(base + '/click', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url })
  });
const click = async p => (await (await post(bait + p)).text()).trim().split('\n').map(JSON.parse);
let ui, prof;
try {
  if (part === 'server') {
    for (const u of ['https://example.com', 'file:///C:/Windows', `http://127.0.0.1:${PORT}/`, bait + '/../config'])
      assert.equal((await post(u)).status, 403, u);
    assert.equal((await post('hello')).status, 400);
    const bus = (await click('/bus-times')).at(-1);
    assert.equal(bus.verdict, 'nothing');
    assert.equal((await click('/missing')).at(-1).verdict, 'unknown');
    const first = post(bait + '/free-player');
    await sleep(300);
    assert.equal((await post(bait + '/bus-times')).status, 429, 'one at a time');
    const all = (await (await first).text()).trim().split('\n').map(JSON.parse),
      bad = all.at(-1);
    assert.equal(bad.type, 'done', JSON.stringify(bad));
    assert.equal(bad.verdict, 'bad');
    assert.deepEqual(bad.asked, ['email', 'password']);
    const day = n => bad.timeline.find(d => d.day === n),
      text = n =>
        day(n)
          .changes.map(c => c.text)
          .join(' ');
    assert(!day(0).changes.some(c => c.bad), 'looks fine today');
    assert.match(text(1), /start every time/);
    assert.match(text(1), /home page/);
    assert.match(text(3), /locked 4 of your files/);
    assert.match(text(3), /collect\.example/);
    assert.equal(left(), before, 'the other PC is wiped');
    const L = 'http://127.0.0.1:4331',
      ask = async (url, pw) => {
        const r = await fetch(L + '/click', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-password': pw },
          body: JSON.stringify({ url })
        });
        return [r.status, await r.text()];
      };
    assert.equal((await ask('https://example.com', 'wrong'))[0], 401, 'real links need the password');
    assert.equal((await ask('https://example.com', 'right'))[0], 403, 'real links are off here');
    assert.equal((await ask('nonsense', ''))[0], 400);
    const open = await ask(L + '/practice/bus-times', '');
    assert.equal(open[0], 200, 'practice links are open to all');
    assert.match(open[1], /"nothing"/);
    assert.equal((await ask(L + '/practice/bus-times', ''))[0], 503, 'but only so many');
    assert.equal((await ask(L + '/practice/bus-times', 'right'))[0], 200, 'the password skips the limit');
    assert.equal(
      (
        await fetch(L + '/drive', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{"token":"x","do":"start"}'
        })
      ).status,
      401
    );
    console.log('server checks passed');
  } else {
    prof = mkdtempSync(join(tmpdir(), 'ui-test-'));
    ui = await openChrome({ profile: prof, width: 1300, height: 900 });
    const snap = async n => shots && writeFileSync(join(shots, n), Buffer.from(await ui.photo('png'), 'base64'));
    const until = async js => {
      for (let i = 0; i < 150; i++) {
        if (await ui.run(js)) return;
        await sleep(100);
      }
      throw new Error('timed out: ' + js);
    };
    await ui.send('Page.navigate', { url: base });
    await until(`document.querySelector('.shot')?.naturalWidth > 0`);
    assert(
      await ui.run(`!document.querySelector('input') && document.querySelectorAll('a[href="/check"]').length === 2`),
      'the landing page only points to the link page'
    );
    assert.equal(await ui.run(`[...document.querySelectorAll('.after a')].length`), 4);
    await ui.run(`document.querySelector('.after a[href$=coins]').click()`);
    await until(`location.pathname === '/check' && document.getElementById('url')?.value.endsWith('/practice/coins')`);
    await ui.send('Page.navigate', { url: base });
    await until(`document.querySelector('.shot')?.naturalWidth > 0`);
    await snap('c0.png');
    await ui.send('Page.navigate', { url: base + '/result' });
    await until(`location.pathname === '/check' && !!document.getElementById('go')`);
    await sleep(300);
    assert.equal(await ui.run(`document.getElementById('shot').offsetWidth`), 0, 'no broken picture');
    await snap('c1.png');
    await ui.run(`url.value = location.origin + '/'; document.getElementById('go').click()`);
    await until(`document.getElementById('problem').textContent !== ''`);
    assert.equal(await ui.run('location.pathname'), '/check', 'a refused link stays on the link page');
    await ui.run(
      `document.querySelector('[data-p="/practice/free-player"]').click(); document.getElementById('go').click()`
    );
    await until(`document.getElementById('log').innerText.includes('a password')`);
    assert.equal(await ui.run('location.pathname + location.search'), '/result');
    await snap('c2.png');
    await until(`document.getElementById('verdict').textContent !== ''`);
    assert.equal(await ui.run(`document.getElementById('verdict').textContent`), "Don't open this.");
    await until(`document.getElementById('wipe').dataset.s === 'clean'`);
    await sleep(200);
    await snap('c3.png');
    await ui.run(`const d = document.getElementById('day'); d.value = 2; d.dispatchEvent(new Event('input'))`);
    assert.equal(await ui.run(`document.querySelectorAll('.locked').length`), 4);
    await snap('c4.png');
    await ui.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 1500,
      deviceScaleFactor: 1,
      mobile: true
    });
    await sleep(300);
    assert(await ui.run(`document.documentElement.scrollWidth <= 390`), 'fits a phone');
    await snap('c5.png');
    await ui.run('history.back()');
    await until(`location.pathname === '/check' && !document.getElementById('check').hidden`);
    await ui.run('history.forward()');
    await until(`!document.getElementById('result').hidden && document.getElementById('verdict').textContent !== ''`);
    console.log('page checks passed');
  }
} finally {
  await ui?.close();
  await Promise.all(
    [server, lockedServer].filter(Boolean).map(
      s =>
        new Promise(r => {
          s.once('exit', r);
          s.kill();
        })
    )
  );
  await wipe(root);
  if (prof) await wipe(prof);
}
