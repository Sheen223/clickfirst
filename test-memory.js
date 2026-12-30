// Checks the memory against a pretend Pinecone.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeMemory, note, wanted } from './memory.js';
const docs = {};
let down = false,
  calls = 0,
  sent = '';
console.error = () => {};
const pine = createServer(async (q, r) => {
  calls++;
  let b = '';
  for await (const c of q) b += c;
  sent += q.url + b;
  b = JSON.parse(b);
  if (down) {
    r.writeHead(500);
    return r.end();
  }
  const [, space, what] = q.url.match(/namespaces\/(\w+)\/documents\/(\w+)/),
    D = (docs[space] ||= {});
  if (what === 'upsert') for (const d of b.documents) D[d._id] = d;
  r.end(
    JSON.stringify(
      what === 'fetch'
        ? { documents: Object.fromEntries(b.ids.filter(i => D[i]).map(i => [i, D[i]])) }
        : {
            matches: Object.values(D)
              .filter(d => b.filter?.$and.every(f => Object.entries(f).every(([k, v]) => d[k] === v.$eq)))
              .map(d => ({ ...d, _score: 0.5 }))
          }
    )
  );
});
await new Promise(r => pine.listen(0, '127.0.0.1', r));
const dir = mkdtempSync(join(tmpdir(), 'mem-')),
  conf = { url: `http://127.0.0.1:${pine.address().port}`, index: 'i', cap: 60, ledger: join(dir, 'l.json') },
  mem = makeMemory(conf, () => '2026-12-30T10:00:00Z');
const card = {
  verdict: 'bad',
  asked: ['text', 'card'],
  traps: [],
  download: null,
  trick: 'a small fee',
  excuse: 'fee'
};
try {
  assert.equal(wanted({ asked: ['password'], download: {}, traps: [] }), 'program');
  assert.equal(wanted({ asked: [], traps: [{ bad: true, text: 'It secretly copied a command' }] }), 'command');
  assert.equal(
    wanted({ asked: [], traps: [{ bad: true, text: 'It tried to send your coins to someone else.' }] }),
    'coins'
  );
  assert.equal(wanted({ asked: ['email'], traps: [{ bad: false, text: 'x' }] }), null);
  assert.equal(await mem('https://a.example/pay?name=private-person', card, 'real'), null, 'nothing to remember yet');
  assert(!/private-person|a\.example/.test(sent), 'the link is never sent');
  assert.deepEqual(await mem('https://a.example/pay?x=2', card, 'real'), {
    title: 'I remember this one.',
    text: "I've caught this link once before, last on 30 December."
  });
  assert.deepEqual(await mem('https://b.example/', card, 'real'), {
    title: "I've seen this trick before.",
    text: 'Another page also used an unpaid fee to try to get your card number.'
  });
  assert.match(
    (await mem('https://a.example/pay', card, 'real')).text,
    /2 times before.*A different page also used an unpaid fee/
  );
  assert.equal(await mem('https://c.example/', card, 'practice'), null, 'practice and real memories are kept apart');
  assert.equal(
    await mem('https://d.example/', { ...card, excuse: 'sale' }, 'real'),
    null,
    'a different excuse is a different trick'
  );
  for (const h of ['f', 'g'])
    assert.equal(
      await mem(`https://${h}.example/`, { ...card, excuse: 'other' }, 'real'),
      null,
      'unsure never matches'
    );
  assert.equal(await mem('https://h.example/', { ...card, excuse: 'toString' }, 'real'), null);
  assert.equal(
    await mem('https://e.example/', { ...card, asked: ['password'] }, 'real'),
    null,
    'a different aim is a different trick'
  );
  const n = calls;
  for (const v of ['careful', 'nothing', 'unknown'])
    assert.equal(await mem('https://a.example/pay', { ...card, verdict: v }, 'real'), null);
  assert.equal(await mem('https://a.example/pay', { ...card, trick: '' }, 'real'), null);
  assert.equal(calls, n, 'only bad links are looked up or kept');
  down = true;
  assert.equal(await mem('https://a.example/pay', card, 'real'), null, 'carries on without it');
  down = false;
  for (let i = 0; i < 20; i++) await mem('https://a.example/pay', card, 'real');
  assert(calls <= 60, 'stops at the limit');
  assert.equal(await makeMemory()('https://a.example/', card, 'real'), null);
  assert.equal(note('card', 'fee'), null);
  console.log('memory checks passed');
} finally {
  pine.close();
  rmSync(dir, { recursive: true, force: true });
}
