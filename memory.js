// Remembers tricks it has caught, in Pinecone, so it can say "I've seen this trick before".
// It only adds a note to a link our own code has already called bad. It never changes an answer.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { EXCUSES } from './excuses.js';
const WANTED = {
  command: 'get you to run a hidden command',
  coins: 'take the coins in your wallet',
  words: "get your wallet's secret words",
  program: 'get a program onto your computer',
  card: 'get your card number',
  password: 'get your password'
};
// What it was after, worked out from facts, not from anything the AI or the page said.
export function wanted(f) {
  const bad = (f.traps || [])
    .filter(t => t.bad)
    .map(t => t.text)
    .join(' ');
  if (/command/.test(bad)) return 'command';
  if (/secret words/.test(bad)) return 'words';
  if (bad) return 'coins';
  return f.download ? 'program' : ['card', 'password'].find(k => f.asked.includes(k)) || null;
}
const day = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export function note(aim, excuse, same, other) {
  if (!same && !other) return null;
  const said = [];
  if (same)
    said.push(
      `I've caught this link ${same.times === 1 ? 'once' : same.times + ' times'} before, last on ${day(same.last)}.`
    );
  if (other)
    said.push(`${same ? 'A different page' : 'Another page'} also used ${EXCUSES[excuse]} to try to ${WANTED[aim]}.`);
  return { title: other ? "I've seen this trick before." : 'I remember this one.', text: said.join(' ') };
}
export function makeMemory(conf, now = () => new Date().toISOString()) {
  if (!conf) return async () => null;
  const spend = n => {
    const used = existsSync(conf.ledger) ? JSON.parse(readFileSync(conf.ledger, 'utf8')).calls : 0;
    if (!(used + n <= conf.cap)) throw new Error('Memory limit reached');
    writeFileSync(conf.ledger, JSON.stringify({ calls: used + n }));
  };
  const post = async (space, what, body) => {
    const r = await fetch(`${conf.url}/indexes/${conf.index}/namespaces/${space}/documents/${what}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pinecone-api-version': '2026-10' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error(`Pinecone ${r.status} ${(await r.text()).slice(0, 300)}`);
    return r.json();
  };
  // Two pages share a trick when the excuse and the aim are both the same. Pinecone then picks the closest one.
  // Looks for the same link and the same trick, then remembers this one. The link itself is never kept, only a fingerprint of it.
  return async (url, facts, space) => {
    const aim = facts.verdict === 'bad' && wanted(facts),
      excuse = Object.hasOwn(EXCUSES, facts.excuse) ? facts.excuse : 'other';
    if (!aim || !facts.trick) return null;
    try {
      spend(3);
      const u = new URL(url),
        id = createHash('sha256')
          .update(u.host + u.pathname)
          .digest('hex')
          .slice(0, 32),
        include_fields = ['times', 'last'];
      const [mine, near] = await Promise.all([
        post(space, 'fetch', { ids: [id], include_fields }),
        post(space, 'search', {
          top_k: 5,
          score_by: [{ type: 'embed', fields: ['trick'], query: facts.trick }],
          filter: { $and: [{ aim: { $eq: aim } }, { excuse: { $eq: excuse } }] },
          include_fields
        })
      ]);
      const same = mine.documents?.[id],
        other = excuse !== 'other' && near.matches.find(m => m._id !== id);
      await post(space, 'upsert', {
        documents: [{ _id: id, trick: facts.trick, aim, excuse, times: (same?.times || 0) + 1, last: now() }]
      });
      return note(aim, excuse, same, other);
    } catch (e) {
      console.error(e);
      return null;
    }
  };
}
