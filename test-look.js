// Checks look-only mode against small local pages. Costs nothing and visits no real site.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { sortLink } from './links.js';
import { startDrive } from './drive.js';
import { judgeLook, lookAt, withAge } from './look.js';
import { makeAge, ownedPart, sayAge } from './age.js';
import { makePC } from './pc.js';
import { needChrome } from './chrome.js';
needChrome('look');
const O = { origin: 'https://us.example', real: true },
  sort = (u, o = O) => sortLink(u, o).mode || sortLink(u, o).code;
for (const [u, want] of [
  ['https://us.example/practice/parcel', 'practice'],
  ['https://shop.example.com/a?b=1', 'look'],
  ['http://bit.ly/x', 'look'],
  ['hello', 400],
  ['javascript:alert(1)', 400],
  ['file:///etc/passwd', 400],
  ['ftp://a.com', 400],
  ['https://a.com:8080/', 400],
  ['https://apple.com@evil.com/', 400],
  ['http://localhost/', 403],
  ['http://127.0.0.1/', 403],
  ['http://2130706433/', 403],
  ['http://0x7f.1/', 403],
  ['http://[::1]/', 403],
  ['http://169.254.169.254/x', 403],
  ['http://sprite.internal/v1', 403],
  ['http://sprite.internal./v1', 403],
  ['https://us.example/click', 403]
])
  assert.equal(sort(u), want, u);
assert.equal(sort('https://shop.example.com', { ...O, real: false }), 403, 'real links stay off unless switched on');
assert.equal(judgeLook({ asked: ['password'] }, 'no')[0], 'bad');
assert.equal(judgeLook({ asked: ['card'] }, 'yes')[0], 'careful', 'a real shop is not called bad');
assert.equal(judgeLook({ asked: [] }, 'no')[0], 'careful');
assert.equal(judgeLook({ asked: [] }, 'yes')[0], 'nothing');
// Website age, with a pretend registry
for (const [h, w] of [
  ['www.a.com', 'a.com'],
  ['x.shop.co.uk', 'shop.co.uk'],
  ['www.jumia.com.ng', 'jumia.com.ng'],
  ['punchng.com', 'punchng.com'],
  ['1.2.3.4', null],
  ['localhost', null]
])
  assert.equal(ownedPart(h), w, h);
const NOW = Date.parse('2026-12-29'),
  young = sayAge('login.new.com', '2026-12-23', NOW);
assert.deepEqual(young, { young: true, text: 'The address new.com was registered 6 days ago.' });
assert.match(sayAge('www.old.com', '2002-03-21', NOW).text, /24 years ago/);
assert.equal(sayAge('someone.old.com', '2002-03-21', NOW), null, 'a page on an old shared address gets no credit');
assert.equal(sayAge('a.com', 'junk', NOW), null);
assert.equal(sayAge('a.com', '2027-02-01', NOW), null);
assert.equal(withAge({ verdict: 'nothing', why: 'w' }, young).verdict, 'careful');
assert.equal(withAge({ verdict: 'bad', why: 'w' }, young).verdict, 'bad');
assert.equal(withAge({ verdict: 'careful', why: 'w' }, { young: false, text: 't' }).why, 'w');
const asks = [],
  reg = makeAge(async u => {
    asks.push(u);
    return {
      ok: true,
      json: async () =>
        /dns\.json/.test(u)
          ? { services: [[['com'], ['https://reg.example/v1/']]] }
          : { events: [{ eventAction: 'registration', eventDate: '2002-03-21' }] }
    };
  });
assert.match((await reg('www.b.com')).text, /b\.com was registered/);
await reg('b.com');
assert.deepEqual(asks.slice(1), ['https://reg.example/v1/domain/b.com'], 'asked once, address only');
assert.equal(await reg('b.io'), null);
assert.equal(
  await makeAge(async () => {
    throw new Error('test: offline');
  })('b.com'),
  null
);
let sent = 0;
const site = createServer((q, r) => {
  if (q.method === 'POST') sent++;
  if (q.url === '/go') {
    r.writeHead(302, { location: '/login' });
    return r.end();
  }
  if (q.url === '/file') {
    r.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="a.exe"'
    });
    return r.end('x');
  }
  if (q.url === '/gone') {
    r.writeHead(404);
    return r.end('gone');
  }
  if (q.url === '/no') {
    r.writeHead(403);
    return r.end('blocked');
  }
  if (q.url === '/taps') {
    r.writeHead(200, { 'content-type': 'text/html' });
    return r.end(
      '<title>start</title><body style="margin:0;height:3000px"><iframe sandbox="allow-scripts" style="position:absolute;left:0;top:0;width:200px;height:100px;border:0" srcdoc="<body style=margin:0><input type=checkbox style=width:90px;height:90px;margin:0 onclick=parent.postMessage(event.isTrusted,String.fromCharCode(42))>"></iframe><a target=_blank href=/second style="position:absolute;left:300px;top:0;width:100px;height:100px">new</a><a href=/file style="position:absolute;left:500px;top:0;width:100px;height:100px">file</a><script>onmessage=e=>document.title="human "+e.data</script>'
    );
  }
  if (q.url === '/human') {
    r.writeHead(200, { 'content-type': 'text/html' });
    return r.end('<title>Just a moment...</title>Verifying you are human. This may take a few seconds.');
  }
  if (q.url === '/second') {
    r.writeHead(200, { 'content-type': 'text/html' });
    return r.end('<title>second</title>two');
  }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(
    '<title>Bank</title><script>alert("hi")</script><form method=post><input type=password><button>Go</button></form>'
  );
});
await new Promise(r => site.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${site.address().port}`,
  pc = makePC(),
  said = [];
let owner = null;
const run = async (p, answer) => {
  said.length = 0;
  return lookAt(base + p, m => said.push(m), pc, { brain: { look: async () => answer, owner: async () => owner } });
};
try {
  const a = { says_it_is: 'Big Bank', address_fits: 'no', story: 'A bank page.' },
    fake = await run('/go', a);
  assert.equal(fake.verdict, 'bad');
  assert.deepEqual(fake.asked, ['password']);
  assert(said.some(m => m.type === 'screen'));
  await assert.rejects(async () => pc.click(0), /only allowed to look/);
  await assert.rejects(async () => pc.fill(0, 'x'), /only allowed to look/);
  await assert.rejects(pc.future(), /only allowed to look/);
  assert.equal((await run('/login', { ...a, address_fits: 'yes' })).verdict, 'careful');
  assert.equal((await run('/login', null)).verdict, 'careful', 'works without the AI');
  const file = await run('/file', a);
  assert.equal(file.verdict, 'careful');
  assert.equal(file.download.name, 'a.exe');
  assert.equal((await run('/gone', a)).verdict, 'unknown');
  assert.match((await run('/no', a)).why, /wouldn't let me in/);
  assert.equal(sent, 0, 'nothing was ever sent');
  owner = { belongs_to: 'Big Shop', copies: '', what: 'a shop' };
  let no = await run('/no', a);
  assert.equal(no.verdict, 'unknown');
  assert.match(no.why, /Big Shop normally uses/);
  assert(no.drive, 'can drive a page that said no');
  owner = { belongs_to: '', copies: 'Big Shop', what: '' };
  assert.equal((await run('/no', a)).verdict, 'careful');
  // Driving
  await assert.rejects(
    async () => {
      await pc.open(base + '/taps');
      await pc.tap(1, 1);
    },
    /Nothing to drive/,
    'only on look-only pages'
  );
  await pc.open(base + '/taps', true);
  let ended = 0,
    d = startDrive(pc, {
      finish: async () => ({ type: 'done' }),
      onEnd: async () => {
        ended++;
      }
    });
  const title = async () => (await pc.look()).title;
  assert((await d.act({ do: 'start' })).image);
  await d.act({ do: 'tap', x: 45, y: 45 });
  assert.equal(await title(), 'human true', 'a real tap, inside a boxed-off frame');
  await d.act({ do: 'tap', x: 350, y: 50 });
  assert.equal(await title(), 'second', 'new windows open here');
  await d.act({ do: 'back' });
  assert.match((await d.act({ do: 'shot' })).url, /taps$/);
  assert.equal((await d.act({ do: 'tap', x: 550, y: 50 })).file, 'a.exe');
  await assert.rejects(d.act({ do: 'type', text: 'x' }), /unknown order/);
  await assert.rejects(d.act({ do: 'tap', x: 'a', y: 1 }), /bad number/);
  assert.equal((await d.act({ do: 'done' })).type, 'done');
  assert.equal(await d.act({ do: 'tap', x: 1, y: 1 }), null, 'over means over');
  await new Promise(r => setTimeout(r, 50));
  assert.equal(ended, 1);
  d = startDrive(pc, {
    finish: async () => 1,
    onEnd: async () => {
      ended++;
    },
    hold: 100
  });
  await new Promise(r => setTimeout(r, 300));
  assert.equal(ended, 2, 'wipes itself if nobody drives');
  assert.equal(await d.act({ do: 'start' }), null);
  await pc.open(base + '/human', true);
  d = startDrive(pc, { finish: async () => 1, onEnd: async () => {}, patience: 300 });
  assert.equal((await d.act({ do: 'start' })).stuck, false);
  await new Promise(r => setTimeout(r, 400));
  assert.equal((await d.act({ do: 'shot' })).stuck, true, 'says so when a human check never ends');
  await d.act({ do: 'done' });
  console.log('look checks passed');
} finally {
  await pc.close();
  site.close();
}
