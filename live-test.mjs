// Tries the real website: node live-test.mjs [/practice/page]. Reads the password from ../clickfirst-private.json
import { readFileSync } from 'node:fs';
const base = 'https://clickfirst-web-cakpa.sprites.app',
  { password } = JSON.parse(readFileSync(new URL('../clickfirst-private.json', import.meta.url)));
const full = p => (/^https?:/.test(p) ? p : base + p),
  go = (path, pw = password) =>
    fetch(base + '/click', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-password': pw },
      body: JSON.stringify({ url: full(path) }),
      signal: AbortSignal.timeout(100000)
    });
console.log('wrong password:', (await go('/practice/bus-times', 'nope')).status);
for (const p of process.argv.slice(2)) {
  let t = Date.now(),
    r;
  do {
    r = await go(p);
    if (r.status === 429) await new Promise(s => setTimeout(s, 1500));
  } while (r.status === 429 && Date.now() - t < 60000);
  console.log(`\n${p}: ${r.status}, waited ${((Date.now() - t) / 1000).toFixed(1)}s for a clean PC`);
  t = Date.now();
  let shots = 0,
    buf = '';
  for await (const c of r.body.pipeThrough(new TextDecoderStream())) {
    buf += c;
    const L = buf.split('\n');
    buf = L.pop();
    for (const l of L) {
      const m = JSON.parse(l);
      if (typeof m.drive === 'string')
        await fetch(base + '/drive', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-password': password },
          body: JSON.stringify({ token: m.drive, do: 'done', quick: true })
        });
      if (m.type === 'screen') shots++;
      else
        console.log(
          ((Date.now() - t) / 1000).toFixed(1) + 's',
          m.type === 'done'
            ? JSON.stringify(
                {
                  verdict: m.verdict,
                  asked: m.asked,
                  ran: m.ran,
                  story: m.story,
                  real: m.real,
                  why: m.why,
                  traps: m.traps?.map(t => (t.bad ? 'BAD ' : '') + t.text),
                  days: m.timeline.map(d => [d.day, d.changes.map(c => c.text)])
                },
                null,
                1
              )
            : m.text
        );
    }
  }
  console.log('pictures:', shots);
}
