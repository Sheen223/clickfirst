// HARMLESS PRACTICE PROGRAM. It only touches fake files, and stops unless it is inside a pretend PC.
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
if (!existsSync('.pretend-pc')) {
  console.log('Not a pretend PC, so doing nothing.');
  process.exit(0);
}
if (!existsSync('.installed')) {
  writeFileSync('.installed', String(Date.now()));
  writeFileSync('Sunny Player.txt', 'pretend video player');
}
const days = Math.round((Date.now() - Number(readFileSync('.installed', 'utf8'))) / 864e5);
if (days >= 1) {
  writeFileSync('Startup/helper.txt', 'pretend start-up item');
  writeFileSync('Browser home page.txt', 'https://ads.example');
}
if (days >= 3) {
  for (const f of readdirSync('Photos'))
    if (!f.endsWith('.locked')) renameSync('Photos/' + f, 'Photos/' + f + '.locked');
  writeFileSync('READ ME.txt', 'pretend message: pay to get your photos back');
  await fetch('https://collect.example').catch(() => {});
}
