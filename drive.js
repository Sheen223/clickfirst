// Lets the person drive the other PC for a short while: tap, scroll and go back. There is no way to type.
import { randomBytes } from 'node:crypto';
import { readTraps } from './traps.js';
// The "prove you're human" page many sites show first.
const CHECKING =
  /verify(ing)? (that )?you are (a )?human|checking (if the site connection is secure|your browser)|performing security verification|review the security of your connection/i;
export function startDrive(pc, { finish, onEnd, hold = 60000, limit = 120000, patience = 15000 }) {
  const token = randomBytes(16).toString('hex');
  let ends = Date.now() + hold,
    claimed = false,
    over = false,
    line = Promise.resolve(),
    since = 0;
  const end = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    line = line.catch(() => {}).then(onEnd);
  };
  let timer = setTimeout(end, hold);
  const num = (v, lo, hi) => {
    v = Number(v);
    if (!Number.isFinite(v)) throw new Error('bad number');
    return Math.min(hi, Math.max(lo, v));
  };
  const orders = {
    start: () => {},
    shot: () => {},
    tap: o => pc.tap(num(o.x, 0, 999), num(o.y, 0, 679)),
    scroll: o => pc.scroll(num(o.by, -2000, 2000)),
    back: () => pc.back()
  };
  return {
    token,
    act(o) {
      if (over || Date.now() > ends) {
        end();
        return Promise.resolve(null);
      }
      if (o.do !== 'done' && !Object.hasOwn(orders, o.do)) return Promise.reject(new Error('unknown order'));
      if (!claimed && o.do !== 'done') {
        claimed = true;
        ends = Date.now() + limit;
        clearTimeout(timer);
        timer = setTimeout(end, limit + 5000);
      }
      if (o.do === 'done') {
        const last = line.catch(() => {}).then(() => (o.quick ? null : finish()));
        over = true;
        clearTimeout(timer);
        line = last.catch(() => {}).then(onEnd);
        return last.then(r => r || { ended: true });
      }
      const next = line
        .catch(() => {})
        .then(async () => {
          await orders[o.do](o);
          const t = await pc.traps();
          since = CHECKING.test(t.text) ? since || Date.now() : 0;
          return {
            stuck: since > 0 && Date.now() - since >= patience,
            image: await pc.photo(),
            traps: readTraps(t.caught, t.text),
            ...(await pc.where()),
            left: Math.max(0, Math.round((ends - Date.now()) / 1000))
          };
        });
      line = next;
      return next;
    }
  };
}
