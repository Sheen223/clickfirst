// Loaded before the program. Moves its date forward and blocks and notes any contact with the internet.
const ahead = Number(process.env.DAYS_AHEAD || 0) * 864e5,
  Real = Date;
globalThis.Date = class extends Real {
  constructor(...a) {
    a.length ? super(...a) : super(Real.now() + ahead);
  }
  static now() {
    return Real.now() + ahead;
  }
};
globalThis.fetch = async u => {
  console.log('@@contact ' + new URL(String(u)).hostname);
  throw new Error('blocked');
};
