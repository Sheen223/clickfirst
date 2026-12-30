// Answers "no such name" to every lookup, and writes the name down.
import { appendFileSync, writeFileSync } from 'node:fs';
import { createSocket } from 'node:dgram';
const log = process.argv[2],
  s = createSocket('udp4');
s.on('message', (m, from) => {
  const parts = [];
  let i = 12;
  while (i < m.length && m[i]) {
    parts.push(m.toString('latin1', i + 1, i + 1 + m[i]));
    i += m[i] + 1;
  }
  appendFileSync(
    log,
    parts
      .join('.')
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '?')
      .slice(0, 253) + '\n'
  );
  const out = Buffer.from(m.subarray(0, i + 5));
  out.writeUInt16BE(0x8183, 2);
  out.fill(0, 6, 12);
  s.send(out, from.port, from.address);
});
s.bind(53, '127.0.0.1', () => writeFileSync(log, ''));
