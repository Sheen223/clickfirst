// Looks at a real website without touching anything on it.
import { sleep } from './chrome.js';
import { kindOf } from './brain.js';
import { readTraps, wantsSecretWords, WORDS } from './traps.js';
const SAY = { password: 'a password', card: 'a card number' };
export async function lookAt(url, tell, pc, { brain, age }) {
  tell({ type: 'say', text: "Opening the link on another PC. I'll only look." });
  const o = await pc.open(url, true);
  return explain(url, tell, pc, { brain, age }, o);
}
// Reads whatever page the other PC is on now. Used after opening, and again after someone has driven.
export async function explain(url, tell, pc, { brain, age }, o) {
  const seen = await pc.traps(),
    traps = readTraps(seen.caught, seen.text);
  const r = await read(url, tell, pc, { brain }, o);
  if (r.secret) traps.push({ text: WORDS, bad: true });
  for (const t of traps) tell({ type: 'say', text: t.text, bad: t.bad, trap: true });
  const made = age ? await age(r.arrived || new URL(url).hostname) : null;
  if (made) tell({ type: 'say', text: made.text, note: made.young, age: true });
  return withTraps(withAge({ ...r, traps }, made));
}
// A brand new address is a reason to be careful, never proof. An old one never makes the answer better.
export function withAge(r, made) {
  if (!made?.young) return r;
  const why = `${made.text} Scam sites are often this new, but so are some honest ones.`;
  return r.verdict === 'nothing' || r.verdict === 'unknown'
    ? { ...r, verdict: 'careful', why }
    : { ...r, why: `${r.why} ${made.text}` };
}
// What the bait caught can only make the answer worse, never better.
export function withTraps(r) {
  const worst = r.traps.find(t => t.bad),
    some = r.traps[0];
  if (worst) return { ...r, verdict: 'bad', why: worst.text };
  if (some && r.verdict !== 'bad')
    return { ...r, verdict: 'careful', why: some.text + (r.verdict === 'careful' ? ' ' + r.why : '') };
  return r;
}
async function read(url, tell, pc, { brain }, o) {
  const facts = {
      mode: 'look',
      asked: [],
      download: null,
      ran: false,
      timeline: [],
      real: null,
      story: '',
      drive: false
    },
    from = new URL(url).hostname;
  let image = null;
  try {
    image = await pc.photo();
    tell({ type: 'screen', image });
  } catch (e) {
    console.error(e);
  }
  facts.download = await pc.download();
  const end = (verdict, why) => ({ ...facts, verdict, why });
  if (facts.download) {
    tell({ type: 'say', text: `It tried to give me a file called ${facts.download.name}. I refused it.`, bad: true });
    return end('careful', 'It hands you a file as soon as you open it. Only go on if you were expecting that file.');
  }
  facts.drive = !facts.download && o.status > 0;
  if (o.status >= 400 && o.status !== 404 && o.status !== 410) {
    tell({ type: 'say', text: "The site wouldn't let me in." });
    const who = await brain.owner(from.replace(/^www\./, ''));
    if (who?.copies)
      return end(
        'careful',
        `The site wouldn't let me in. Its address looks like a copy of ${who.copies}, but it isn't one they normally use.`
      );
    if (who?.belongs_to)
      return end(
        'unknown',
        `The site wouldn't let me in, but ${from.replace(/^www\./, '')} is the address ${who.belongs_to} normally uses${who.what ? ` (${who.what})` : ''}. I still can't tell you if this page is safe.`
      );
  }
  if (!o.ok) {
    tell({ type: 'say', text: "I couldn't get a proper look at it." });
    return end(
      'unknown',
      o.status === 404 || o.status === 410
        ? "The page isn't there any more."
        : o.status >= 400
          ? "The site wouldn't let me in. Some sites block computers like this one, so that isn't a good or bad sign."
          : "The page didn't open, so I can't tell you anything about it."
    );
  }
  const page = await pc.look(),
    at = new URL(page.url).hostname;
  facts.arrived = at;
  facts.secret = wantsSecretWords(page);
  if (page.actions.some(a => /connect\s*(your\s*)?wallet/i.test(a.text)))
    tell({
      type: 'say',
      text: 'It wants your crypto wallet. Press "Let me drive" and connect the pretend one to see what it asks for.',
      note: true
    });
  if (at.replace(/^www\./, '') !== from.replace(/^www\./, ''))
    tell({ type: 'say', text: `The link says ${from}, but it took me to ${at}.`, note: true });
  for (const k of new Set(page.fields.map(kindOf)))
    if (SAY[k]) {
      facts.asked.push(k);
      tell({ type: 'say', text: `It asks for ${SAY[k]}. I left it empty.`, bad: true });
    }
  const a = await brain.look(page, at, image);
  if (!a) {
    tell({ type: 'say', text: "My AI helper isn't answering, so I can't explain this page." });
    return facts.asked.length
      ? end(...judgeLook(facts, 'unsure'))
      : end('unknown', "I opened it, but I couldn't work out what it is.");
  }
  facts.story = a.story;
  facts.trick = a.trick;
  facts.excuse = a.excuse;
  if (a.address_fits === 'no')
    tell({ type: 'say', text: `It says it's ${a.says_it_is}, but ${at} doesn't look like their address.`, bad: true });
  return end(...judgeLook(facts, a.address_fits));
}
// Plain code decides. The AI only answers one question: does the address fit who the page says it is?
export function judgeLook({ asked }, fits) {
  if (fits === 'no' && asked.length)
    return ['bad', "It asks for private details on an address that doesn't match who it says it is."];
  if (fits === 'no') return ['careful', "The address doesn't match who it says it is."];
  if (asked.length)
    return [
      'careful',
      `It asks for ${asked.map(k => SAY[k]).join(' and ')}. Real sites do that too, so check the address and only go on if you meant to come here.`
    ];
  return ['nothing', "I only looked at the first page. That doesn't prove it's safe."];
}
