// The other PC. It only does what it's told: open, look, type, click, run. It decides nothing.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openChrome, sleep } from './chrome.js';
import { liveWith } from './future.js';
import { bait } from './traps.js';
const hash = f => createHash('sha256').update(readFileSync(f)).digest('hex');
// For now, only our own practice program may ever run, here or on the Sprite.
const ALLOWED = hash(new URL('./practice/setup.mjs', import.meta.url));

const LOOK = `(() => {
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const label = e => (e.labels?.[0]?.innerText || e.placeholder || e.name || '').trim();
  const F = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=checkbox]),textarea')].filter(seen);
  const A = [...document.querySelectorAll('a[href],button,input[type=submit],[role=button]')].filter(seen);
  window.__F = F; window.__A = A;
  const at = e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  return { url: location.href, title: document.title.slice(0, 120), text: (document.body?.innerText || '').replace(/\\s+/g, ' ').slice(0, 1500),
    fields: F.slice(0, 20).map((e, i) => ({ i, type: e.type, label: label(e), filled: !!e.value, at: at(e) })),
    actions: A.slice(0, 40).map((e, i) => ({ i, text: (e.innerText || e.value || '').trim().slice(0, 80), submit: !!e.form && e.type === 'submit', at: at(e) })) };
})()`;

// Windows can hold a just-closed Chrome's folder for a few seconds, so keep trying for thirty.
export async function wipe(dir) {
  for (let i = 0; ; i++) {
    try {
      return rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      if (i === 120) throw e;
      await sleep(250);
    }
  }
}

export function makePC({ onSprite = false } = {}) {
  let chrome,
    home,
    got,
    finished,
    onlyLook = false,
    status = 0,
    caught = [],
    wire = '';
  const mouse = (type, x, y, more = {}) => chrome.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  const settle = async () => {
    await sleep(700);
    for (let i = 0; i < 25; i++) {
      try {
        if ((await Promise.race([chrome.run('document.readyState'), sleep(1000)])) !== 'loading') return;
      } catch {}
      await sleep(200);
    }
  };
  const driving = () => {
    if (!onlyLook || !chrome) throw new Error('Nothing to drive.');
  };
  const touch = () => {
    if (onlyLook) throw new Error('This PC is only allowed to look.');
  };
  const giveToGuest = d => {
    if (onSprite) spawnSync('chown', ['-R', 'guest:guest', d]);
  };
  const pc = {
    async open(url, look = false) {
      if (!/^https?:\/\//.test(url)) throw new Error('Not a web link.');
      await pc.close();
      onlyLook = look !== false;
      home = mkdtempSync(join(tmpdir(), 'another-pc-'));
      got = null;
      finished = false;
      mkdirSync(join(home, 'downloads'));
      mkdirSync(join(home, 'profile'));
      giveToGuest(home);
      chrome = await openChrome({ profile: join(home, 'profile'), onlyLocal: !onSprite, asGuest: onSprite });
      let main = null,
        loaded = false;
      status = 0;
      caught = [];
      wire = 'w' + randomUUID().replaceAll('-', '');
      chrome.on((m, p) => {
        if (m === 'Runtime.bindingCalled' && p.name === wire && caught.length < 60) {
          try {
            const e = JSON.parse(p.payload);
            if (typeof e.kind === 'string') caught.push(e);
          } catch {}
        }
        if (m === 'Browser.downloadWillBegin') got = { name: p.suggestedFilename };
        if (m === 'Browser.downloadProgress' && p.state === 'completed') finished = true;
        if (m === 'Network.responseReceived' && p.type === 'Document' && (!main || p.frameId === main))
          status = p.response.status;
        if (m === 'Page.loadEventFired') loaded = true;
        // There is only one window here, so anything that wants a new one opens in this one.
        if (onlyLook && m === 'Page.windowOpen' && /^https?:/.test(p.url))
          chrome.send('Page.navigate', { url: p.url }).catch(() => {});
        if (onlyLook && m === 'Target.targetCreated' && p.targetInfo.type === 'page' && p.targetInfo.openerId)
          chrome.raw('Target.closeTarget', { targetId: p.targetInfo.targetId }).catch(() => {});
        if (m === 'Page.javascriptDialogOpening')
          chrome.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
      });
      await chrome.raw(
        'Browser.setDownloadBehavior',
        onlyLook
          ? { behavior: 'deny', eventsEnabled: true }
          : { behavior: 'allow', downloadPath: join(home, 'downloads'), eventsEnabled: true }
      );
      if (onlyLook) await chrome.raw('Target.setDiscoverTargets', { discover: true });
      await chrome.send('Runtime.addBinding', { name: wire });
      await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: bait(wire, !onlyLook) });
      main = (await chrome.send('Page.getFrameTree')).frameTree.frame.id;
      const r = await Promise.race([
        chrome.send('Page.navigate', { url }),
        sleep(25000).then(() => ({ errorText: 'too slow' }))
      ]);
      for (let i = 0; i < 50 && !r.errorText && !status; i++) await sleep(100);
      if (onlyLook && !r.errorText) {
        for (let i = 0; i < 80 && !loaded; i++) await sleep(100);
        await sleep(1500);
      }
      return { ok: !r.errorText && status > 0 && status < 400, status };
    },
    look: () => chrome.run(LOOK),
    photo: () => chrome.photo(),
    fill: (i, value) => (
      touch(),
      chrome.run(
        `(() => { const e = window.__F[${Number(i)}]; e.focus(); e.value = ${JSON.stringify(String(value))}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`
      )
    ),
    click: i => (touch(), chrome.run(`window.__A[${Number(i)}].click()`)),
    // For a person driving. Real mouse taps, no keyboard.
    async tap(x, y) {
      driving();
      await mouse('mouseMoved', x, y);
      await sleep(60);
      await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 });
      await sleep(60);
      await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 });
      await settle();
    },
    async scroll(by) {
      driving();
      await mouse('mouseWheel', 500, 340, { deltaX: 0, deltaY: by });
      await sleep(400);
    },
    async back() {
      driving();
      const h = await chrome.send('Page.getNavigationHistory'),
        e = h.entries[h.currentIndex - 1];
      if (e && /^https?:/.test(e.url)) {
        await chrome.send('Page.navigateToHistoryEntry', { entryId: e.id });
        await settle();
      }
    },
    async where() {
      driving();
      const h = await chrome.send('Page.getNavigationHistory');
      return { url: h.entries[h.currentIndex].url, status, file: got?.name || null };
    },
    // Everything the bait has caught so far, and the words on the page now.
    async traps() {
      let text = '';
      try {
        text = await chrome.run("(document.body?.innerText || '').slice(0, 4000)");
      } catch {}
      return { caught, text };
    },
    async download() {
      if (got && !onlyLook) for (let i = 0; i < 50 && !finished; i++) await sleep(100);
      return got;
    },
    async future() {
      touch();
      const name = readdirSync(join(home, 'downloads'))[0],
        file = name && join(home, 'downloads', name);
      if (!file || hash(file) !== ALLOWED) return { ran: false, timeline: [] };
      await chrome.close();
      chrome = null;
      return { ran: true, timeline: await liveWith(file, join(home, 'pc'), { onSprite, giveToGuest }) };
    },
    async close() {
      await chrome?.close();
      chrome = null;
      if (home) await wipe(home);
      home = null;
    }
  };
  return pc;
}

// The same PC, reached over the internet.
export function farPC({ url, secret, clean }) {
  const boot = randomUUID();
  const call = async (name, args, ms = 90000) => {
    const r = await fetch(`${url}/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-secret': secret },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(ms)
    });
    if (!r.ok) throw new Error(`other PC: ${name} gave ${r.status} ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const pc = Object.fromEntries(
    ['open', 'look', 'photo', 'fill', 'click', 'download', 'future', 'tap', 'scroll', 'back', 'where', 'traps'].map(
      n => [n, (...a) => call(n, a)]
    )
  );
  // Rewind to the clean snapshot. A mark left in memory is gone once it has really restarted.
  pc.close = async () => {
    await call('mark', [boot]);
    await call('rewind', [clean]).catch(() => {});
    for (let i = 0; i < 45; i++) {
      await sleep(1000);
      try {
        if ((await call('marked', [], 5000)) !== boot) return;
      } catch {}
    }
    throw new Error('other PC did not rewind');
  };
  return pc;
}
