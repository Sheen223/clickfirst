// Checks look-only mode against small local pages. Costs nothing and visits no real site.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { sortLink } from './links.js';
import { startDrive } from './drive.js';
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
  if (q.url === '/taps') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>start</title><body style="margin:0;height:3000px"><iframe sandbox="allow-scripts" style="position:absolute;left:0;top:0;width:200px;height:100px;border:0" srcdoc="<body style=margin:0><input type=checkbox style=width:90px;height:90px;margin:0 onclick=parent.postMessage(event.isTrusted,String.fromCharCode(42))>"></iframe><a target=_blank href=/second style="position:absolute;left:300px;top:0;width:100px;height:100px">new</a><a href=/file style="position:absolute;left:500px;top:0;width:100px;height:100px">file</a><script>onmessage=e=>document.title="human "+e.data</script>'); }
  if (q.url === '/second') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>second</title>two'); }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>Bank</title><script>alert("hi")</script><form method=post><input type=password><button>Go</button></form>');
});
await new Promise(r => site.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${site.address().port}`, pc = makePC(), said = []; let owner = null;
const run = async (p, answer) => { said.length = 0; return lookAt(base + p, m => said.push(m), pc, { brain: { look: async () => answer, owner: async () => owner } }); };
try {
  const a = { says_it_is: 'Big Bank', address_fits: 'no', story: 'A bank page.' }, fake = await run('/go', a);
  assert.equal(fake.verdict, 'bad'); assert.deepEqual(fake.asked, ['password']); assert(said.some(m => m.type === 'screen'));
  await assert.rejects(async () => pc.click(0), /only allowed to look/); await assert.rejects(async () => pc.fill(0, 'x'), /only allowed to look/); await assert.rejects(pc.future(), /only allowed to look/);
  assert.equal((await run('/login', { ...a, address_fits: 'yes' })).verdict, 'careful'); assert.equal((await run('/login', null)).verdict, 'careful', 'works without the AI');
  const file = await run('/file', a); assert.equal(file.verdict, 'careful'); assert.equal(file.download.name, 'a.exe');
  assert.equal((await run('/gone', a)).verdict, 'unknown'); assert.match((await run('/no', a)).why, /wouldn't let me in/); assert.equal(sent, 0, 'nothing was ever sent');
  owner = { belongs_to: 'Big Shop', copies: '', what: 'a shop' }; let no = await run('/no', a); assert.equal(no.verdict, 'unknown'); assert.match(no.why, /Big Shop normally uses/); assert(no.drive, 'can drive a page that said no');
  owner = { belongs_to: '', copies: 'Big Shop', what: '' }; assert.equal((await run('/no', a)).verdict, 'careful');
  // Driving
  await assert.rejects(async () => { await pc.open(base + '/taps'); await pc.tap(1, 1); }, /Nothing to drive/, 'only on look-only pages');
  await pc.open(base + '/taps', true); let ended = 0, d = startDrive(pc, { finish: async () => ({ type: 'done' }), onEnd: async () => { ended++; } });
  const title = async () => (await pc.look()).title;
  assert((await d.act({ do: 'start' })).image); await d.act({ do: 'tap', x: 45, y: 45 }); assert.equal(await title(), 'human true', 'a real tap, inside a boxed-off frame');
  await d.act({ do: 'tap', x: 350, y: 50 }); assert.equal(await title(), 'second', 'new windows open here'); await d.act({ do: 'back' }); assert.match((await d.act({ do: 'shot' })).url, /taps$/);
  assert.equal((await d.act({ do: 'tap', x: 550, y: 50 })).file, 'a.exe'); await assert.rejects(d.act({ do: 'type', text: 'x' }), /unknown order/); await assert.rejects(d.act({ do: 'tap', x: 'a', y: 1 }), /bad number/);
  assert.equal((await d.act({ do: 'done' })).type, 'done'); assert.equal(await d.act({ do: 'tap', x: 1, y: 1 }), null, 'over means over'); await new Promise(r => setTimeout(r, 50)); assert.equal(ended, 1);
  d = startDrive(pc, { finish: async () => 1, onEnd: async () => { ended++; }, hold: 100 }); await new Promise(r => setTimeout(r, 300)); assert.equal(ended, 2, 'wipes itself if nobody drives'); assert.equal(await d.act({ do: 'start' }), null);
  console.log('look checks passed');
} finally { await pc.close(); site.close(); }
