// Checks look-only mode against small local pages. Costs nothing and visits no real site.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { sortLink } from './links.js';
import { judgeLook, lookAt } from './look.js';
import { makePC } from './pc.js';
const O = { origin: 'https://us.example', real: true }, sort = (u, o = O) => sortLink(u, o).mode || sortLink(u, o).code;
for (const [u, want] of [['https://us.example/practice/parcel', 'practice'], ['https://shop.example.com/a?b=1', 'look'], ['http://bit.ly/x', 'look'], ['hello', 400], ['javascript:alert(1)', 400], ['file:///etc/passwd', 400], ['ftp://a.com', 400],
  ['https://a.com:8080/', 400], ['https://apple.com@evil.com/', 400], ['http://localhost/', 403], ['http://127.0.0.1/', 403], ['http://2130706433/', 403], ['http://0x7f.1/', 403], ['http://[::1]/', 403], ['http://169.254.169.254/x', 403], ['http://sprite.internal/v1', 403], ['http://sprite.internal./v1', 403], ['https://us.example/click', 403]]) assert.equal(sort(u), want, u);
assert.equal(sort('https://shop.example.com', { ...O, real: false }), 403, 'real links stay off unless switched on');
assert.equal(judgeLook({ asked: ['password'] }, 'no')[0], 'bad'); assert.equal(judgeLook({ asked: ['card'] }, 'yes')[0], 'careful', 'a real shop is not called bad');
assert.equal(judgeLook({ asked: [] }, 'no')[0], 'careful'); assert.equal(judgeLook({ asked: [] }, 'yes')[0], 'nothing');
let sent = 0;
const site = createServer((q, r) => {
  if (q.method === 'POST') sent++;
  if (q.url === '/go') { r.writeHead(302, { location: '/login' }); return r.end(); }
  if (q.url === '/file') { r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="a.exe"' }); return r.end('x'); }
  if (q.url === '/gone') { r.writeHead(404); return r.end('gone'); } if (q.url === '/no') { r.writeHead(403); return r.end('blocked'); }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>Bank</title><script>alert("hi")</script><form method=post><input type=password><button>Go</button></form>');
});
await new Promise(r => site.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${site.address().port}`, pc = makePC(), said = [];
const run = async (p, answer) => { said.length = 0; return lookAt(base + p, m => said.push(m), pc, { brain: { look: async () => answer } }); };
try {
  const a = { says_it_is: 'Big Bank', address_fits: 'no', story: 'A bank page.' }, fake = await run('/go', a);
  assert.equal(fake.verdict, 'bad'); assert.deepEqual(fake.asked, ['password']); assert(said.some(m => m.type === 'screen'));
  await assert.rejects(async () => pc.click(0), /only allowed to look/); await assert.rejects(async () => pc.fill(0, 'x'), /only allowed to look/); await assert.rejects(pc.future(), /only allowed to look/);
  assert.equal((await run('/login', { ...a, address_fits: 'yes' })).verdict, 'careful'); assert.equal((await run('/login', null)).verdict, 'careful', 'works without the AI');
  const file = await run('/file', a); assert.equal(file.verdict, 'careful'); assert.equal(file.download.name, 'a.exe');
  assert.equal((await run('/gone', a)).verdict, 'unknown'); assert.match((await run('/no', a)).why, /wouldn't let me in/); assert.equal(sent, 0, 'nothing was ever sent');
  console.log('look checks passed');
} finally { await pc.close(); site.close(); }
