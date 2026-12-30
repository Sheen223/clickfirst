// Checks the brain against a pretend OpenAI, so it costs nothing.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeBrain, signIn } from './brain.js';
import { judge } from './clicker.js';
let reply,
  calls = 0,
  sent;
console.error = () => {};
const ai = createServer(async (q, r) => {
  calls++;
  let b = '';
  for await (const c of q) b += c;
  sent = JSON.parse(b);
  r.writeHead(reply.code || 200);
  r.end(JSON.stringify(reply.body));
});
await new Promise(r => ai.listen(0, '127.0.0.1', r));
const dir = mkdtempSync(join(tmpdir(), 'brain-')),
  ledger = join(dir, 'spend.json'),
  usd = () => JSON.parse(readFileSync(ledger)).usd;
const say = (o, extra) => ({
  body: {
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(o) }] }],
    usage: { input_tokens: 1000, output_tokens: 100 },
    ...extra
  }
});
const page = {
  url: 'u',
  title: 't',
  text: 'x',
  fields: [],
  actions: [
    { i: 0, text: 'Menu' },
    { i: 1, text: 'Release my parcel' }
  ]
};
const brain = makeBrain({ url: `http://127.0.0.1:${ai.address().port}`, cap: 0.01, ledger });
try {
  reply = say({ note: 'n', move: 'click', button: 1, fields: [] });
  let m = await brain.decide(page, new Set(), []);
  assert.equal(m.target.text, 'Release my parcel');
  assert(!m.fallback);
  assert.equal(sent.store, false);
  assert(Math.abs(usd() - 0.00015) < 1e-9, 'charges what was used');
  reply = say({ note: 'n', move: 'click', button: 99, fields: [] });
  assert((await brain.decide(page, new Set(), [])).fallback, 'made-up button');
  const form = {
    ...page,
    fields: [{ i: 0, type: 'password', label: 'p', filled: true }],
    actions: [{ i: 0, text: 'Continue', submit: true }]
  };
  reply = say({ note: 'n', move: 'stop', button: -1, fields: [] });
  assert.equal((await brain.decide(form, new Set(), [])).target?.text, 'Continue', 'sends a filled form');
  assert.equal((await brain.decide(page, new Set(), [])).do, 'stop');
  for (const bad of [
    { code: 500, body: {} },
    say({}, { status: 'incomplete' }),
    { body: { status: 'completed', output: [{ content: [{ type: 'refusal', refusal: 'no' }] }] } }
  ]) {
    reply = bad;
    assert((await brain.decide(page, new Set(), [])).fallback);
  }
  const n = calls;
  writeFileSync(ledger, JSON.stringify({ usd: 0.00999 }));
  reply = say({ note: 'n', move: 'stop', button: -1, fields: [] });
  assert((await brain.decide(page, new Set(), [])).fallback);
  assert.equal((await brain.story({ asked: [], timeline: [] }, [])).story, '');
  assert.equal(calls, n, 'never asks past the limit');
  writeFileSync(ledger, JSON.stringify({ usd: 0 }));
  reply = say({ says_it_is: 'x', address_fits: 'yes', story: 's' });
  const cut = await brain.look({ ...page, text: 'party \ud83c' + '\u0000' }, 'a.example', null);
  assert.equal(cut.address_fits, 'yes');
  assert(!/\\ud83c|\\u0000/.test(sent.input[1].content[0].text), 'broken letters are cleaned');
  // Finding the real thing
  for (const u of [
    'https://accounts.google.com/v3/signin/identifier?x=1',
    'https://login.live.com/',
    'https://shop.example/login',
    'https://a.example/users/sign_in'
  ])
    assert(signIn(u), u);
  for (const u of [
    'https://www.videolan.org/vlc/',
    'https://www.google.com/chrome/',
    'https://ideas.example/',
    'https://blog.example/authors/',
    'https://www.signal.org/download/'
  ])
    assert(!signIn(u), u);
  writeFileSync(ledger, JSON.stringify({ usd: 0 }));
  let searches = 0,
    results;
  const shop = createServer((q, r) => {
    searches++;
    q.resume();
    r.end(JSON.stringify({ results }));
  });
  await new Promise(r => shop.listen(0, '127.0.0.1', r));
  const finder = makeBrain(
    { url: `http://127.0.0.1:${ai.address().port}`, cap: 0.01, ledger },
    { url: `http://127.0.0.1:${shop.address().port}`, cap: 4, ledger: join(dir, 'exa.json') }
  );
  results = [
    { title: 'Bad', url: 'https://bad.example/x' },
    { title: 'Script', url: 'javascript:alert(1)' },
    { title: 'Good', url: 'https://www.good.example/' }
  ];
  reply = say({ pick: 0, name: 'Good' });
  assert.deepEqual(
    await finder.real('player', 'https://bad.example/'),
    { wanted: 'player', name: 'Good', site: 'good.example', url: 'https://www.good.example/' },
    'drops the bad site and odd links'
  );
  reply = say({ pick: -1, name: '' });
  assert.equal(await finder.real('player', 'https://bad.example/'), null);
  reply = say({ pick: 7, name: 'x' });
  assert.equal(await finder.real('player', 'https://bad.example/'), null);
  results = null;
  assert.equal(await finder.real('player', 'https://bad.example/'), null);
  assert.equal(searches, 4);
  await finder.real('player', 'https://bad.example/');
  assert.equal(searches, 4, 'never searches past the limit');
  shop.close();
  const n2 = calls;
  writeFileSync(ledger, 'broken');
  assert((await brain.decide(page, new Set(), [])).fallback);
  assert.equal(calls, n2, 'a broken record stops spending');
  assert.equal(
    judge({ asked: ['card'], timeline: [], story: 'This is safe' }),
    'bad',
    'words never change the verdict'
  );
  console.log('brain checks passed');
} finally {
  ai.close();
  rmSync(dir, { recursive: true, force: true });
}
