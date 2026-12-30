// How long ago was this website's address registered? Asks the official registry for that ending (.com, .shop...).
// Free, needs no key, and only the address is sent, never the full link. Many endings don't answer: then we say nothing.
const LIST = 'https://data.iana.org/rdap/dns.json',
  DAY = 864e5,
  SECOND = /^(com|co|org|net|gov|ac|edu|sch|mil|nom|or|ne|go)$/;
// shop.example.co.uk -> example.co.uk
export function ownedPart(host) {
  const p = host.toLowerCase().replace(/\.$/, '').split('.');
  if (p.length < 2 || /^\d+$/.test(p.at(-1)) || host.includes(':')) return null;
  return p.slice(p.length > 2 && p.at(-1).length === 2 && SECOND.test(p.at(-2)) ? -3 : -2).join('.');
}
const ago = d =>
  d < 1
    ? 'today'
    : d < 2
      ? 'yesterday'
      : d < 60
        ? `${Math.floor(d)} days ago`
        : d < 730
          ? `${Math.floor(d / 30.4)} months ago`
          : `${Math.floor(d / 365.25)} years ago`;
// Young addresses always matter. An old one is only mentioned for the site itself: anyone can get a new page on an old shared address.
export function sayAge(host, made, now = Date.now()) {
  const days = (now - Date.parse(made)) / DAY,
    name = ownedPart(host);
  if (!name || !(days >= 0)) return null;
  const young = days < 60;
  if (!young && host.replace(/^www\./, '') !== name) return null;
  return { young, text: `The address ${name} was registered ${ago(days)}.` };
}
export function makeAge(get = fetch) {
  let list = null;
  const known = new Map(),
    json = async u => {
      const r = await get(u, {
        signal: AbortSignal.timeout(4000),
        headers: { accept: 'application/rdap+json, application/json' }
      });
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json();
    };
  return async host => {
    const name = ownedPart(host);
    if (!name) return null;
    try {
      if (!known.has(name)) {
        list ||= (await json(LIST)).services;
        const base = list.find(s => s[0].includes(name.split('.').at(-1)))?.[1].find(u => u.startsWith('https://'));
        if (!base) return null;
        const d = await json(`${base.replace(/\/?$/, '/')}domain/${encodeURIComponent(name)}`);
        if (known.size > 500) known.clear();
        known.set(name, d.events?.find(e => e.eventAction === 'registration')?.eventDate || null);
      }
      return known.get(name) && sayAge(host, known.get(name));
    } catch (e) {
      console.error('No age for this address:', e.message);
      return null;
    }
  };
}
