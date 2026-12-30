// A tiny driver for a real Chrome, using only what Node ships with.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const PATHS = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome'
];

const findChrome = () => PATHS.find(p => p && existsSync(p));
// The tests skip politely on a computer without Chrome. On GitHub, a missing Chrome is a failure.
export function needChrome(name) {
  if (findChrome() || process.env.CI) return;
  console.log(`SKIPPED ${name}: this test needs Google Chrome, or set CHROME to its path.`);
  process.exit(0);
}

export async function openChrome({ profile, onlyLocal = false, asGuest = false, width = 1000, height = 680 }) {
  const exe = findChrome();
  if (!exe) throw new Error('Chrome was not found. Set CHROME to its path.');
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--disable-gpu',
    '--disable-gpu-shader-disk-cache',
    '--disk-cache-size=1',
    '--disable-extensions',
    '--disable-background-networking',
    `--window-size=${width},${height}`
  ];
  if (onlyLocal) args.push('--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1');
  const cmd = asGuest
    ? [
        'setpriv',
        '--reuid=guest',
        '--regid=guest',
        '--clear-groups',
        'env',
        '-i',
        'HOME=/home/guest',
        'PATH=/usr/bin:/bin',
        exe
      ]
    : [exe];
  const proc = spawn(cmd[0], [...cmd.slice(1), ...args, 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  let lines = [];
  for (let i = 0; i < 100 && lines.length < 2; i++) {
    await sleep(100);
    if (existsSync(portFile)) lines = readFileSync(portFile, 'utf8').trim().split('\n');
  }
  if (lines.length < 2) {
    proc.kill();
    throw new Error('Chrome did not start.');
  }
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = () => no(new Error('Could not talk to Chrome.'));
  });
  let id = 0;
  const waiting = new Map(),
    listeners = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? w.no(new Error(m.error.message)) : w.ok(m.result);
    } else for (const l of listeners) l(m.method, m.params);
  };
  ws.onclose = () => {
    for (const w of waiting.values()) w.no(new Error('Chrome closed.'));
    waiting.clear();
  };
  const raw = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      waiting.set(++id, { ok, no });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => raw(m, p, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return {
    send,
    raw,
    on: f => listeners.push(f),
    async run(expression) {
      const r = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true
      });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Page script failed');
      return r.result.value;
    },
    photo: async (format = 'jpeg') =>
      (await send('Page.captureScreenshot', format === 'jpeg' ? { format, quality: 70 } : { format })).data,
    async close() {
      const gone = new Promise(r => proc.once('exit', r));
      raw('Browser.close').catch(() => {});
      await Promise.race([gone, sleep(6000)]);
      // Close its helpers too, or they can keep files open.
      if (proc.exitCode === null) {
        if (process.platform === 'win32')
          spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
        else proc.kill();
        await Promise.race([gone, sleep(2000)]);
      }
    }
  };
}
