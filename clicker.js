// Clicks a link like a trusting person would, and reports what it sees. "pc" does the actual clicking.
import { sleep } from './chrome.js';
import { FAKE, kindOf, makeBrain } from './brain.js';
import { readTraps } from './traps.js';
const WANTS = { password: 'a password', card: 'a card number', email: 'an email address', text: 'some details' };

export async function clickFirst(url, tell, pc, { pace = 900, brain = makeBrain() } = {}) {
  const facts = { asked: [], download: null, ran: false, timeline: [], traps: [] };
  const show = async at => tell({ type: 'screen', image: await pc.photo(), at });
  tell({ type: 'say', text: 'Opening the link on another PC.' });
  const opened = await pc.open(url);
  await sleep(pace);
  await show();
  if (!opened.ok) {
    tell({ type: 'say', text: 'The page did not open.' });
    return { ...facts, verdict: 'unknown' };
  }
  const done = new Set(),
    trail = [],
    explained = new Set();
  let warned = false;
  for (let turn = 0; turn < 10 && !facts.download; turn++) {
    const page = await pc.look();
    facts.page ??= { title: page.title, text: page.text };
    const move = await brain.decide(page, done, trail);
    if (move.fallback && !warned) {
      warned = true;
      tell({ type: 'say', text: "My AI helper isn't answering, so I'm using simple rules." });
    }
    if (move.note && !explained.has(page.url)) {
      explained.add(page.url);
      tell({ type: 'say', text: move.note, note: true });
      trail.push('Page: ' + move.note);
    }
    if (move.do === 'stop') {
      if (!move.note)
        tell({
          type: 'say',
          text: turn ? 'Nothing else here wants a click.' : 'It is just a page. Nothing here wants a click.'
        });
      break;
    }
    if (move.do === 'fill') {
      for (const f of page.fields.filter(f => !f.filled)) {
        const sure = kindOf(f),
          kind = sure === 'text' ? move.kinds[f.i] || 'text' : sure;
        if (!facts.asked.includes(kind)) facts.asked.push(kind);
        await pc.fill(f.i, FAKE[kind]);
        trail.push(`It asked for ${WANTS[kind]}`);
        tell({
          type: 'say',
          text: `It wants ${WANTS[kind]}. I typed a fake one.`,
          bad: kind === 'password' || kind === 'card'
        });
        await show(f.at);
        await sleep(pace);
      }
      continue;
    }
    done.add(page.url + '|' + move.target.text);
    trail.push(`Clicked "${move.target.text}"`);
    tell({ type: 'say', text: `Clicking "${move.target.text}".` });
    await show(move.target.at);
    await sleep(pace);
    await pc.click(move.target.i);
    await sleep(Math.max(pace, 300));
    await show();
    facts.download = await pc.download();
    const t = await pc.traps(),
      now = readTraps(t.caught, t.text);
    for (const x of now)
      if (!facts.traps.some(y => y.text === x.text)) {
        facts.traps.push(x);
        trail.push(x.text);
        tell({ type: 'say', text: x.text, bad: x.bad });
      }
    if (facts.traps.some(x => x.bad)) break;
  }
  if (facts.download) {
    tell({ type: 'say', text: `It gave me a program called ${facts.download.name}.`, bad: true });
    tell({ type: 'say', text: 'Trying it here, then moving the date forward.' });
    Object.assign(facts, await pc.future());
    if (!facts.ran) tell({ type: 'say', text: 'I did not run it. For now I only run the practice program.' });
  }
  const verdict = judge(facts),
    { story, wanted, trick, excuse } = await brain.story(facts, trail);
  let real = null;
  // Only for programs. For a payment we can't know the right company, and a wrong guess could cost someone money.
  if (verdict !== 'nothing' && facts.download && wanted) {
    tell({ type: 'say', text: `You were after this: ${wanted}. Looking for a real one.`, note: true });
    real = await brain.real(wanted, url);
  }
  return { ...facts, verdict, story, trick, excuse, real };
}

// Plain code gives the verdict, never the AI.
export function judge(f) {
  const harm = f.timeline.some(d => d.changes.some(c => c.bad));
  if (harm || f.traps?.some(t => t.bad) || f.asked.includes('card') || (f.asked.includes('password') && f.download))
    return 'bad';
  if (f.asked.includes('password') || f.download || f.traps?.length) return 'careful';
  return 'nothing';
}
